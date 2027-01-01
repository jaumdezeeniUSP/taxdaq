import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  evaluate,
  clockExplanation,
  collectionExplanation,
  customExplanation,
  evasionExplanation,
  kickbackExplanation,
  spendingExplanation,
} from "../src/explain.js";
import * as pages from "../src/explain-pages.js";
import {
  calculate,
  clockAmounts,
  codes,
  compareScore,
  forState,
  names,
  taxInPrice,
  yearFractions,
} from "../src/model.js";
import { indicator } from "../src/insights.js";
import { revenueGap, procurementScenario } from "../src/gap.js";
import { projectClock } from "../src/projection.js";
import { brazilClock } from "../src/brazil.js";
import { spendingAmounts, spendingSeries } from "../src/spending.js";
import { portfolio, returns, measured } from "../src/public-outcomes.js";
import { projection } from "../src/debt.js";
import { loanCost, payoff } from "../src/installments.js";

const data = (name) => JSON.parse(readFileSync("data/" + name + ".json"));
const clocks = data("clocks"),
  gdp = data("gdp"),
  feed = data("spending"),
  debts = data("debt");
const profiles = Object.fromEntries(
  ["US", "BR", "CA", "MX"].map((k) => [k, data(k)]),
);
const en = (text) => text,
  pt = (_, text) => text;
const near = (steps, shown, name) => {
  const result = evaluate(steps);
  assert.ok(
    Math.abs(result - shown) <= Math.max(1e-6, Math.abs(shown) * 1e-9),
    name + ": " + result + " != " + shown,
  );
  // A repeated subtotal has to match the running result.
  steps.forEach(({ op, value }, i) => {
    if (op === "=") near(steps.slice(0, i), value, name + " subtotal");
  });
};
// One date in each half of the year, because fiscal budgets change in July.
const moments = [Date.UTC(2026, 2, 9, 15), Date.UTC(2026, 9, 20, 21)];
const periods = ["today", "1", "30", "ytd"];
function setup(code, now) {
  const r = projectClock(
    code,
    code === "BR" ? brazilClock : clocks[code],
    gdp[code],
    2026,
  );
  const time = clockAmounts(r, now, now - 90000, code);
  const clock = { ...time, year: 2026, fractions: yearFractions(time) };
  const scale = (period) =>
    period === "today"
      ? time.seconds / 86400 / time.days
      : period === "ytd"
        ? clock.fractions.current
        : Number(period) / time.days;
  return { r, clock, time, scale };
}
const known = Object.keys(clocks);

test("Tax steps reproduce the headline and every category", () => {
  let count = 0;
  for (const now of moments)
    for (const code of known) {
      const { r, clock, time, scale } = setup(code, now);
      if (!(r.total > 0)) continue;
      const shared = { r, gdp: gdp[code], clock, t: en };
      for (const period of ["today", "year", "open", "capita"]) {
        if (time.amounts[period] == null) continue;
        const { steps } = clockExplanation({
          ...shared,
          period,
          opened: now - 90000,
          now,
        });
        near(steps, time.amounts[period], code + " " + period);
      }
      for (const [name, annual] of [...r.categories, ...r.levels])
        for (const period of periods) {
          const { steps } = collectionExplanation({
            ...shared,
            name,
            annual,
            period,
          });
          near(steps, annual * scale(period), code + " " + name);
          count++;
        }
    }
  assert.ok(count > 1000, count);
});

test("Loss steps reproduce the evasion, kickback and custom scenarios", () => {
  let count = 0;
  for (const now of moments)
    for (const code of known) {
      const { r, clock, scale } = setup(code, now);
      if (!(r.forecast > 0)) continue;
      for (const [model, explain] of [
        [revenueGap(code), evasionExplanation],
        [procurementScenario(code), kickbackExplanation],
      ]) {
        if (!model) continue;
        for (const period of periods) {
          const { steps } = explain({
            r,
            gdp: gdp[code],
            model,
            period,
            clock,
            t: en,
          });
          near(steps, r.forecast * model.fraction * scale(period), code);
          count++;
        }
      }
      const { steps } = customExplanation({
        r,
        gdp: gdp[code],
        share: 0.07,
        period: "ytd",
        clock,
        t: en,
      });
      near(steps, r.total * 0.07 * scale("ytd"), code + " custom");
    }
  assert.ok(count > 1000, count);
  // The kickback rate is an average for all surveyed countries.
  const { r, clock } = setup("BR", moments[0]);
  const { notes } = kickbackExplanation({
    r,
    gdp: gdp.BR,
    model: procurementScenario("BR"),
    period: "today",
    clock,
    t: en,
  });
  assert.match(notes[0].text, /not a figure for this country/);
});

test("Spending steps reproduce every row", () => {
  let count = 0;
  for (const now of moments)
    for (const code of known) {
      const { r, clock, time } = setup(code, now);
      const props = {
        code,
        year: 2026,
        record: r,
        gdp: gdp[code],
        feed: feed[code],
        profile: profiles[code],
        days: time.days,
        seconds: time.seconds,
        fractions: clock.fractions,
      };
      for (const mode of ["services", "items", "funding"]) {
        if (mode === "services" && !props.profile?.byFunction) continue;
        const result = spendingSeries(props, mode);
        for (const row of result?.rows ?? [])
          for (const period of periods) {
            const { steps, partial } = spendingExplanation({
              props,
              mode,
              fund: result.fund,
              row,
              period,
              t: en,
            });
            if (partial) continue;
            const { amount } = spendingAmounts(row, period, props);
            near(steps, amount, [code, mode, row.name, period].join(" "));
            count++;
          }
      }
    }
  assert.ok(count > 1000, count);
});

test("Spending notes link the reports for the current year", () => {
  const { r, clock, time } = setup("BR", moments[1]);
  const props = {
    code: "BR",
    year: 2026,
    record: r,
    gdp: gdp.BR,
    feed: feed.BR,
    profile: profiles.BR,
    days: time.days,
    seconds: time.seconds,
    fractions: clock.fractions,
  };
  const [row] = spendingSeries(props, "services").rows;
  const { notes } = spendingExplanation({
    props,
    mode: "services",
    row,
    period: "ytd",
    t: en,
  });
  assert.ok(notes[0].links.length);
  for (const [, url] of notes[0].links) assert.match(url, /exercicio=2026/);
});

test("Debt and refinancing steps reproduce the counter", () => {
  let count = 0;
  for (const [code, debt] of Object.entries(debts.countries ?? debts)) {
    if (!debt?.annual || !names[code]) continue;
    for (const now of moments) {
      const { total } = projection(debt.annual, code, now);
      if (total == null) continue;
      const shared = { code, iso3: names[code].iso3, now, t: en };
      const { steps } = pages.debtExplanation({
        annual: debt.annual,
        ...shared,
      });
      near(steps, total, code);
      count++;
    }
  }
  assert.ok(count > 0);
  const { steps } = pages.refinanceExplanation({
    total: 5e12,
    share: 20,
    t: en,
  });
  near(steps, (5e12 * 20) / 10000, "refinance");
});

test("Personal tax steps reproduce days, contributions and indirect taxes", () => {
  for (const [code, profile] of Object.entries(profiles))
    for (const gross of [0, 15000, 60000, 90000, 400000]) {
      const p = forState(
        profile.personal,
        Object.keys(profile.personal.states ?? {})[0],
      );
      const monthly = gross / 30;
      const result = calculate(code, p, gross, monthly, 0.6);
      const payroll = pages.payrollExplanation({
        code,
        gross,
        bands: p.payroll,
        fmt: String,
        num: (v, d) => v.toFixed(d),
        t: en,
      });
      near(payroll.steps, result.payroll, code + " payroll " + gross);
      near(
        pages.indirectExplanation({
          monthly,
          share: 0.6,
          sales: p.sales,
          t: en,
        }).steps,
        result.indirect,
        code + " indirect",
      );
      if (result.burden != null)
        near(
          pages.workDaysExplanation({ gross, ...result, t: en }).steps,
          365 * result.burden,
          code + " days",
        );
    }
  // Whole and fractional rates keep every digit they need.
  const { steps } = pages.payrollExplanation({
    code: "BR",
    gross: 60000,
    bands: profiles.BR.personal.payroll,
    fmt: String,
    num: (v, d) => v.toFixed(d),
    t: en,
  });
  assert.deepEqual(
    steps.map(({ label }) => label.split(" ")[0]),
    ["7.5%", "9%", "12%", "14%"],
  );
  for (const [rate, fixed] of [
    [0.18, 1.2],
    [0.05, 0],
  ])
    near(
      pages.hiddenExplanation({ price: 6, rate, fixed, t: en }).steps,
      (taxInPrice(6, rate) + fixed) / 6,
      "hidden",
    );
});

test("Ranking and score steps reproduce the tables", () => {
  for (const code of codes)
    for (const field of pages.explainedRankings) {
      const shown = indicator(code, "2023", field);
      const { steps, value, unit } = pages.rankingExplanation({
        code,
        year: "2023",
        field,
        t: en,
      });
      if (shown == null) assert.equal(steps.length, 0);
      else if (steps.length) near(steps, shown, code + " " + field);
      else
        assert.ok(
          Math.abs(value * (unit === "share" ? 100 : 1) - shown) < 1e-9,
          code + " " + field,
        );
    }
  const peers = [
    { tax: 20, expenses: 12, life: 70 },
    { tax: 33, expenses: 18, life: 76 },
    { tax: 40, expenses: 18, life: 82 },
  ];
  const row = peers[1];
  const { steps } = pages.scoreExplanation({
    peers,
    row,
    out: "life",
    lower: false,
    weight: 60,
    resource: 25,
    names: {},
    t: en,
  });
  near(
    steps,
    0.6 * compareScore(peers, "life", row, false) +
      0.4 *
        (0.25 * compareScore(peers, "tax", row, true) +
          0.75 * compareScore(peers, "expenses", row, true)),
    "score",
  );
});

test("Public spending steps reproduce the report and the outcomes page", () => {
  for (const [code, { spending, byFunction }] of Object.entries(profiles))
    for (const s of [spending, byFunction].filter(Boolean))
      for (const perTax of [true, false]) {
        const scale = perTax ? 100 / s.tax : 1;
        const shared = { code, s, perTax, period: "2025", t: en };
        near(
          pages.fundingExplanation({ ...shared, gap: true }).steps,
          Math.abs(s.total - s.tax - s.other) * scale,
          code + " gap",
        );
        near(
          pages.fundingExplanation({ ...shared, gap: false }).steps,
          s.total * scale,
          code + " total",
        );
      }
  for (const code of ["BR", "US"]) {
    const { amounts, ratio } = returns(code);
    const { steps } = pages.interestRatioExplanation({
      code,
      amounts,
      labels: {},
      t: en,
    });
    near(steps, ratio, code + " ratio");
    const spent = pages.spentExplanation({ code, amounts, labels: {}, t: en });
    const { spending, capital } = profiles[code];
    near(spent.steps, capital?.total ?? spending.total, code + " spent");
  }
  let count = 0;
  for (const code of Object.keys(feed)) {
    const result = portfolio(feed, code);
    for (const { area, cost, factors } of result?.areas ?? []) {
      if (cost == null) continue;
      assert.ok(measured[area]);
      const { steps } = pages.costExplanation({ factors, area, t: en });
      assert.equal(Math.round(evaluate(steps)), cost, code + " " + area);
      count++;
    }
  }
  assert.ok(count > 50, count);
});

test("Loan steps reproduce interest, interest paid and payoff", () => {
  const flows = Array.from({ length: 24 }, (_, i) => ({ t: i + 1, v: 155 }));
  const principal = 2000,
    due = flows.slice(8);
  const cost = loanCost(principal, flows.slice(0, 8), due);
  const shared = { cost, principal, t: en };
  near(pages.loanInterestExplanation(shared).steps, cost.interest, "interest");
  near(pages.paidInterestExplanation(shared).steps, cost.interestPaid, "paid");
  const owed = payoff(due, cost.last, cost.rate);
  near(
    pages.payoffExplanation({
      due,
      owed,
      rate: cost.rate,
      own: false,
      percent: String,
      t: en,
    }).steps,
    owed,
    "payoff",
  );
});

test("Every explanation is written in both languages", () => {
  const { r, clock } = setup("BR", moments[1]);
  const shared = { r, gdp: gdp.BR, clock, period: "today" };
  for (const get of [
    (t) => evasionExplanation({ ...shared, model: revenueGap("BR"), t }),
    (t) =>
      kickbackExplanation({ ...shared, model: procurementScenario("BR"), t }),
    (t) => pages.loanRateExplanation({ cost: {}, percent: String, t }),
    (t) => pages.refinanceExplanation({ total: 1, share: 1, t }),
  ]) {
    const text = (t) => {
      const { steps, notes } = get(t);
      return [...steps.map((s) => s.label), ...notes.map((n) => n.text)];
    };
    const [a, b] = [text(en), text(pt)];
    a.forEach((line, i) => assert.notEqual(line, b[i]));
  }
});
