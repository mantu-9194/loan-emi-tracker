const test = require("node:test");
const assert = require("node:assert/strict");

const {
  calculateEMI,
  calculateEmiSchedule,
} = require("./emiCalculator");

const START_DATE = "2026-01-31";

const cases = [
  { principal: 100000, tenure: 12 },
  { principal: 100000, tenure: 1 },
  { principal: 1000, tenure: 12 },
  { principal: 50000, tenure: 24 },
  { principal: 250000, tenure: 360 },
  { principal: 12345, tenure: 60 },
];

test("calculates the standard EMI formula", () => {
  assert.equal(calculateEMI(100000, 12), 8699);
  assert.equal(calculateEMI(100000, 1), 100667);
});

test("calculates ₹1,00,000 principal for 12 months", () => {
  const result = calculateEmiSchedule(100000, 12, START_DATE);

  assert.equal(result.emi, 8699);
  assert.equal(result.schedule.length, 12);
  assert.equal(result.schedule[0].emi_number, 1);
  assert.equal(result.schedule[0].due_date, "2026-02-28");
  assert.equal(result.schedule[0].emi_amount, 8699);
  assert.equal(result.schedule[0].interest_component, 667);
  assert.equal(result.schedule[0].principal_component, 8032);
  assert.equal(result.schedule[0].outstanding_balance, 91968);
  assert.equal(result.schedule[11].outstanding_balance, 0);
});

test("calculates ₹1,00,000 principal for 1 month", () => {
  const result = calculateEmiSchedule(100000, 1, START_DATE);

  assert.equal(result.emi, 100667);
  assert.equal(result.schedule.length, 1);
  assert.equal(result.schedule[0].due_date, "2026-02-28");
  assert.equal(result.schedule[0].emi_amount, 100667);
  assert.equal(result.schedule[0].interest_component, 667);
  assert.equal(result.schedule[0].principal_component, 100000);
  assert.equal(result.schedule[0].outstanding_balance, 0);
});

test("handles a small principal amount", () => {
  const result = calculateEmiSchedule(1000, 12, START_DATE);

  assert.equal(result.emi, 87);
  assert.equal(result.schedule.length, 12);
  assert.equal(result.schedule[0].interest_component, 7);
  assert.equal(result.schedule[0].principal_component, 80);
  assert.ok(
    result.schedule.every((item) => item.principal_component > 0),
    "every instalment should repay some principal"
  );
  assert.ok(
    result.schedule.every((item) => item.emi_amount > 0),
    "every instalment should have a positive EMI"
  );
  assert.equal(result.schedule[11].outstanding_balance, 0);
  assert.equal(
    result.schedule.reduce((sum, item) => sum + item.principal_component, 0),
    1000
  );
});

test("handles a long tenure (360 months)", () => {
  const result = calculateEmiSchedule(100000, 360, START_DATE);

  assert.equal(result.schedule.length, 360);
  assert.equal(result.emi, 734);
  assert.equal(result.schedule[0].interest_component, 667);
  assert.equal(result.schedule[0].principal_component, 67);
  assert.equal(result.schedule[359].outstanding_balance, 0);
  assert.equal(
    result.schedule.reduce((sum, item) => sum + item.principal_component, 0),
    100000
  );
  assert.ok(
    result.schedule.every((item) => item.emi_amount > 0),
    "every instalment should have a positive EMI"
  );
});

test("rejects zero principal", () => {
  assert.throws(
    () => calculateEmiSchedule(0, 12, START_DATE),
    /Principal must be a positive whole number/
  );
});

test("rejects negative principal", () => {
  assert.throws(
    () => calculateEmiSchedule(-1000, 12, START_DATE),
    /Principal must be a positive whole number/
  );
});

test("rejects zero tenure", () => {
  assert.throws(
    () => calculateEmiSchedule(100000, 0, START_DATE),
    /Tenure must be a positive whole number/
  );
});

test("rejects negative tenure", () => {
  assert.throws(
    () => calculateEmiSchedule(100000, -12, START_DATE),
    /Tenure must be a positive whole number/
  );
});

test("rejects decimal principal", () => {
  assert.throws(
    () => calculateEmiSchedule(100000.5, 12, START_DATE),
    /Principal must be a positive whole number/
  );
});

test("rejects decimal tenure", () => {
  assert.throws(
    () => calculateEmiSchedule(100000, 12.5, START_DATE),
    /Tenure must be a positive whole number/
  );
});

test("calculates the first month's interest correctly", () => {
  const result = calculateEmiSchedule(100000, 12, START_DATE);

  assert.equal(result.schedule[0].interest_component, 667);
  assert.equal(
    result.schedule[0].interest_component,
    Math.round(100000 * (8 / 12 / 100))
  );

  const second = calculateEmiSchedule(50000, 24, START_DATE);
  assert.equal(second.schedule[0].interest_component, 333);
});

test("reduces the outstanding principal after every instalment", () => {
  const result = calculateEmiSchedule(100000, 12, START_DATE);

  let previous = 100000;

  for (const item of result.schedule) {
    assert.equal(
      item.outstanding_balance,
      previous - item.principal_component
    );
    assert.ok(
      item.outstanding_balance < previous,
      `outstanding balance should decrease in instalment ${item.emi_number}`
    );
    previous = item.outstanding_balance;
  }

  assert.equal(previous, 0);
});

test("clears the outstanding balance exactly at the final instalment", () => {
  for (const { principal, tenure } of cases) {
    const result = calculateEmiSchedule(principal, tenure, START_DATE);

    assert.equal(result.schedule.length, tenure);
    assert.equal(
      result.schedule[tenure - 1].outstanding_balance,
      0,
      `final balance should be zero for ${principal}/${tenure}`
    );
  }
});

test("allocates the full original principal across the schedule", () => {
  for (const { principal, tenure } of cases) {
    const result = calculateEmiSchedule(principal, tenure, START_DATE);
    const totalPrincipal = result.schedule.reduce(
      (sum, item) => sum + item.principal_component,
      0
    );

    assert.equal(
      totalPrincipal,
      principal,
      `principal total should match for ${principal}/${tenure}`
    );
  }
});

test("generates correct due dates, including month-end dates", () => {
  const result = calculateEmiSchedule(100000, 12, "2026-01-31");

  assert.deepEqual(
    result.schedule.map((item) => item.due_date),
    [
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
      "2026-06-30",
      "2026-07-31",
      "2026-08-31",
      "2026-09-30",
      "2026-10-31",
      "2026-11-30",
      "2026-12-31",
      "2027-01-31",
    ]
  );

  const leapYear = calculateEmiSchedule(100000, 3, "2024-02-29");

  assert.deepEqual(
    leapYear.schedule.map((item) => item.due_date),
    ["2024-03-29", "2024-04-29", "2024-05-29"]
  );
});

test("never produces a negative outstanding balance", () => {
  for (const { principal, tenure } of cases) {
    const result = calculateEmiSchedule(principal, tenure, START_DATE);
    let previous = principal;

    for (const item of result.schedule) {
      assert.ok(
        item.outstanding_balance >= 0,
        `negative balance for ${principal}/${tenure}/${item.emi_number}`
      );
      assert.ok(
        item.principal_component <= previous,
        `overpayment for ${principal}/${tenure}/${item.emi_number}`
      );
      previous = item.outstanding_balance;
    }

    assert.equal(previous, 0);
  }
});