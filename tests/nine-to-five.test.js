import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  arc,
  day,
  difference,
  funding,
  functions,
  lines,
  minuteAt,
  option,
  point,
  ranking,
  reading,
  scaled,
  schedule,
} from "../src/nine-to-five.js";
import { codes } from "../src/model.js";

const read = (name) => JSON.parse(readFileSync("data/" + name + ".json"));
const { countries, omitted } = read("nine-to-five");
const sum = (values) => values.reduce((a, b) => a + b, 0);
const minutes = (record) =>
  Object.fromEntries(day(record).parts.map((p) => [p.key, p.minutes]));

// Worked by hand. 1% of GDP is 4.8 minutes, so 37% ends after 177.6, or 178.
// Rounding down gives 174 minutes. The four largest fractions get one more:
// education .96, other .632, economy .6 and social .56.
const sample = {
  year: 2024,
  total: 37,
  byFunction: 37,
  outlook: 37,
  revenue: 35,
  tax: 25,
  shares: {
    interest: 5, // 24
    pensions: 10.3, // 49.44
    social: 4.7, // 22.56
    health: 5.21, // 25.008
    education: 5.2, // 24.96
    safety: 3, // 14.4
    economy: 2, // 9.6
    other: 1.59, // 7.632
  },
};
// The same country without a separate pension figure: 15% is 72 minutes.
const combined = {
  ...sample,
  shares: { ...sample.shares, pensions: null, social: 15 },
};

test("Whole minutes add up to the closing time", () => {
  assert.equal(day(sample).end, 178);
  assert.deepEqual(minutes(sample), {
    interest: 24,
    pensions: 49,
    social: 23,
    health: 25,
    education: 25,
    safety: 14,
    economy: 10,
    other: 8,
  });
});

test("The day runs longest first unless the reader picks a function", () => {
  const plan = (first) =>
    schedule(sample, first).map((s) => [s.key, s.from, s.to]);
  assert.deepEqual(plan("all"), [
    ["pensions", 0, 49],
    ["health", 49, 74],
    ["education", 74, 99],
    ["interest", 99, 123],
    ["social", 123, 146],
    ["safety", 146, 160],
    ["economy", 160, 170],
    ["other", 170, 178],
  ]);
  assert.deepEqual(plan("safety").slice(0, 3), [
    ["safety", 0, 14],
    ["pensions", 14, 63],
    ["health", 63, 88],
  ]);
  assert.deepEqual(plan("benefits").slice(0, 3), [
    ["pensions", 0, 49],
    ["social", 49, 72],
    ["health", 72, 97],
  ]);
});

test("A missing pension figure is never shown as zero", () => {
  const parts = minutes(combined);
  assert.equal(parts.benefits, 72);
  assert.ok(!("pensions" in parts) && !("social" in parts));
  assert.equal(option(combined, "pensions"), "benefits");
  assert.equal(option(sample, "pensions"), "pensions");
  assert.equal(option(sample, "constructor"), "all");
  assert.equal(option(undefined, "health"), "health");
  const rows = ranking({ AA: combined, BB: sample }, "pensions");
  assert.deepEqual(
    rows.map((r) => [r.code, r.minutes, r.place]),
    [
      ["BB", 49, 1],
      ["AA", null, null],
    ],
  );
  // The two figures can still be compared once they are added together.
  assert.deepEqual(
    ranking({ AA: combined, BB: sample }, "benefits").map((r) => r.minutes),
    [72, 72],
  );
});

test("Funding separates a deficit from a surplus", () => {
  assert.deepEqual(funding(sample), { tax: 120, revenue: 168, gap: 10 });
  assert.deepEqual(funding({ ...sample, revenue: 40 }), {
    tax: 120,
    revenue: 192,
    gap: -14,
  });
});

test("The hour hand follows a real clock", () => {
  const near = (actual, expected) =>
    actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-9));
  near(point(0, 100), [-100, 0]); // 9:00 points left
  near(point(180, 100), [0, -100]); // noon points up
  near(point(360, 100), [100, 0]); // 3:00 points right
  near(point(480, 100), [50, 50 * Math.sqrt(3)]); // 5:00
  assert.equal(minuteAt(-1, 0), 0);
  assert.equal(minuteAt(0, -1), 180);
  assert.equal(minuteAt(1, 0), 360);
  // Outside working hours the reading stays at the nearest end.
  assert.equal(minuteAt(0.4, 1), 479);
  assert.equal(minuteAt(-1, 0.4), 0);
  // Eight hours are 240 degrees, so the arc must take the long way round.
  assert.equal(arc(0, 480, 100), "M-100 0A100 100 0 1 1 50 86.6");
  assert.equal(arc(0, 180, 100), "M-100 0A100 100 0 0 1 0 -100");
  assert.equal(lines(0, 480, 1, 2).match(/M/g).length, 480);
  assert.equal(lines(10, 10, 1, 2), "");
});

test("Times read correctly in both languages", () => {
  assert.deepEqual(
    [0, 159, 180, 219, 240, 479].map((m) => reading(m).join(" ")),
    ["9:00 am", "11:39 am", "12:00 pm", "12:39 pm", "1:00 pm", "4:59 pm"],
  );
  assert.deepEqual(
    [0, 180, 219, 267].map((m) => reading(m, true).join("")),
    ["9h00", "12h00", "12h39", "13h27"],
  );
});

test("Every country has a full day that agrees with TAXDAQ's totals", () => {
  const outlook = read("spending");
  assert.equal(Object.keys(countries).length, 63);
  for (const [code, record] of Object.entries(countries)) {
    assert.ok(codes.includes(code) && !omitted[code], code);
    assert.ok([2022, 2023, 2024].includes(record.year), code);
    assert.deepEqual(Object.keys(record.shares), functions, code);
    for (const [key, share] of Object.entries(record.shares))
      assert.ok(share >= 0 || (key === "pensions" && share === null), code);
    assert.ok(
      Math.abs(sum(Object.values(record.shares)) - record.total) < 0.01,
    );
    assert.ok(Math.abs(record.total - record.outlook) * 4.8 < 20, code);
    const site = outlook[code]?.years[record.year]?.pct;
    if (site) assert.ok(Math.abs(site - record.outlook) < 0.001, code);
    const { end, parts } = day(record);
    assert.equal(sum(parts.map((p) => p.minutes)), end, code);
    for (const p of parts)
      assert.ok(Math.abs(p.minutes - p.share * 4.8) < 1, code + p.key);
    for (const first of ["all", ...parts.map((p) => p.key)]) {
      const plan = schedule(record, first);
      assert.equal(plan[0].from, 0);
      assert.equal(plan.at(-1).to, end);
      plan.slice(1).forEach((s, i) => assert.equal(s.from, plan[i].to));
      const rest = first === "all" ? plan : plan.slice(1);
      rest.slice(1).forEach((s, i) => {
        assert.ok(s.to - s.from <= rest[i].to - rest[i].from, code + first);
      });
    }
  }
});

test("Accounts that disagree are left out and keep their figures", () => {
  assert.deepEqual(
    Object.entries(omitted).map(([code, row]) => [code, row.reason]),
    [
      ["AD", "outlook"],
      ["CR", "outlook"],
      ["NA", "outlook"],
      ["SG", "account"],
      ["SM", "outlook"],
      ["SO", "interest"],
      ["UZ", "sum"],
      ["ZA", "outlook"],
    ],
  );
  for (const row of Object.values(omitted))
    if (row.reason === "outlook")
      assert.ok(Math.abs(row.total - row.outlook) * 4.8 > 20);
  // 45.468% against 43.44% of GDP is 9.7 minutes, shown as 10.
  assert.equal(difference({ total: 45.468, outlook: 43.44 }), 10);
  assert.equal(difference({ total: 45.4, outlook: 43.44 }), 0);
  assert.equal(difference({ total: 30.95, outlook: 32.97 }), -10);
  // A table that covers 89% of the total had to be stretched, 97% did not.
  assert.ok(scaled({ byFunction: 39.5, total: 44.3 }));
  assert.ok(!scaled({ byFunction: 97, total: 100 }));
  assert.deepEqual(
    Object.keys(countries).filter((k) => scaled(countries[k])),
    ["CA", "KE"],
  );
});

test("Brazil matches the National Treasury accounts", () => {
  // R$3,794,740 million of taxes were 32.22% of 2024 GDP (research/BR.md).
  const gdp = 3794740e6 / 0.3222;
  const { total, tax, other, items } = read("BR").byFunction;
  const treasury = (...names) =>
    (480 * sum(names.map((n) => Object.fromEntries(items)[n]))) / gdp;
  const own = minutes(countries.BR);
  for (const [key, value] of Object.entries({
    interest: treasury("Debt interest"),
    pensions: treasury("Old-age benefits"),
    social: treasury("Other social protection"),
    health: treasury("Healthcare"),
    education: treasury("Education"),
    safety: treasury("Public safety & courts", "Defense"),
  }))
    assert.ok(Math.abs(own[key] - value) < 1, key);
  assert.equal(day(countries.BR).end, Math.round((480 * total) / gdp));
  assert.equal(reading(day(countries.BR).end).join(" "), "12:39 pm");
  const deficit = (480 * (total - tax - other)) / gdp;
  assert.equal(funding(countries.BR).gap, Math.round(deficit));
  const [first, second] = ranking(countries, "interest");
  assert.deepEqual([first.code, first.minutes], ["BR", 40]);
  assert.ok(second.minutes < 30);
});
