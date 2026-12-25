
const express = require("express");
const router = express.Router();
const db = require("../database/db");

// POST: Record an EMI payment
router.post("/", (req, res) => {
  try {
    const { loan_id, emi_number, amount_paid, payment_date } = req.body;

    if (
      !Number.isInteger(Number(loan_id)) ||
      Number(loan_id) <= 0 ||
      !Number.isInteger(Number(emi_number)) ||
      Number(emi_number) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid loan ID or EMI number",
      });
    }

    if (!Number.isInteger(amount_paid) || amount_paid <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment amount must be a positive whole number",
      });
    }

    const date = payment_date || new Date().toISOString().split("T")[0];

    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
      new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment date must be a valid YYYY-MM-DD date",
      });
    }

    const recordPayment = db.transaction(() => {
      const loan = db.prepare(`
        SELECT id, status
        FROM loans
        WHERE id = ?
      `).get(Number(loan_id));

      if (!loan) {
        throw new Error("Loan not found");
      }

      if (loan.status === "Closed") {
        throw new Error("This loan is already closed");
      }

      const schedule = db.prepare(`
        SELECT *
        FROM emi_schedule
        WHERE loan_id = ? AND emi_number = ?
      `).get(Number(loan_id), Number(emi_number));

      if (!schedule) {
        throw new Error("EMI schedule entry not found");
      }

      const existingPayment = db.prepare(`
        SELECT id
        FROM emi_payments
        WHERE loan_id = ? AND emi_number = ?
      `).get(Number(loan_id), Number(emi_number));

      if (existingPayment) {
        throw new Error("Payment for this EMI has already been recorded");
      }

      if (amount_paid !== schedule.emi_amount) {
        throw new Error(`Please enter the exact EMI amount: ${schedule.emi_amount}`);
      }

      const previousUnpaid = db.prepare(`
        SELECT COUNT(*) AS count
        FROM emi_schedule s
        WHERE s.loan_id = ?
          AND s.emi_number < ?
          AND NOT EXISTS (
            SELECT 1
            FROM emi_payments p
            WHERE p.loan_id = s.loan_id
              AND p.emi_number = s.emi_number
          )
      `).get(Number(loan_id), Number(emi_number));

      if (previousUnpaid.count > 0) {
        throw new Error("Please record earlier EMI payments first");
      }

      db.prepare(`
        INSERT INTO emi_payments (
          loan_id,
          emi_number,
          amount_paid,
          payment_date
        )
        VALUES (?, ?, ?, ?)
      `).run(Number(loan_id), Number(emi_number), amount_paid, date);

      const remaining = db.prepare(`
        SELECT COUNT(*) AS count
        FROM emi_schedule s
        WHERE s.loan_id = ?
          AND NOT EXISTS (
            SELECT 1
            FROM emi_payments p
            WHERE p.loan_id = s.loan_id
              AND p.emi_number = s.emi_number
          )
      `).get(Number(loan_id));

      const outstanding = remaining.count === 0
        ? 0
        : db.prepare(`
            SELECT outstanding_balance
            FROM emi_schedule
            WHERE loan_id = ? AND emi_number = ?
          `).get(Number(loan_id), Number(emi_number)).outstanding_balance;

      if (outstanding === 0) {
        db.prepare(`
          UPDATE loans
          SET status = 'Closed'
          WHERE id = ?
        `).run(Number(loan_id));
      }

      return { outstanding, remainingEmis: remaining.count };
    });

    const result = recordPayment();

    res.status(201).json({
      success: true,
      message: "EMI payment recorded successfully",
      data: result,
    });
  } catch (error) {
    const statusByMessage = {
      "Loan not found": 404,
      "This loan is already closed": 400,
      "EMI schedule entry not found": 400,
      "Payment for this EMI has already been recorded": 409,
      "Please record earlier EMI payments first": 400,
    };

    const statusCode =
      statusByMessage[error.message] ||
      (error.message.startsWith("Please enter the exact EMI amount:")
        ? 400
        : 500);

    res.status(statusCode).json({
      success: false,
      message: error.message || "Unable to record EMI payment",
    });
  }
});

// GET: Fetch payments for a loan
router.get("/:loanId", (req, res) => {
  try {
    const loanId = Number(req.params.loanId);

    if (!Number.isInteger(loanId) || loanId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid loan ID",
      });
    }

    const payments = db.prepare(`
      SELECT
        p.id,
        p.loan_id,
        p.emi_number,
        p.amount_paid,
        p.payment_date
      FROM emi_payments p
      WHERE p.loan_id = ?
      ORDER BY p.emi_number ASC
    `).all(loanId);

    res.status(200).json({
      success: true,
      data: payments,
    });
  } catch (error) {
    console.error("Fetch payments error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch payments",
    });
  }
});

module.exports = router;
