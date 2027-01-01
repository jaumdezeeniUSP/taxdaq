import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cityPerStudent,
  compareCities,
  evaluateMatchedPairs,
  matchSchools,
} from "../src/education-peers.js";

const record = JSON.parse(readFileSync("data/education-peers.json", "utf8"));

test("every city year and school record satisfies accounting and identifier invariants", () => {
  assert.deepEqual(record.pair, ["SA", "SBC"]);
  assert.equal(Object.keys(record.cities).length, 2);

  for (const [code, city] of Object.entries(record.cities)) {
    assert.match(city.ibge_id, /^\d{7}$/, `${code} 7-digit IBGE id`);
    assert.ok(city.household_income_per_capita_2022_brl > 0);
    assert.ok(city.municipal_inse["2021"].mean_inse > 0);
    assert.ok(city.municipal_inse["2023"].mean_inse > 0);

    for (const [yr, ann] of Object.entries(city.annual)) {
      assert.equal(Object.is(ann.other_basic_and_admin_brl, -0), false);
      const basicCheck =
        Math.round((ann.total_education_brl - ann.higher_ed_12364_brl) * 100) /
        100;
      assert.equal(
        ann.basic_education_ex_higher_brl,
        basicCheck,
        `${code} ${yr} basic == total - higher_ed`,
      );
      const sumParts =
        Math.round(
          (ann.primary_12361_brl +
            ann.early_childhood_12365_brl +
            ann.eja_12366_brl +
            ann.special_ed_12367_brl +
            ann.other_basic_and_admin_brl) *
            100,
        ) / 100;
      assert.equal(
        sumParts,
        ann.basic_education_ex_higher_brl,
        `${code} ${yr} subfunctions sum to basic_ex_higher`,
      );
      assert.equal(
        ann.enrollments_primary_early +
          ann.enrollments_primary_late +
          ann.enrollments_early_childhood +
          ann.enrollments_high_school,
        ann.enrollments_regular_basic_total,
        `${code} ${yr} enrollments reconcile`,
      );
    }
  }

  // All 63 Santo André + 74 São Bernardo baseline-2023 schools (no 2025 pre-filtering).
  assert.equal(record.schools.length, 137);
  assert.equal(record.schools.filter((s) => s.city_code === "SA").length, 63);
  assert.equal(record.schools.filter((s) => s.city_code === "SBC").length, 74);
  assert.equal(record.schools.filter((s) => s.ideb_2025 === null).length, 6);

  const seenIds = new Set();
  for (const s of record.schools) {
    assert.match(String(s.id), /^\d{8}$/, `school ${s.id} 8-digit INEP id`);
    assert.ok(!seenIds.has(s.id), `duplicate school id ${s.id}`);
    seenIds.add(s.id);
    assert.equal(s.has_2019_ideb, s.ideb_2019 !== null);
    assert.ok(s.inse_respondents_2023 > 0);
    assert.ok(s.inse_2023 > 0);
    assert.ok(s.ideb_2023 > 0);
  }
});

test("São Bernardo matches Santo André on budget and public-school INSE while leading every exam cycle", () => {
  const cmp = compareCities(record, "SA", "SBC");

  // City-wide income is 9.4% lower in SBC; municipal public-school INSE is virtually identical.
  assert.equal(cmp.income_and_inse.household_income_2022_diff_pct_b_vs_a, -9.4);
  assert.equal(cmp.income_and_inse.inse_2021_diff_b_minus_a, -0.01);
  assert.equal(cmp.income_and_inse.inse_2023_diff_b_minus_a, 0.03);

  // Per-student basic-education spending (current-year liquidated, ex higher ed)
  // is within 2.2% in 2023 and 1.5% in 2024, with SBC lower in every year 2019-2025.
  const y2023 = cmp.spending_by_year.find((r) => r.year === 2023);
  const y2024 = cmp.spending_by_year.find((r) => r.year === 2024);
  const y2025 = cmp.spending_by_year.find((r) => r.year === 2025);
  assert.equal(y2023.SA.basic_ex_higher_per_regular_student_brl, 17525.37);
  assert.equal(y2023.SBC.basic_ex_higher_per_regular_student_brl, 17140.72);
  assert.equal(y2023.basic_ex_higher_diff_pct_b_vs_a, -2.2);
  assert.equal(y2024.basic_ex_higher_diff_pct_b_vs_a, -1.5);
  assert.equal(y2025.basic_ex_higher_diff_pct_b_vs_a, -6.2);
  assert.ok(
    cmp.spending_by_year.every((r) => r.basic_ex_higher_diff_pct_b_vs_a < 0),
  );

  // SBC leads on IDEB, Math, and Reading in all 5 national cycles (2017-2025),
  // even while SA passed a higher share of students in 2023 and 2025.
  assert.equal(cmp.exams_by_cycle.length, 5);
  assert.equal(cmp.b_leads_ideb_math_reading_every_cycle, true);
  const e2025 = cmp.exams_by_cycle.find((e) => e.year === 2025);
  assert.equal(e2025.ideb_diff_b_minus_a, 0.3);
  assert.equal(e2025.math_diff_b_minus_a, 11.5);
  assert.equal(e2025.reading_diff_b_minus_a, 8.54);
  assert.ok(e2025.pass_rate_diff_b_minus_a < 0);

  // Missing one exam cycle must flip b_leads_ideb_math_reading_every_cycle to false.
  const incomplete = structuredClone(record);
  incomplete.cities.SBC.exams_primary_early["2025"].ideb = null;
  assert.equal(
    compareCities(incomplete, "SA", "SBC")
      .b_leads_ideb_math_reading_every_cycle,
    false,
  );
});

test("2025-blind school matching never reads exam outcomes and the gap survives in 2025", () => {
  const pairs = matchSchools(record, "SA", "SBC");
  assert.equal(pairs.length, 45);

  // Every school appears at most once and respects both calipers.
  assert.equal(new Set(pairs.map((p) => p.a.id)).size, 45);
  assert.equal(new Set(pairs.map((p) => p.b.id)).size, 45);
  for (const p of pairs) {
    assert.ok(p.abs_inse_diff <= 0.15);
    assert.ok(p.size_ratio_diff <= 0.2);
  }

  // Zero outcome leakage: wiping every 2023 and 2025 outcome produces the exact same pairs.
  const blinded = structuredClone(record);
  for (const s of blinded.schools) {
    s.ideb_2023 = null;
    s.ideb_2025 = null;
    s.math_2023 = null;
    s.math_2025 = null;
    s.reading_2023 = null;
    s.reading_2025 = null;
    s.pass_rate_2023 = null;
    s.pass_rate_2025 = null;
  }
  const blindPairs = matchSchools(blinded, "SA", "SBC");
  assert.deepEqual(
    blindPairs.map((p) => [p.a.id, p.b.id]),
    pairs.map((p) => [p.a.id, p.b.id]),
  );

  // Evaluate 2023 baseline (45 pairs) and 2025 follow-up (40 pairs with 2025 scores).
  const summary = evaluateMatchedPairs(pairs);
  assert.equal(summary.balance.mean_inse_a, 5.367);
  assert.equal(summary.balance.mean_inse_b, 5.388);
  assert.equal(summary.baseline_2023.scored_ideb_pairs, 45);
  assert.equal(summary.baseline_2023.mean_ideb_diff_b_minus_a, 0.32);
  assert.equal(summary.baseline_2023.mean_math_diff_b_minus_a, 13.48);
  assert.equal(summary.baseline_2023_common_with_2025.pair_count, 40);
  assert.equal(
    summary.baseline_2023_common_with_2025.mean_ideb_diff_b_minus_a,
    0.27,
  );
  assert.equal(
    summary.baseline_2023_common_with_2025.mean_math_diff_b_minus_a,
    12.02,
  );
  assert.equal(
    summary.baseline_2023_common_with_2025.mean_reading_diff_b_minus_a,
    6.18,
  );
  assert.equal(summary.followup_2025.scored_ideb_pairs, 40);
  assert.equal(summary.followup_2025.scored_math_pairs, 40);
  assert.equal(summary.followup_2025.scored_reading_pairs, 40);
  assert.equal(summary.followup_2025.mean_ideb_diff_b_minus_a, 0.36);
  assert.equal(summary.followup_2025.mean_math_diff_b_minus_a, 13.96);
  assert.equal(summary.followup_2025.mean_reading_diff_b_minus_a, 10.74);
  assert.equal(summary.followup_2025.b_wins_ideb, 31);
  assert.equal(summary.followup_2025.b_wins_math, 34);
  assert.equal(summary.followup_2025.b_wins_reading, 32);

  // Paired 2024 school-level context (only pairs where both schools report values).
  assert.equal(summary.context_2024.paired_ird_count, 31);
  assert.equal(summary.context_2024.mean_ird_a, 2.86);
  assert.equal(summary.context_2024.mean_ird_b, 3.22);
  assert.equal(summary.context_2024.paired_had_count, 45);
  assert.equal(summary.context_2024.mean_had_primary_a, 5.22);
  assert.equal(summary.context_2024.mean_had_primary_b, 6.41);

  // Half-day-only pairs (both schools < 7h daily) keep the same exam lead despite SA having slightly longer hours.
  const halfDay = pairs.filter(
    (p) => p.a.had_primary_2024 < 7 && p.b.had_primary_2024 < 7,
  );
  const hd = evaluateMatchedPairs(halfDay);
  assert.equal(hd.pair_count, 27);
  assert.equal(hd.followup_2025.scored_ideb_pairs, 24);
  assert.equal(hd.followup_2025.mean_math_diff_b_minus_a, 14.03);
  assert.equal(hd.followup_2025.mean_reading_diff_b_minus_a, 12.14);
  assert.ok(
    hd.context_2024.mean_had_primary_a > hd.context_2024.mean_had_primary_b,
  );
});

test("gap persists in schools with 2019 IDEB and under tighter matching calipers", () => {
  const pre2022Pairs = matchSchools(record, "SA", "SBC", { has2019Only: true });
  assert.equal(pre2022Pairs.length, 28);
  const leg = evaluateMatchedPairs(pre2022Pairs, { include2019: true });
  assert.equal(leg.pre_baseline_2019.mean_ideb_diff_b_minus_a, 0.61);
  assert.equal(leg.pre_baseline_2019.b_wins_math, null);
  assert.equal(leg.baseline_2023.mean_ideb_diff_b_minus_a, 0.38);
  assert.equal(leg.followup_2025.scored_ideb_pairs, 25);
  assert.equal(leg.followup_2025.mean_ideb_diff_b_minus_a, 0.44);
  assert.equal(leg.followup_2025.mean_math_diff_b_minus_a, 14.59);
  assert.equal(leg.followup_2025.mean_reading_diff_b_minus_a, 12.6);
  assert.equal(leg.context_2024.paired_ird_count, 28);

  // Tighter caliper: |ΔINSE| <= 0.10 and |ΔSize| <= 15%.
  const tightPairs = matchSchools(record, "SA", "SBC", {
    maxInseDiff: 0.1,
    maxSizeRatioDiff: 0.15,
  });
  assert.equal(tightPairs.length, 39);
  const tight = evaluateMatchedPairs(tightPairs);
  assert.equal(tight.followup_2025.scored_ideb_pairs, 35);
  assert.equal(tight.followup_2025.mean_ideb_diff_b_minus_a, 0.34);
  assert.equal(tight.followup_2025.mean_math_diff_b_minus_a, 13.19);
  assert.equal(tight.followup_2025.mean_reading_diff_b_minus_a, 10.18);
});

test("missing or negative values, self-matching, duplicate IDs, and manual pairs fail cleanly", () => {
  const brokenCity = structuredClone(record.cities.SA);
  brokenCity.annual["2023"].enrollments_regular_basic_total = 0;
  brokenCity.annual["2023"].enrollments_primary_early = -10;
  brokenCity.annual["2023"].enrollments_primary_late = 20;
  brokenCity.annual["2023"].primary_early_schools = 5;
  brokenCity.annual["2023"].primary_early_teachers = 0;
  brokenCity.annual["2023"].basic_education_ex_higher_brl = -100;
  const badOut = cityPerStudent(brokenCity, 2023);
  assert.equal(badOut.basic_ex_higher_per_regular_student_brl, null);
  assert.equal(badOut.primary_12361_per_primary_student_brl, null);
  assert.equal(badOut.primary_students_per_school, null);
  assert.equal(badOut.primary_students_per_teacher, null);

  // Missing late-primary enrollment must not silently coerce to 0.
  const missingLate = structuredClone(record.cities.SA);
  missingLate.annual["2023"].enrollments_primary_late = null;
  assert.equal(
    cityPerStudent(missingLate, 2023).primary_12361_per_primary_student_brl,
    null,
  );

  // Synthetic -0 normalizes to +0.
  const negZero = structuredClone(record.cities.SA);
  negZero.annual["2019"].other_basic_and_admin_brl = -0;
  assert.equal(
    Object.is(
      cityPerStudent(negZero, 2019).other_basic_and_admin_share_pct,
      -0,
    ),
    false,
  );

  assert.equal(cityPerStudent(record.cities.SA, 1999), null);

  const empty = evaluateMatchedPairs([]);
  assert.equal(empty.pair_count, 0);
  assert.equal(empty.followup_2025, null);

  // Manual pairs without precomputed diff fields still compute balance cleanly.
  const manual = evaluateMatchedPairs([
    { a: record.schools[0], b: record.schools[70] },
  ]);
  assert.ok(Number.isFinite(manual.balance.max_abs_inse_diff));
  assert.ok(Number.isFinite(manual.balance.max_size_ratio_diff));

  assert.throws(() => compareCities(record, "SA", "NOPE"), /Unknown city code/);
  assert.throws(() => matchSchools(record, "SA", "SA"), /against itself/);
  assert.throws(
    () => matchSchools(record, "SA", "SBC", { maxInseDiff: 0 }),
    /Invalid maxInseDiff/,
  );
  assert.throws(
    () => matchSchools(record, "SA", "SBC", { maxSizeRatioDiff: 1.5 }),
    /Invalid maxSizeRatioDiff/,
  );

  const dup = structuredClone(record);
  dup.schools.push({ ...dup.schools[0] });
  assert.throws(() => matchSchools(dup, "SA", "SBC"), /Duplicate school id/);
});
