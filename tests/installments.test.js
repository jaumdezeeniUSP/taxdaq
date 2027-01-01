import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  addMonths,
  breakEven,
  installmentDays,
  loanCost,
  MINIMUM_NET,
  MINIMUM_WAGE,
  monthlyRate,
  monthsToSave,
  payoff,
  readLoan,
  saved,
  savingFrames,
  schedule,
  validContractRate,
  yearlyCdi,
} from "../src/installments.js";

const phone = {
  kind: "equal",
  principal: 2000,
  count: 30,
  installment: 155,
  paid: 12,
  first: 1,
};
const near = (a, b, tolerance) =>
  assert.ok(Math.abs(a - b) <= tolerance, a + " is not near " + b);
const equal = (n, v, first = 1) =>
  Array.from({ length: n }, (_, i) => ({ t: i + first, v }));
const monthly = (annual) => ((1 + annual / 100) ** (1 / 12) - 1) * 100;

test("R$2,000 example: cost, split and days of pay", () => {
  const loan = readLoan(phone),
    cost = loanCost(loan.principal, loan.paid, loan.due);
  assert.equal(cost.total, 4650);
  assert.equal(cost.interest, 2650);
  assert.equal(cost.paid, 1860);
  assert.equal(Math.round(cost.paid - cost.interestPaid), 397);
  const days = { price: 2000, total: cost.total, salary: MINIMUM_NET };
  assert.deepEqual(installmentDays(days), {
    cashDays: 38,
    totalDays: 88,
    extraDays: 50,
  });
  assert.equal(installmentDays({ ...days, salary: 3000 }).extraDays, 27);
  assert.equal(installmentDays({ ...days, total: 2000 }).extraDays, 0);
  assert.equal(installmentDays({ ...days, salary: NaN }), null);
  near(MINIMUM_WAGE * 0.925, MINIMUM_NET, 0.01);
});

// Published total effective cost (CET), % a month. Sources are in the original project's README.
for (const [name, principal, n, v, cet] of [
  ["personal, Aro", 500, 4, 176.97, 15.52],
  ["vehicle, BYD illustration", 95405.6, 48, 3191.84, monthly(28.74)],
  ["INSS payroll, Agibank", 2332.08, 96, 53.27, monthly(25.99)],
  ["civil servant payroll, Inter", 20000, 96, 408.17, 1.57],
  ["private payroll, 48 installments", 5000, 48, 318.61, 5.98],
  ["mortgage, Caixa, fixed", 350000, 360, 3425.45, monthly(12.44)],
])
  test("Published rate is reproduced: " + name, () =>
    near(monthlyRate(principal, equal(n, v)) * 100, cet, 0.05),
  );

test("Cents lost when a store rounds the installments down are not an error", () => {
  for (const [principal, installment] of [
    [1000, 333.33],
    [100, 33.33],
  ])
    for (const paid of [0, 1, 3]) {
      const loan = readLoan({
          ...phone,
          principal,
          count: 3,
          installment,
          paid,
        }),
        cost = loanCost(principal, loan.paid, loan.due);
      near(cost.rate, 0, 1e-9);
      assert.equal(cost.interest, 0);
    }
  assert.equal(monthlyRate(1000, equal(3, 333.32)), null);
});

test("Changing the installment leaves the cash price at 38 days of pay", () => {
  for (const [installment, totalDays, extraDays] of [
    [80, 45, 8],
    [90, 51, 13],
    [155, 88, 50],
  ]) {
    const loan = readLoan({ ...phone, installment });
    const { total } = loanCost(loan.principal, loan.paid, loan.due);
    assert.deepEqual(
      installmentDays({ price: loan.principal, total, salary: MINIMUM_NET }),
      { cashDays: 38, totalDays, extraDays },
    );
  }
});

test("Cash, interest and total each round to the nearest day of pay", () => {
  const days = (price, total) =>
    installmentDays({ price, total, salary: MINIMUM_NET });
  assert.equal(days(79, 80).extraDays, 0); // R$1 of interest
  assert.equal(days(80, 132).extraDays, 1); // 0.98 day
  for (let price = 20; price < 3000; price += 37)
    for (const extra of [0, 1, 26, 27, 52, 900]) {
      const d = days(price, price + extra);
      const perDay = (MINIMUM_NET * 12) / 365;
      near(d.cashDays, price / perDay, 0.5);
      near(d.extraDays, extra / perDay, 0.5);
      near(d.totalDays, (price + extra) / perDay, 0.5);
      near(d.cashDays + d.extraDays, d.totalDays, 1);
    }
});

test("Known gaps against published rates stay visible", () => {
  near(monthlyRate(4108.96, equal(18, 430.75, 4)) * 100, 5.54, 0.01); // published 5.83
  near(monthlyRate(1000, equal(6, 237.91)) * 100, 11.22, 0.01); // published 13.10
});

test("Interest paid never exceeds the amount paid", () => {
  const loan = equal(48, 318.61);
  for (let k = 0; k <= 48; k++) {
    const r = loanCost(5000, loan.slice(0, k), loan.slice(k));
    assert.ok(r.interestPaid <= r.paid + 1e-9);
  }
});

// R$5,000 received, with the IOF tax added to the debt. Reported by @Eduardo-Ferraz in the review of PR 16.
test("Payoff at the contract rate matches the review of PR 16", () => {
  for (const [rate, count, installment, paid, low, rule] of [
    [0.0675, 24, 439.63, 6, 4392, 4503],
    [0.035, 48, 223.73, 12, 4419, 4540],
    [0.0182, 96, 114.35, 24, 4444, 4568],
  ]) {
    const loan = readLoan({
      ...phone,
      principal: 5000,
      count,
      installment,
      paid,
    });
    const cost = loanCost(5000, loan.paid, loan.due);
    near(cost.balance, low, 1);
    near(payoff(loan.due, cost.last, rate), rule, 1);
    assert.ok(validContractRate(rate, cost.rate));
  }
});

test("Payoff during an unpaid grace period is counted on the first due date", () => {
  const loan = readLoan({ ...phone, paid: 0, first: 4 }),
    cost = loanCost(2000, loan.paid, loan.due);
  near(payoff(loan.due, 4, cost.rate), 2000 * (1 + cost.rate) ** 4, 0.01);
  assert.ok(
    payoff(loan.due, 4, cost.rate - 0.005) > 2000 * (1 + cost.rate) ** 4,
  );
});

test("A contract rate above the full cost of the loan is refused", () => {
  assert.ok(validContractRate(0.0182, 0.0181)); // rounding
  assert.ok(validContractRate(0, 0.02));
  for (const typed of [0.0216, 0.24, NaN, -0.01])
    assert.equal(validContractRate(typed, 0.0192), false);
});

test("Schedules recover a known rate through grace periods", () => {
  const i = 0.0095,
    principal = 350000,
    count = 360;
  for (const kind of ["falling", "equal"])
    for (const interestOnly of [true, false])
      for (const grace of [0, 1, 6, 17]) {
        let debt = principal;
        const flows = [];
        for (let m = 0; m < grace; m++) {
          if (!interestOnly) debt *= 1 + i;
          flows.push(interestOnly ? debt * i : 0);
        }
        const start = debt;
        for (let x = 0; x < count; x++) {
          const v =
            kind === "falling"
              ? start / count + debt * i
              : (start * i) / (1 - (1 + i) ** -count);
          debt = debt * (1 + i) - v;
          flows.push(v);
        }
        near(debt, 0, 0.01);
        for (const paid of [0, 1, 60, 359]) {
          const p = schedule({
            kind,
            principal,
            count,
            installment: flows[grace + Math.max(1, paid) - 1],
            paid,
            grace,
            interestOnly,
          });
          near(p.rate, i, 1e-7);
          near(
            monthlyRate(principal, [...p.grace, ...p.installments]),
            i,
            1e-7,
          );
        }
      }
});

test("Payments typed one by one match the regular schedule", () => {
  const rows = Array.from({ length: 12 }, () => ({ value: 155, covers: 1 }));
  const custom = { ...phone, kind: "custom", rows };
  const a = readLoan(phone),
    b = readLoan(custom);
  near(
    loanCost(2000, a.paid, a.due).rate,
    loanCost(2000, b.paid, b.due).rate,
    1e-9,
  );
  const dated = readLoan({
    ...custom,
    start: "2026-01-31",
    rows: rows.map((r, i) => ({ ...r, date: addMonths("2026-01-31", i + 1) })),
  });
  assert.equal(dated.due.length, 18);
  near(loanCost(2000, dated.paid, dated.due).rate, 0.0671, 0.003);
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-11-30", 3), "2027-02-28");
});

test("Invalid forms name the field to fix", () => {
  const row = { value: 155, covers: 1 };
  for (const [change, error] of [
    [{ principal: NaN }, "principal"],
    [{ count: 0 }, "count"],
    [{ installment: NaN }, "installment"],
    [{ paid: 31 }, "paid"],
    [{ installment: 60 }, "low"],
    [{ kind: "falling", installment: 60 }, "falling"],
    [{ kind: "custom", rows: [] }, "rows"],
    [{ kind: "custom", rows: [{ ...row, covers: 31 }] }, "covered"],
    [{ kind: "custom", rows: [{ ...row, covers: 3 }] }, "next"],
    [
      {
        kind: "custom",
        start: "2026-02-01",
        rows: [{ ...row, date: "2026-01-01" }],
      },
      "dates",
    ],
  ])
    assert.equal(readLoan({ ...phone, ...change }).error, error);
});

test("Saving the installment reaches the cash price first", () => {
  const months = monthsToSave(2000, 155, 0.1365);
  assert.equal(months, 13);
  assert.ok(saved(155, months, 0.1365) >= 2000);
  assert.equal(monthsToSave(2000, 0, 0.1365), null);
  const { paid, due } = readLoan(phone),
    flows = [...paid, ...due],
    { rate, total } = loanCost(2000, paid, due);
  const frames = savingFrames({
    principal: 2000,
    deposit: 155,
    months,
    term: 30,
    cdi: 0.1365,
    rate,
    flows,
    total,
  });
  near(frames[0].debt, 2000, 0.01);
  assert.deepEqual(
    frames.map((f) => f.t),
    [0, 7, 13, 30],
  );
  assert.equal(frames.at(-1).paid, 4650);
});

test("A CDI of zero is honored and only an empty field uses the published rate", () => {
  const zero = yearlyCdi("0", 0, 13.65);
  assert.equal(zero, 0);
  assert.equal(saved(155, 30, zero), 4650);
  assert.equal(monthsToSave(2000, 155, zero), 13);
  near(yearlyCdi("", NaN, 13.65), 0.1365, 1e-12);
  near(yearlyCdi("  ", NaN, 13.65), 0.1365, 1e-12);
  near(yearlyCdi("10", 10, 13.65), 0.1, 1e-12);
  assert.equal(yearlyCdi("100", 100, 13.65), 1);
  for (const [raw, typed] of [
    ["abc", NaN],
    ["-1", NaN],
    ["-1", -1],
    ["101", 101],
  ])
    assert.equal(yearlyCdi(raw, typed, 13.65), null);
});

test("Break-even rate rises with defaults", () => {
  near(breakEven(0.1375, 0), 0.1375, 1e-12);
  near(breakEven(0.1375, 2), 0.2409, 0.0001);
});

test("Bundled Central Bank rates are complete and plausible", () => {
  const { cdi, loans } = JSON.parse(readFileSync("data/loan-rates.json"));
  assert.ok(cdi > 1 && cdi < 40);
  assert.deepEqual(Object.keys(loans).sort(), [
    "home",
    "inss",
    "personal",
    "private",
    "public",
    "vehicle",
  ]);
  for (const { middle, banks, period } of Object.values(loans)) {
    assert.ok(middle > 0 && period.length);
    assert.ok(Object.keys(banks).length >= 5);
    for (const v of Object.values(banks)) assert.ok(v > 0 && v < 30);
  }
});
