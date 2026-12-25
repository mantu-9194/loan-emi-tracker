
const ANNUAL_INTEREST_RATE = 8;

const calculateEMI = (principal, tenure) => {
  const monthlyRate = ANNUAL_INTEREST_RATE / 12 / 100;

  const factor = Math.pow(1 + monthlyRate, tenure);

  const emi =
    (principal * monthlyRate * factor) / (factor - 1);

  return Math.round(emi);
};

class InvalidScheduleError extends Error {
  constructor(message) {
    super(message);
    this.name = "InvalidScheduleError";
    this.statusCode = 400;
  }
}

const INVALID_SCHEDULE_MESSAGE =
  "The selected principal and tenure produce an invalid EMI schedule. Please increase the principal or reduce the tenure.";

// Adds months without allowing dates like January 31
// to overflow into the following month.
const addMonths = (date, months) => {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();

  const firstDay = new Date(Date.UTC(year, month + months, 1));

  const lastDayOfMonth = new Date(
    Date.UTC(
      firstDay.getUTCFullYear(),
      firstDay.getUTCMonth() + 1,
      0
    )
  ).getUTCDate();

  return new Date(
    Date.UTC(
      firstDay.getUTCFullYear(),
      firstDay.getUTCMonth(),
      Math.min(day, lastDayOfMonth)
    )
  );
};

const validateSchedule = (schedule) => {
  const hasInvalidInstalment = schedule.some(
    (item) => item.emi_amount <= 0 || item.principal_component <= 0
  );

  if (hasInvalidInstalment) {
    throw new InvalidScheduleError(INVALID_SCHEDULE_MESSAGE);
  }
};

const calculateEmiSchedule = (
  principal,
  tenure,
  startDate = new Date()
) => {
  if (!Number.isInteger(principal) || principal <= 0) {
    throw new Error("Principal must be a positive whole number");
  }

  if (!Number.isInteger(tenure) || tenure <= 0) {
    throw new Error("Tenure must be a positive whole number");
  }

  const monthlyEmi = calculateEMI(principal, tenure);
  const monthlyRate = ANNUAL_INTEREST_RATE / 12 / 100;

  let outstanding = principal;
  const schedule = [];

  const start = new Date(startDate);

  for (let i = 1; i <= tenure; i++) {
    const interest = Math.round(outstanding * monthlyRate);

    let principalComponent = monthlyEmi - interest;

    // Adjust the final payment to clear the remaining balance.
    if (i === tenure || principalComponent >= outstanding) {
      principalComponent = outstanding;
    }

    const emiAmount = principalComponent + interest;

    outstanding -= principalComponent;

    schedule.push({
      emi_number: i,
      due_date: addMonths(start, i).toISOString().split("T")[0],
      emi_amount: emiAmount,
      principal_component: principalComponent,
      interest_component: interest,
      outstanding_balance: outstanding,
    });
  }

  validateSchedule(schedule);

  return {
    emi: monthlyEmi,
    annual_interest_rate: ANNUAL_INTEREST_RATE,
    schedule,
  };
};

module.exports = {
  calculateEMI,
  calculateEmiSchedule,
  InvalidScheduleError,
  INVALID_SCHEDULE_MESSAGE,
};
