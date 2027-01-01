import { signalYear, spendingReports } from "./spending-signals.js";
import React, { useState, useMemo } from "react";
import { useLocale } from "./locale.js";
import { Switch, SourceList } from "./common.jsx";
import { slug } from "./model.js";
import { Explain } from "./explain.jsx";
import { spendingExplanation } from "./explain.js";
import {
  Amount,
  Change,
  Spark,
  EstimateControls,
  EstimateLabels,
  estimateWindows,
} from "./quotes.jsx";
import {
  budgets,
  spendingToDate,
  spendingSeries,
  spendingAmounts,
} from "./spending.js";
import {
  HeartPulse,
  GraduationCap,
  Shield,
  Scale,
  Leaf,
  House,
  Bus,
  HandCoins,
  Landmark,
  Banknote,
  Wallet,
  ReceiptText,
  HardHat,
  BriefcaseBusiness,
  ShoppingCart,
  Coins,
  Fuel,
  Theater,
  TrendingDown,
  TrendingUp,
  ArrowRightLeft,
  Layers,
  Building2,
  CircleEllipsis,
  PiggyBank,
  ChartColumn,
} from "lucide-react";

const symbols = [
  [/Healthcare/, HeartPulse],
  [/Education/, GraduationCap],
  [/Defense|National security/, Shield],
  [/safety|Justice/, Scale],
  [/environment/i, Leaf],
  [/Housing/, House],
  [/Transport/, Bus],
  [/Old[ -]age|Pensions|Retirement/, PiggyBank],
  [/social|support|benefits|subsidies/i, HandCoins],
  [/interest|debt/i, Coins],
  [/employee/i, BriefcaseBusiness],
  [/goods/, ShoppingCart],
  [/Fuel/, Fuel],
  [/Recreation/, Theater],
  [/economic/i, ChartColumn],
  [/Tax receipts/, ReceiptText],
  [/sharing|Grants/, ArrowRightLeft],
  [/public services|public administration/i, Landmark],
  [/Financing gap|Depreciation|fixed capital/, TrendingDown],
  [/Surplus/, TrendingUp],
  [/investment|capital spending/i, HardHat],
  [/revenue/i, Banknote],
  [/Others/, CircleEllipsis],
  [/Current spending|Prior bills|Other expenses/, Wallet],
  [/funds/, Building2],
];
export const areaIcon = (name) =>
  symbols.find(([match]) => match.test(name))?.[1] ?? Layers;

// Keep source classifications intact for the annual reports and methodology.
export const plainNames = {
  Healthcare: "Health",
  "Old-age benefits": "Pensions & senior benefits",
  "Old age": "Pensions & senior benefits",
  "Other social protection": "Other social programs",
  "Social protection": "Pensions & social benefits",
  "Public order and safety": "Public safety & justice",
  "Housing and community amenities": "Housing & community",
  "General public services": "General government services",
  "Economic affairs": "Economy & transport",
  "Other economic affairs": "Other economic programs",
  "Employee compensation": "Public employee pay & benefits",
  "Use of goods and services": "Goods & services",
  "Consumption of fixed capital": "Depreciation",
  "Interest payments": "Debt interest",
};

export function SpendingClock(props) {
  const { code, year, profile, record, feed, gdp } = props;
  const { pt, tr, url, short, num, money } = useLocale();
  const [mode, setMode] = useState(profile?.byFunction ? "services" : "items");
  const [period, setPeriod] = useState("today");
  const [focus, setFocus] = useState("");
  const result = useMemo(
    () => spendingSeries({ code, year, profile, record, feed, gdp }, mode),
    [code, year, profile, record, feed, gdp, mode],
  );
  const {
    rows = [],
    fund,
    total,
    hasItems,
    hasFunding,
    comparable,
  } = result || {};
  // Index both points to the prior year so slopes are comparable across rows.
  const indexes = rows
    .filter((r) => r.previous > 0)
    .map((r) => r.annual / r.previous);
  const domain = [Math.min(1, ...indexes), Math.max(1, ...indexes)];
  const cur = record.currency;
  const signed = (value) => (!fund && value >= 0.5 ? "−" : "");
  const display = (value) => signed(value) + money(value, cur);
  const detail = url("/sources?country=" + code + "#spending");
  return (
    <section className="board outlays" id="spending">
      <div className="line">
        <h2>{tr("Spending")}</h2>
        {hasItems && (hasFunding || profile?.byFunction) && (
          <Switch
            label={tr("Spending")}
            value={mode}
            set={(value) => {
              setMode(value);
              setFocus("");
            }}
            options={{
              ...(profile?.byFunction && {
                services: pt ? "Por área" : "By purpose",
              }),
              items: profile?.byFunction
                ? pt
                  ? "Por tipo"
                  : "By type"
                : pt
                  ? "Por categoria"
                  : "By category",
              ...(hasFunding && { funding: tr("Funding") }),
            }}
          />
        )}
      </div>
      {result ? (
        <>
          <div className="line sub">
            <EstimateControls
              year={year}
              comparable={comparable}
              value={period}
              set={setPeriod}
            >
              {code === "MX" &&
                (pt ? " · Setor público federal" : " · Federal public sector")}
              {code === "CA" && (pt ? " · Sem CPP/QPP" : " · Excl. CPP/QPP")}
            </EstimateControls>
          </div>
          {!hasItems && (
            <p className="spend-missing">
              {pt
                ? "Sem detalhamento por categoria."
                : "Category breakdown unavailable."}
            </p>
          )}
          {rows.length > 0 && (
            <div className="quotes">
              <EstimateLabels
                period={period}
                label={
                  fund
                    ? tr("Funding")
                    : mode === "services"
                      ? pt
                        ? "Área"
                        : "Purpose"
                      : pt
                        ? "Categoria"
                        : "Category"
                }
              />
              {rows.map((row) => {
                const { name, annual, previous, parts } = row;
                const { amount, pace, ytd, prior } = spendingAmounts(
                  row,
                  period,
                  props,
                );
                const Icon = areaIcon(name);
                const expanded = focus === name;
                return (
                  <React.Fragment key={name}>
                    <button
                      className={fund ? "quote" : "quote outflow"}
                      aria-expanded={expanded}
                      onClick={() => setFocus(expanded ? "" : name)}
                    >
                      <span title={plainNames[name] ? tr(name) : undefined}>
                        <i aria-hidden="true">
                          <Icon size={17} />
                        </i>
                        {tr(plainNames[name] ?? name)}
                      </span>
                      <span>
                        <Amount loss={!fund} v={amount} cur={cur} />
                      </span>
                      <span>
                        <Amount loss={!fund} v={pace} cur={cur} />
                      </span>
                      <span>{num((100 * annual) / total, 1)}%</span>
                      <span
                        title={
                          year -
                          1 +
                          " · " +
                          display(previous) +
                          " / " +
                          year +
                          " · " +
                          display(annual)
                        }
                      >
                        <Spark
                          domain={domain}
                          series={previous > 0 ? [1, annual / previous] : []}
                          up={annual >= previous}
                        />
                      </span>
                      <Change a={ytd} b={prior} />
                    </button>
                    {expanded && (
                      <div className="expand">
                        {year} {pt ? "no ano" : "YTD"} · {display(ytd)} &nbsp; /
                        &nbsp; {year - 1} · {display(prior)}
                        {prior != null && (
                          <>
                            {" "}
                            &nbsp; / &nbsp; {tr("Difference ·")}{" "}
                            {money((fund ? 1 : -1) * (ytd - prior), cur)}
                          </>
                        )}
                        <Explain
                          title={
                            tr(plainNames[name] ?? name) +
                            " · " +
                            estimateWindows(pt)[period]
                          }
                          get={() => ({
                            ...spendingExplanation({
                              props,
                              mode,
                              fund,
                              row,
                              period,
                              t: (en, br) => (pt ? br : en),
                            }),
                            value: amount,
                            cur,
                            loss: !fund,
                            live: true,
                            method: "/sources?country=" + code + "#spending",
                          })}
                        />
                        {parts && (
                          <div>
                            {parts
                              .map(
                                ([k, v]) =>
                                  tr(plainNames[k] ?? k) +
                                  " · " +
                                  signed(v) +
                                  short(v, cur, 2),
                              )
                              .join(" / ")}{" "}
                            ({year} · {pt ? "anual" : "annual"})
                          </div>
                        )}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
          <div className="line spend-links">
            {profile && (
              <a href={url("/spending/" + slug(code))}>
                {pt ? "Relatório anual" : "Annual report"} →
              </a>
            )}
            {feed?.mix && !feed.mix.type && (
              <a href={url("/public-outcomes?country=" + code)}>
                {pt
                  ? "O que seus impostos mudaram?"
                  : "What did your taxes change?"}{" "}
                →
              </a>
            )}
            {feed?.mix && !feed.mix.type && feed.mix.year >= 2022 && (
              <a href={url("/nine-to-five?country=" + code)}>
                {pt
                  ? "Ver como um dia das 9h às 17h"
                  : "See it as a 9-to-5 day"}{" "}
                →
              </a>
            )}
            <a href={detail}>{tr("Method & sources")} →</a>
          </div>
        </>
      ) : (
        <p className="spend-missing">
          {pt ? "Estimativa indisponível." : "Estimate unavailable."}{" "}
          <a href={detail}>{tr("Method & sources")} →</a>
        </p>
      )}
    </section>
  );
}

export function SpendingSources({ code, profile, clocks, gdp, spending }) {
  const { pt, tr, num, url } = useLocale();
  const record = clocks[code];
  if (!record) return null;
  const year = record.year;
  const s = spendingToDate({
    code,
    year,
    profile,
    gdp,
    record,
    feed: spending,
    fraction: 1,
  });
  const t = (en, br) => (pt ? br : en);
  return (
    <section id="spending">
      <h2>
        {tr("Spending")} · {year}
      </h2>
      {!s ? (
        <p>{t("Estimate unavailable.", "Estimativa indisponível.")}</p>
      ) : (
        <>
          <p>
            {t(
              "The clock spreads estimated annual spending evenly over the local calendar year. Actual payment dates vary. Spending can include non-tax revenue and borrowing. Neither loss scenario is deducted. Today counts from local midnight. The 24h and 30D estimates use the selected number of days at each year’s pace. The trend compares annual amounts. YTD compares the same local date and time in each year. When the same spending shares apply to both years, categories grow at the same rate as total spending. Two or more categories below 1% each appear under “Others”. Health, education and defense remain separate.",
              "O relógio distribui a despesa anual estimada ao longo do ano local. As datas de pagamento variam. Os gastos podem incluir receitas não tributárias e empréstimos. Não descontamos os cenários de perdas. Hoje conta desde a meia-noite local. As estimativas de 24h e 30d usam o ritmo de cada ano. A tendência compara os valores anuais. A variação no ano compara a mesma data e hora local em cada ano. Quando as parcelas são iguais nos dois anos, as categorias crescem no mesmo ritmo do gasto total. Duas ou mais categorias com menos de 1% cada aparecem em “Outros”. Saúde, educação e defesa ficam separadas.",
            )}
          </p>
          {s.basis === "national" ? (
            <>
              <p>
                {t(
                  "We scale 2025 spending and funding by the change in nominal GDP since 2025. The financing gap can be covered by borrowing or asset sales.",
                  "Projetamos as despesas e o financiamento de 2025 pela variação do PIB nominal desde 2025. O déficit pode ser financiado por empréstimos ou venda de ativos.",
                )}{" "}
                {code !== "BR" &&
                  t(
                    "The spending report uses a different tax definition from the clock.",
                    "A definição de tributos do relatório de gastos difere da usada no relógio.",
                  )}{" "}
                {tr(profile.spending.note)}{" "}
                {code === "BR" &&
                  t(
                    "Tax receipts use the clock estimate. The 2025 baseline by purpose uses the Treasury’s 2024 service mix.",
                    "A receita tributária usa a estimativa do relógio. A base de 2025 por área usa a distribuição do Tesouro de 2024.",
                  )}
              </p>
              {+year >= signalYear && spendingReports[code] && (
                <>
                  <p>
                    {code === "BR"
                      ? t(
                          "Brazil’s federal proxy compares January–August 2026 with the same months of 2025. We use cumulative liquidated expenses excluding intra-budget entries. Annex 02 supplies functions and Annex 01 supplies debt interest, pay and pension benefits. We subtract federal loans, such as climate credit and funds lent to the BNDES development bank, because the annual base does not count them as spending. Education still includes student loans. Federal social insurance approximates old-age benefits.",
                          "O indicador federal compara janeiro a agosto de 2026 com os mesmos meses de 2025. Usamos despesas liquidadas acumuladas, sem as intraorçamentárias. O Anexo 02 traz as funções e o Anexo 01 traz juros, pessoal e benefícios previdenciários. Descontamos os empréstimos concedidos pela União, como o crédito do Fundo Clima e os recursos emprestados ao BNDES, porque a base anual não os conta como gasto. Educação ainda inclui o Fies. A previdência federal serve de aproximação para os benefícios por idade.",
                        )
                      : t(
                          "US federal outlays compare January–November 2026 with January–November 2025. For each year, we take the September fiscal total and replace the preceding October–November with the current one. Health includes Medicare. Federal education also covers training, employment and social services. Net interest is a proxy for gross interest.",
                          "Comparamos as despesas federais de janeiro a novembro de 2026 e de 2025. Em cada total fiscal de setembro, substituímos outubro e novembro do ano anterior pelos meses do ano corrente. Saúde inclui Medicare. Educação inclui também formação, emprego e serviços sociais. Os juros líquidos servem de aproximação para os juros brutos.",
                        )}
                  </p>
                  <p>
                    {t(
                      "For each category we apply federal growth to the matched amount, capped at the annual base, and nominal GDP growth to the rest. We rescale these weights to the projected total. The classifications differ across levels of government. These are modeled changes in spending, with a minus sign for outflows. A rising percentage means more spent.",
                      "Aplicamos a variação federal à parcela correspondente de cada categoria, limitada à base anual, e o crescimento nominal do PIB ao restante. Reajustamos esses pesos ao total projetado. As classificações variam entre esferas. As variações são estimativas. O sinal negativo indica saída de recursos. Uma alta percentual indica aumento do gasto.",
                    )}
                    {+year > signalYear &&
                      " " +
                        t(
                          `These reports end in ${signalYear}. Later years keep the ${signalYear} category shares, so every category grows at the same rate as total spending.`,
                          `Esses relatórios vão até ${signalYear}. Os anos seguintes mantêm as parcelas de ${signalYear} por categoria, e todas crescem no mesmo ritmo do gasto total.`,
                        )}
                  </p>
                  <SourceList items={spendingReports[code]} />
                </>
              )}
              <a href={url("/spending/" + slug(code))}>
                {tr("Where does my money go?")} →
              </a>
            </>
          ) : s.basis === "budget" ? (
            <>
              <p>
                {code === "CU"
                  ? t(
                      "Cuba’s 2026 budget, article 4, and 2025 budget, article 1. Current spending includes transfers.",
                      "Orçamentos de Cuba de 2026 (art. 4º) e 2025 (art. 1º). Despesas correntes incluem transferências.",
                    )
                  : t(
                      "We prorate the July–June budgets on either side of July 1.",
                      "Rateamos os orçamentos de julho a junho, com a mudança em 1º de julho.",
                    )}{" "}
                {code === "CK" &&
                  t(
                    "Includes development assistance and the 2026/27 projection in the 2025/26 budget. Unallocated is the difference from the published total.",
                    "Inclui ajuda ao desenvolvimento e a projeção de 2026/27 no orçamento de 2025/26. A diferença para o total publicado aparece como não atribuída.",
                  )}{" "}
                {code === "NU" &&
                  t(
                    "The second half uses the 2026/27 first reading proposal.",
                    "O segundo semestre usa a proposta de primeira leitura de 2026/27.",
                  )}
              </p>
              <SourceList items={budgets[code].sources} />
            </>
          ) : (
            <>
              <p>
                IMF WEO · {s.sourceYear} ·{" "}
                {num(spending.years[s.sourceYear].pct, 2)}%{" "}
                {t("of GDP", "do PIB")}.{" "}
                {t(
                  "We apply this general government expenditure share to projected nominal GDP. Revenue equals spending plus the fiscal balance.",
                  "Aplicamos a parcela de gastos do governo geral ao PIB nominal projetado. A receita equivale à despesa mais o resultado fiscal.",
                )}{" "}
                {s.mixYear && spending.mix.type
                  ? t(
                      "Expense shares use the general government statement of operations. Unallocated includes investment and any missing categories.",
                      "As parcelas usam o demonstrativo de operações do governo geral. A parte não atribuída inclui investimentos e categorias ausentes.",
                    ) +
                    " (" +
                    s.mixYear +
                    ")."
                  : s.mixYear
                    ? t(
                        "Functional shares come from the latest complete general government breakdown",
                        "As parcelas por função vêm do detalhamento completo mais recente do governo geral",
                      ) +
                      " (" +
                      s.mixYear +
                      ")."
                    : t(
                        "No recent complete breakdown by function is available.",
                        "Não há detalhamento recente completo por função.",
                      )}
              </p>
              <SourceList
                items={[
                  [
                    "IMF · World Economic Outlook",
                    "https://data.imf.org/en/Datasets/WEO",
                  ],
                  [
                    spending.mix?.type
                      ? "IMF · GFS Statement of Operations"
                      : "IMF · GFS COFOG",
                    spending.mix?.type
                      ? "https://data.imf.org/en/Datasets/GFS_SOO"
                      : "https://data.imf.org/en/Datasets/GFS_COFOG",
                  ],
                ]}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
