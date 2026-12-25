const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const realDbPath = path.join(__dirname, "database", "loan_tracker.db");

const hashFile = (filePath) =>
  crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");

const realDbHashBefore = fs.existsSync(realDbPath)
  ? hashFile(realDbPath)
  : null;

const tempDir = fs.mkdtempSync(
  path.join(os.tmpdir(), "loan-emi-validation-")
);
const tempDbPath = path.join(tempDir, "test.db");

// All API integration tests use this isolated database. The real
// development database is never written to by these tests.
process.env.NODE_ENV = "test";
process.env.DB_PATH = tempDbPath;

const app = require("./app");
const db = require("./database/db");
const { calculateEMI } = require("./utils/emiCalculator");

const server = app.listen(0);
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const request = async (method, pathname, body) => {
  const options = { method, headers: {} };

  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${baseUrl}${pathname}`, options);
  const text = await response.text();

  let parsed;

  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  return { status: response.status, body: parsed };
};

const get = (pathname) => request("GET", `/api${pathname}`);
const post = (pathname, body) =>
  request("POST", `/api${pathname}`, body);
const put = (pathname, body) => request("PUT", `/api${pathname}`, body);
const del = (pathname) => request("DELETE", `/api${pathname}`);

let sequence = 0;

const uniqueId = (prefix) => `${prefix}-${Date.now()}-${++sequence}`;

const createMember = async (name = "Test Member") => {
  const response = await post("/members", {
    name,
    employee_id: uniqueId("EMP"),
    monthly_salary: 50000,
  });

  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body.data;
};

const createLoan = async (memberId, principal, tenure) => {
  const response = await post("/loans", {
    member_id: memberId,
    principal,
    tenure,
  });

  assert.equal(response.status, 201, JSON.stringify(response.body));
  return response.body.data;
};

const getLoan = async (loanId) => {
  const response = await get(`/loans/${loanId}`);

  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body.data;
};

const payEmi = async (loanId, emiNumber, amount, date = "2026-02-01") => {
  return post("/payments", {
    loan_id: loanId,
    emi_number: emiNumber,
    amount_paid: amount,
    payment_date: date,
  });
};

const emiAmountFor = (loan, emiNumber) => {
  const item = loan.schedule.find((entry) => entry.emi_number === emiNumber);
  assert.ok(item, `EMI ${emiNumber} should exist in the schedule`);
  return item.emi_amount;
};

const createEligibleLoan = async () => {
  const member = await createMember("Eligible Member");
  const loan = await createLoan(member.id, 100000, 12);

  let details = await getLoan(loan.loan_id);

  for (let emiNumber = 1; emiNumber <= 12; emiNumber += 1) {
    const payment = await payEmi(
      loan.loan_id,
      emiNumber,
      emiAmountFor(details, emiNumber)
    );

    assert.equal(payment.status, 201, JSON.stringify(payment.body));

    details = await getLoan(loan.loan_id);

    if (details.top_up_eligible) {
      return { member, loan, details };
    }
  }

  assert.fail("Loan did not become eligible for a top-up");
};

after(async () => {
  try {
    const realDbHashAfter = fs.existsSync(realDbPath)
      ? hashFile(realDbPath)
      : null;

    assert.equal(
      realDbHashAfter,
      realDbHashBefore,
      "The real development database was modified during integration tests"
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("uses an isolated temporary database and never writes to the real database", async () => {
  const resolvedTempDb = path.resolve(process.env.DB_PATH);
  const resolvedRealDb = path.resolve(realDbPath);

  assert.notEqual(resolvedTempDb, resolvedRealDb);
  assert.ok(
    resolvedTempDb.startsWith(`${path.resolve(os.tmpdir())}${path.sep}`),
    "The test database must be inside the OS temporary directory"
  );
  assert.ok(fs.existsSync(resolvedTempDb), "The temporary database must exist");

  const markerEmployeeId = uniqueId("SAFETY");
  const created = await post("/members", {
    name: "Database Safety Member",
    employee_id: markerEmployeeId,
    monthly_salary: 100000,
  });
  assert.equal(created.status, 201);

  const tempDb = new (require("better-sqlite3"))(tempDbPath, {
    readonly: true,
  });
  const tempRow = tempDb
    .prepare("SELECT id FROM members WHERE employee_id = ?")
    .get(markerEmployeeId);
  tempDb.close();

  assert.ok(tempRow, "The member should exist in the temporary database");

  const realDb = new (require("better-sqlite3"))(realDbPath, {
    readonly: true,
  });
  const realRow = realDb
    .prepare("SELECT id FROM members WHERE employee_id = ?")
    .get(markerEmployeeId);
  realDb.close();

  assert.equal(
    realRow,
    undefined,
    "The member must not exist in the real development database"
  );
});

test("member creation rejects empty or invalid fields", async () => {
  const invalidRequests = [
    {},
    { name: "", employee_id: "EMP1", monthly_salary: 1000 },
    { name: "   ", employee_id: "EMP2", monthly_salary: 1000 },
    { name: "Valid", employee_id: "", monthly_salary: 1000 },
    { name: "Valid", employee_id: "   ", monthly_salary: 1000 },
    { name: "Valid", employee_id: "EMP3", monthly_salary: 0 },
    { name: "Valid", employee_id: "EMP4", monthly_salary: -100 },
    { name: "Valid", employee_id: "EMP5", monthly_salary: 100.5 },
    { name: "Valid", employee_id: "EMP6", monthly_salary: "abc" },
    { name: 123, employee_id: "EMP7", monthly_salary: 1000 },
  ];

  for (const body of invalidRequests) {
    const response = await post("/members", body);
    assert.equal(
      response.status,
      400,
      `Expected 400 for ${JSON.stringify(body)}, got ${response.status}`
    );
    assert.equal(response.body.success, false);
  }
});

test("member creation rejects duplicate employee IDs with 409", async () => {
  const employeeId = uniqueId("EMP-DUP");
  const first = await post("/members", {
    name: "First Member",
    employee_id: employeeId,
    monthly_salary: 40000,
  });

  assert.equal(first.status, 201);

  const duplicate = await post("/members", {
    name: "Second Member",
    employee_id: employeeId,
    monthly_salary: 45000,
  });

  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.message, "Employee ID already exists");
});

test("member update validates IDs and fields", async () => {
  const member = await createMember("Update Me");

  const invalidIdRequests = [
    { id: "abc", body: { name: "New", employee_id: "NEW1", monthly_salary: 50000 } },
    { id: "0", body: { name: "New", employee_id: "NEW2", monthly_salary: 50000 } },
    { id: "-1", body: { name: "New", employee_id: "NEW3", monthly_salary: 50000 } },
  ];

  for (const { id, body } of invalidIdRequests) {
    const response = await put(`/members/${id}`, body);
    assert.equal(response.status, 400);
    assert.equal(response.body.message, "Invalid member ID");
  }

  const notFound = await put("/members/999999", {
    name: "New",
    employee_id: "NEW4",
    monthly_salary: 50000,
  });
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.message, "Member not found");

  const invalidSalary = await put(`/members/${member.id}`, {
    name: "New",
    employee_id: "NEW5",
    monthly_salary: 0,
  });
  assert.equal(invalidSalary.status, 400);
  assert.equal(invalidSalary.body.message, "Enter a valid monthly salary");

  const missingField = await put(`/members/${member.id}`, {
    name: "New",
    employee_id: "NEW6",
  });
  assert.equal(missingField.status, 400);
  assert.equal(missingField.body.message, "All fields are required");

  const valid = await put(`/members/${member.id}`, {
    name: "Updated Member",
    employee_id: "UPDATED-EMP",
    monthly_salary: 60000,
  });
  assert.equal(valid.status, 200);
  assert.equal(valid.body.data.name, "Updated Member");
  assert.equal(valid.body.data.employee_id, "UPDATED-EMP");
  assert.equal(valid.body.data.monthly_salary, 60000);
});

test("member update rejects duplicate employee IDs with 409", async () => {
  const first = await createMember("First Duplicate");
  const second = await createMember("Second Duplicate");

  const response = await put(`/members/${first.id}`, {
    name: "First Member",
    employee_id: second.employee_id,
    monthly_salary: 50000,
  });

  assert.equal(response.status, 409);
  assert.equal(response.body.message, "Employee ID already exists");
});

test("member deletion validates IDs and protects members with loans", async () => {
  for (const id of ["abc", "0", "-1"]) {
    const response = await del(`/members/${id}`);
    assert.equal(response.status, 400);
    assert.equal(response.body.message, "Invalid member ID");
  }

  const notFound = await del("/members/999999");
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.message, "Member not found");

  const memberWithLoan = await createMember("Member With Loan");
  await createLoan(memberWithLoan.id, 50000, 12);

  const deleteWithLoan = await del(`/members/${memberWithLoan.id}`);
  assert.equal(deleteWithLoan.status, 409);
  assert.equal(
    deleteWithLoan.body.message,
    "Cannot delete a member who has existing loans"
  );

  const memberWithoutLoan = await createMember("Member Without Loan");
  const deleteWithoutLoan = await del(`/members/${memberWithoutLoan.id}`);
  assert.equal(deleteWithoutLoan.status, 200);

  const members = await get("/members");
  assert.equal(members.status, 200);
  assert.ok(
    !members.body.data.some((member) => member.id === memberWithoutLoan.id)
  );
});

test("loan creation rejects invalid principal and tenure", async () => {
  const member = await createMember("Loan Validation Member");

  const invalidRequests = [
    { principal: 0, tenure: 12 },
    { principal: -100, tenure: 12 },
    { principal: 100.5, tenure: 12 },
    { principal: "abc", tenure: 12 },
    { principal: 100000, tenure: 0 },
    { principal: 100000, tenure: -1 },
    { principal: 100000, tenure: 361 },
    { principal: 100000, tenure: 12.5 },
  ];

  for (const body of invalidRequests) {
    const response = await post("/loans", { member_id: member.id, ...body });
    assert.equal(
      response.status,
      400,
      `Expected 400 for ${JSON.stringify(body)}, got ${response.status}`
    );
    assert.equal(response.body.success, false);
  }
});

test("loan creation rejects invalid member IDs and missing members", async () => {
  const invalidMemberRequests = [
    { member_id: "abc", principal: 100000, tenure: 12 },
    { member_id: 0, principal: 100000, tenure: 12 },
    { member_id: -1, principal: 100000, tenure: 12 },
  ];

  for (const body of invalidMemberRequests) {
    const response = await post("/loans", body);
    assert.equal(response.status, 400);
    assert.equal(response.body.message, "Please select a valid member");
  }

  const notFound = await post("/loans", {
    member_id: 999999,
    principal: 100000,
    tenure: 12,
  });
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.message, "Selected member was not found");

  const deletedMember = await createMember("Deleted Member");
  const deletion = await del(`/members/${deletedMember.id}`);
  assert.equal(deletion.status, 200);

  const loanForDeletedMember = await post("/loans", {
    member_id: deletedMember.id,
    principal: 100000,
    tenure: 12,
  });
  assert.equal(loanForDeletedMember.status, 404);
  assert.equal(
    loanForDeletedMember.body.message,
    "Selected member was not found"
  );
});

test("loan creation rejects tiny schedules with 400 and accepts valid small loans", async () => {
  const member = await createMember("Tiny Schedule Member");

  for (const body of [
    { principal: 1, tenure: 12 },
    { principal: 76, tenure: 12 },
  ]) {
    const response = await post("/loans", {
      member_id: member.id,
      ...body,
    });
    assert.equal(response.status, 400);
    assert.equal(
      response.body.message,
      "The selected principal and tenure produce an invalid EMI schedule. Please increase the principal or reduce the tenure."
    );
  }

  const valid = await post("/loans", {
    member_id: member.id,
    principal: 1000,
    tenure: 12,
  });
  assert.equal(valid.status, 201);
  assert.equal(valid.body.data.schedule.length, 12);
});

test("loan creation returns a complete valid schedule", async () => {
  const member = await createMember("Schedule Member");
  const loan = await createLoan(member.id, 100000, 12);

  assert.equal(loan.emi, 8699);
  assert.equal(loan.schedule.length, 12);
  assert.equal(loan.schedule[0].interest_component, 667);
  assert.equal(loan.schedule[0].principal_component, 8032);
  assert.equal(loan.schedule[11].outstanding_balance, 0);
  assert.equal(
    loan.schedule.reduce((sum, item) => sum + item.principal_component, 0),
    100000
  );

  const details = await getLoan(loan.loan_id);
  assert.equal(details.outstanding, 100000);
  assert.equal(details.status, "Active");
});

test("EMI payment rejects duplicates, out-of-order payments, wrong amounts and invalid dates", async () => {
  const member = await createMember("Payment Validation Member");

  const firstLoan = await createLoan(member.id, 100000, 12);
  const firstEmiAmount = emiAmountFor(firstLoan, 1);

  const duplicate = await payEmi(firstLoan.loan_id, 1, firstEmiAmount);
  assert.equal(duplicate.status, 201);

  const duplicateAgain = await payEmi(firstLoan.loan_id, 1, firstEmiAmount);
  assert.equal(duplicateAgain.status, 409);
  assert.equal(
    duplicateAgain.body.message,
    "Payment for this EMI has already been recorded"
  );

  const outOfOrderLoan = await createLoan(member.id, 100000, 12);
  const outOfOrder = await payEmi(
    outOfOrderLoan.loan_id,
    2,
    emiAmountFor(outOfOrderLoan, 2)
  );
  assert.equal(outOfOrder.status, 400);
  assert.equal(
    outOfOrder.body.message,
    "Please record earlier EMI payments first"
  );

  const wrongAmountLoan = await createLoan(member.id, 100000, 12);
  const wrongAmount = await payEmi(
    wrongAmountLoan.loan_id,
    1,
    emiAmountFor(wrongAmountLoan, 1) + 1
  );
  assert.equal(wrongAmount.status, 400);
  assert.match(wrongAmount.body.message, /^Please enter the exact EMI amount:/);

  const invalidDateLoan = await createLoan(member.id, 100000, 12);
  const invalidDate = await payEmi(
    invalidDateLoan.loan_id,
    1,
    emiAmountFor(invalidDateLoan, 1),
    "2026-02-30"
  );
  assert.equal(invalidDate.status, 400);
  assert.equal(
    invalidDate.body.message,
    "Payment date must be a valid YYYY-MM-DD date"
  );

  const invalidEmiLoan = await createLoan(member.id, 100000, 12);
  const invalidEmi = await payEmi(invalidEmiLoan.loan_id, 999999, 1);
  assert.equal(invalidEmi.status, 400);
  assert.equal(invalidEmi.body.message, "EMI schedule entry not found");

  const notFound = await payEmi(999999, 1, 1);
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.message, "Loan not found");

  const invalidIds = await post("/payments", {
    loan_id: "abc",
    emi_number: 1,
    amount_paid: 1,
    payment_date: "2026-02-01",
  });
  assert.equal(invalidIds.status, 400);
  assert.equal(invalidIds.body.message, "Invalid loan ID or EMI number");
});

test("EMI payment records a valid instalment and closes the loan after the final instalment", async () => {
  const member = await createMember("Payment Flow Member");
  const loan = await createLoan(member.id, 100000, 2);

  const firstPayment = await payEmi(
    loan.loan_id,
    1,
    emiAmountFor(loan, 1)
  );
  assert.equal(firstPayment.status, 201);
  assert.equal(firstPayment.body.data.remainingEmis, 1);

  let details = await getLoan(loan.loan_id);
  assert.equal(details.status, "Active");
  assert.equal(details.outstanding, loan.schedule[0].outstanding_balance);

  const secondPayment = await payEmi(
    loan.loan_id,
    2,
    emiAmountFor(loan, 2)
  );
  assert.equal(secondPayment.status, 201);
  assert.equal(secondPayment.body.data.outstanding, 0);
  assert.equal(secondPayment.body.data.remainingEmis, 0);

  details = await getLoan(loan.loan_id);
  assert.equal(details.status, "Closed");
  assert.equal(details.outstanding, 0);

  const paymentAfterClosure = await payEmi(
    loan.loan_id,
    1,
    emiAmountFor(loan, 1)
  );
  assert.equal(paymentAfterClosure.status, 400);
  assert.equal(paymentAfterClosure.body.message, "This loan is already closed");
});

test("foreclosure calculates the settlement and closes an active loan", async () => {
  const member = await createMember("Foreclosure Member");
  const loan = await createLoan(member.id, 100000, 12);
  const details = await getLoan(loan.loan_id);

  const expectedInterest = Math.round(
    details.outstanding * (Number(details.annual_interest_rate) / 12 / 100)
  );
  const expectedSettlement = details.outstanding + expectedInterest;

  const response = await post(`/loans/${loan.loan_id}/foreclose`);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, "Loan foreclosed successfully");
  assert.equal(response.body.data.outstanding_principal, details.outstanding);
  assert.equal(response.body.data.current_month_interest, expectedInterest);
  assert.equal(response.body.data.settlement_amount, expectedSettlement);

  const updated = await getLoan(loan.loan_id);
  assert.equal(updated.status, "Closed");
  assert.equal(updated.outstanding, 0);
  assert.equal(updated.foreclosure.settlement_amount, expectedSettlement);

  const repeat = await post(`/loans/${loan.loan_id}/foreclose`);
  assert.equal(repeat.status, 400);
  assert.equal(repeat.body.message, "Only active loans can be foreclosed");

  const notFound = await post("/loans/999999/foreclose");
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.message, "Loan not found");

  const invalidId = await post("/loans/abc/foreclose");
  assert.equal(invalidId.status, 400);
  assert.equal(invalidId.body.message, "Invalid loan ID");
});

test("EMI payment against a foreclosed loan is rejected", async () => {
  const member = await createMember("Foreclosed Payment Member");
  const loan = await createLoan(member.id, 100000, 12);

  const foreclose = await post(`/loans/${loan.loan_id}/foreclose`);
  assert.equal(foreclose.status, 200);

  const payment = await payEmi(loan.loan_id, 1, 100000);
  assert.equal(payment.status, 400);
  assert.equal(payment.body.message, "This loan is already closed");
});

test("top-up rejects ineligible and closed loans", async () => {
  const member = await createMember("Top-up Validation Member");

  const ineligibleLoan = await createLoan(member.id, 100000, 12);
  const ineligible = await post(`/loans/${ineligibleLoan.loan_id}/top-up`, {
    principal: 50000,
    tenure: 12,
  });
  assert.equal(ineligible.status, 400);
  assert.match(
    ineligible.body.message,
    /Top-up is not allowed until at least 33%/
  );
  assert.equal(ineligible.body.data.repayment_percentage, 0);

  const closedLoan = await createLoan(member.id, 100000, 12);
  const foreclose = await post(`/loans/${closedLoan.loan_id}/foreclose`);
  assert.equal(foreclose.status, 200);

  const topUpClosed = await post(`/loans/${closedLoan.loan_id}/top-up`, {
    principal: 50000,
    tenure: 12,
  });
  assert.equal(topUpClosed.status, 400);
  assert.equal(
    topUpClosed.body.message,
    "Top-up is available only for active loans"
  );

  const notFound = await post("/loans/999999/top-up", {
    principal: 50000,
    tenure: 12,
  });
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.message, "Original loan not found");

  const invalidOriginalId = await post("/loans/abc/top-up", {
    principal: 50000,
    tenure: 12,
  });
  assert.equal(invalidOriginalId.status, 400);
  assert.equal(invalidOriginalId.body.message, "Invalid original loan ID");
});

test("top-up rejects invalid principal/tenure and tiny schedules", async () => {
  const member = await createMember("Top-up Input Member");
  const loan = await createLoan(member.id, 100000, 12);

  const invalidRequests = [
    { principal: 0, tenure: 12 },
    { principal: -100, tenure: 12 },
    { principal: 100.5, tenure: 12 },
    { principal: "abc", tenure: 12 },
    { principal: 50000, tenure: 0 },
    { principal: 50000, tenure: -1 },
    { principal: 50000, tenure: 361 },
    { principal: 50000, tenure: 12.5 },
  ];

  for (const body of invalidRequests) {
    const response = await post(`/loans/${loan.loan_id}/top-up`, body);
    assert.equal(
      response.status,
      400,
      `Expected 400 for ${JSON.stringify(body)}, got ${response.status}`
    );
  }

  const eligible = await createEligibleLoan();
  const tinyTopUp = await post(`/loans/${eligible.loan.loan_id}/top-up`, {
    principal: 1,
    tenure: 12,
  });
  assert.equal(tinyTopUp.status, 400);
  assert.equal(
    tinyTopUp.body.message,
    "The selected principal and tenure produce an invalid EMI schedule. Please increase the principal or reduce the tenure."
  );
});

test("successful top-up after 33% eligibility creates a separate loan and leaves the original unchanged", async () => {
  const member = await createMember("Top-up Success Member");
  const original = await createLoan(member.id, 100000, 12);

  let details = await getLoan(original.loan_id);

  // Two EMIs repay about 16.12%, still below the 33% threshold.
  for (let emiNumber = 1; emiNumber <= 2; emiNumber += 1) {
    const payment = await payEmi(
      original.loan_id,
      emiNumber,
      emiAmountFor(details, emiNumber)
    );
    assert.equal(payment.status, 201, JSON.stringify(payment.body));
    details = await getLoan(original.loan_id);
  }

  assert.ok(details.repayment_percentage < 33);
  assert.ok(details.principal_repaid > 0);
  assert.equal(details.status, "Active");

  const belowThreshold = await post(`/loans/${original.loan_id}/top-up`, {
    principal: 50000,
    tenure: 18,
  });
  assert.equal(belowThreshold.status, 400);
  assert.match(
    belowThreshold.body.message,
    /Top-up is not allowed until at least 33%/
  );
  assert.equal(
    belowThreshold.body.data.repayment_percentage,
    details.repayment_percentage
  );

  // Continue until the backend independently marks the loan eligible.
  let paidEmis = 2;
  while (!details.top_up_eligible) {
    assert.ok(paidEmis < 12, "Loan should become eligible within the tenure");

    const payment = await payEmi(
      original.loan_id,
      paidEmis + 1,
      emiAmountFor(details, paidEmis + 1)
    );
    assert.equal(payment.status, 201, JSON.stringify(payment.body));

    paidEmis += 1;
    details = await getLoan(original.loan_id);
  }

  assert.ok(details.top_up_eligible);
  assert.ok(details.repayment_percentage >= 33);

  const originalBefore = structuredClone(details);

  const topUpPrincipal = 50000;
  const topUpTenure = 18;
  const response = await post(`/loans/${original.loan_id}/top-up`, {
    principal: topUpPrincipal,
    tenure: topUpTenure,
  });

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, "Top-up loan created successfully");
  assert.equal(response.body.data.original_loan_id, original.loan_id);
  assert.notEqual(response.body.data.new_loan_id, original.loan_id);
  assert.equal(response.body.data.principal, topUpPrincipal);
  assert.equal(response.body.data.tenure, topUpTenure);
  assert.equal(response.body.data.annual_interest_rate, 8);
  assert.equal(
    response.body.data.principal_repaid,
    originalBefore.principal_repaid
  );
  assert.equal(
    response.body.data.repayment_percentage,
    originalBefore.repayment_percentage
  );

  const newLoanId = response.body.data.new_loan_id;
  const newLoan = await getLoan(newLoanId);

  assert.equal(newLoan.member_id, member.id);
  assert.equal(newLoan.principal, topUpPrincipal);
  assert.equal(newLoan.tenure, topUpTenure);
  assert.equal(newLoan.annual_interest_rate, 8);
  assert.equal(newLoan.emi, calculateEMI(topUpPrincipal, topUpTenure));
  assert.equal(newLoan.status, "Active");
  assert.equal(newLoan.outstanding, topUpPrincipal);
  assert.equal(newLoan.principal_repaid, 0);
  assert.equal(newLoan.repayment_percentage, 0);
  assert.equal(newLoan.top_up_eligible, false);
  assert.equal(newLoan.foreclosure, null);

  assert.equal(newLoan.schedule.length, topUpTenure);
  assert.equal(newLoan.schedule[0].emi_number, 1);
  assert.equal(newLoan.schedule[topUpTenure - 1].outstanding_balance, 0);
  assert.equal(
    newLoan.schedule.reduce((sum, item) => sum + item.principal_component, 0),
    topUpPrincipal
  );
  assert.ok(
    newLoan.schedule.every((item) => item.payment_status === "Pending"),
    "the new loan should start with a pending schedule"
  );

  // The original loan must be unchanged by the top-up.
  const originalAfter = await getLoan(original.loan_id);
  assert.equal(originalAfter.principal, originalBefore.principal);
  assert.equal(originalAfter.tenure, originalBefore.tenure);
  assert.equal(originalAfter.emi, originalBefore.emi);
  assert.equal(originalAfter.status, originalBefore.status);
  assert.equal(originalAfter.outstanding, originalBefore.outstanding);
  assert.equal(
    originalAfter.principal_repaid,
    originalBefore.principal_repaid
  );
  assert.equal(
    originalAfter.repayment_percentage,
    originalBefore.repayment_percentage
  );
  assert.equal(originalAfter.top_up_eligible, true);
  assert.deepEqual(originalAfter.schedule, originalBefore.schedule);
  assert.deepEqual(originalAfter.payments, originalBefore.payments);
  assert.equal(originalAfter.foreclosure, null);

  // The new loan appears in the loans list used by the Dashboard.
  const loans = await get("/loans");
  assert.equal(loans.status, 200);
  const newLoanInList = loans.body.data.find((loan) => loan.id === newLoanId);
  assert.ok(newLoanInList, "the new top-up loan should appear in the loans list");
  assert.equal(newLoanInList.status, "Active");
  assert.equal(newLoanInList.principal, topUpPrincipal);
  assert.equal(newLoanInList.member_id, member.id);

  // The member report includes both loans with the correct totals.
  const report = await get("/reports/outstanding");
  assert.equal(report.status, 200);
  const memberReport = report.body.data.find(
    (row) => row.member_id === member.id
  );
  assert.ok(memberReport, "the member should appear in the report");
  assert.equal(memberReport.total_loans, 2);
  assert.equal(
    memberReport.total_principal,
    originalBefore.principal + topUpPrincipal
  );
  assert.equal(
    memberReport.total_outstanding,
    originalBefore.outstanding + topUpPrincipal
  );
});