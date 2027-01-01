import React, { memo, useState } from "react";
import { useLocale } from "./locale.js";
import { historyFor, taxDays } from "./insights.js";
import { Switch } from "./common.jsx";
import { Explain } from "./explain.jsx";
import { dayShareExplanation } from "./explain-pages.js";

function Trend({ rows, precision = 2, label }) {
  const { num, pt } = useLocale();
  const [selected, S] = useState(null);
  if (!rows.length)
    return (
      <p>
        {pt ? "Sem observações comparáveis." : "No comparable observations."}
      </p>
    );
  const index = selected ?? rows.length - 1,
    active = rows[index],
    previous = rows[index - 1],
    diff = previous && active.value - previous.value;
  const low = Math.min(...rows.map((r) => r.value)),
    high = Math.max(...rows.map((r) => r.value));
  const min = Math.max(0, Math.floor(low) - 1),
    max =
      precision === 0
        ? Math.min(100, Math.ceil(high) + 1)
        : Math.ceil(high) + 1;
  const x = (r) =>
    49 +
    (363 * (r.year - rows[0].year)) / (rows.at(-1).year - rows[0].year || 1);
  const y = (r) => 76 - (68 * (r.value - min)) / (max - min);
  function point(e) {
    const box = e.currentTarget.getBoundingClientRect(),
      pos = (420 * (e.clientX - box.left)) / box.width;
    S(
      rows.reduce(
        (best, row, i) =>
          Math.abs(x(row) - pos) < Math.abs(x(rows[best]) - pos) ? i : best,
        0,
      ),
    );
  }
  return (
    <div className="trend">
      <div className="line">
        <strong>
          {num(active.value, precision)} <small>{active.year}</small>
        </strong>
        {previous && (
          <span>
            {diff > 0 ? "+" : ""}
            {num(diff, precision)} vs. {previous.year}
          </span>
        )}
      </div>
      {rows.length > 1 && (
        <>
          <svg
            viewBox="0 0 420 84"
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-valuemin={rows[0].year}
            aria-valuemax={rows.at(-1).year}
            aria-valuenow={active.year}
            aria-valuetext={active.year + " · " + num(active.value, precision)}
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") S(null);
            }}
            onBlur={() => S(null)}
            onKeyDown={(e) => {
              const next = {
                ArrowLeft: index - 1,
                ArrowRight: index + 1,
                ArrowDown: index - 1,
                ArrowUp: index + 1,
                Home: 0,
                End: rows.length - 1,
              }[e.key];
              if (next != null) {
                e.preventDefault();
                S(Math.max(0, Math.min(rows.length - 1, next)));
              }
            }}
          >
            <g fontSize="13" fill="var(--dim)" textAnchor="end">
              <text x="34" y="13">
                {num(max)}
              </text>
              <text x="34" y="80">
                {num(min)}
              </text>
            </g>
            <path d="M45 76H412M45 42H412M45 8H412" stroke="var(--rule)" />
            <path
              d={rows
                .map(
                  (r, i) =>
                    (i && r.year - rows[i - 1].year === 1 ? "L" : "M") +
                    x(r) +
                    " " +
                    y(r),
                )
                .join(" ")}
              stroke="var(--gold)"
              strokeWidth="2"
              fill="none"
            />
            {rows.map((r) => (
              <circle
                key={r.year}
                cx={x(r)}
                cy={y(r)}
                r={r === active ? 5 : 2.4}
                fill={r === active ? "white" : "var(--gold)"}
              />
            ))}
          </svg>
          <div className="line">
            <span>{rows[0].year}</span>
            <span>{rows.at(-1).year}</span>
          </div>
        </>
      )}
      {active.tax != null && precision === 2 && (
        <div className="formula">
          {num(active.tax, 2)}% {pt ? "do PIB ÷ IDH de" : "of GDP ÷ HDI of"}{" "}
          {num(active.hdi, 3)}
        </div>
      )}
    </div>
  );
}
function Days({ rate, label, ...of }) {
  const { num, tr, pt } = useLocale();
  const days = taxDays(rate);
  return (
    <div className="days-line">
      <div className="line">
        <span>
          {label}
          <Explain
            title={label}
            get={() =>
              dayShareExplanation({
                ...of,
                rate,
                t: (en, br) => (pt ? br : en),
              })
            }
          />
        </span>
        <b>
          {num(rate, 2)}% · {num(days)} {tr("days")}
        </b>
      </div>
      <div className="day-track">
        <div style={{ width: Math.max(0, Math.min(rate, 100)) + "%" }} />
      </div>
      {rate < 0 && <small>{pt ? "Benefício líquido" : "Net benefit"}</small>}
    </div>
  );
}
function useSeries(code) {
  const { tr, pt } = useLocale();
  const [mode, setMode] = useState(
    code === "BR" ? "national" : "international",
  );
  const series = historyFor(code, mode === "national");
  const source = {
    tesouro: tr("National Treasury"),
    oecd: tr("OECD"),
    grd: "UNU-WIDER",
    taxwb: tr("World Bank"),
  }[series.tax?.source];
  const chooser = code === "BR" && (
    <Switch
      value={mode}
      set={setMode}
      label={tr("Source")}
      options={{ national: tr("National Treasury"), international: tr("OECD") }}
    />
  );
  return { ...series, source, mode, chooser, t: (en, br) => (pt ? br : en) };
}

export function TaxDays({ code, burden, benchmark }) {
  const { url } = useLocale();
  const { tax, wage, source, chooser, t } = useSeries(code);
  const year = wage?.year || historyFor(code).tax?.year || 2023;
  return (
    <section id="tax-days" className="insights tax-days">
      <div className="line">
        <h2>
          {t(
            "Days of work to pay taxes",
            "Dias de trabalho para pagar tributos",
          )}
        </h2>
        {chooser}
      </div>
      <div className="insight-grid">
        <div>
          <p>
            {t(
              "Red shows the share of a 365-day year spent paying taxes.",
              "O vermelho indica a parcela de 365 dias destinada aos tributos.",
            )}
          </p>
          {benchmark && (
            <p>
              <a href={benchmark.url}>IBPT ↗</a>{" "}
              {t(
                "includes taxes on income, property and consumption across Brazil. Your estimate covers the taxes listed above.",
                "considera tributos sobre renda, patrimônio e consumo em todo o Brasil. Sua estimativa inclui os tributos listados acima.",
              )}
            </p>
          )}
          {wage && (
            <p>
              {t(
                "The OECD benchmark covers a single worker without children earning the average wage. It excludes consumption taxes.",
                "A referência da OCDE considera uma pessoa solteira sem filhos com salário médio. Exclui tributos sobre o consumo.",
              )}
            </p>
          )}
          {tax && (
            <p>
              {t(
                "The GDP measure includes taxes paid by businesses.",
                "O cálculo pelo PIB inclui tributos pagos por empresas.",
              )}
            </p>
          )}
          <a
            href={url(
              "/countries?country=" +
                code +
                "&indicator=" +
                (wage ? "workerDays" : "gdpDays") +
                "&year=" +
                year,
            )}
          >
            {t("Compare countries →", "Comparar países →")}
          </a>
        </div>
        <div>
          {burden != null && (
            <Days
              kind="yours"
              rate={burden * 100}
              label={t("Your estimate", "Sua estimativa")}
            />
          )}
          {benchmark && (
            <Days
              kind="ibpt"
              year={benchmark.year}
              link={["IBPT", benchmark.url]}
              rate={benchmark.rate}
              label={t("IBPT · Brazil ", "IBPT · Brasil ") + benchmark.year}
            />
          )}
          {wage && (
            <Days
              kind="wage"
              year={wage.year}
              rate={wage.wage}
              label={
                t("Average worker", "Trabalhador médio") + " · " + wage.year
              }
            />
          )}
          {tax && (
            <Days
              kind="gdp"
              year={tax.year}
              source={tax.source}
              rate={tax.tax}
              label={
                t("GDP equivalent", "Equivalente em PIB") +
                " · " +
                source +
                " " +
                tax.year
              }
            />
          )}
          {!tax && !wage && (
            <p>
              {t("No comparable observations.", "Sem observações comparáveis.")}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function EfficiencyRatio({ code }) {
  const { url } = useLocale();
  const { ratios, mode, source, chooser, t } = useSeries(code);
  return (
    <section className="insights insight-grid efficiency-ratio">
      <div>
        <h2>{t("Efficiency ratio", "Índice de eficiência")}</h2>
        {chooser}
        <p>
          {t(
            "Tax revenue as a percentage of GDP divided by the Human Development Index for the same year. A lower ratio means fewer GDP percentage points of tax per HDI unit.",
            "Carga tributária em pontos percentuais do PIB dividida pelo Índice de Desenvolvimento Humano do mesmo ano. Um índice menor indica menos pontos do PIB em tributos por unidade de IDH.",
          )}
        </p>
        <p>
          {t(
            "Health, education and income reflect many influences. This ratio alone cannot establish how effectively taxes are spent.",
            "Saúde, educação e renda dependem de muitos fatores. O índice isolado não mede a eficácia do gasto público.",
          )}
        </p>
        <a href={url("/efficiency?country=" + code)}>
          {t("Compare similar economies →", "Comparar economias semelhantes →")}
        </a>
      </div>
      <div>
        <div className="data-source">
          {source && source + " × "}
          <a href="https://hdr.undp.org/data-center/human-development-index">
            {t("UNDP · HDI", "PNUD · IDH")} ↗
          </a>
        </div>
        <Trend
          key={mode}
          rows={ratios}
          label={t(
            "Tax to HDI ratio by year",
            "Carga tributária por IDH a cada ano",
          )}
        />
      </div>
    </section>
  );
}

export const CorruptionIndicators = memo(function CorruptionIndicators({
  code,
}) {
  const { scores, survey } = historyFor(code);
  const { pt, num, tr } = useLocale();
  const t = (en, br) => (pt ? br : en);
  return (
    <section className="insights insight-grid" id="leak">
      <div>
        <h2>{t("Corruption indicators", "Indicadores de corrupção")}</h2>
        <p>
          {t(
            "Transparency International measures perceptions of public-sector corruption. Higher scores indicate a cleaner public sector, from 0 to 100.",
            "A Transparência Internacional mede a percepção da corrupção no setor público. Quanto maior a pontuação, de 0 a 100, menor a corrupção percebida.",
          )}
        </p>
        <p>
          {survey ? (
            <>
              <b>{num(survey[1], 1)}%</b>
              {t(
                " of surveyed firms faced at least one request for a bribe",
                " das empresas pesquisadas receberam ao menos um pedido de propina",
              )}{" "}
              ({survey[0]}).{" "}
            </>
          ) : (
            t(
              "No comparable survey of firms. ",
              "Sem pesquisa comparável de empresas. ",
            )
          )}
          <a href="https://data.worldbank.org/indicator/IC.FRM.BRIB.ZS">
            {tr("World Bank")} ↗
          </a>
        </p>
        <p>
          {t(
            "Neither indicator measures money lost. No verified live loss rate is available.",
            "Nenhum desses indicadores mede perdas em dinheiro. Não há uma taxa de perda verificada em tempo real.",
          )}{" "}
          <a href="https://blogs.worldbank.org/en/governance/what-are-costs-corruption">
            {t("Why?", "Por quê?")}
          </a>
        </p>
      </div>
      <div>
        <div className="data-source">
          <a href="https://www.transparency.org/en/cpi/2025">
            {tr("Corruption Perceptions Index")} ↗
          </a>{" "}
          · 0–100
        </div>
        <Trend
          rows={scores}
          label={tr("Corruption Perceptions Index")}
          precision={0}
        />
      </div>
    </section>
  );
});
