import test from "node:test";
import assert from "node:assert/strict";
import BR from "../data/BR.json" with { type: "json" };
import gdp from "../data/gdp.json" with { type: "json" };
import ptLabels from "../src/pt-BR.json" with { type: "json" };
import { brazilClock, brazilGroups } from "../src/brazil.js";
import { projectClock } from "../src/projection.js";
import { calculate, forState, taxInPrice } from "../src/model.js";
import { simulate } from "../src/salary.js";

test("Brazil's clock includes IRPF and ICMS only within Treasury groups and reconciles rounding", () => {
  const clock = projectClock("BR", brazilClock, gdp.BR, 2026);
  for (const [tax, group] of Object.entries(brazilGroups)) {
    assert.equal(clock.categories.filter(([k]) => k === group).length, 1);
    assert.ok(!clock.categories.some(([k]) => k === tax));
  }
  for (const key of ["categories", "levels"]) {
    for (const [i, total] of [
      [1, clock.total],
      [2, clock.prior],
    ])
      assert.ok(
        Math.abs(clock[key].reduce((a, r) => a + r[i], 0) - total) < 0.01,
      );
  }
  assert.equal(clock.prior, BR.total);
  assert.equal(clock.forecast, gdp.BR[2026].forecast);
});
test("Salary and personal IRPF use the same annual base plus separate 13th withholding", () => {
  for (const gross of [2200, 4800, 5000, 5000.01, 5500, 7350, 7350.01, 20000]) {
    const annual = gross * 12 + Math.round((gross * 100) / 3) / 100;
    const salary = simulate("BR", { gross, expenses: {} });
    assert.equal(
      salary.irpf.annual,
      calculate("BR", BR.personal, annual, 0, 0).income,
    );
    if (gross <= 5000) assert.equal(salary.irpf.thirteenth, 0);
    assert.equal(
      salary.income,
      Math.round(
        (Math.round(salary.irpf.annual * 100) +
          Math.round(salary.irpf.thirteenth * 100)) /
          12,
      ) / 100,
    );
  }
  assert.deepEqual(simulate("BR", { gross: 5500, expenses: {} }).irpf, {
    annual: 2157.59,
    thirteenth: 190.47,
  });
});
test("São Paulo ICMS is inside the final price and never added on top of basket taxes", () => {
  assert.equal(taxInPrice(100, BR.personal.sales).toFixed(2), "18.00");
  assert.equal(taxInPrice(100, BR.products.Groceries[0]).toFixed(2), "7.00");
  assert.equal(
    calculate("BR", BR.personal, 96000, 100, 0.6).indirect.toFixed(2),
    "129.60",
  );
  const salary = simulate("BR", {
    gross: 5500,
    expenses: { food: 100, electricity: 100 },
  });
  assert.equal(salary.consumption, 57.62);
  assert.equal(salary.balance, salary.net - 200);
  assert.equal(salary.incomeAndConsumption, 253.29);
});

test("Espírito Santo changes only the ICMS rate of the personal scenario", () => {
  const { personal } = BR;
  const at = (state) =>
    calculate("BR", forState(personal, state), 96000, 5000, 0.6);
  const [sp, es] = [at("SP"), at("ES")];
  assert.equal(
    taxInPrice(100, forState(personal, "ES").sales).toFixed(2),
    "17.00",
  );
  assert.equal(sp.indirect.toFixed(2), "6480.00");
  assert.equal(es.indirect.toFixed(2), "6120.00");
  for (const key of ["income", "payroll", "monthlyBudget"])
    assert.equal(es[key], sp[key], key);
  assert.deepEqual(forState(personal, "SP").sales, personal.sales);
  // The calculator starts on the first state.
  assert.equal(Object.keys(personal.states)[0], "SP");
  for (const { label, note } of Object.values(personal.states))
    for (const text of [label, note].filter(Boolean))
      assert.ok(ptLabels[text], text);
  // Countries without a state choice keep their own scenario.
  assert.deepEqual(forState({ sales: 1 }, undefined), { sales: 1 });
});

test("Employer details reconcile without including FGTS in taxes", () => {
  const x = simulate("BR", { gross: 2200, expenses: {} });
  assert.deepEqual(
    x.chargeLines.map((c) => [c.base, c.rate, c.amount]),
    [
      [2444.44, 20, 488.89],
      [2444.44, 1, 24.44],
      [2444.44, 5.8, 141.78],
      [2444.44, 8, 195.56],
    ],
  );
  assert.equal(x.employer, 655.11);
  assert.equal(x.deposit, 195.56);
  assert.equal(x.cost, 3295.11);
  assert.equal(x.audit.regularINSS, 173.69);
  assert.equal(x.audit.vacationINSS, 240.6);
  const us = simulate("US", { gross: 20000, expenses: {} });
  assert.deepEqual(
    us.chargeLines.map((c) => c.base),
    [184500 / 12, 20000, 7000 / 12, 9000 / 12],
  );
});
