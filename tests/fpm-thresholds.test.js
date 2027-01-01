import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A second implementation, written separately from scripts/fpm-thresholds.py.
const read = (name) => JSON.parse(readFileSync(`data/${name}.json`, "utf8"));
const towns = read("fpm-populations");
const { results, money_inputs: money } = read("fpm-thresholds");
const { population } = towns;
const main = results.main_thresholds;
const near = (values, points, width, sign) =>
  values
    .map((p, i) => [p, i])
    .filter(
      ([p]) =>
        p &&
        points.some((t) =>
          sign > 0
            ? p > t && p <= t * Math.exp(width)
            : p <= t && p > t * Math.exp(-width),
        ),
    )
    .map(([, i]) => i);
const placebo = (f) =>
  main.map((t, i) => (i ? main[i - 1] : 6792) ** (1 - f) * t ** f);

test("the brackets match the coefficient table TCU published for 2024", () => {
  const upper = [
    10188, 13584, 16980, 23772, 30564, 37356, 44148, 50940, 61128, 71316, 81504,
    91692, 101880, 115464, 129048, 142632, 156216,
  ];
  assert.deepEqual(results.thresholds, upper);
  assert.deepEqual(main, upper.slice(0, 8));
});

test("the population file is complete and leaves out the state capitals", () => {
  assert.equal(new Set(towns.code).size, 5544);
  assert.equal(towns.region.length, 5544);
  for (const [name, values] of Object.entries(population)) {
    assert.equal(values.length, 5544, name);
    assert.ok(
      values.every((p) => p === null || Number.isInteger(p)),
      name,
    );
  }
  for (const capital of [3550308, 3304557, 5300108])
    assert.ok(!towns.code.includes(capital));
});

test("counts near the thresholds and placebo points reproduce", () => {
  for (const [name, row] of Object.entries(results.series)) {
    const values = population[name];
    const counts = [0.42, 0.5, 0.58].map((f) => [
      near(values, placebo(f), 0.03, 1).length,
      near(values, placebo(f), 0.03, -1).length,
    ]);
    assert.equal(near(values, main, 0.03, 1).length, row.above, name);
    assert.equal(near(values, main, 0.03, -1).length, row.below, name);
    assert.deepEqual(
      counts.map((c) => c[0]),
      row.placebo_above,
      name,
    );
    assert.deepEqual(
      counts.map((c) => c[1]),
      row.placebo_below,
      name,
    );
    const base = counts.reduce((sum, [a, b]) => sum + Math.log(a / b) / 3, 0);
    const excess = Math.log(row.above / row.below) - base;
    assert.ok(Math.abs(excess - row.excess_log_ratio) < 0.001, name);
    assert.ok(row.excess_ci[0] <= excess && excess <= row.excess_ci[1], name);
  }
});

test("moves across a threshold between the preview and the census reproduce", () => {
  const [before, after] = [population.preview2022, population.census2022];
  const crossed = (sign) =>
    near(before, main, 0.03, sign).filter((i) => {
      const t = main.find((x) => Math.abs(Math.log(before[i] / x)) <= 0.03);
      return sign < 0 ? after[i] > t : after[i] && after[i] <= t;
    }).length;
  assert.equal(crossed(-1), results.revision_2022.below_ended_above);
  assert.equal(crossed(1), results.revision_2022.above_ended_below);
});

test("state shares and the value of one step add up", () => {
  const states = Object.values(money.states);
  const sum = (key) => states.reduce((s, x) => s + x[key], 0);
  assert.equal(states.length, 26);
  assert.ok(Math.abs(sum("share_percent") - 100) < 1e-6);
  assert.ok(Math.abs(sum("coefficient_sum") - 6492.2) < 1e-6);
  const pool = money.fpm_paid_2024_brl * money.interior_share;
  const steps = states.map(
    (x) => (((pool * x.share_percent) / 100) * 0.2) / x.coefficient_sum,
  );
  assert.ok(
    Math.abs(Math.max(...steps) - results.money_2024.step_highest_state_brl) <
      1,
  );
  assert.ok(
    Math.abs(Math.min(...steps) - results.money_2024.step_lowest_state_brl) < 1,
  );
});
