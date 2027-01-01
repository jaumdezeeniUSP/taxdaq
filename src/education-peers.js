const isFiniteNum = (value) =>
  typeof value === "number" && Number.isFinite(value);
const isNonNegative = (value) => isFiniteNum(value) && value >= 0;
const isPositive = (value) => isFiniteNum(value) && value > 0;
const isValidSchoolId = (value) =>
  (typeof value === "number" && Number.isFinite(value)) ||
  (typeof value === "string" && value.trim().length > 0);

const roundTo = (value, digits = 2) => {
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
};

function compareIds(a, b) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

// Per-student spending and staffing ratios for one city and calendar year.
// Returns null for any metric whose numerator is negative or missing, or whose
// denominator is missing or non-positive.
export function cityPerStudent(city, year) {
  const row = city?.annual?.[String(year)];
  if (!row) return null;

  const regTotal = row.enrollments_regular_basic_total;
  const hasPrimaryParts =
    isNonNegative(row.enrollments_primary_early) &&
    isNonNegative(row.enrollments_primary_late);
  const primaryTotal = hasPrimaryParts
    ? row.enrollments_primary_early + row.enrollments_primary_late
    : null;

  const basicExHigherPerStudent =
    isNonNegative(row.basic_education_ex_higher_brl) && isPositive(regTotal)
      ? roundTo(row.basic_education_ex_higher_brl / regTotal, 2)
      : null;

  const primary12361PerStudent =
    isNonNegative(row.primary_12361_brl) && isPositive(primaryTotal)
      ? roundTo(row.primary_12361_brl / primaryTotal, 2)
      : null;

  const directBasicPerStudent =
    isNonNegative(row.primary_12361_brl) &&
    isNonNegative(row.early_childhood_12365_brl) &&
    isPositive(regTotal)
      ? roundTo(
          (row.primary_12361_brl + row.early_childhood_12365_brl) / regTotal,
          2,
        )
      : null;

  const primaryStudentsPerSchool =
    isNonNegative(row.enrollments_primary_early) &&
    isPositive(row.primary_early_schools)
      ? roundTo(row.enrollments_primary_early / row.primary_early_schools, 1)
      : null;

  const primaryStudentsPerTeacher =
    isNonNegative(row.enrollments_primary_early) &&
    isPositive(row.primary_early_teachers)
      ? roundTo(row.enrollments_primary_early / row.primary_early_teachers, 1)
      : null;

  const otherBasicAdminSharePct =
    isFiniteNum(row.other_basic_and_admin_brl) &&
    isPositive(row.basic_education_ex_higher_brl)
      ? roundTo(
          (100 * row.other_basic_and_admin_brl) /
            row.basic_education_ex_higher_brl,
          1,
        )
      : null;

  return {
    year: Number(year),
    enrollments_regular_basic_total: isPositive(regTotal) ? regTotal : null,
    enrollments_primary_total: isPositive(primaryTotal) ? primaryTotal : null,
    basic_ex_higher_per_regular_student_brl: basicExHigherPerStudent,
    primary_12361_per_primary_student_brl: primary12361PerStudent,
    direct_primary_and_early_per_regular_student_brl: directBasicPerStudent,
    primary_students_per_school: primaryStudentsPerSchool,
    primary_students_per_teacher: primaryStudentsPerTeacher,
    other_basic_and_admin_share_pct: otherBasicAdminSharePct,
  };
}

// Compare two neighboring municipalities across spending years, family income,
// public-school socioeconomic index, and every shared primary exam cycle.
export function compareCities(record, codeA, codeB) {
  const cityA = record?.cities?.[codeA];
  const cityB = record?.cities?.[codeB];
  if (!cityA) throw new Error(`Unknown city code: ${codeA}`);
  if (!cityB) throw new Error(`Unknown city code: ${codeB}`);

  const years = Object.keys(cityA.annual ?? {})
    .filter((y) => cityB.annual?.[y])
    .sort((a, b) => Number(a) - Number(b));

  const spendingByYear = years.map((yr) => {
    const a = cityPerStudent(cityA, yr);
    const b = cityPerStudent(cityB, yr);
    const basicDiffPct =
      isPositive(a?.basic_ex_higher_per_regular_student_brl) &&
      isPositive(b?.basic_ex_higher_per_regular_student_brl)
        ? roundTo(
            (100 *
              (b.basic_ex_higher_per_regular_student_brl -
                a.basic_ex_higher_per_regular_student_brl)) /
              a.basic_ex_higher_per_regular_student_brl,
            1,
          )
        : null;
    const primaryDiffPct =
      isPositive(a?.primary_12361_per_primary_student_brl) &&
      isPositive(b?.primary_12361_per_primary_student_brl)
        ? roundTo(
            (100 *
              (b.primary_12361_per_primary_student_brl -
                a.primary_12361_per_primary_student_brl)) /
              a.primary_12361_per_primary_student_brl,
            1,
          )
        : null;
    return {
      year: Number(yr),
      [codeA]: a,
      [codeB]: b,
      basic_ex_higher_diff_pct_b_vs_a: basicDiffPct,
      primary_12361_diff_pct_b_vs_a: primaryDiffPct,
    };
  });

  const examYears = Object.keys(cityA.exams_primary_early ?? {})
    .filter((y) => cityB.exams_primary_early?.[y])
    .sort((a, b) => Number(a) - Number(b));

  const examsByCycle = examYears.map((yr) => {
    const ea = cityA.exams_primary_early[yr];
    const eb = cityB.exams_primary_early[yr];
    const idebDiff =
      isFiniteNum(ea?.ideb) && isFiniteNum(eb?.ideb)
        ? roundTo(eb.ideb - ea.ideb, 2)
        : null;
    const mathDiff =
      isFiniteNum(ea?.math_saeb) && isFiniteNum(eb?.math_saeb)
        ? roundTo(eb.math_saeb - ea.math_saeb, 2)
        : null;
    const readingDiff =
      isFiniteNum(ea?.reading_saeb) && isFiniteNum(eb?.reading_saeb)
        ? roundTo(eb.reading_saeb - ea.reading_saeb, 2)
        : null;
    const passDiff =
      isFiniteNum(ea?.pass_rate) && isFiniteNum(eb?.pass_rate)
        ? roundTo(eb.pass_rate - ea.pass_rate, 6)
        : null;
    return {
      year: Number(yr),
      [codeA]: ea,
      [codeB]: eb,
      ideb_diff_b_minus_a: idebDiff,
      math_diff_b_minus_a: mathDiff,
      reading_diff_b_minus_a: readingDiff,
      pass_rate_diff_b_minus_a: passDiff,
    };
  });

  // Require every shared exam cycle to be complete and positive so a missing
  // cycle can never silently pass as a full sweep.
  const bLeadsEveryCycle =
    examsByCycle.length > 0 &&
    examsByCycle.every(
      (c) =>
        c.ideb_diff_b_minus_a !== null &&
        c.math_diff_b_minus_a !== null &&
        c.reading_diff_b_minus_a !== null &&
        c.ideb_diff_b_minus_a > 0 &&
        c.math_diff_b_minus_a > 0 &&
        c.reading_diff_b_minus_a > 0,
    );

  const incA = cityA.household_income_per_capita_2022_brl;
  const incB = cityB.household_income_per_capita_2022_brl;
  const inse21A = cityA.municipal_inse?.["2021"]?.mean_inse;
  const inse21B = cityB.municipal_inse?.["2021"]?.mean_inse;
  const inse23A = cityA.municipal_inse?.["2023"]?.mean_inse;
  const inse23B = cityB.municipal_inse?.["2023"]?.mean_inse;

  return {
    pair: [codeA, codeB],
    income_and_inse: {
      household_income_2022_diff_pct_b_vs_a:
        isPositive(incA) && isPositive(incB)
          ? roundTo((100 * (incB - incA)) / incA, 1)
          : null,
      inse_2021_diff_b_minus_a:
        isFiniteNum(inse21A) && isFiniteNum(inse21B)
          ? roundTo(inse21B - inse21A, 2)
          : null,
      inse_2023_diff_b_minus_a:
        isFiniteNum(inse23A) && isFiniteNum(inse23B)
          ? roundTo(inse23B - inse23A, 2)
          : null,
    },
    spending_by_year: spendingByYear,
    exams_by_cycle: examsByCycle,
    b_leads_ideb_math_reading_every_cycle: bLeadsEveryCycle,
  };
}

// Match individual municipal schools one-to-one using only the 2023 student
// socioeconomic index and respondent count. Exam outcomes are never read during
// matching, so selection cannot leak 2025 results.
export function matchSchools(record, codeA, codeB, options = {}) {
  if (codeA === codeB) {
    throw new Error(`Cannot match a city against itself: ${codeA}`);
  }
  const maxInseDiff =
    options.maxInseDiff ?? record?.matching_rules?.max_inse_diff ?? 0.15;
  const maxSizeRatioDiff =
    options.maxSizeRatioDiff ??
    record?.matching_rules?.max_cohort_size_ratio_diff ??
    0.2;
  const has2019Only = options.has2019Only ?? false;

  if (!isPositive(maxInseDiff)) {
    throw new Error(`Invalid maxInseDiff: ${maxInseDiff}`);
  }
  if (!isPositive(maxSizeRatioDiff) || maxSizeRatioDiff > 1) {
    throw new Error(`Invalid maxSizeRatioDiff: ${maxSizeRatioDiff}`);
  }

  const schools = Array.isArray(record?.schools) ? record.schools : [];
  const eligible = (code) => {
    const seen = new Set();
    const out = [];
    for (const s of schools) {
      if (s?.city_code !== code) continue;
      if (!isValidSchoolId(s.id)) continue;
      const key = String(s.id);
      if (seen.has(key)) {
        throw new Error(`Duplicate school id ${s.id} in city ${code}`);
      }
      seen.add(key);
      if (!isFiniteNum(s.inse_2023) || !isPositive(s.inse_respondents_2023)) {
        continue;
      }
      if (has2019Only && s.has_2019_ideb !== true) continue;
      out.push(s);
    }
    return out;
  };

  const listA = eligible(codeA).sort(
    (x, y) =>
      x.inse_respondents_2023 - y.inse_respondents_2023 ||
      x.inse_2023 - y.inse_2023 ||
      compareIds(x.id, y.id),
  );
  const listB = eligible(codeB);
  const usedB = new Set();
  const pairs = [];

  for (const a of listA) {
    let best = null;
    let bestDist = Number.POSITIVE_INFINITY;
    let bestInseDiff = null;
    let bestSizeRatio = null;

    for (const b of listB) {
      const bKey = String(b.id);
      if (usedB.has(bKey)) continue;
      const dInse = Math.abs(a.inse_2023 - b.inse_2023);
      const dSize =
        Math.abs(a.inse_respondents_2023 - b.inse_respondents_2023) /
        Math.max(a.inse_respondents_2023, b.inse_respondents_2023);
      if (dInse > maxInseDiff + 1e-12 || dSize > maxSizeRatioDiff + 1e-12) {
        continue;
      }
      const dist = dInse / maxInseDiff + dSize / maxSizeRatioDiff;
      if (
        dist < bestDist - 1e-12 ||
        (Math.abs(dist - bestDist) <= 1e-12 &&
          best &&
          compareIds(b.id, best.id) < 0)
      ) {
        best = b;
        bestDist = dist;
        bestInseDiff = dInse;
        bestSizeRatio = dSize;
      }
    }

    if (best) {
      usedB.add(String(best.id));
      pairs.push({
        a,
        b: best,
        abs_inse_diff: roundTo(bestInseDiff, 4),
        size_ratio_diff: roundTo(bestSizeRatio, 4),
      });
    }
  }

  return pairs;
}

// Summarize covariate balance, 2023 vs. 2025 out-of-time exam gaps, and paired
// school-level teacher stability and daily school hours.
export function evaluateMatchedPairs(pairs, options = {}) {
  if (!Array.isArray(pairs) || pairs.length === 0) {
    return {
      pair_count: 0,
      balance: null,
      baseline_2023: null,
      followup_2025: null,
      context_2024: null,
    };
  }

  const summarizeCycle = (year) => {
    const ik = `ideb_${year}`;
    const mk = `math_${year}`;
    const rk = `reading_${year}`;
    const pk = `pass_rate_${year}`;

    const scoredIdeb = pairs.filter(
      ({ a, b }) => isFiniteNum(a?.[ik]) && isFiniteNum(b?.[ik]),
    );
    const scoredMath = pairs.filter(
      ({ a, b }) => isFiniteNum(a?.[mk]) && isFiniteNum(b?.[mk]),
    );
    const scoredRead = pairs.filter(
      ({ a, b }) => isFiniteNum(a?.[rk]) && isFiniteNum(b?.[rk]),
    );
    const scoredPass = pairs.filter(
      ({ a, b }) => isFiniteNum(a?.[pk]) && isFiniteNum(b?.[pk]),
    );

    const idebA = mean(scoredIdeb.map(({ a }) => a[ik]));
    const idebB = mean(scoredIdeb.map(({ b }) => b[ik]));
    const mathA = mean(scoredMath.map(({ a }) => a[mk]));
    const mathB = mean(scoredMath.map(({ b }) => b[mk]));
    const readA = mean(scoredRead.map(({ a }) => a[rk]));
    const readB = mean(scoredRead.map(({ b }) => b[rk]));
    const passA = mean(scoredPass.map(({ a }) => a[pk]));
    const passB = mean(scoredPass.map(({ b }) => b[pk]));

    return {
      year,
      scored_ideb_pairs: scoredIdeb.length,
      scored_math_pairs: scoredMath.length,
      scored_reading_pairs: scoredRead.length,
      scored_pass_pairs: scoredPass.length,
      mean_ideb_a: idebA !== null ? roundTo(idebA, 2) : null,
      mean_ideb_b: idebB !== null ? roundTo(idebB, 2) : null,
      mean_ideb_diff_b_minus_a:
        idebA !== null && idebB !== null ? roundTo(idebB - idebA, 2) : null,
      b_wins_ideb: scoredIdeb.length
        ? scoredIdeb.filter(({ a, b }) => b[ik] > a[ik]).length
        : null,
      a_wins_ideb: scoredIdeb.length
        ? scoredIdeb.filter(({ a, b }) => a[ik] > b[ik]).length
        : null,
      ties_ideb: scoredIdeb.length
        ? scoredIdeb.filter(({ a, b }) => a[ik] === b[ik]).length
        : null,
      mean_math_a: mathA !== null ? roundTo(mathA, 2) : null,
      mean_math_b: mathB !== null ? roundTo(mathB, 2) : null,
      mean_math_diff_b_minus_a:
        mathA !== null && mathB !== null ? roundTo(mathB - mathA, 2) : null,
      b_wins_math: scoredMath.length
        ? scoredMath.filter(({ a, b }) => b[mk] > a[mk]).length
        : null,
      mean_reading_a: readA !== null ? roundTo(readA, 2) : null,
      mean_reading_b: readB !== null ? roundTo(readB, 2) : null,
      mean_reading_diff_b_minus_a:
        readA !== null && readB !== null ? roundTo(readB - readA, 2) : null,
      b_wins_reading: scoredRead.length
        ? scoredRead.filter(({ a, b }) => b[rk] > a[rk]).length
        : null,
      mean_pass_rate_a: passA !== null ? roundTo(passA, 4) : null,
      mean_pass_rate_b: passB !== null ? roundTo(passB, 4) : null,
    };
  };

  // Compute covariate diffs from school objects directly if omitted on manual pairs.
  const absInseDiffs = pairs
    .map((p) =>
      isFiniteNum(p.abs_inse_diff)
        ? p.abs_inse_diff
        : isFiniteNum(p.a?.inse_2023) && isFiniteNum(p.b?.inse_2023)
          ? Math.abs(p.a.inse_2023 - p.b.inse_2023)
          : null,
    )
    .filter(isFiniteNum);

  const sizeRatioDiffs = pairs
    .map((p) =>
      isFiniteNum(p.size_ratio_diff)
        ? p.size_ratio_diff
        : isPositive(p.a?.inse_respondents_2023) &&
            isPositive(p.b?.inse_respondents_2023)
          ? Math.abs(p.a.inse_respondents_2023 - p.b.inse_respondents_2023) /
            Math.max(p.a.inse_respondents_2023, p.b.inse_respondents_2023)
          : null,
    )
    .filter(isFiniteNum);

  // Paired school-level teacher stability and daily school hours: only compare
  // pairs where both schools have reported values.
  const pairedIrd = pairs.filter(
    ({ a, b }) => isFiniteNum(a?.ird_2024) && isFiniteNum(b?.ird_2024),
  );
  const pairedHad = pairs.filter(
    ({ a, b }) =>
      isFiniteNum(a?.had_primary_2024) && isFiniteNum(b?.had_primary_2024),
  );

  const inseAs = pairs.map(({ a }) => a?.inse_2023).filter(isFiniteNum);
  const inseBs = pairs.map(({ b }) => b?.inse_2023).filter(isFiniteNum);
  const sizeAs = pairs
    .map(({ a }) => a?.inse_respondents_2023)
    .filter(isPositive);
  const sizeBs = pairs
    .map(({ b }) => b?.inse_respondents_2023)
    .filter(isPositive);

  const common2023And2025 = pairs.filter(
    ({ a, b }) =>
      isFiniteNum(a?.ideb_2023) &&
      isFiniteNum(b?.ideb_2023) &&
      isFiniteNum(a?.ideb_2025) &&
      isFiniteNum(b?.ideb_2025),
  );

  const summarizeSubset = (subset, year) => {
    const ik = `ideb_${year}`;
    const mk = `math_${year}`;
    const rk = `reading_${year}`;
    const idebA = mean(subset.map(({ a }) => a[ik]).filter(isFiniteNum));
    const idebB = mean(subset.map(({ b }) => b[ik]).filter(isFiniteNum));
    const mathA = mean(subset.map(({ a }) => a[mk]).filter(isFiniteNum));
    const mathB = mean(subset.map(({ b }) => b[mk]).filter(isFiniteNum));
    const readA = mean(subset.map(({ a }) => a[rk]).filter(isFiniteNum));
    const readB = mean(subset.map(({ b }) => b[rk]).filter(isFiniteNum));
    return {
      pair_count: subset.length,
      mean_ideb_diff_b_minus_a:
        idebA !== null && idebB !== null ? roundTo(idebB - idebA, 2) : null,
      mean_math_diff_b_minus_a:
        mathA !== null && mathB !== null ? roundTo(mathB - mathA, 2) : null,
      mean_reading_diff_b_minus_a:
        readA !== null && readB !== null ? roundTo(readB - readA, 2) : null,
    };
  };

  const include2019 = options.include2019 ?? false;
  const result = {
    pair_count: pairs.length,
    balance: {
      mean_inse_a: inseAs.length ? roundTo(mean(inseAs), 3) : null,
      mean_inse_b: inseBs.length ? roundTo(mean(inseBs), 3) : null,
      max_abs_inse_diff: absInseDiffs.length
        ? roundTo(Math.max(...absInseDiffs), 4)
        : null,
      mean_respondents_a: sizeAs.length ? roundTo(mean(sizeAs), 1) : null,
      mean_respondents_b: sizeBs.length ? roundTo(mean(sizeBs), 1) : null,
      max_size_ratio_diff: sizeRatioDiffs.length
        ? roundTo(Math.max(...sizeRatioDiffs), 4)
        : null,
    },
    baseline_2023: summarizeCycle(2023),
    baseline_2023_common_with_2025: summarizeSubset(common2023And2025, 2023),
    followup_2025: summarizeCycle(2025),
    context_2024: {
      paired_ird_count: pairedIrd.length,
      mean_ird_a: pairedIrd.length
        ? roundTo(mean(pairedIrd.map(({ a }) => a.ird_2024)), 2)
        : null,
      mean_ird_b: pairedIrd.length
        ? roundTo(mean(pairedIrd.map(({ b }) => b.ird_2024)), 2)
        : null,
      paired_had_count: pairedHad.length,
      mean_had_primary_a: pairedHad.length
        ? roundTo(mean(pairedHad.map(({ a }) => a.had_primary_2024)), 2)
        : null,
      mean_had_primary_b: pairedHad.length
        ? roundTo(mean(pairedHad.map(({ b }) => b.had_primary_2024)), 2)
        : null,
    },
  };

  if (include2019) {
    result.pre_baseline_2019 = summarizeCycle(2019);
  }
  return result;
}
