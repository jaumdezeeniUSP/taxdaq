// Loan math adapted from Raio-x do empréstimo (https://github.com/jessianedholanda/raio-x-emprestimo, Apache 2.0).
// Flows are payments { t: months since the loan, v: amount }. Everything runs in the browser.

// Brazil's 2027 minimum wage (Decree 13,219/2026) less the 7.5% employee INSS.
export const MINIMUM_WAGE = 1743;
export const MINIMUM_NET = 1612.28;
const DAYS_IN_MONTH = 30.4375;
const sum = (flows) => flows.reduce((s, c) => s + c.v, 0);

// The monthly rate that discounts every payment back to the amount received.
// Stores round each installment to the cent, so half a cent apiece may be missing: 3 x R$333.33 for R$1,000.
export function monthlyRate(principal, flows) {
  const gap = (r) =>
    flows.reduce((s, c) => s + c.v / (1 + r) ** c.t, 0) - principal;
  if (!(principal > 0) || sum(flows) < principal - 0.005 * flows.length - 1e-9)
    return null;
  let low = 0,
    high = 1;
  while (gap(high) > 0 && high < 1e4) high *= 2;
  if (gap(high) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const middle = (low + high) / 2;
    if (gap(middle) > 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

// What is still due, discounted at a monthly rate to month "at".
export const payoff = (due, at, rate) =>
  due.reduce((s, c) => s + c.v / (1 + rate) ** (c.t - at), 0);

// The rate found from the money received includes tax and fees, so the contract's rate cannot be higher.
// The margin of 0.05 points covers rounding in the contract and in the installments.
export const validContractRate = (rate, effective) =>
  rate >= 0 && rate <= effective + 0.0005;

export function loanCost(principal, paid, due) {
  const rate = monthlyRate(principal, [...paid, ...due]);
  if (rate === null) return null;
  const last = paid.reduce((m, c) => Math.max(m, c.t), 0);
  const balance = payoff(due, last, rate);
  const paidTotal = sum(paid),
    total = paidTotal + sum(due);
  return {
    rate,
    yearly: (1 + rate) ** 12 - 1,
    paid: paidTotal,
    total,
    interest: Math.max(0, total - principal),
    remaining: total - paidTotal,
    last,
    balance,
    interestPaid: Math.min(
      paidTotal,
      Math.max(0, paidTotal - (principal - balance)),
    ),
  };
}

// Rebuild every installment from one known installment. "falling" is SAC, "equal" is Price.
// During a grace period, interest is either paid monthly (interestOnly) or added to the debt.
export function schedule({
  kind,
  principal,
  count,
  installment,
  paid = 0,
  grace = 0,
  interestOnly = false,
}) {
  if (!(principal > 0 && count > 0) || installment < principal / count - 0.005)
    return null;
  const debt = (i) => (interestOnly ? principal : principal * (1 + i) ** grace);
  const at = (i, k) =>
    kind === "falling"
      ? debt(i) / count + (i * debt(i) * (count - k + 1)) / count
      : i < 1e-12
        ? debt(i) / count
        : (debt(i) * i) / (1 - (1 + i) ** -count);
  const known = Math.max(1, paid);
  let low = 0,
    high = 1;
  while (at(high, known) < installment && high < 1e4) high *= 2;
  for (let q = 0; q < 200; q++) {
    const middle = (low + high) / 2;
    if (at(middle, known) < installment) low = middle;
    else high = middle;
  }
  const rate = (low + high) / 2;
  return {
    rate,
    grace: interestOnly
      ? Array.from({ length: grace }, (_, x) => ({
          t: x + 1,
          v: rate * principal,
        }))
      : [],
    installments: Array.from({ length: count }, (_, x) => ({
      t: x + 1 + grace,
      v: kind === "falling" ? at(rate, x + 1) : installment,
    })),
  };
}

const day = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
export function addMonths(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last)))
    .toISOString()
    .slice(0, 10);
}

// Payments typed one by one: rows of { date, value, covers }, where covers is how many installments it settled.
export function paymentHistory({ rows, start, count }) {
  const typed = rows.filter((r) => r.value > 0);
  const dated = !!start && typed.length > 0 && typed.every((r) => r.date);
  const list = (
    dated ? [...typed].sort((a, b) => a.date.localeCompare(b.date)) : typed
  ).map((r, i) => ({
    t: dated ? (day(r.date) - day(start)) / DAYS_IN_MONTH : i + 1,
    v: r.value,
    covers: r.covers === 0 ? 0 : Math.max(1, Math.round(r.covers || 1)),
  }));
  const covered = list.reduce((s, r) => s + r.covers, 0);
  const normal = list.filter((r) => r.covers === 1);
  const times = (v) => normal.filter((r) => r.v === v).length;
  return {
    list,
    dated,
    covered,
    left: count - covered,
    usual: normal.reduce((m, r) => (!m || times(r.v) >= times(m) ? r.v : m), 0),
    incomplete: typed.some((r) => r.date) && !dated,
  };
}

// Turn the form into paid and due flows, or { error }.
export function readLoan(f) {
  const { kind, principal, installment } = f;
  const count = Math.round(f.count);
  if (!(principal > 0)) return { error: "principal" };
  if (!(count > 0 && count <= 600)) return { error: "count" };
  if (kind !== "custom") {
    const settled = Math.round(f.paid || 0);
    if (!(installment > 0)) return { error: "installment" };
    if (settled > count) return { error: "paid", settled, count };
    const plan = schedule({
      kind,
      principal,
      count,
      installment,
      paid: settled,
      grace: f.first - 1,
      interestOnly: f.interestOnly,
    });
    if (!plan || (kind === "falling" && plan.rate < 1e-9))
      return { error: kind === "falling" ? "falling" : "low", count };
    const before = plan.installments.slice(0, settled),
      after = plan.installments.slice(settled);
    return {
      principal,
      count,
      settled,
      graceInterest: plan.grace[0]?.v || 0,
      paid: settled ? [...plan.grace, ...before] : [],
      due: settled ? after : [...plan.grace, ...after],
    };
  }
  const h = paymentHistory({ rows: f.rows, start: f.start, count });
  if (!h.list.length) return { error: "rows" };
  if (h.list.some((r) => r.t <= 0)) return { error: "dates" };
  if (h.left < 0) return { error: "covered", settled: h.covered, count };
  const next = f.next > 0 ? f.next : h.usual;
  if (h.left > 0 && !(next > 0)) return { error: "next" };
  const last = Math.max(...h.list.map((r) => r.t));
  let t = last + 1;
  if (h.dated) {
    t = f.firstDate ? (day(f.firstDate) - day(f.start)) / DAYS_IN_MONTH : 1;
    while (t <= last + 0.25) t++;
  }
  return {
    principal,
    count,
    settled: h.covered,
    graceInterest: 0,
    paid: h.list,
    due: Array.from({ length: h.left }, (_, j) => ({ t: t + j, v: next })),
  };
}

// Calendar days of take-home pay, with twelve monthly salaries over 365 days.
// Round each amount independently so financing terms cannot change the cash price.
export function installmentDays({ price, total, salary }) {
  if (![price, total, salary].every((v) => v > 0)) return null;
  const perDay = (salary * 12) / 365;
  return {
    cashDays: Math.round(price / perDay),
    totalDays: Math.round(total / perDay),
    extraDays: Math.round(Math.max(0, total - price) / perDay),
  };
}

// The CDI typed in the form, as a yearly rate. Only an empty field uses the published one. Null means invalid.
export function yearlyCdi(raw, typed, published) {
  if (!String(raw ?? "").trim()) return published / 100;
  return typed >= 0 && typed <= 100 ? typed / 100 : null;
}

// Month-end deposits at 100% of the CDI, after Brazil's 22.5% to 15% income tax on the yield.
export function saved(deposit, months, cdi) {
  const i = (1 + cdi) ** (1 / 12) - 1;
  let total = 0;
  for (let k = 0; k < months; k++) {
    const days = k * DAYS_IN_MONTH;
    const tax =
      days <= 180 ? 0.225 : days <= 360 ? 0.2 : days <= 720 ? 0.175 : 0.15;
    total += deposit * (1 + ((1 + i) ** k - 1) * (1 - tax));
  }
  return total;
}
export function monthsToSave(target, deposit, cdi) {
  if (!(deposit > 0)) return null;
  for (let n = 1; n <= 600; n++) if (saved(deposit, n, cdi) >= target) return n;
  return null;
}

// One person saves, the other borrows. Snapshots at the start, midway, and when each one finishes.
export function savingFrames({
  principal,
  deposit,
  months,
  term,
  cdi,
  rate,
  flows,
  total,
}) {
  const half = Math.round(Math.min(months, term) / 2);
  return [...new Set([0, half, months, term])]
    .sort((a, b) => a - b)
    .map((t) => ({
      t,
      debt:
        t >= term
          ? 0
          : flows.reduce(
              (s, c) =>
                s + (c.t > t + 0.01 ? c.v / (1 + rate) ** (c.t - t) : 0),
              0,
            ),
      paid:
        t >= term
          ? total
          : flows.reduce((s, c) => s + (c.t <= t + 0.01 ? c.v : 0), 0),
      saved:
        t >= months ? principal : Math.min(principal, saved(deposit, t, cdi)),
      bought: t >= months,
      over: t >= term,
    }));
}

// The yearly rate that breaks even when some of 24 equal borrowers repay nothing.
export const breakEven = (selic, defaults) =>
  (1 + selic) / (1 - defaults / 24) - 1;
