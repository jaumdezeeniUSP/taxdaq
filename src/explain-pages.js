// Worked calculations for the pages other than the clock. They follow the
// same rules as explain.js: the steps reproduce the figure on the page.
import urls from "../data/sources.json" with { type: "json" };
import { time, taxInPrice, compareScore } from "./model.js";
import { indicator } from "./insights.js";
import { links, accounts, brazilServices } from "./explain.js";

const taxingWages = ["OECD · Taxing Wages", urls.tw];
const hdi = ["UNDP · HDI", urls.hdi];
const ppp = [
  "World Bank · GDP per person, PPP",
  "https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.CD",
];
const payrollRules = {
  BR: [
    "INSS",
    "https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal/tabela-de-contribuicao-mensal",
  ],
  US: ["IRS", "https://www.irs.gov/taxtopics/tc751"],
  CA: [
    "CRA",
    "https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/payroll-deductions-t4127-payroll-deductions-formulas/t4127-jan-122nd-edition-effective-january-1-2026/t4127-jan-payroll-deductions-formulas-computer-programs.html",
  ],
  MX: [
    "IMSS",
    "https://www.imss.gob.mx/sites/all/statics/pdf/estadisticas/ifa/ifa-2025.pdf#page=194",
  ],
};

export function debtExplanation({ annual, code, iso3, now, t }) {
  const { year, days, elapsed, seconds } = time(now, code);
  const link = [
    "IMF · WEO",
    "https://www.imf.org/external/datamapper/GGXWDG_NGDP@WEO/" + iso3,
  ];
  const [ratio, gdp] = annual[year];
  const [priorRatio, priorGDP] = annual[year - 1];
  const before = (priorRatio * priorGDP) / 100;
  const after = (ratio * gdp) / 100;
  return {
    live: true,
    steps: [
      {
        label: t(
          `Size of the economy (GDP), ${year}`,
          `Tamanho da economia (PIB), ${year}`,
        ),
        value: gdp,
        link,
      },
      {
        op: "×",
        label: t(
          `Debt as a share of GDP, end of ${year}`,
          `Dívida em relação ao PIB, fim de ${year}`,
        ),
        value: ratio / 100,
        unit: "share",
        link,
      },
      {
        op: "=",
        label: t(
          `Projected debt, end of ${year}`,
          `Dívida projetada, fim de ${year}`,
        ),
        value: after,
      },
      {
        op: "−",
        label: t(`Debt, end of ${year - 1}`, `Dívida, fim de ${year - 1}`),
        value: before,
        link,
      },
      {
        op: "=",
        label: t(`Change over all of ${year}`, `Variação ao longo de ${year}`),
        value: after - before,
      },
      {
        op: "×",
        label: t(
          `Part of ${year} elapsed so far`,
          `Parte de ${year} já decorrida`,
        ),
        value: (elapsed + seconds / 86400) / days,
        unit: "share",
      },
      {
        op: "+",
        label: t(`Debt, end of ${year - 1}`, `Dívida, fim de ${year - 1}`),
        value: before,
      },
    ],
    notes: [
      {
        text: t(
          `The amount per second is the change over all of ${year} divided by the ${days * 86400} seconds in the year. This is a steady average, not a live reading from the treasury.`,
          `O valor por segundo é a variação ao longo de ${year} dividida pelos ${days * 86400} segundos do ano. É uma média constante, não uma leitura ao vivo do Tesouro.`,
        ),
      },
    ],
    method: "/debt?country=" + code + "#nd-method",
  };
}

export function refinanceExplanation({ total, share, t }) {
  return {
    live: true,
    steps: [
      { label: t("Estimated debt now", "Dívida estimada agora"), value: total },
      {
        op: "×",
        label: t(
          "Share refinanced, set by you",
          "Parcela refinanciada, escolhida por você",
        ),
        value: share / 100,
        unit: "share",
      },
      {
        op: "×",
        label: t("Increase in the interest rate", "Aumento da taxa de juros"),
        value: 0.01,
        unit: "share",
      },
    ],
    notes: [
      {
        text: t(
          "This is a what-if, not a forecast. It keeps the debt at today’s size and raises the cost only on the share you choose.",
          "É uma simulação, não uma previsão. A dívida fica no tamanho de hoje e o custo sobe só na parcela que você escolher.",
        ),
      },
    ],
  };
}

export function workDaysExplanation({ gross, income, payroll, indirect, t }) {
  return {
    unit: "days",
    steps: [
      { label: t("Income tax", "Imposto de renda"), value: income },
      {
        op: "+",
        label: t("Employee contributions", "Contribuições do trabalhador"),
        value: payroll,
      },
      {
        op: "+",
        label: t("Taxes on your spending", "Tributos sobre os seus gastos"),
        value: indirect,
      },
      {
        op: "÷",
        label: t("Annual gross income", "Renda bruta anual"),
        value: gross,
      },
      {
        op: "×",
        label: t("Days in a year", "Dias em um ano"),
        value: 365,
        unit: "count",
      },
    ],
    notes: [
      {
        text: t(
          "The years over a career use the same share of income, multiplied by 40. Income, rates and spending stay the same the whole time.",
          "Os anos ao longo da carreira usam a mesma parcela da renda, multiplicada por 40. Renda, alíquotas e gastos ficam iguais o tempo todo.",
        ),
      },
    ],
  };
}

export function payrollExplanation({ code, gross, bands, fmt, num, t }) {
  const steps = bands
    .map(([from, to, rate]) => ({
      rate,
      from,
      base: Math.max(0, Math.min(gross, to ?? Infinity) - from),
    }))
    .filter(({ base }) => base > 0)
    .map(({ rate, from, base }, i) => ({
      op: i ? "+" : undefined,
      label:
        num(rate * 100, 3).replace(/[.,]?0+$/, "") +
        "% × " +
        fmt(base) +
        (from
          ? t(` (income above ${fmt(from)})`, ` (renda acima de ${fmt(from)})`)
          : ""),
      value: base * rate,
      link: i ? undefined : payrollRules[code],
    }));
  return {
    value: steps.length ? undefined : 0,
    steps,
    notes: [
      {
        text: t(
          "Each rate applies only to the income inside its band. Most contributions stop at an annual ceiling.",
          "Cada alíquota vale só para a renda dentro da sua faixa. A maioria das contribuições para em um teto anual.",
        ),
      },
    ],
  };
}

export function indirectExplanation({ monthly, share, sales, t }) {
  return {
    steps: [
      {
        label: t("Monthly expenses", "Gastos mensais"),
        value: monthly,
      },
      {
        op: "×",
        label: t("Share that is taxed", "Parcela tributada"),
        value: share,
        unit: "share",
      },
      {
        op: "×",
        label: t("Tax inside each price", "Tributo dentro de cada preço"),
        value: taxInPrice(1, sales),
        unit: "share",
      },
      {
        op: "×",
        label: t("Months", "Meses"),
        value: 12,
        unit: "count",
      },
    ],
    notes: [
      {
        text: t(
          "Your expenses already include the tax. That is why the share inside the price is lower than the rate added at checkout.",
          "Seus gastos já incluem o tributo. Por isso a parcela dentro do preço é menor que a alíquota somada no caixa.",
        ),
      },
    ],
  };
}

const daySteps = (rate, label, link, t) => [
  {
    label: t("Days in a year", "Dias em um ano"),
    value: 365,
    unit: "count",
  },
  { op: "×", label, value: rate / 100, unit: "share", link },
];

// kind: "yours", "ibpt", "wage" or "gdp".
export function dayShareExplanation({ kind, rate, year, source, link, t }) {
  const [label, from, text] = {
    yours: [
      t("Your taxes as a share of income", "Seus tributos em relação à renda"),
      undefined,
      t(
        "This share comes from the income and expenses you entered above.",
        "Essa parcela vem da renda e dos gastos que você digitou acima.",
      ),
    ],
    ibpt: [
      t(
        `Taxes as a share of income, ${year}`,
        `Tributos em relação à renda, ${year}`,
      ),
      link,
      t(
        "IBPT is a Brazilian tax research institute. Its estimate adds taxes on income, property and consumption.",
        "O IBPT é um instituto brasileiro de pesquisa tributária. A estimativa soma tributos sobre renda, patrimônio e consumo.",
      ),
    ],
    wage: [
      t(`Net personal tax rate, ${year}`, `Alíquota pessoal líquida, ${year}`),
      taxingWages,
      t(
        "Income tax plus employee contributions, minus cash benefits, divided by gross pay. It describes a single worker without children on the average wage. Taxes on consumption are left out.",
        "Imposto de renda mais contribuições do trabalhador, menos benefícios em dinheiro, divididos pelo salário bruto. Vale para uma pessoa solteira, sem filhos, com salário médio. Tributos sobre o consumo ficam de fora.",
      ),
    ],
    gdp: [
      t(
        `Taxes as a share of GDP, ${year}`,
        `Tributos em relação ao PIB, ${year}`,
      ),
      links[source] ?? links.taxwb,
      t(
        "This describes the whole economy, including taxes paid by businesses. It is not one person’s tax bill.",
        "Descreve a economia inteira, com os tributos pagos pelas empresas. Não é a conta de uma pessoa.",
      ),
    ],
  }[kind];
  return {
    unit: "days",
    steps: daySteps(rate, label, from, t),
    notes: [{ text }],
  };
}

export const explainedRankings = [
  "wage",
  "capita",
  "workerDays",
  "gdpDays",
  "effort",
];
export function rankingExplanation({ code, year, field, t }) {
  const get = (key) => indicator(code, year, key);
  const source = get("source");
  const value = get(field);
  if (value == null)
    return {
      steps: [],
      notes: [
        {
          text: t(
            "The sources have no figure for this country and year.",
            "As fontes não têm esse número para o país e o ano.",
          ),
        },
      ],
    };
  if (field === "workerDays")
    return dayShareExplanation({ kind: "wage", rate: get("wage"), year, t });
  if (field === "gdpDays")
    return dayShareExplanation({
      kind: "gdp",
      rate: get("tax"),
      year,
      source,
      t,
    });
  if (field === "wage") {
    const { notes } = dayShareExplanation({ kind: "wage", rate: 0, year, t });
    return {
      value: value / 100,
      unit: "share",
      steps: [],
      notes: [{ ...notes[0], links: [taxingWages] }],
    };
  }
  if (field === "capita")
    return {
      value,
      cur: "USD",
      steps: [],
      notes: [
        {
          text: t(
            `Tax revenue in ${year} divided by the number of residents, converted to US dollars. It includes taxes paid by businesses, so it is not the average person’s tax bill.`,
            `Arrecadação de ${year} dividida pelo número de residentes, convertida em dólares. Inclui tributos pagos por empresas, então não é a conta média de uma pessoa.`,
          ),
          links: [links[source] ?? links.taxwb],
        },
      ],
    };
  return {
    unit: "points",
    steps: [
      {
        label: t(
          `Taxes, percentage of GDP, ${year}`,
          `Tributos, porcentagem do PIB, ${year}`,
        ),
        value: get("tax"),
        unit: "points",
        link: links[source] ?? links.taxwb,
      },
      {
        op: "÷",
        label: t(
          `Human Development Index, ${year}`,
          `Índice de Desenvolvimento Humano, ${year}`,
        ),
        value: get("hdi"),
        unit: "factor",
        link: hdi,
      },
    ],
    notes: [
      {
        text: t(
          "A lower number means less tax for each unit of human development. It does not prove that a government spends well.",
          "Um número menor indica menos tributo por unidade de desenvolvimento humano. Não prova que o governo gasta bem.",
        ),
      },
    ],
  };
}

export function scoreExplanation({
  peers,
  row,
  out,
  lower,
  weight,
  resource,
  names,
  t,
}) {
  const parts = [
    [out, lower, weight / 100, names.outcome],
    ["tax", true, (1 - weight / 100) * (resource / 100), names.tax],
    [
      "expenses",
      true,
      (1 - weight / 100) * (1 - resource / 100),
      names.expenses,
    ],
  ];
  return {
    unit: "points",
    digits: 1,
    steps: row
      ? parts.map(([key, low, share, name], i) => {
          const rank = compareScore(peers, key, row, low);
          return {
            op: i ? "+" : undefined,
            label: t(
              `${name}: ahead of ${Math.round(rank)}% of peers, weight ${Math.round(share * 100)}%`,
              `${name}: à frente de ${Math.round(rank)}% dos países, peso ${Math.round(share * 100)}%`,
            ),
            value: rank * share,
            unit: "points",
          };
        })
      : [],
    notes: [
      {
        text: t(
          "For each measure, a country gets points for the share of its peers it beats, from 0 to 100. Ties count as half. Lower taxes and lower government consumption score higher.",
          "Em cada medida, o país ganha pontos conforme a parcela dos demais que supera, de 0 a 100. Empates valem metade. Menos tributos e menos consumo do governo pontuam mais.",
        ),
      },
      {
        text: t(
          "You set the weights with the sliders. A different peer group or different weights change every score.",
          "Você define os pesos nos controles. Outro grupo de países ou outros pesos mudam todas as notas.",
        ),
      },
    ],
  };
}

// Annual spending totals, or the same amounts for every 100 paid in taxes.
export function fundingExplanation({
  code,
  s,
  gap,
  perTax,
  byFunction,
  period,
  t,
}) {
  const link = byFunction ? brazilServices : accounts[code];
  const spending = {
    label: t(`Government spending, ${period}`, `Gasto público, ${period}`),
    value: s.total,
    link,
  };
  const income = [
    { label: t("Tax receipts", "Receita tributária"), value: s.tax, link },
    { label: t("Other revenue", "Outras receitas"), value: s.other, link },
  ];
  const surplus = s.total < s.tax + s.other;
  const steps = !gap
    ? [spending]
    : surplus
      ? [income[0], { ...income[1], op: "+" }, { ...spending, op: "−" }]
      : [spending, ...income.map((x) => ({ ...x, op: "−" }))];
  if (perTax)
    steps.push(
      {
        op: "÷",
        label: t("Tax receipts", "Receita tributária"),
        value: s.tax,
      },
      { op: "×", label: t("Per 100", "A cada 100"), value: 100, unit: "count" },
    );
  return {
    steps,
    notes: [
      gap
        ? {
            text: t(
              "The gap is the spending that taxes and other revenue did not cover. Borrowing or selling assets pays for it.",
              "O déficit é o gasto que os tributos e as outras receitas não cobriram. Empréstimos ou venda de ativos pagam essa parte.",
            ),
          }
        : {
            text: t(
              "The total passes 100 when the government also spends other revenue and borrowed money.",
              "O total passa de 100 quando o governo também gasta outras receitas e dinheiro emprestado.",
            ),
          },
      ...(perTax
        ? [
            {
              text: t(
                "Every other amount on this page uses the same division.",
                "Os outros valores desta página usam a mesma divisão.",
              ),
            },
          ]
        : []),
    ],
  };
}

export function costExplanation({ factors, year, mixYear, area, t }) {
  return {
    cur: "USD",
    steps: [
      {
        label: t(
          `GDP per person, ${year}, adjusted for local prices`,
          `PIB por pessoa, ${year}, ajustado pelo custo de vida`,
        ),
        value: factors.income,
        link: ppp,
      },
      {
        op: "×",
        label: t(
          `Government spending, share of GDP, ${year}`,
          `Gasto público em relação ao PIB, ${year}`,
        ),
        value: factors.spending / 100,
        unit: "share",
        link: links.weo,
      },
      {
        op: "×",
        label: t(
          `${area}, share of spending, ${mixYear}`,
          `${area}, parcela do gasto, ${mixYear}`,
        ),
        value: factors.weight / 100,
        unit: "share",
        link: links.mix,
      },
    ],
    notes: [
      {
        text: t(
          "The page rounds the result to whole dollars. It is an average for every resident, whether or not they used the service. Private spending is left out.",
          "A página arredonda o resultado para dólares inteiros. É uma média por residente, tenha ou não usado o serviço. O gasto privado fica de fora.",
        ),
      },
    ],
  };
}

export function spentExplanation({ code, amounts, labels, t }) {
  return {
    cur: code === "BR" ? "BRL" : "USD",
    steps: Object.entries(amounts).map(([key, value], i) => ({
      op: i ? "+" : undefined,
      label: labels[key],
      value,
      link: i ? undefined : accounts[code],
    })),
    notes: [
      {
        text: t(
          "The result is everything governments spent in the year. Each amount on the page is one of these lines divided by that total and multiplied by 100.",
          "O resultado é tudo o que os governos gastaram no ano. Cada valor da página é uma dessas linhas dividida por esse total e multiplicada por 100.",
        ),
      },
      {
        text: t(
          "New public assets are what governments bought or built, minus the wear on what they already had.",
          "Patrimônio público novo é o que os governos compraram ou construíram, menos o desgaste do que já tinham.",
        ),
      },
    ],
  };
}

export function interestRatioExplanation({ code, amounts, labels, t }) {
  return {
    cur: code === "BR" ? "BRL" : "USD",
    steps: [
      {
        label: labels.interest,
        value: amounts.interest,
        link: accounts[code],
      },
      {
        op: "÷",
        label: labels.added,
        value: amounts.added,
        link: accounts[code],
      },
    ],
    notes: [
      {
        text: t(
          "The ratio compares two amounts from the same year. It does not mean the interest paid for those assets.",
          "A razão compara dois valores do mesmo ano. Não significa que os juros pagaram esse patrimônio.",
        ),
      },
    ],
  };
}

export function hiddenExplanation({ price, rate, fixed, t }) {
  return {
    unit: "share",
    digits: 1,
    steps: [
      { label: t("Price you entered", "Preço que você digitou"), value: price },
      {
        op: "×",
        label: t(
          "Percentage taxes inside the price",
          "Tributos percentuais dentro do preço",
        ),
        value: taxInPrice(1, rate),
        unit: "share",
      },
      {
        op: "+",
        label: t("Fixed taxes per unit", "Tributos de valor fixo por unidade"),
        value: fixed,
      },
      {
        op: "÷",
        label: t("Price you entered", "Preço que você digitou"),
        value: price,
      },
    ],
    notes: [
      {
        text: t(
          "Fixed taxes do not change with the price, so they weigh more on a cheaper product. The rates and what they cover are described on the card, with the laws under “Sources”.",
          "Tributos de valor fixo não mudam com o preço e pesam mais em um produto barato. O cartão descreve as alíquotas e o que elas cobrem. As leis estão em “Fontes”.",
        ),
      },
    ],
  };
}

export function loanInterestExplanation({ cost, principal, t }) {
  return {
    cur: "BRL",
    steps: [
      {
        label: t("Everything already paid", "Tudo o que já foi pago"),
        value: cost.paid,
      },
      {
        op: "+",
        label: t("Installments still due", "Parcelas que faltam"),
        value: cost.remaining,
      },
      {
        op: "−",
        label: t("Money you received", "Dinheiro que você recebeu"),
        value: principal,
      },
    ],
    notes: [
      {
        text: t(
          "Tax, fees and insurance charged inside the installments count here too.",
          "Imposto, tarifas e seguro cobrados dentro das parcelas também entram aqui.",
        ),
      },
    ],
  };
}

export function paidInterestExplanation({ cost, principal, t }) {
  return {
    cur: "BRL",
    value: cost.interestPaid,
    steps: [
      {
        label: t("Everything already paid", "Tudo o que já foi pago"),
        value: cost.paid,
      },
      {
        op: "+",
        label: t("What you still owe", "O que você ainda deve"),
        value: cost.balance,
      },
      {
        op: "−",
        label: t("Money you received", "Dinheiro que você recebeu"),
        value: principal,
      },
    ],
    notes: [
      {
        text: t(
          "The rest of what you paid reduced the debt. What you still owe is the value today of the installments left, at the full monthly cost of the loan.",
          "O resto do que você pagou diminuiu a dívida. O que você ainda deve é o valor de hoje das parcelas que faltam, pelo custo mensal total do empréstimo.",
        ),
      },
      {
        text: t(
          "The result is never below zero or above what you paid.",
          "O resultado nunca fica abaixo de zero nem acima do que você pagou.",
        ),
      },
    ],
  };
}

export function payoffExplanation({ due, owed, rate, own, percent, t }) {
  const sum = due.reduce((total, { v }) => total + v, 0);
  return {
    cur: "BRL",
    steps: [
      {
        label: t(
          `${due.length} installments still due`,
          `${due.length} parcelas que faltam`,
        ),
        value: sum,
      },
      {
        op: "−",
        label: t(
          "Interest that has not run yet",
          "Juros que ainda não correram",
        ),
        value: sum - owed,
      },
    ],
    notes: [
      {
        text: own
          ? t(
              `Each installment is discounted at the contract rate you typed, ${percent(rate)} a month, for the months until it is due.`,
              `Cada parcela é descontada pela taxa do contrato que você digitou, ${percent(rate)} ao mês, pelos meses que faltam até vencer.`,
            )
          : t(
              `Each installment is discounted at ${percent(rate)} a month, the full cost of this loan, for the months until it is due.`,
              `Cada parcela é descontada a ${percent(rate)} ao mês, o custo total deste empréstimo, pelos meses que faltam até vencer.`,
            ),
      },
    ],
  };
}

export function loanRateExplanation({ cost, percent, t }) {
  return {
    value: cost.rate,
    unit: "share",
    steps: [],
    notes: [
      {
        text: t(
          "This is the one monthly rate at which all the installments, brought back to the day of the loan, add up to the money you received. The page finds it by trial, as a financial calculator does.",
          "É a única taxa mensal em que todas as parcelas, trazidas ao dia do empréstimo, somam o dinheiro que você recebeu. A página encontra essa taxa por tentativa, como uma calculadora financeira.",
        ),
      },
      {
        text: t(
          `A year compounds twelve months: (1 + ${percent(cost.rate)})¹² − 1 = ${percent(cost.yearly, 0)}.`,
          `Um ano acumula doze meses: (1 + ${percent(cost.rate)})¹² − 1 = ${percent(cost.yearly, 0)}.`,
        ),
      },
      {
        text: t(
          "It can be higher than the rate in your contract, because it includes tax, fees and insurance paid in the installments.",
          "Pode ser maior que a taxa do contrato, porque inclui imposto, tarifas e seguro pagos nas parcelas.",
        ),
      },
    ],
  };
}

export function gdpShareExplanation({
  taxes,
  economy,
  year,
  code,
  cur,
  proxy,
  t,
}) {
  return {
    live: true,
    cur,
    unit: "share",
    digits: proxy ? 1 : 2,
    steps: [
      {
        label: t(
          `Estimated taxes, ${year} so far`,
          `Tributos estimados, ${year} até agora`,
        ),
        value: taxes,
      },
      {
        op: "÷",
        label: t(
          `Estimated GDP, ${year} so far`,
          `PIB estimado, ${year} até agora`,
        ),
        value: economy.total,
      },
    ],
    notes: [
      {
        text:
          economy.count > 0
            ? t(
                `GDP uses ${economy.count} published quarters (${economy.source}) and spreads the rest of the annual forecast over the remaining days.`,
                `O PIB usa ${economy.count} trimestres divulgados (${economy.source}) e distribui o restante da projeção anual pelos dias que faltam.`,
              )
            : t(
                "GDP spreads the annual forecast over the days of the year.",
                "O PIB distribui a projeção anual pelos dias do ano.",
              ),
      },
    ],
    method: "/sources?country=" + code + "#clock",
  };
}
