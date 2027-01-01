import { signals } from "./projection.js";
import React from "react";
import { useLocale } from "./locale.js";
import { counterAt, gdpToDate } from "./current.js";
import { clockAmounts } from "./model.js";

export function ClockSources({
  code,
  clocks,
  gdp,
  impostometro,
  updated,
  now,
  profile,
}) {
  const { pt, num, date, tr, magnitude, money, names } = useLocale();
  const r = clocks[code];
  if (!r)
    return (
      <p id="clock">
        {names[code].name} ·{" "}
        {tr(
          "No recent annual tax base could be verified. The clock is unavailable here.",
        )}
      </p>
    );
  const { currency: cur } = r;
  const base = { ...r, ...r.basis };
  const signal = signals[r.signal];
  const prev = gdp?.[r.year - 1];
  const period = clockAmounts(r, now, now, code);
  const { year, amounts } = period;
  const row = gdp?.[year];
  const economy = row?.currency === cur && gdpToDate(row, period);
  const comparator = code === "BR" ? counterAt(impostometro, now) : null;
  const fmt = (v) => magnitude(v, cur, 2) || money(v, cur);
  const ratio =
    base.taxGDP > 0 ? num(base.taxGDP, 2) + "% " + tr("of GDP") : null;
  const implied = ratio
    ? magnitude((base.total * 100) / base.taxGDP, cur, 2)
    : null;
  return (
    <>
      <section id="clock" className="macro-info">
        <h2>
          {names[code].name} · {pt ? "Acumulado em" : "Year to date in"} {year}
        </h2>
        <dl className="source-figures">
          <div>
            <dt>{pt ? "Tributos estimados" : "Estimated taxes"} · TAXDAQ</dt>
            <dd>≈ {money(amounts.year, cur)}</dd>
          </div>
          {code === "BR" && (
            <div className="counter">
              <dt>
                <a href="https://impostometro.com.br/">Impostômetro ↗</a> · ACSP
              </dt>
              <dd>
                {comparator != null
                  ? "≈ " + money(comparator, cur)
                  : pt
                    ? "Aguardando atualização"
                    : "Awaiting update"}
              </dd>
            </div>
          )}
          {economy?.total > 0 && (
            <>
              <div>
                <dt>{pt ? "PIB nominal estimado" : "Estimated nominal GDP"}</dt>
                <dd>
                  ≈{" "}
                  {row.proxy
                    ? magnitude(economy.total, cur, 1)
                    : money(economy.total, cur)}
                </dd>
              </div>
              <div>
                <dt>{tr("Tax-to-GDP")} · TAXDAQ</dt>
                <dd>
                  ≈{" "}
                  {num((amounts.year / economy.total) * 100, row.proxy ? 1 : 2)}
                  %
                </dd>
              </div>
            </>
          )}
        </dl>
        {comparator != null && (
          <p>
            Impostômetro · {pt ? "Consulta" : "Checked"}{" "}
            {date(impostometro.date)} {impostometro.stamp.slice(11, 16)} São
            Paulo.
          </p>
        )}
        {economy?.total > 0 && (
          <p>
            {economy.count > 0 && (
              <>
                {pt ? "PIB até o" : "GDP through"}{" "}
                {pt ? economy.count + "º trimestre" : "Q" + economy.count} (
                {economy.source}) · {fmt(economy.reported)}.{" "}
                {pt ? "Desde então" : "Since then"} ≈ {fmt(economy.estimated)}
                .{" "}
              </>
            )}
            {row.method ? (
              <>
                <a href={row.url}>{tr(row.source)} ↗</a>{" "}
                {row.method === "deficit" ? (
                  pt ? (
                    "Estimativa indireta e incerta. Dividimos o déficit projetado de 132,91 bilhões de CUP pela parcela aproximada de 11% do PIB no mesmo estudo. O teto fiscal posterior é diferente."
                  ) : (
                    "Rough proxy from the same study’s projected CUP 132.91 billion deficit divided by its approximate 11% GDP share. The later fiscal ceiling differs."
                  )
                ) : row.method === "inflation" ? (
                  <>
                    <a href={row.baseUrl}>
                      {pt ? "Base de 2025" : "2025 base"} ↗
                    </a>{" "}
                    {pt
                      ? "Aplicamos crescimento real de 1% e inflação de 3,8% sobre NZD 54,24 milhões. Usamos a inflação ao consumidor como aproximação incerta do deflator do PIB."
                      : "We apply 1% real growth and 3.8% inflation to NZD 54.24 million. Consumer inflation is an uncertain proxy for the GDP deflator."}
                  </>
                ) : row.method === "annual" ? (
                  pt ? (
                    "Distribuímos a projeção anual pelos dias do ano."
                  ) : (
                    "We distribute the annual projection evenly across the year."
                  )
                ) : row.method === "pace" ? (
                  pt ? (
                    "Estimamos os dias restantes pela média diária do primeiro semestre."
                  ) : (
                    "We estimate the remaining days at the first half’s average daily rate."
                  )
                ) : pt ? (
                  "Rateamos os valores dos exercícios de 2025 e 2026 a partir de 21 de março."
                ) : (
                  "We prorate the 2025 and 2026 fiscal years at their March 21 boundary."
                )}
              </>
            ) : economy.reported >= economy.forecast ? (
              pt ? (
                "Mantemos a média diária observada."
              ) : (
                "We continue at the observed daily average."
              )
            ) : pt ? (
              "Distribuímos o saldo da projeção anual do FMI pelos dias sem dados publicados."
            ) : (
              "We spread the remaining IMF annual forecast evenly across days without published GDP."
            )}{" "}
            {year} · {fmt(economy.forecast)}.{" "}
            {pt
              ? "Dividimos os tributos estimados desde janeiro pelo PIB estimado no mesmo período."
              : "We divide estimated taxes since January by GDP for the same period."}{" "}
            {!row.method && updated?.gdp && (
              <>
                {pt ? "Consulta" : "Checked"} · {date(updated.gdp.slice(0, 10))}{" "}
                UTC.
              </>
            )}
          </p>
        )}
      </section>
      <section className="base" id="annual">
        <h2>
          {tr("Annual basis for")} {names[code].name}
        </h2>
        {r.basis && (
          <>
            <p>
              {year} · {pt ? "Projeção anual" : "Annual projection"} ≈{" "}
              {money(r.total, cur)}
              {" · "}
              {r.year - 1}
              {r.priorEstimated ? " · est." : ""} ≈ {money(r.prior, cur)}
            </p>
            <p>
              {r.rolled
                ? pt
                  ? "Atualizamos a projeção anterior pelo crescimento do PIB nominal."
                  : "We scale the previous projection by nominal GDP growth."
                : r.priorEstimated
                  ? pt
                    ? "Aplicamos a última proporção de tributos no PIB aos dois anos."
                    : "We apply the last available tax-to-GDP share to both years."
                  : signal
                    ? pt
                      ? "Projetamos a arrecadação do ano anterior com taxas de crescimento por esfera de governo, explicadas abaixo."
                      : "We project the previous year’s receipts with growth rates by level of government, explained below."
                    : pt
                      ? "Projetamos a arrecadação do ano anterior pelo crescimento do PIB nominal."
                      : "We scale the previous year’s receipts by nominal GDP growth."}{" "}
              {r.priorGDP && (
                <>
                  {pt ? "PIB" : "GDP"} · {r.year - 1} {fmt(r.priorGDP)} →{" "}
                  {r.year} {fmt(r.forecast)}.{" "}
                  <a href={prev?.url || "https://data.imf.org/en/Datasets/WEO"}>
                    {/* Annual totals come from the IMF unless the row has its own URL. */}
                    {tr(prev?.url ? prev.source : "IMF")} ↗
                  </a>
                </>
              )}
            </p>
            {signal && (
              <p>
                <a href={signal.url}>{signal.source} ↗</a>
                {" · "}
                {pt
                  ? "Usamos a variação federal como aproximação para o governo central e o crescimento nominal do PIB para as demais esferas. Nos EUA usamos também o crescimento das contribuições para os fundos sociais. Os pesos das categorias disponíveis refletem os dados federais. Ajustamos a soma ao total projetado. Os períodos fiscais podem variar."
                  : "Federal growth approximates central government growth. Other levels follow nominal GDP, except US social funds, which follow social insurance receipts. Available federal categories guide relative weights, rescaled to the projected total. Reporting periods differ."}
                {code === "CA" &&
                  (pt
                    ? " O orçamento apresenta projeções."
                    : " Budget figures are forecasts.")}
              </p>
            )}
          </>
        )}
        <p>{basis(base, { tr, money })}</p>
        {ratio && (
          <p>
            {base.year} · {tr("Annual tax revenue")} ≈{" "}
            {magnitude(base.total, cur)} · {tr("Implied GDP")} ≈ {implied} ·{" "}
            {ratio}
          </p>
        )}
        {r.population > 0 && (
          <p>
            {tr(
              "Per capita divides estimated taxes since January 1 by the population of",
            )}{" "}
            {num(r.population)} {tr("residents in")} {r.popYear}.{" "}
            {r.popSource && (
              <a href={r.popSource}>
                {pt ? "População residente" : "Resident population"} ↗
              </a>
            )}
          </p>
        )}
        {r.categories.length > 0 && (
          <p>
            {pt
              ? "As janelas usam médias diárias. A variação compara os acumulados até a mesma data em"
              : "The windows use average daily rates. Growth compares the same year-to-date period in"}{" "}
            {r.year} {tr("with")} {r.year - 1}.{" "}
            {pt
              ? "Os gráficos incluem estimativas. Diferenças entre as parcelas disponíveis e o total aparecem como valores não atribuídos ou ajustes líquidos."
              : "Trends include projections. Unallocated amounts and net adjustments reconcile the available components with the total."}
          </p>
        )}
        {code === "US" && (
          <p>
            {tr(
              "Gross Treasury deposits in selected accounts, including some fees. The 24H view compares the latest two reporting days. Longer windows compare adjacent calendar periods. The sparkline shows up to 100 daily reports. These flows differ from net all-government taxes.",
            )}
          </p>
        )}
        {profile?.benchmarks && (
          <section className="comparison">
            <h3>{tr("How Brazil’s estimates compare")}</h3>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>{tr("Source")}</th>
                    {profile.benchmarks.map((b) => (
                      <th key={b.year}>{b.year}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["oecd", tr("OECD")],
                    ["treasury", tr("National Treasury")],
                    ["impostometro", "Impostômetro"],
                  ].map(([key, title]) => (
                    <tr key={key}>
                      <td>{title}</td>
                      {profile.benchmarks.map((b) => (
                        <td key={b.year}>
                          {b[key] ? magnitude(b[key], cur) : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {tr(
                "The clock uses the National Treasury estimate. Cross-country comparisons use the OECD series. Brazil’s Treasury excludes FGTS and Sistema S. The São Paulo Commercial Association’s Impostômetro includes fines, interest and monetary adjustments and estimates unpublished collections from past trends. Coverage and revisions differ.",
              )}
            </p>
            <a href="https://impostometro.com.br/">Impostômetro ↗</a>
            {" · "}
            <a href="https://www.impostometro.com.br/home/metodologiaimpostometro">
              {tr("Methodology")} ↗
            </a>
            {" · "}
            <a
              href="#research"
              onClick={() => {
                document.getElementById("research").open = true;
              }}
            >
              {tr("Research sources")}
            </a>
          </section>
        )}
        {profile && (
          <details>
            <summary>
              {tr("Country research ·")} {tr(profile.period)}
            </summary>
            <p>
              {money(profile.total, cur)}. {tr(profile.taxNote)}
            </p>
            {profile.categories.map(([n, v]) => (
              <div className="line" key={n}>
                {tr(n)}
                <b>{money(v, cur)}</b>
              </div>
            ))}
            <a
              href="#research"
              onClick={() => {
                document.getElementById("research").open = true;
              }}
            >
              {tr("Research sources")}
            </a>
          </details>
        )}
      </section>
    </>
  );
}
function basis(r, { tr, money }) {
  if (r.source === "tesouro")
    return (
      tr(
        "Brazil’s National Treasury estimates total tax receipts across all levels of government at",
      ) +
      " " +
      money(r.total, r.currency) +
      " " +
      tr("in") +
      " " +
      r.year +
      "."
    );
  return (
    (r.source === "oecd"
      ? tr("OECD general government revenue including social contributions,") +
        " " +
        r.year +
        " " +
        tr("(recent figures may be provisional)")
      : (r.source === "grd" ? "UNU-WIDER" : tr("World Bank")) +
        " " +
        tr("tax-to-GDP ratio × nominal GDP in") +
        " " +
        r.year +
        " " +
        tr("(derived USD estimate, government coverage varies)")) +
    " · " +
    money(r.total, r.currency) +
    " " +
    r.currency +
    "."
  );
}
