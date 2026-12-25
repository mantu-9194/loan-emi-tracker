
const express = require("express");
const router = express.Router();

const db = require("../database/db");
const { calculateEmiSchedule } = require("../utils/emiCalculator");

const MINIMUM_TOP_UP_REPAYMENT_PERCENTAGE = 33;

// Reusable SQL expression for calculating outstanding balance.
// A foreclosed loan always has zero outstanding.
const outstandingBalanceQuery = `
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM loan_foreclosures f
      WHERE f.loan_id = l.id
    ) THEN 0
    ELSE COALESCE(
      (
        SELECT es.outstanding_balance
        FROM emi_schedule es
        WHERE es.loan_id = l.id
          AND EXISTS (
            SELECT 1
            FROM emi_payments p
            WHERE p.loan_id = es.loan_id
              AND p.emi_number = es.emi_number
          )
        ORDER BY es.emi_number DESC
        LIMIT 1
      ),
      l.principal
    )
  END
`;

// Calculate top-up eligibility based on principal repaid.
const getTopUpEligibility = (loan) => {
  const originalPrincipal = Number(loan.principal);
  const outstandingPrincipal = Number(loan.outstanding);

  const principalRepaid = Math.max(
    0,
    originalPrincipal - outstandingPrincipal
  );

  const repaymentPercentage =
    originalPrincipal > 0
      ? Number(
          ((principalRepaid / originalPrincipal) * 100).toFixed(2)
        )
      : 0;

  const topUpEligible =
    loan.status === "Active" &&
    repaymentPercentage >= MINIMUM_TOP_UP_REPAYMENT_PERCENTAGE;

  return {
    principal_repaid: principalRepaid,
    repayment_percentage: repaymentPercentage,
    minimum_repayment_percentage:
      MINIMUM_TOP_UP_REPAYMENT_PERCENTAGE,
    top_up_eligible: topUpEligible,
  };
};

// GET: Fetch all loans with actual outstanding balance
// and top-up eligibility.
router.get("/", (req, res) => {
  try {
    const loans = db.prepare(`
      SELECT
        l.id,
        l.member_id,
        m.name AS member_name,
        m.employee_id,
        l.principal,
        l.tenure,
        l.annual_interest_rate,
        l.emi,
        l.status,
        l.created_at,
        ${outstandingBalanceQuery} AS outstanding
      FROM loans l
      JOIN members m ON m.id = l.member_id
      ORDER BY l.id DESC
    `).all();

    const loansWithEligibility = loans.map((loan) => ({
      ...loan,
      ...getTopUpEligibility(loan),
    }));

    res.status(200).json({
      success: true,
      data: loansWithEligibility,
    });
  } catch (error) {
    console.error("Fetch loans error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch loans",
    });
  }
});

// POST: Create a new loan
router.post("/", (req, res) => {
  try {
    const { member_id, principal, tenure } = req.body;

    if (!Number.isInteger(Number(member_id)) || Number(member_id) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid member",
      });
    }

    if (!Number.isInteger(principal) || principal <= 0) {
      return res.status(400).json({
        success: false,
        message: "Principal must be a positive whole number",
      });
    }

    if (!Number.isInteger(tenure) || tenure < 1 || tenure > 360) {
      return res.status(400).json({
        success: false,
        message: "Tenure must be between 1 and 360 months",
      });
    }

    const member = db.prepare(
      "SELECT id FROM members WHERE id = ?"
    ).get(Number(member_id));

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Selected member was not found",
      });
    }

    const calculation = calculateEmiSchedule(principal, tenure);

    const createLoan = db.transaction(() => {
      const loanResult = db.prepare(`
        INSERT INTO loans (
          member_id,
          principal,
          tenure,
          annual_interest_rate,
          emi,
          status
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        Number(member_id),
        principal,
        tenure,
        calculation.annual_interest_rate,
        calculation.emi,
        "Active"
      );

      const loanId = Number(loanResult.lastInsertRowid);

      const insertSchedule = db.prepare(`
        INSERT INTO emi_schedule (
          loan_id,
          emi_number,
          due_date,
          emi_amount,
          principal_component,
          interest_component,
          outstanding_balance
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of calculation.schedule) {
        insertSchedule.run(
          loanId,
          item.emi_number,
          item.due_date,
          item.emi_amount,
          item.principal_component,
          item.interest_component,
          item.outstanding_balance
        );
      }

      return loanId;
    });

    const loanId = createLoan();

    res.status(201).json({
      success: true,
      message: "Loan created successfully",
      data: {
        loan_id: loanId,
        member_id: Number(member_id),
        principal,
        tenure,
        annual_interest_rate: calculation.annual_interest_rate,
        emi: calculation.emi,
        schedule: calculation.schedule,
      },
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Create loan error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create loan",
    });
  }
});

// GET: Fetch one loan with actual outstanding,
// EMI schedule, payments, foreclosure and top-up eligibility.
router.get("/:id", (req, res) => {
  try {
    const loanId = Number(req.params.id);

    if (!Number.isInteger(loanId) || loanId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid loan ID",
      });
    }

    const loan = db.prepare(`
      SELECT
        l.id,
        l.member_id,
        m.name AS member_name,
        m.employee_id,
        l.principal,
        l.tenure,
        l.annual_interest_rate,
        l.emi,
        l.status,
        l.created_at,
        ${outstandingBalanceQuery} AS outstanding
      FROM loans l
      JOIN members m ON m.id = l.member_id
      WHERE l.id = ?
    `).get(loanId);

    if (!loan) {
      return res.status(404).json({
        success: false,
        message: "Loan not found",
      });
    }

    const schedule = db.prepare(`
      SELECT
        emi_number,
        due_date,
        emi_amount,
        principal_component,
        interest_component,
        outstanding_balance
      FROM emi_schedule
      WHERE loan_id = ?
      ORDER BY emi_number ASC
    `).all(loanId);

    const payments = db.prepare(`
      SELECT
        emi_number,
        amount_paid,
        payment_date
      FROM emi_payments
      WHERE loan_id = ?
      ORDER BY emi_number ASC
    `).all(loanId);

    const paidEmiNumbers = new Set(
      payments.map((payment) => payment.emi_number)
    );

    const updatedSchedule = schedule.map((item) => ({
      ...item,
      payment_status: paidEmiNumbers.has(item.emi_number)
        ? "Paid"
        : "Pending",
    }));

    // Include foreclosure settlement details when available.
    const foreclosure = db.prepare(`
      SELECT
        outstanding_principal,
        current_month_interest,
        settlement_amount,
        settlement_date
      FROM loan_foreclosures
      WHERE loan_id = ?
    `).get(loanId);

    res.status(200).json({
      success: true,
      data: {
        ...loan,
        ...getTopUpEligibility(loan),
        schedule: updatedSchedule,
        payments,
        foreclosure: foreclosure || null,
      },
    });
  } catch (error) {
    console.error("Fetch loan details error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch loan details",
    });
  }
});

// POST: Foreclose an active loan
router.post("/:id/foreclose", (req, res) => {
  try {
    const loanId = Number(req.params.id);

    if (!Number.isInteger(loanId) || loanId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid loan ID",
      });
    }

    const forecloseLoan = db.transaction(() => {
      const loan = db.prepare(`
        SELECT
          l.id,
          l.principal,
          l.annual_interest_rate,
          l.status,
          ${outstandingBalanceQuery} AS outstanding
        FROM loans l
        WHERE l.id = ?
      `).get(loanId);

      if (!loan) {
        const error = new Error("Loan not found");
        error.statusCode = 404;
        throw error;
      }

      if (loan.status !== "Active") {
        const error = new Error("Only active loans can be foreclosed");
        error.statusCode = 400;
        throw error;
      }

      const existingForeclosure = db.prepare(
        "SELECT id FROM loan_foreclosures WHERE loan_id = ?"
      ).get(loanId);

      if (existingForeclosure) {
        const error = new Error("Loan has already been foreclosed");
        error.statusCode = 409;
        throw error;
      }

      const outstandingPrincipal = Number(loan.outstanding);

      if (outstandingPrincipal <= 0) {
        const error = new Error(
          "Loan has no outstanding balance to foreclose"
        );
        error.statusCode = 400;
        throw error;
      }

      const monthlyRate =
        Number(loan.annual_interest_rate) / 12 / 100;
      const currentMonthInterest = Math.round(
        outstandingPrincipal * monthlyRate
      );
      const settlementAmount =
        outstandingPrincipal + currentMonthInterest;
      const settlementDate = new Date()
        .toISOString()
        .slice(0, 10);

      db.prepare(`
        INSERT INTO loan_foreclosures (
          loan_id,
          outstanding_principal,
          current_month_interest,
          settlement_amount,
          settlement_date
        )
        VALUES (?, ?, ?, ?, ?)
      `).run(
        loanId,
        outstandingPrincipal,
        currentMonthInterest,
        settlementAmount,
        settlementDate
      );

      db.prepare("UPDATE loans SET status = 'Closed' WHERE id = ?")
        .run(loanId);

      return {
        loan_id: loanId,
        outstanding_principal: outstandingPrincipal,
        current_month_interest: currentMonthInterest,
        settlement_amount: settlementAmount,
        settlement_date: settlementDate,
      };
    });

    const foreclosure = forecloseLoan();

    return res.status(200).json({
      success: true,
      message: "Loan foreclosed successfully",
      data: foreclosure,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Foreclose loan error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to foreclose loan",
    });
  }
});

// POST: Create a top-up loan for an eligible existing loan
router.post("/:id/top-up", (req, res) => {
  try {
    const originalLoanId = Number(req.params.id);
    const { principal, tenure } = req.body;

    // Validate original loan ID.
    if (
      !Number.isInteger(originalLoanId) ||
      originalLoanId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid original loan ID",
      });
    }

    // Validate new top-up principal.
    if (!Number.isInteger(principal) || principal <= 0) {
      return res.status(400).json({
        success: false,
        message: "Top-up principal must be a positive whole number",
      });
    }

    // Validate new loan tenure.
    if (
      !Number.isInteger(tenure) ||
      tenure < 1 ||
      tenure > 360
    ) {
      return res.status(400).json({
        success: false,
        message: "Top-up tenure must be between 1 and 360 months",
      });
    }

    // Fetch original loan and its actual outstanding balance.
    const originalLoan = db.prepare(`
      SELECT
        l.id,
        l.member_id,
        l.principal,
        l.status,
        ${outstandingBalanceQuery} AS outstanding
      FROM loans l
      WHERE l.id = ?
    `).get(originalLoanId);

    if (!originalLoan) {
      return res.status(404).json({
        success: false,
        message: "Original loan not found",
      });
    }

    // Only active loans can qualify.
    if (originalLoan.status !== "Active") {
      return res.status(400).json({
        success: false,
        message: "Top-up is available only for active loans",
      });
    }

    // Calculate principal repaid.
    const principalRepaid =
      originalLoan.principal - originalLoan.outstanding;

    const repaymentPercentage =
      (principalRepaid / originalLoan.principal) * 100;

    // Enforce the 33% eligibility requirement on the backend.
    if (
      repaymentPercentage <
      MINIMUM_TOP_UP_REPAYMENT_PERCENTAGE
    ) {
      return res.status(400).json({
        success: false,
        message: "Top-up is not allowed until at least 33% of the original principal is repaid",
        data: {
          principal_repaid: principalRepaid,
          repayment_percentage: Number(
            repaymentPercentage.toFixed(2)
          ),
          minimum_repayment_percentage:
            MINIMUM_TOP_UP_REPAYMENT_PERCENTAGE,
        },
      });
    }

    // Generate a fresh EMI schedule for the top-up loan.
    const calculation = calculateEmiSchedule(
      principal,
      tenure
    );

    // Create a separate loan for the same member.
    const createTopUpLoan = db.transaction(() => {
      const loanResult = db.prepare(`
        INSERT INTO loans (
          member_id,
          principal,
          tenure,
          annual_interest_rate,
          emi,
          status
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        originalLoan.member_id,
        principal,
        tenure,
        calculation.annual_interest_rate,
        calculation.emi,
        "Active"
      );

      const newLoanId = Number(loanResult.lastInsertRowid);

      const insertSchedule = db.prepare(`
        INSERT INTO emi_schedule (
          loan_id,
          emi_number,
          due_date,
          emi_amount,
          principal_component,
          interest_component,
          outstanding_balance
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of calculation.schedule) {
        insertSchedule.run(
          newLoanId,
          item.emi_number,
          item.due_date,
          item.emi_amount,
          item.principal_component,
          item.interest_component,
          item.outstanding_balance
        );
      }

      return newLoanId;
    });

    const newLoanId = createTopUpLoan();

    return res.status(201).json({
      success: true,
      message: "Top-up loan created successfully",
      data: {
        original_loan_id: originalLoanId,
        new_loan_id: newLoanId,
        member_id: originalLoan.member_id,
        principal,
        tenure,
        annual_interest_rate: calculation.annual_interest_rate,
        emi: calculation.emi,
        principal_repaid: principalRepaid,
        repayment_percentage: Number(
          repaymentPercentage.toFixed(2)
        ),
        top_up_eligible: true,
        schedule: calculation.schedule,
      },
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Create top-up loan error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create top-up loan",
    });
  }
});


module.exports = router;
