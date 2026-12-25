
const express = require("express");
const router = express.Router();
const db = require("../database/db");

// GET: Member-wise outstanding loan report
router.get("/outstanding", (req, res) => {
  try {
    const reports = db.prepare(`
      SELECT
        m.id AS member_id,
        m.name AS member_name,
        m.employee_id,
        m.monthly_salary,
        COUNT(l.id) AS total_loans,
        COALESCE(SUM(l.principal), 0) AS total_principal,

        COALESCE(
          SUM(
            CASE
              WHEN l.id IS NULL THEN 0

              -- Foreclosed loans have zero outstanding.
              WHEN EXISTS (
                SELECT 1
                FROM loan_foreclosures f
                WHERE f.loan_id = l.id
              ) THEN 0

              -- Calculate remaining principal for other loans.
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
          ),
          0
        ) AS total_outstanding

      FROM members m
      LEFT JOIN loans l ON l.member_id = m.id
      GROUP BY m.id
      ORDER BY m.name ASC
    `).all();

    res.status(200).json({
      success: true,
      data: reports,
    });
  } catch (error) {
    console.error("Outstanding report error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch outstanding report",
    });
  }
});

module.exports = router;
