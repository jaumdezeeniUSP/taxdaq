import pisa from "../data/pisa.json" with { type: "json" };
import reviews from "../data/reviews.json" with { type: "json" };
import BR from "../data/BR.json" with { type: "json" };
import US from "../data/US.json" with { type: "json" };
import { indicator } from "./insights.js";
import { functions } from "./spending.js";

export { functions, pisa, reviews };

// Reference year for spending per person. Later IMF totals can be forecasts.
export const costYear = 2024;
const oldestResult = 2020;
const incomeBand = 0.4;
export const minimumPeers = 5;

// Only these functions have an outcome measured the same way across countries.
// We compare the digits the page shows, so equal figures count as a tie.
export const measured = {
  Healthcare: { field: "life", better: 1, digits: 1 },
  Education: { field: "pisa", better: 1, digits: 0 },
  "Public order and safety": { field: "safety", better: -1, digits: 1 },
};

export function outcome(code, area) {
  const { field, digits } = measured[area];
  for (let year = 2025; year >= oldestResult; year--) {
    const scores = year === pisa.year ? pisa.scores : {};
    const value =
      field === "pisa" ? scores[code] : indicator(code, year, field);
    if (value != null) return { value: +value.toFixed(digits), year };
  }
  return null;
}

// Whole purchasing power dollars per resident. The function shares come from
// the latest breakdown, and the total from the reference year.
export function costPerPerson(feed, code, area) {
  const mix = feed?.mix;
  if (!mix || mix.type) return null;
  const share = feed.years[costYear]?.pct;
  const income = indicator(code, costYear, "gdpp");
  if (!(share > 0) || !(income > 0)) return null;
  const weight = mix.weights[functions.indexOf(area)];
  return weight > 0 ? Math.round((share * weight * income) / 1e4) : null;
}

// Peers have a similar income. A "better" peer spends less and gets a better
// result. A "worse" one spends more and gets a worse result.
export function portfolio(spending, code) {
  const own = spending[code];
  if (!own?.mix || own.mix.type) return null;
  const income = indicator(code, costYear, "gdpp");
  if (!(income > 0) || !(own.years[costYear]?.pct > 0)) return null;
  const similar = Object.keys(spending).filter(
    (k) =>
      k !== code &&
      Math.abs(indicator(k, costYear, "gdpp") / income - 1) <= incomeBand,
  );
  const areas = Object.entries(measured).map(([area, { better }]) => {
    const cost = costPerPerson(own, code, area);
    const result = outcome(code, area);
    const peers = [];
    if (cost != null && result)
      for (const k of similar) {
        const other = costPerPerson(spending[k], k, area);
        const reached = outcome(k, area);
        if (other == null || !reached) continue;
        const gain = better * (reached.value - result.value);
        peers.push({
          code: k,
          cost: other,
          ...reached,
          verdict:
            other < cost && gain > 0
              ? "better"
              : other > cost && gain < 0
                ? "worse"
                : null,
        });
      }
    peers.sort((a, b) => better * (b.value - a.value));
    return {
      area,
      cost,
      // The three figures behind the cost, so the page can show the arithmetic.
      factors: {
        income,
        spending: own.years[costYear].pct,
        weight: own.mix.weights[functions.indexOf(area)],
      },
      ...result,
      peers,
    };
  });
  return { year: costYear, mixYear: own.mix.year, areas };
}

// All levels of government in calendar 2025. Both accounts count depreciation
// as a cost and add net investment, so new assets never include replacements.
export function returns(code) {
  const profile = { BR, US }[code];
  if (!profile) return null;
  const { spending, capital } = profile;
  const item = (name) => spending.items.find(([label]) => label === name)?.[1];
  const total = capital?.total ?? spending.total;
  const interest = item("Debt interest") ?? item("Interest payments");
  const wear = capital?.consumption ?? item("Consumption of fixed capital");
  const added = capital ? capital.gross - wear : item("Net investment");
  const rest = total - interest - wear - added;
  return {
    year: 2025,
    ratio: interest / added,
    amounts: { rest, interest, wear, added },
    // The order also places the coins, so new assets come last.
    parts: Object.entries({ rest, interest, wear, added }).map(
      ([key, value]) => ({ key, share: (100 * value) / total }),
    ),
  };
}

// Turn percentages into 100 whole coins without losing or adding one.
export function coins(parts) {
  const whole = parts.map(({ share }) => Math.floor(share));
  const missing = 100 - whole.reduce((a, b) => a + b, 0);
  parts
    .map(({ share }, i) => [share - whole[i], i])
    .sort(([a], [b]) => b - a)
    .slice(0, missing)
    .forEach(([, i]) => whole[i]++);
  return parts.flatMap(({ key }, i) => Array(whole[i]).fill(key));
}

export function reviewCounts(code) {
  if (code === "US")
    return reviews.US.map(({ area, open, short, report }) => ({
      area,
      short,
      count: open,
      url: "https://www.gao.gov/products/" + report,
    })).sort((a, b) => b.count - a.count);
  if (code !== "BR") return null;
  return functions
    .map((area) => ({
      area,
      count: reviews.BR.filter((r) => r.area === area).length,
    }))
    .sort((a, b) => b.count - a.count);
}

export const cmap =
  "https://www.gov.br/planejamento/pt-br/assuntos/avaliacao-de-politicas-publicas/conselho-de-monitoramento-e-avaliacao-de-politicas-publicas-cmap/avaliacoes";

// Agency names match the list on FOIA.gov.
const agencies = {
  ...Object.fromEntries(reviews.US.map((r) => [r.area, r.agency])),
  "Recreation, culture and religion": "Department of the Interior",
};
const programs = {
  BR: {
    Defense: [
      "Programa FX-2 (caças Gripen)",
      "Programa de Desenvolvimento de Submarinos (PROSUB)",
      "Sistema Integrado de Monitoramento de Fronteiras (SISFRON)",
    ],
    "Public order and safety": [
      "Fundo Nacional de Segurança Pública (FNSP)",
      "Sistema Penitenciário Federal",
    ],
  },
  US: {
    "General public services": [
      "Earned Income Tax Credit",
      "State and Local Fiscal Recovery Funds",
    ],
    Defense: ["F-35 program", "Military housing privatization", "TRICARE"],
    "Public order and safety": [
      "COPS Hiring Program",
      "Byrne Justice Assistance Grants",
      "Crime Victims Fund",
    ],
    "Economic affairs": [
      "Highway Safety Improvement Program",
      "Airport Improvement Program",
      "Capital Investment Grants for transit",
    ],
    Environment: [
      "Superfund",
      "Drinking Water State Revolving Fund",
      "Brownfields program",
    ],
    "Housing and community amenities": [
      "Housing Choice Vouchers",
      "Community Development Block Grants",
      "Public Housing Capital Fund",
    ],
    Healthcare: [
      "Medicaid",
      "Medicare Advantage",
      "Health Center Program",
      "Children’s Health Insurance Program",
    ],
    "Recreation, culture and religion": [
      "National Park Service deferred maintenance",
      "Land and Water Conservation Fund",
    ],
    // Most other programs are moving to six other departments.
    Education: ["Federal Pell Grants", "Federal Work-Study"],
    "Social protection": [
      "Supplemental Security Income",
      "Social Security Disability Insurance",
      "Ticket to Work",
    ],
  },
};

// Evaluated programs come first. The file lists the newest evaluation first,
// so a program reviewed twice keeps only its latest report.
export function suggestions(code, area) {
  const evaluated = (code === "BR" ? reviews.BR : []).filter(
    (r) => r.area === area,
  );
  return [
    ...evaluated
      .filter((r, i) => evaluated.findIndex((o) => o.name === r.name) === i)
      .map(({ name, year, page }) => ({ name, year, url: cmap + "/" + page })),
    ...(programs[code]?.[area] ?? []).map((name) => ({ name })),
  ];
}

const DAY = 864e5;
const iso = (date) => date.toISOString().slice(0, 10);
// Fixed national dates plus the US Monday and Thursday holidays, on the day
// federal offices close. State and city holidays are outside this estimate.
export function holidays(code, year) {
  const on = (month, day) => new Date(Date.UTC(year, month - 1, day));
  if (code === "BR")
    return [
      [1, 1],
      [4, 21],
      [5, 1],
      [9, 7],
      [10, 12],
      [11, 2],
      [11, 15],
      [11, 20],
      [12, 25],
    ].map(([month, day]) => iso(on(month, day)));
  const nth = (month, weekday, n) => {
    const first = on(month, 1);
    return on(month, 1 + ((weekday - first.getUTCDay() + 7) % 7) + 7 * (n - 1));
  };
  const observed = (date) =>
    new Date(+date + ({ 0: DAY, 6: -DAY }[date.getUTCDay()] ?? 0));
  const memorial = nth(5, 1, 5).getUTCMonth() === 4 ? 5 : 4;
  return [
    ...[on(1, 1), on(6, 19), on(7, 4), on(11, 11), on(12, 25)].map(observed),
    // New Year’s Day can be observed on the last day of this year.
    observed(new Date(Date.UTC(year + 1, 0, 1))),
    nth(1, 1, 3),
    nth(2, 1, 3),
    nth(5, 1, memorial),
    nth(9, 1, 1),
    nth(10, 1, 2),
    nth(11, 4, 4),
  ].map(iso);
}

// A request sent on a day off is registered on the next working day.
// Brazil counts 20 calendar days from the working day after that and moves a
// deadline that falls on a day off. The US counts 20 working days.
export function answerDue(code, today) {
  const closed = new Set(
    [0, 1].flatMap((n) => holidays(code, Number(today.slice(0, 4)) + n)),
  );
  const works = (t) =>
    ![0, 6].includes(new Date(t).getUTCDay()) && !closed.has(iso(new Date(t)));
  const roll = (t) => {
    while (!works(t)) t += DAY;
    return t;
  };
  let at = roll(Date.parse(today + "T00:00:00Z"));
  if (code === "BR") return iso(new Date(roll(roll(at + DAY) + 19 * DAY)));
  for (let left = 20; left;) {
    at += DAY;
    if (works(at)) left--;
  }
  return iso(new Date(at));
}

export const channels = {
  BR: { name: "Fala.BR", url: "https://falabr.cgu.gov.br/" },
  US: { name: "FOIA.gov", url: "https://www.foia.gov/" },
};
export const agencyFor = (code, area) =>
  code === "US" ? agencies[area] : null;

// The letter uses the language of the government that has to answer it.
export function requestText(code, program, year) {
  if (code === "BR")
    return `Programa: ${program}

Com base na Lei nº 12.527/2011, solicito cópia destes documentos sobre o programa acima:

1. O documento que definiu a meta e o indicador de resultado para ${year}.
2. O relatório mais recente com o resultado medido e o valor executado em ${year}.
3. A avaliação, auditoria ou análise de custo-benefício mais recente.
4. O registro da decisão tomada depois dela: manter, corrigir ou encerrar.

Se algum destes documentos não existir, peço que a resposta diga isso expressamente. Se já estiver publicado, basta o link.

Peço o envio em formato digital aberto, no prazo do art. 11, § 1º, da mesma lei.`;
  return `Program: ${program}

Under the Freedom of Information Act, 5 U.S.C. § 552, I request copies of these records about the program above:

1. The document that set its goals and performance measures for fiscal year ${year}.
2. The latest report of measured results and actual spending for fiscal year ${year}.
3. The latest evaluation, audit or cost-benefit analysis.
4. The record of the decision that followed: keep, fix or end the program.

If a record does not exist, please say so. If it is already public, a link is enough.

Please send electronic copies and contact me before charging any fee.`;
}
