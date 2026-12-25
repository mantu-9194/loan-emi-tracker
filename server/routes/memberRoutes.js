
const express = require("express");
const router = express.Router();
const db = require("../database/db");

const parsePositiveId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const parsePositiveInteger = (value) => {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }

  return null;
};

// Get all members
router.get("/", (req, res) => {
  try {
    const members = db.prepare(`
      SELECT * FROM members ORDER BY id DESC
    `).all();

    res.json({
      success: true,
      data: members,
    });
  } catch (error) {
    console.error("Get members error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch members",
    });
  }
});

// Add a new member
router.post("/", (req, res) => {
  try {
    const { name, employee_id, monthly_salary } = req.body;

    if (
      typeof name !== "string" ||
      typeof employee_id !== "string" ||
      !name.trim() ||
      !employee_id.trim() ||
      monthly_salary === undefined ||
      monthly_salary === null ||
      (typeof monthly_salary === "string" && monthly_salary.trim() === "")
    ) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    const salary = parsePositiveInteger(monthly_salary);

    if (salary === null) {
      return res.status(400).json({
        success: false,
        message: "Monthly salary must be a positive whole number",
      });
    }

    const existingMember = db.prepare(
      "SELECT id FROM members WHERE employee_id = ?"
    ).get(employee_id.trim());

    if (existingMember) {
      return res.status(409).json({
        success: false,
        message: "Employee ID already exists",
      });
    }

    const result = db.prepare(`
      INSERT INTO members (name, employee_id, monthly_salary)
      VALUES (?, ?, ?)
    `).run(name.trim(), employee_id.trim(), salary);

    const newMember = db.prepare(
      "SELECT * FROM members WHERE id = ?"
    ).get(result.lastInsertRowid);

    res.status(201).json({
      success: true,
      message: "Member added successfully",
      data: newMember,
    });
  } catch (error) {
    console.error("Add member error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to add member",
    });
  }
});

// Update member
router.put("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const { name, employee_id, monthly_salary } = req.body;

    const memberId = parsePositiveId(id);

    if (!memberId) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID",
      });
    }

    if (
      typeof name !== "string" ||
      typeof employee_id !== "string" ||
      !name.trim() ||
      !employee_id.trim() ||
      monthly_salary === undefined ||
      monthly_salary === null ||
      (typeof monthly_salary === "string" && monthly_salary.trim() === "")
    ) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    const salary = parsePositiveInteger(monthly_salary);

    if (salary === null) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid monthly salary",
      });
    }

    const member = db.prepare(
      "SELECT id FROM members WHERE id = ?"
    ).get(memberId);

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Member not found",
      });
    }

    db.prepare(`
      UPDATE members
      SET name = ?, employee_id = ?, monthly_salary = ?
      WHERE id = ?
    `).run(name.trim(), employee_id.trim(), salary, memberId);

    const updatedMember = db.prepare(
      "SELECT * FROM members WHERE id = ?"
    ).get(memberId);

    res.json({
      success: true,
      message: "Member updated successfully",
      data: updatedMember,
    });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({
        success: false,
        message: "Employee ID already exists",
      });
    }

    console.error("Update member error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to update member",
    });
  }
});

// Delete member
router.delete("/:id", (req, res) => {
  try {
    const { id } = req.params;
    const memberId = parsePositiveId(id);

    if (!memberId) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID",
      });
    }

    const member = db.prepare(
      "SELECT id FROM members WHERE id = ?"
    ).get(memberId);

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "Member not found",
      });
    }

    db.prepare(
      "DELETE FROM members WHERE id = ?"
    ).run(memberId);

    res.json({
      success: true,
      message: "Member deleted successfully",
    });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_FOREIGNKEY") {
      return res.status(409).json({
        success: false,
        message: "Cannot delete a member who has existing loans",
      });
    }

    console.error("Delete member error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to delete member",
    });
  }
});

module.exports = router;

