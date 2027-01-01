// Worked calculations behind the figures on the clock page. Each step is an
// operation on the previous result, so the list can be checked by hand.
// "=" repeats the running result. It never changes it.
import { spendingToDate } from "./spending.js";
import { spendingReports, signalYear } from "./spending-signals.js";
import { signals } from "./projection.js";
import { departments, bureaus } from "./feed.js";

export const links = {
  weo: ["IMF · WEO", "https://data.imf.org/en/datasets/IMF.RES:WEO"],
  oecd: [
    "OECD · Global Revenue Statistics",
    "https://www.oecd.org/en/data/datasets/global-revenue-statistics-database.html",
  ],
  tesouro: [
    "Tesouro Nacional · CTB",
    "https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/54334_1699660/Boletim_CTB_2025.pdf",
  ],
  grd: [
    "UNU-WIDER",
    "https://ourworldindata.org/grapher/tax-revenues-as-a-share-of-gdp-unu-wider",
  ],
  taxwb: [
    "World Bank",
    "https://data.worldbank.org/indicator/GC.TAX.TOTL.GD.ZS",
  ],
  treasury: [
    "US Treasury · Daily Treasury Statement",
    "https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/",
  ],
  oecdProcurement: [
    "OECD",
    "https://sdmx.oecd.org/public/rest/data/OECD.GOV.GIP,DSD_GOV@DF_GOV_PPROC_YU,1.0/A..GPROC....?startPeriod=2007&format=csvfilewithlabels",
  ],
  worldProcurement: [
    "World Bank",
    "https://blogs.worldbank.org/en/developmenttalk/how-large-public-procurement",
  ],
  gifts: [
    "World Bank · 2018, table D.1",
    "https://documents1.worldbank.org/curated/en/850151531856335222/pdf/128558-REVISED-WB-CPIA-Report-July2018-ENG-final-web.pdf#page=49",
  ],
  wgi: [
    "World Bank · WGI",
    "https://www.worldbank.org/en/publication/worldwide-governance-indicators",
  ],
  cpi: [
    "Transparency International · CPI",
    "https://www.transparency.org/en/cpi/2025",
  ],
  imfGap: [
    "IMF · 2019",
    "https://www.imf.org/en/blogs/articles/2019/04/04/blog-fm-ch2-tackling-corruption-in-government",
  ],
  mix: ["IMF · GFS COFOG", "https://data.imf.org/en/Datasets/GFS_COFOG"],
  mixType: ["IMF · GFS", "https://data.imf.org/en/Datasets/GFS_SOO"],
};
// Published 2025 totals used by the spending clock.
export const accounts = {
  BR: [
    "Tesouro Nacional",
    "https://apiapex.tesouro.gov.br/aria/v1/leiloes/custom/publicacao?hash=1694623&id=54232",
  ],
  US: ["BEA", "https://fred.stlouisfed.org/release/tables?eid=1228625&rid=53"],
  CA: [
    "Statistics Canada",
    "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1010014701",
  ],
  MX: [
    "SHCP",
    "https://www.finanzaspublicas.hacienda.gob.mx/work/models/Finanzas_Publicas/docs/congreso/infotrim/2025/ivt/01inf/itindc_202504.pdf",
  ],
};
export const brazilServices = [
  "Tesouro Nacional · COFOG 2024",
  "https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/53401_1725040/Relatorio%20COFOG%20GG%202024.pdf",
];

export function evaluate(steps) {
  return steps.reduce((total, { op, value }) => {
    if (!op) return value;
    if (op === "×") return total * value;
    if (op === "÷") return total / value;
    if (op === "+") return total + value;
    if (op === "−") return total - value;
    return total;
  }, 0);
}

const gdpLink = (row) => (row?.url ? [row.source, row.url] : links.weo);
const gdpStep = (r, gdp, t) => ({
  label: t(
    `Size of the economy (GDP), ${r.year} forecast`,
    `Tamanho da economia (PIB), projeção de ${r.year}`,
  ),
  value: r.forecast,
  link: gdpLink(gdp?.[r.year]),
});
const growthStep = (from, r, value, gdp, t) => ({
  op: "×",
  label: t(
    `Nominal GDP growth, ${from} to ${r.year}`,
    `Crescimento nominal do PIB, ${from} a ${r.year}`,
  ),
  value,
  unit: "factor",
  link: gdpLink(gdp?.[r.year]),
});

export function taxSteps(r, gdp, t) {
  const source = links[r.source] ?? links.taxwb;
  const collected = (year, value) => ({
    label: t(`Taxes collected in ${year}`, `Tributos arrecadados em ${year}`),
    value,
    link: source,
  });
  if (!r.basis) return [collected(r.year, r.total)];
  const total = {
    op: "=",
    label: t(`Estimated taxes, ${r.year}`, `Tributos estimados em ${r.year}`),
    value: r.total,
  };
  if (r.rolled)
    return [
      {
        label: t(
          `Estimated taxes, ${r.year - 1}`,
          `Tributos estimados em ${r.year - 1}`,
        ),
        value: r.prior,
      },
      growthStep(r.year - 1, r, r.forecast / r.priorGDP, gdp, t),
      total,
    ];
  if (r.priorEstimated || !r.priorGDP)
    return [
      gdpStep(r, gdp, t),
      {
        op: "×",
        label: t(
          `Taxes as a share of GDP, ${r.basis.year}`,
          `Tributos em relação ao PIB, ${r.basis.year}`,
        ),
        value: r.basis.taxGDP / 100,
        unit: "share",
        link: source,
      },
      total,
    ];
  const growth = r.forecast / r.priorGDP;
  const signal = signals[r.signal];
  return [
    collected(r.basis.year, r.basis.total),
    growthStep(r.basis.year, r, growth, gdp, t),
    ...(signal
      ? [
          {
            op: "+",
            label: t(
              "Adjustment for reported federal receipts",
              "Ajuste pela arrecadação federal divulgada",
            ),
            value: r.total - r.prior * growth,
            link: [signal.source, signal.url],
          },
        ]
      : []),
    total,
  ];
}

export function periodSteps(period, { year, days, seconds, fractions }, t) {
  if (period === "ytd")
    return [
      {
        op: "×",
        label: t(
          `Part of ${year} elapsed so far`,
          `Parte de ${year} já decorrida`,
        ),
        value: fractions.current,
        unit: "share",
      },
    ];
  const perDay = {
    op: "÷",
    label: t(`Days in ${year}`, `Dias em ${year}`),
    value: days,
    unit: "count",
  };
  if (period === "today")
    return [
      perDay,
      {
        op: "×",
        label: t(
          "Part of today elapsed, local time",
          "Parte do dia já decorrida, hora local",
        ),
        value: seconds / 86400,
        unit: "share",
      },
    ];
  return Number(period) === 1
    ? [perDay]
    : [
        perDay,
        {
          op: "×",
          label: t("Days in this window", "Dias neste período"),
          value: Number(period),
          unit: "count",
        },
      ];
}

const evenly = (t) => ({
  text: t(
    "The clock spreads the annual amount evenly over the year. It does not track individual payments.",
    "O relógio distribui o valor anual por igual ao longo do ano. Ele não acompanha cada pagamento.",
  ),
});

// The large figure at the top of the page.
export function clockExplanation({ r, gdp, period, clock, opened, now, t }) {
  const { days, year } = clock;
  const steps = taxSteps(r, gdp, t);
  if (period === "open")
    steps.push(
      {
        op: "÷",
        label: t(`Seconds in ${year}`, `Segundos em ${year}`),
        value: days * 86400,
        unit: "count",
      },
      {
        op: "×",
        label: t(
          "Seconds since you opened TAXDAQ",
          "Segundos desde que você abriu o TAXDAQ",
        ),
        value: Math.max(0, (now - opened) / 1000),
        unit: "count",
      },
    );
  else
    steps.push(...periodSteps(period === "today" ? "today" : "ytd", clock, t));
  if (period === "capita")
    steps.push({
      op: "÷",
      label: t(`Residents, ${r.popYear}`, `População residente, ${r.popYear}`),
      value: r.population,
      unit: "count",
      link: r.popSource
        ? [t("Population source", "Fonte da população"), r.popSource]
        : undefined,
    });
  return {
    steps,
    notes: [
      evenly(t),
      {
        text: t(
          "The amounts per second, minute, hour and day are the same annual total divided by the time in the year.",
          "Os valores por segundo, minuto, hora e dia são o mesmo total anual dividido pelo tempo do ano.",
        ),
      },
    ],
  };
}

// One tax category or level of government.
export function collectionExplanation({
  r,
  gdp,
  name,
  annual,
  period,
  clock,
  t,
}) {
  const signal = signals[r.signal];
  const source = links[r.source] ?? links.taxwb;
  const base = r.basis?.year ?? r.year;
  return {
    steps: [
      ...taxSteps(r, gdp, t),
      {
        op: "×",
        label: t("Share of all taxes", "Parcela do total de tributos"),
        value: annual / r.total,
        unit: "share",
        link: source,
      },
      ...periodSteps(period, clock, t),
    ],
    notes: [
      name === "Unallocated" || name === "Net adjustment"
        ? {
            text: t(
              "This is the difference between the published total and the published parts. It is not a separate tax.",
              "É a diferença entre o total divulgado e as parcelas divulgadas. Não é um tributo à parte.",
            ),
          }
        : signal
          ? {
              text: t(
                `The share starts from the ${base} breakdown and shifts with the federal figures published for ${r.year}.`,
                `A parcela parte da distribuição de ${base} e muda conforme os dados federais divulgados em ${r.year}.`,
              ),
              links: [[signal.source, signal.url]],
            }
          : {
              text: t(
                `The share comes from the ${base} breakdown.`,
                `A parcela vem da distribuição de ${base}.`,
              ),
            },
      evenly(t),
      {
        text: t(
          "The change compares January 1 to today with the same dates last year.",
          "A variação compara o período de 1º de janeiro até hoje com as mesmas datas do ano passado.",
        ),
      },
    ],
  };
}

// Treasury deposits are reported amounts, so there is nothing to multiply.
export function depositExplanation({ name, duration, t }) {
  const lines = departments[name] ?? bureaus[name] ?? [];
  return {
    steps: [],
    notes: [
      {
        text:
          (duration === 1
            ? t(
                "Reported deposits for the latest business day. ",
                "Depósitos informados no último dia útil. ",
              )
            : t(
                `Reported deposits added up over ${duration} calendar days. `,
                `Soma dos depósitos informados em ${duration} dias corridos. `,
              )) +
          t("Table II lines: ", "Linhas da Tabela II: ") +
          lines.join("; ") +
          ". " +
          t(
            "Refunds are not subtracted.",
            "As restituições não são deduzidas.",
          ),
        links: [links.treasury],
      },
    ],
  };
}

export function evasionExplanation({ r, gdp, model, period, clock, t }) {
  const group = {
    LIC: t("low income", "renda baixa"),
    LMC: t("lower middle income", "renda média-baixa"),
    UMC: t("upper middle income", "renda média-alta"),
    HIC: t("high income", "renda alta"),
  }[model.group];
  const rank = Math.round(model.rank * 100);
  return {
    steps: [
      gdpStep(r, gdp, t),
      {
        op: "×",
        label: t(
          "Assumed revenue gap, share of GDP",
          "Lacuna de arrecadação suposta, em relação ao PIB",
        ),
        value: model.fraction,
        unit: "share",
      },
      {
        op: "=",
        label: t(`Scenario for all of ${r.year}`, `Cenário para ${r.year}`),
        value: r.forecast * model.fraction,
      },
      ...periodSteps(period, clock, t),
    ],
    notes: [
      {
        text: t(
          "Nobody has measured this amount. The IMF found that the least corrupt governments collect about 4% of GDP more in taxes than the most corrupt ones at the same level of development.",
          "Ninguém mediu este valor. O FMI constatou que os governos menos corruptos arrecadam cerca de 4% do PIB a mais em tributos do que os mais corruptos no mesmo nível de desenvolvimento.",
        ),
        links: [links.imfGap],
      },
      {
        text: t(
          `TAXDAQ assigns part of that 4% according to corruption rankings. This country is at percentile ${rank} among ${group} countries in ${model.year}, where 0 is the worst. The gap falls in a straight line from 4% at percentile 12.5 to zero at 87.5. That scale is our assumption.`,
          `O TAXDAQ atribui parte desses 4% conforme os rankings de corrupção. O país está no percentil ${rank} entre os países de ${group} em ${model.year}, em que 0 é o pior. A lacuna cai em linha reta de 4% no percentil 12,5 a zero no 87,5. Essa escala é uma hipótese nossa.`,
        ),
        links: [links.wgi, ...(model.cpi == null ? [] : [links.cpi])],
      },
    ],
  };
}

export function kickbackExplanation({ r, gdp, model, period, clock, t }) {
  const local = model.source === "OECD";
  return {
    steps: [
      gdpStep(r, gdp, t),
      {
        op: "×",
        label: local
          ? t(
              `Government purchases, share of GDP, ${model.year}`,
              `Compras públicas em relação ao PIB, ${model.year}`,
            )
          : model.source === "group"
            ? t(
                `Government purchases, share of GDP, income group average, ${model.year}`,
                `Compras públicas em relação ao PIB, média do grupo de renda, ${model.year}`,
              )
            : t(
                `Government purchases, share of GDP, world average, ${model.year}`,
                `Compras públicas em relação ao PIB, média mundial, ${model.year}`,
              ),
        value: model.share,
        unit: "share",
        link: local ? links.oecdProcurement : links.worldProcurement,
      },
      {
        op: "×",
        label: t(
          "Kickback expected, share of contract value",
          "Propina esperada em relação ao valor do contrato",
        ),
        value: model.rate,
        unit: "share",
        link: links.gifts,
      },
      {
        op: "=",
        label: t(`Scenario for all of ${r.year}`, `Cenário para ${r.year}`),
        value: r.forecast * model.fraction,
      },
      ...periodSteps(period, clock, t),
    ],
    notes: [
      {
        text: t(
          "The 1.8% comes from World Bank surveys that asked firms how large a gift is expected to win a government contract. It is the average for all surveyed countries, not a figure for this country.",
          "O índice de 1,8% vem de pesquisas do Banco Mundial que perguntaram às empresas qual o valor do presente esperado para obter um contrato público. É a média de todos os países pesquisados, não um dado deste país.",
        ),
      },
      {
        text: t(
          "TAXDAQ applies it to all government purchases and assumes contractors add the full cost to their prices. No audit, court case or police record feeds this number.",
          "O TAXDAQ aplica esse índice a todas as compras públicas e supõe que os fornecedores repassam todo o custo aos preços. Nenhuma auditoria, processo judicial ou registro policial alimenta este número.",
        ),
      },
      ...(local
        ? []
        : [
            {
              text: t(
                "No purchase data was found for this country, so an average stands in for it.",
                "Não há dados de compras deste país. Usamos uma média no lugar.",
              ),
            },
          ]),
    ],
  };
}

export function customExplanation({ r, gdp, share, period, clock, t }) {
  return {
    steps: [
      ...taxSteps(r, gdp, t),
      {
        op: "×",
        label: t("Percentage you entered", "Porcentagem que você digitou"),
        value: share,
        unit: "share",
      },
      ...periodSteps(period, clock, t),
    ],
    notes: [],
  };
}

export function spendingExplanation({ props, mode, fund, row, period, t }) {
  const { code, record: r, profile, gdp, feed, days, seconds } = props;
  const year = Number(props.year);
  const clock = { year, days, seconds, fractions: props.fractions };
  const { name, annual, first } = row;
  const s = spendingToDate({
    ...props,
    byService: mode === "services",
    fraction: 1,
  });
  const share = (link) => ({
    op: "×",
    label: t("Share of all spending", "Parcela do gasto total"),
    value: annual / s.total,
    unit: "share",
    link,
  });
  const total = {
    op: "=",
    label: t(`Estimated spending, ${year}`, `Gasto estimado em ${year}`),
    value: s.total,
  };
  const notes = [];
  let steps;
  if (s.basis === "budget") {
    // Fiscal years that start in July have a different pace in each half.
    const half = first != null && period === "today";
    const early = clock.fractions.current < 181 / days;
    steps = [
      {
        label: half
          ? early
            ? t(
                `Budget for January–June ${year}`,
                `Orçamento de janeiro a junho de ${year}`,
              )
            : t(
                `Budget for July–December ${year}`,
                `Orçamento de julho a dezembro de ${year}`,
              )
          : t(`Budget for ${year}`, `Orçamento de ${year}`),
        value: half ? (early ? first : annual - first) : annual,
      },
      ...(half
        ? [
            {
              op: "÷",
              label: t("Days in that half", "Dias nesse semestre"),
              value: early ? 181 : days - 181,
              unit: "count",
            },
            periodSteps("today", clock, t)[1],
          ]
        : first == null
          ? periodSteps(period, clock, t)
          : []),
    ];
    if (first != null)
      notes.push({
        text: t(
          "The budget year starts in July, so each half of the calendar year has its own daily pace.",
          "O ano fiscal começa em julho. Por isso, cada semestre tem seu próprio ritmo diário.",
        ),
      });
  } else if (s.basis === "national") {
    const base = profile.spending;
    const growth =
      year > 2025
        ? [growthStep(2025, r, r.forecast / gdp[2025].forecast, gdp, t)]
        : [];
    const published = (label, value) => [
      { label, value, link: accounts[code] },
      ...growth,
    ];
    const spent = published(
      t("Government spending in 2025", "Gasto público em 2025"),
      base.total,
    );
    if (!fund) {
      const services = mode === "services" && code === "BR";
      steps = [
        ...spent,
        total,
        share(services ? brazilServices : accounts[code]),
      ];
      notes.push(
        year >= signalYear && spendingReports[code]
          ? {
              text: t(
                `The share starts from the ${services ? 2024 : 2025} breakdown and shifts with federal spending reports through ${signalYear}.`,
                `A parcela parte da distribuição de ${services ? 2024 : 2025} e muda conforme os relatórios de gastos federais até ${signalYear}.`,
              ),
              links: spendingReports[code].filter(([report]) =>
                report.includes(signalYear),
              ),
            }
          : {
              text: t(
                "The share comes from the 2025 breakdown.",
                "A parcela vem da distribuição de 2025.",
              ),
            },
      );
    } else if (name === "Tax receipts")
      steps =
        code === "BR"
          ? taxSteps(r, gdp, t)
          : published(
              t(
                "Taxes in the 2025 spending accounts",
                "Tributos nas contas públicas de 2025",
              ),
              base.tax,
            );
    else if (name === "Other revenue")
      steps = published(
        t("Other revenue in 2025", "Outras receitas em 2025"),
        base.other,
      );
    else {
      const [[, taxes], [, other]] = s.funding;
      const income = [
        { label: t("Tax receipts", "Receita tributária"), value: taxes },
        { label: t("Other revenue", "Outras receitas"), value: other },
      ];
      const spending = { ...total, op: undefined };
      steps =
        name === "Surplus"
          ? [income[0], { ...income[1], op: "+" }, { ...spending, op: "−" }]
          : [spending, ...income.map((x) => ({ ...x, op: "−" }))];
      notes.push({
        text: t(
          "This is the part of spending not covered by revenue, or the revenue left over.",
          "É a parte do gasto que a receita não cobre, ou a receita que sobra.",
        ),
      });
    }
  } else {
    const { pct, balance } = feed.years[s.sourceYear];
    const ofGDP = (label, value) => ({
      op: "×",
      label: label + ", " + s.sourceYear,
      value: value / 100,
      unit: "share",
      link: links.weo,
    });
    steps = [gdpStep(r, gdp, t)];
    if (fund)
      steps.push(
        name === "Revenue"
          ? ofGDP(
              t(
                "Government revenue, share of GDP",
                "Receita pública em relação ao PIB",
              ),
              pct + balance,
            )
          : ofGDP(
              t(
                "Budget balance, share of GDP",
                "Resultado fiscal em relação ao PIB",
              ),
              Math.abs(balance),
            ),
      );
    else {
      steps.push(
        ofGDP(
          t(
            "Government spending, share of GDP",
            "Gasto público em relação ao PIB",
          ),
          pct,
        ),
        total,
        share(feed.mix.type ? links.mixType : links.mix),
      );
      notes.push({
        text: t(
          `The share comes from the ${s.mixYear} breakdown.`,
          `A parcela vem da distribuição de ${s.mixYear}.`,
        ),
      });
    }
  }
  if (s.basis !== "budget") steps.push(...periodSteps(period, clock, t));
  notes.push(evenly(t));
  // A fiscal half-year split has no single multiplication for longer windows.
  return { steps, notes, partial: first != null && period !== "today" };
}
