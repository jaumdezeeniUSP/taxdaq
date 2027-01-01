// Nominal millions in [2025, 2026] for matching months. These federal
// classifications are proxies for a portion of the broader national rows.
const signals = {
  BR: {
    // Siconfi RREO, period 4, expenditure liquidated through August.
    // Annex 02 excludes intra-budget transfers. Interest comes from Annex 01.
    // Annex 02 also counts federal loans. The annual base treats them as
    // financial assets, so subtract them where they exceed 1% of a row.
    // Education keeps FIES student loans because the base may count part of
    // them. See research/BR.md and scripts/brazil-loans-check.py.
    "Old-age benefits": [750948, 807621],
    "Debt interest": [269796, 415811],
    "Other social protection": [280298 - 19086, 285044 - 14293],
    Education: [96638, 116415],
    Healthcare: [128906, 156797],
    "Public safety & courts": [40918, 47558],
    "Other public services": [25565, 27942],
    Transportation: [7398, 8036],
    "Housing & community": [966, 2764],
    "Other economic affairs": [17974 - 1196, 27477 - 7747],
    Environment: [13256 - 11120, 32325 - 29382],
    Defense: [54804, 58783],
    "Recreation & culture": [1251 - 500, 1998 - 600],
    // Annex 01, alternative expense view only.
    "Employee compensation": [257971, 281181],
    "Pensions and social benefits": [709674, 769836],
  },
  US: {
    // MTS Table 9: September FY totals plus Oct–Nov of the next FY,
    // less the Oct–Nov included in that FY. Use the latest comparable column.
    Healthcare: [983843 + 966470, 1029088 + 1098113],
    "Interest payments": [989395, 1083229],
    Retirement: [1599145, 1683799],
    Education: [62698, 100136],
    "Other income support": [693551, 690444],
    Defense: [902931, 1005395],
    "Public safety & courts": [87596, 112544],
    "Public administration": [28176, 39237],
    Transportation: [144627, 145941],
    "Other economic affairs": [41685 + 19339 + 46786, 39891 + 22289 + 63244],
    "Housing & community": [77919, 62103],
  },
};

// Last year covered by the reports above. Later years keep its mix.
export const signalYear = 2026;

// `growth` is nominal GDP growth from 2025 to `year`, or to signalYear if later.
export function spendingWeights(code, year, items, baseTotal, growth) {
  const pairs = +year >= signalYear && signals[code];
  if (!pairs) return items.map(([, v]) => v);
  const sum = items.reduce((a, [, v]) => a + v, 0);
  return items.map(([name, v]) => {
    const base = (v / sum) * baseTotal;
    const pair = pairs[name];
    if (!pair) return base * growth;
    const [before, after] = pair;
    // Federal functions and national accounts have different boundaries.
    // Cap the matched amount at the base and scale only the residual by GDP.
    const matched = Math.min(before * 1e6, base);
    return matched * (after / before) + (base - matched) * growth;
  });
}

export const spendingReports = {
  BR: [
    ...[2025, 2026].flatMap((year) =>
      ["01", "02"].map((n) => [
        "Tesouro Nacional · Siconfi RREO " + year + " · I–VIII · " + n,
        "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo?an_exercicio=" +
          year +
          "&nr_periodo=4&co_tipo_demonstrativo=RREO&no_anexo=RREO-Anexo%20" +
          n +
          "&co_esfera=U&id_ente=1",
      ]),
    ),
    [
      "Portal da Transparência · Execução da despesa",
      "https://portaldatransparencia.gov.br/download-de-dados/despesas-execucao",
    ],
    [
      "Tesouro Nacional · Nota metodológica nº 2",
      "https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/38873_1226693/anexos/23453_748673/Nota%20metodol%C3%B3gica%202%20-%20Concilia%C3%A7%C3%A3o%20GCO.pdf#page=16",
    ],
  ],
  US: ["202511", "202609", "202611"].map((date, i) => [
    "US Treasury · MTS " +
      date.slice(0, 4) +
      "-" +
      date.slice(4) +
      " · Table 9",
    "https://fiscaldata.treasury.gov/static-data/published-reports/mts/MonthlyTreasuryStatement_" +
      date +
      ".pdf#page=" +
      (38 - i),
  ]),
};
