// Fixed public rules that point at town hall agreements worth checking. They
// read what the government itself recorded. They never prove a loss.
export const signals = ["default", "rejected", "stalled", "suspended"];
export const patience = 5;
const direct = {
  INADIMPLENTE: "default",
  "PRESTAÇÃO DE CONTAS REJEITADA": "rejected",
  "INADIMPLÊNCIA SUSPENSA": "suspended",
};
const waiting = new Set([
  "AGUARDANDO PRESTAÇÃO DE CONTAS",
  "PRESTAÇÃO DE CONTAS ENVIADA PARA ANÁLISE",
  "PRESTAÇÃO DE CONTAS EM ANÁLISE",
  "PRESTAÇÃO DE CONTAS EM COMPLEMENTAÇÃO",
  "PRESTAÇÃO DE CONTAS INICIADA POR ANTECIPAÇÃO",
]);
export const limit = (date) => +date.slice(0, 4) - patience + date.slice(4);

// `date` is the day of the government file, so a result can be repeated.
export function signal({ status, released, end }, date) {
  if (!(released > 0)) return null;
  if (direct[status]) return direct[status];
  return waiting.has(status) && end && end < limit(date) ? "stalled" : null;
}

export const periods = ["before 2000", "2000", "2010", "2020"];
export const period = (end) =>
  !end || end < "2000" ? periods[0] : end.slice(0, 3) + "0";

const blank = () => ({
  agreements: 0,
  released: 0,
  alerts: 0,
  amount: 0,
});
export function add(total, more) {
  for (const key in blank()) total[key] += more[key];
  return total;
}

// A short piece of text can keep the whole block it was cut from in memory.
const copy = (value) => JSON.parse(JSON.stringify(value));

// What changed since the last file is kept for each state. A missing `from`
// means a new alert. A missing `to` means the file no longer lists it.
// Gathers one file into totals for each town and the list of each state.
export function collector(date, old = {}) {
  const towns = {},
    states = {},
    totals = {
      ...blank(),
      signals: Object.fromEntries(signals.map((k) => [k, [0, 0]])),
      periods: Object.fromEntries(periods.map((k) => [k, 0])),
    },
    before = new Map();
  for (const [state, { alerts }] of Object.entries(old))
    for (const alert of alerts) before.set(alert.number, { state, ...alert });
  const known = before.size > 0,
    changes = {};
  const change = (state, entry) => (changes[state] ??= []).push(copy(entry));
  return {
    take(row) {
      const town = (towns[row.town] ??= {
        name: copy(row.name),
        state: row.state,
        ...blank(),
      });
      const kind = signal(row, date);
      const one = {
        agreements: 1,
        released: row.released,
        alerts: kind ? 1 : 0,
        amount: kind ? row.released : 0,
      };
      add(town, one);
      add(totals, one);
      const was = before.get(row.number);
      before.delete(row.number);
      const base = { number: row.number, town: row.town, date };
      if (was && was.status !== row.status)
        change(row.state, { ...base, from: was.status, to: row.status });
      if (!was && kind && known)
        change(row.state, { ...base, from: null, to: row.status });
      if (!kind) return;
      totals.signals[kind][0]++;
      totals.signals[kind][1] += row.released;
      totals.periods[period(row.end)]++;
      const { name, state, ...alert } = row;
      (states[state] ??= []).push(copy({ ...alert, signal: kind }));
    },
    finish() {
      for (const { state, number, town, status } of before.values())
        change(state, { number, town, date, from: status, to: null });
      const recent = (a, b) => (b.end ?? "").localeCompare(a.end ?? "");
      return {
        index: { date, totals, towns },
        states: Object.fromEntries(
          [...new Set(Object.values(towns).map((t) => t.state))].map((k) => [
            k,
            {
              alerts: (states[k] ?? []).sort(recent),
              // The table row in the database has a size limit.
              changes: [
                ...(changes[k] ?? []),
                ...(old[k]?.changes ?? []),
              ].slice(0, 500),
            },
          ]),
        ),
      };
    },
  };
}

export function byState(towns) {
  const list = {};
  for (const town of Object.values(towns)) {
    const row = (list[town.state] ??= {
      state: town.state,
      towns: 0,
      ...blank(),
    });
    row.towns++;
    add(row, town);
  }
  return Object.values(list).sort((a, b) => a.state.localeCompare(b.state));
}

// What one page needs. The index carries no agreement, only totals.
export function alertsView({ index, checked, list, town, back }) {
  const { date, totals, towns } = index;
  const named = (codes) =>
    Object.fromEntries(
      codes.filter((c) => towns[c]).map((c) => [c, towns[c].name]),
    );
  const base = { date, checked };
  if (town)
    return {
      ...base,
      town: { code: town, ...towns[town] },
      alerts: list.alerts.filter((a) => a.town === town),
      changes: list.changes.filter((c) => c.town === town),
      names: named([town]),
      back: back && {
        ...back,
        payments: back.payments.filter((p) => p.code === town),
      },
    };
  if (list) {
    const inside = Object.entries(towns).filter(
      ([, t]) => t.state === list.state,
    );
    const changes = list.changes.slice(0, 30);
    return {
      ...base,
      state: byState(Object.fromEntries(inside))[0],
      towns: inside
        .map(([code, { name, agreements, alerts, amount }]) => ({
          code,
          name,
          agreements,
          alerts,
          amount,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
      changes,
      names: named(changes.map((c) => c.town)),
    };
  }
  return { ...base, totals, states: byState(towns), back };
}
