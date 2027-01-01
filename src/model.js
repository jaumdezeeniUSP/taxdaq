import catalog from "../data/catalog.json" with { type: "json" };
export const names = catalog,
  codes = Object.keys(catalog).sort((a, b) =>
    names[a].name.localeCompare(names[b].name, "en"),
  );
export const slug = (k) =>
  names[k].name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const link = (k) => "/countries/" + slug(k);
export const sign = (cur) =>
  ({
    BRL: "R$",
    USD: "$",
    CAD: "$",
    MXN: "$",
    JPY: "¥",
    CNY: "¥",
    GBP: "£",
    EUR: "€",
    INR: "₹",
    KRW: "₩",
  })[cur] || cur + " ";
const formats = {},
  boundaries = {};
// Locate the actual start and end of the local calendar day. A DST clock
// change must never cause the accumulating estimate to run backwards.
function localDate(ms, fmt) {
  const p = Object.fromEntries(
    fmt.formatToParts(ms).map((x) => [x.type, x.value]),
  );
  return Date.UTC(+p.year, +p.month - 1, +p.day);
}
function boundary(ms, fmt) {
  let lo = ms - 16 * 3600000,
    hi = ms + 16 * 3600000;
  while (hi - lo > 60000) {
    let mid = Math.floor((lo + hi) / 120000) * 60000;
    if (localDate(mid, fmt) < ms) lo = mid;
    else hi = mid;
  }
  return hi;
}
export function time(t, code) {
  const zone = names[code].zone;
  const fmt = (formats[zone] ??= new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: zone,
  }));
  const { year, month, day, hour, minute, second } = Object.fromEntries(
    fmt.formatToParts(t).map((x) => [x.type, x.value]),
  );
  const start = Date.UTC(+year, 0, 1);
  const days = (Date.UTC(+year + 1, 0, 1) - start) / 864e5;
  const elapsed = (Date.UTC(+year, +month - 1, +day) - start) / 864e5;
  const midnight = start + elapsed * 864e5;
  if (boundaries[zone]?.midnight !== midnight) {
    boundaries[zone] = {
      midnight,
      from: boundary(midnight, fmt),
      to: boundary(midnight + 864e5, fmt),
    };
  }
  const { from, to } = boundaries[zone];
  const seconds = (86400 * (t - from)) / (to - from);
  return {
    year,
    days,
    seconds,
    elapsed,
    stamp: hour + ":" + minute + ":" + second,
  };
}
// Calendar-aligned proration. Feb 29 has no counterpart in a non-leap
// comparison year, so hold the comparator at the end of February.
export function yearFractions({ year, days, seconds, elapsed }) {
  const y = Number(year);
  const priorDays = (Date.UTC(y, 0, 1) - Date.UTC(y - 1, 0, 1)) / 864e5;
  const partial = seconds / 86400;
  const current = (elapsed + partial) / days;
  const previous =
    days === 366 && elapsed === 59
      ? 59 / priorDays
      : (elapsed + partial + (elapsed >= 59 ? priorDays - days : 0)) /
        priorDays;
  return { current, previous };
}
export function ytdComparison(record, period) {
  const { current, previous } = yearFractions(period);
  return {
    amount: record.total * current,
    prior: record.prior == null ? null : record.prior * previous,
  };
}
export function clockAmounts(record, now, opened, code) {
  const { year, days, seconds, elapsed, stamp } = time(now, code);
  const rate = record.total / (days * 86400);
  const yearToDate = rate * (elapsed * 86400 + seconds);
  return {
    year,
    days,
    seconds,
    elapsed,
    stamp,
    rate,
    amounts: {
      today: rate * seconds,
      year: yearToDate,
      capita: record.population > 0 ? yearToDate / record.population : null,
      open: rate * Math.max(0, (now - opened) / 1000),
    },
  };
}
const cents = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
function progressive(schedule, base, credit, code) {
  const { brackets, quotas, offsets } = schedule;
  const index = Math.max(
    0,
    brackets.findLastIndex(([floor]) =>
      code === "MX" ? base >= floor : base > floor,
    ),
  );
  const [floor, rate] = brackets[index];
  // SAT publishes a fixed fee plus the excess over the inclusive lower limit.
  // Receita publishes an offset to subtract from tax at the top marginal rate.
  const before = quotas
    ? quotas[index] + Math.max(0, base - (floor || 0.01)) * rate
    : offsets
      ? base * rate - offsets[index]
      : brackets.reduce(
          (sum, [start, r], i) =>
            sum +
            Math.max(
              0,
              Math.min(base, brackets[i + 1]?.[0] ?? Infinity) - start,
            ) *
              r,
          0,
        );
  const tax = cents(Math.max(0, before - credit));
  return {
    index,
    rate,
    before: cents(before),
    credit: cents(Math.min(credit, before)),
    tax,
  };
}

export function incomeSchedule(code, p, gross) {
  let deduction = Math.min(p.deduction, gross),
    credit = 0,
    regionalCredit = 0;
  if (code === "BR") {
    deduction = Math.min(gross * 0.2, p.deduction);
    credit =
      gross <= 60000
        ? 2694.15
        : gross < 88200
          ? Math.max(0, 8429.73 - 0.095575 * gross)
          : 0;
  } else if (code === "CA") {
    const [[, eiCap, eiRate], [cppStart, cppEnd], [, secondCap, secondRate]] =
      p.payroll;
    const pensionable = Math.max(0, Math.min(gross, cppEnd) - cppStart);
    const baseCPP = pensionable * 0.0495;
    const ei = Math.min(eiCap, gross) * eiRate;
    deduction =
      pensionable * 0.01 +
      Math.max(0, Math.min(gross, secondCap) - cppEnd) * secondRate;
    const from = p.brackets[3][0],
      to = p.brackets[4][0];
    const taper = Math.max(
      0,
      Math.min(1, (gross - deduction - from) / (to - from)),
    );
    const basic =
      p.basicAmount[0] - (p.basicAmount[0] - p.basicAmount[1]) * taper;
    credit =
      p.brackets[0][1] *
      (basic + Math.min(p.employmentAmount, gross) + baseCPP + ei);
    regionalCredit =
      p.regional.brackets[0][1] * (p.regional.basicAmount + baseCPP + ei);
  } else if (code === "MX") {
    const s = p.subsidy;
    if (gross <= cents(s.ceiling * 12))
      credit = cents(s.januaryUMA * s.januaryRate) + 11 * cents(s.uma * s.rate);
  }
  const taxable = cents(Math.max(0, gross - deduction));
  const federal = progressive(p, taxable, credit, code);
  const regional = p.regional
    ? progressive(p.regional, taxable, regionalCredit, code)
    : null;
  return {
    deduction: cents(deduction),
    taxable,
    federal,
    regional,
    income: cents(federal.tax + (regional?.tax || 0)),
  };
}

// Rates in personal and product profiles use the pre-tax amount as their
// denominator. The salary basket already stores shares of the final price.
export const taxInPrice = (paid, rate) => (paid * rate) / (1 + rate);

// A state entry replaces only what differs from the default personal scenario.
export const forState = (p, state) => ({ ...p, ...p.states?.[state] });

export function calculate(code, p, gross, monthly, share) {
  const schedule = incomeSchedule(code, p, gross);
  const payroll = p.payroll.reduce(
    (s, [base, cap, r]) =>
      s + Math.max(0, Math.min(gross, cap ?? Infinity) - base) * r,
    0,
  );
  const indirect = taxInPrice(monthly * 12 * share, p.sales);
  const total = schedule.income + payroll + indirect;
  // Expenses already include sales tax. Round down to a spendable monthly cent.
  const available = Math.max(0, gross - schedule.income - payroll);
  const monthlyBudget = Math.floor((cents(available) * 100) / 12 + 1e-8) / 100;
  return {
    ...schedule,
    payroll,
    indirect,
    total,
    monthlyBudget,
    burden:
      gross > 0 && monthly <= monthlyBudget && total <= gross
        ? total / gross
        : null,
  };
}
export function compareScore(peers, key, row, lower) {
  if (peers.length < 2) return 50;
  let below = 0;
  for (const other of peers) {
    if (other === row) continue;
    if (other[key] === row[key]) below += 0.5;
    else if (lower ? other[key] > row[key] : other[key] < row[key]) below++;
  }
  return (100 * below) / (peers.length - 1);
}
