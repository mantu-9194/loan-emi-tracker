
const Database = require("better-sqlite3");
const path = require("path");

if (process.env.NODE_ENV === "test" && !process.env.DB_PATH) {
  throw new Error("DB_PATH must be set when NODE_ENV is test");
}

// Create or connect to the SQLite database.
const dbPath =
  process.env.DB_PATH || path.join(__dirname, "loan_tracker.db");

const db = new Database(dbPath);

// Enable foreign key relationships.
db.pragma("foreign_keys = ON");

// Create application tables.
db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    employee_id TEXT NOT NULL UNIQUE,
    monthly_salary INTEGER NOT NULL CHECK(monthly_salary > 0),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER NOT NULL,
    principal INTEGER NOT NULL CHECK(principal > 0),
    tenure INTEGER NOT NULL CHECK(tenure > 0),
    annual_interest_rate REAL NOT NULL DEFAULT 8,
    emi INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (member_id) REFERENCES members(id)
  );

  CREATE TABLE IF NOT EXISTS emi_schedule (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loan_id INTEGER NOT NULL,
    emi_number INTEGER NOT NULL,
    due_date TEXT NOT NULL,
    emi_amount INTEGER NOT NULL,
    principal_component INTEGER NOT NULL,
    interest_component INTEGER NOT NULL,
    outstanding_balance INTEGER NOT NULL,
    FOREIGN KEY (loan_id) REFERENCES loans(id),
    UNIQUE (loan_id, emi_number)
  );

  CREATE TABLE IF NOT EXISTS emi_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loan_id INTEGER NOT NULL,
    emi_number INTEGER NOT NULL,
    amount_paid INTEGER NOT NULL CHECK(amount_paid > 0),
    payment_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (loan_id, emi_number)
      REFERENCES emi_schedule(loan_id, emi_number),
    UNIQUE (loan_id, emi_number)
  );

  CREATE TABLE IF NOT EXISTS loan_foreclosures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loan_id INTEGER NOT NULL UNIQUE,
    outstanding_principal INTEGER NOT NULL,
    current_month_interest INTEGER NOT NULL,
    settlement_amount INTEGER NOT NULL,
    settlement_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (loan_id) REFERENCES loans(id)
  );
`);

module.exports = db;
