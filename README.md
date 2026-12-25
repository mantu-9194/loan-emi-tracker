# Loan EMI Tracker

A full-stack Loan EMI Tracker application built using React.js, Node.js, Express.js, and SQLite. It helps staff manage members, create loans, calculate EMIs, record repayments, monitor outstanding balances, and generate reports.

## 1. Features

### Staff Login
- Mock staff login.
- Protected application routes.
- Session-based login handling.

### Member Management
- Add new members.
- Edit member information.
- Delete members when they have no associated loans.
- Store member name, employee ID, and monthly salary.
- Validate member information.

### Loan Management
- Create loans for registered members.
- Fixed annual interest rate of 8%.
- Reducing-balance EMI calculation.
- Automatic EMI schedule generation.
- View loan details and repayment schedules.
- Track outstanding principal and loan status.

### EMI Repayment
- Record EMI payments.
- Prevent duplicate EMI payments.
- Prevent payment of later EMIs before earlier pending EMIs.
- Automatically close a loan when all scheduled EMIs are paid.

### Reports
- Member-wise outstanding loan report.
- View total principal and outstanding amounts.
- Export outstanding reports as CSV.

### Bonus Features

**Loan Foreclosure**
- Calculate settlement using outstanding principal plus current month's interest.
- Waive future interest.
- Close the loan after successful foreclosure.

**Loan Top-up**
- Top-up eligibility requires repayment of at least 33% of the original loan principal.
- Eligible top-ups are created as separate loans for the same member.
- Each top-up has its own EMI schedule.

**Search and Filters**
- Search loans using member name, employee ID, or loan ID.
- Filter loans by status and principal amount.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js |
| Build Tool | Vite |
| UI Library | Ant Design |
| Backend | Node.js |
| API Framework | Express.js |
| Database | SQLite |
| Database Library | better-sqlite3 |
| HTTP Client | Axios |
| Routing | React Router |
| Testing | Node.js test runner |

## 3. Project Structure

```text
loan-emi-tracker/
│
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── Members.jsx
│   │   │   ├── Loans.jsx
│   │   │   └── Reports.jsx
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
│
├── server/
│   ├── database/
│   │   └── db.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── memberRoutes.js
│   │   ├── loanRoutes.js
│   │   ├── paymentRoutes.js
│   │   └── reportRoutes.js
│   ├── utils/
│   │   ├── emiCalculator.js
│   │   └── emiCalculator.test.js
│   ├── server.js
│   ├── app.js
│   └── package.json
│
└── README.md
```

## 4. Prerequisites

Install the following before running the application:

- Node.js
- npm
- Git (optional)

## 5. Installation and Setup

Clone the repository:

```bash
git clone https://github.com/mantu-9194/loan-emi-tracker.git
cd loan-emi-tracker
```

### Backend Setup

Open a terminal:

```bash
cd server
npm install
```

Create a `.env` file inside the server folder:

```env
PORT=5000
```

Start the backend:

```bash
npm run dev
```

The backend runs at:

`http://localhost:5000`

Health check:

`http://localhost:5000/api/health`

SQLite tables are initialized by the application when the database connection is created.

### Frontend Setup

Open another terminal:

```bash
cd client
npm install
npm run dev
```

The frontend runs at:

`http://localhost:5173`

Open the application in your browser:

`http://localhost:5173`

## 6. Demo Login Credentials

Use the following mock credentials:

| Field | Value |
|---|---|
| Username | admin |
| Password | admin123 |

**Note:** These are demonstration credentials for the assignment. This mock login is not intended for production use.

## 7. EMI Calculation

The application uses a reducing-balance EMI calculation with a fixed annual interest rate of 8%.

### Formula

EMI is calculated using:

\[
EMI = \frac{P \times r \times (1+r)^n}{(1+r)^n-1}
\]

Where:

- P = Principal loan amount
- r = Monthly interest rate
- n = Loan tenure in months

Monthly interest rate:

\[
r = \frac{8}{12 \times 100}
\]

For every EMI:

- Interest component = Outstanding principal × Monthly interest rate.
- Principal component = EMI − Interest component.
- New outstanding balance = Previous outstanding balance − Principal component.

The final installment is adjusted to clear the remaining principal, accounting for rounding.

## 8. Foreclosure Calculation

The foreclosure settlement amount is calculated as:

**Settlement Amount = Outstanding Principal + Current Month's Interest**

Future interest is waived.

The loan is marked as Closed after successful foreclosure.

## 9. Top-up Loan Eligibility

A member becomes eligible for a top-up loan only after repaying at least 33% of the original loan principal.

Repayment percentage:

\[
\text{Repayment Percentage} =
\frac{\text{Principal Repaid}}{\text{Original Principal}} \times 100
\]

The top-up is created as a separate loan with its own repayment schedule.

## 10. API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Staff login |
| GET | `/api/members` | Get members |
| POST | `/api/members` | Create member |
| PUT | `/api/members/:id` | Update member |
| DELETE | `/api/members/:id` | Delete member |
| GET | `/api/loans` | Get loans |
| POST | `/api/loans` | Create loan |
| GET | `/api/loans/:id` | Get loan details |
| POST | `/api/loans/:id/foreclose` | Foreclose loan |
| POST | `/api/loans/:id/top-up` | Create top-up loan |
| POST | `/api/payments` | Record EMI payment |
| GET | `/api/payments/:loanId` | Get payment history |
| GET | `/api/reports/outstanding` | Member-wise outstanding report |

## 11. Running Tests

From the backend folder:

```bash
cd server
npm.cmd test
```

The tests cover EMI calculation and validation scenarios.

## 12. Database

SQLite is used for local data persistence.

The application creates its database tables automatically when the backend initializes the database connection.

The local database file is excluded from Git. A fresh database is created when running the application in a new environment.

## 13. Assumptions and Limitations

- The annual interest rate is fixed at 8%.
- Loan tenure must be a positive whole number within the application's supported range.
- Loan amounts and EMI calculations are handled using whole-number rounding.
- Staff authentication uses mock credentials for demonstration.
- This is an assignment project and does not implement production-grade authentication or role-based access control.
- The application uses a local SQLite database.

## 14. AI Usage Disclosure

AI tools were used as development assistance for understanding requirements, exploring implementation approaches, debugging issues, and reviewing parts of the application.

The implementation was tested locally, including EMI calculation, loan creation, repayment, foreclosure, top-up eligibility, and report functionality.

## 15. Future Improvements

- Production-grade authentication and authorization.
- Password hashing and secure session management.
- Automated frontend testing.
- More detailed payment history and downloadable statements.
- Deployment to a cloud hosting environment.
- Additional reporting and analytics.

## 16. Repository

GitHub: https://github.com/mantu-9194/loan-emi-tracker

---

**Developed as a Loan EMI Tracker coding assignment.**