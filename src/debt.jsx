import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChartLine,
  ChevronDown,
  Info,
  Pause,
  Play,
  X,
} from "lucide-react";
import { useLocale } from "./locale.js";
import { CountryComparison } from "./comparison.jsx";
import { External, Flag } from "./common.jsx";
import { Explain } from "./explain.jsx";
import { debtExplanation, refinanceExplanation } from "./explain-pages.js";
import {
  projection,
  householdRows,
  rateLabel,
  archives,
  dollarCorrelations,
  exchangeChange,
} from "./debt.js";

function useLabels() {
  const locale = useLocale(),
    { pt, num, lang } = locale;
  const t = (br, en) => (pt ? br : en);
  const pct = (n) => (n == null ? "—" : num(n, 2) + "%");
  const pp = (n) => (n > 0 ? "+" : "") + num(n, 2) + " p.p.";
  const date = (s) =>
    !s
      ? "—"
      : s.length === 4
        ? s
        : new Date(
            s + (s.length === 7 ? "-01" : "") + "T00:00:00Z",
          ).toLocaleDateString(lang, {
            timeZone: "UTC",
            day: s.length === 7 ? undefined : "2-digit",
            month: "short",
            year: "numeric",
          });
  return { ...locale, t, pct, pp, date };
}
function Counter({ code, debt, start }) {
  const { t, money, magnitude, names } = useLabels();
  const [at, setAt] = useState(start),
    [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const tick = () => {
      if (!document.hidden) setAt(Date.now());
    };
    tick();
    const timer = setInterval(
      tick,
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 1000
        : 100,
    );
    return () => clearInterval(timer);
  }, [paused]);
  const { total, speed, year } = projection(debt.annual, code, at);
  if (total == null)
    return (
      <div className="nd-unavailable">
        {t(
          "Não há dois fechamentos consecutivos para estimar a dívida de ",
          "Two consecutive year-end estimates are unavailable for ",
        )}
        {year}.
      </div>
    );
  const readable = magnitude(total, debt.currency);
  const amount = money(total, debt.currency, Math.abs(speed) < 10 ? 2 : 0);
  return (
    <>
      <div className="nd-live">
        <i className={paused ? "paused" : ""} />
        {paused
          ? t("Pausado", "Paused")
          : t("Estimativa em tempo real", "Live estimate")}
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={
            paused
              ? t("Retomar contador", "Resume counter")
              : t("Pausar contador", "Pause counter")
          }
        >
          {paused ? <Play size={13} /> : <Pause size={13} />}
        </button>
      </div>
      <div className="nd-amount" style={{ "--digits": amount.length }}>
        {amount}
      </div>
      {readable && <div className="nd-readable">≈ {readable}</div>}
      <div className="nd-sub">
        <b>
          {speed > 0 ? "+" : speed < 0 ? "−" : ""}
          {money(Math.abs(speed), debt.currency, Math.abs(speed) < 10 ? 2 : 0)}
        </b>{" "}
        {t("por segundo", "per second")} ·{" "}
        {t("ritmo médio projetado para ", "projected average for ")}
        {year}
        <Explain
          title={t("Dívida pública", "National debt")}
          get={() => ({
            ...debtExplanation({
              annual: debt.annual,
              code,
              iso3: names[code].iso3,
              now: at,
              t: (en, br) => t(br, en),
            }),
            value: total,
            cur: debt.currency,
          })}
        />
      </div>
    </>
  );
}
const stamp = (s) =>
  Date.parse(s.length === 4 ? s + "-01-01" : s.length === 7 ? s + "-01" : s);
function Curve({ rows, step = false, mini = false, index }) {
  const vals = rows.map((r) => r[1]),
    hi = Math.max(...vals),
    lo = Math.min(...vals);
  const start = stamp(rows[0][0]),
    span = stamp(rows.at(-1)[0]) - start || 1;
  const x = (i) => ((stamp(rows[i][0]) - start) * 600) / span;
  const y = (i) => (hi === lo ? 80 : 152 - (144 * (vals[i] - lo)) / (hi - lo));
  const d = rows
    .map((_, i) =>
      i === 0
        ? "M0 " + y(0)
        : step
          ? "H" + x(i) + "V" + y(i)
          : "L" + x(i) + " " + y(i),
    )
    .join("");
  return (
    <svg viewBox="0 0 600 160" aria-hidden="true" preserveAspectRatio="none">
      {!mini &&
        [8, 80, 152].map((v) => (
          <path
            key={v}
            d={"M0 " + v + "H600"}
            stroke="var(--rule)"
            vectorEffect="non-scaling-stroke"
            strokeDasharray="4 4"
          />
        ))}
      <path d={d + "V160H0Z"} fill="currentColor" fillOpacity=".06" />
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth={mini ? 1.4 : 2.3}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {index != null && (
        <>
          <path
            d={"M" + x(index) + " 0V160"}
            stroke="currentColor"
            opacity=".45"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={x(index)} cy={y(index)} r="4" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

function History({ metric, series, onClose }) {
  const { t, date } = useLabels();
  const [period, setPeriod] = useState(5),
    [hover, setHover] = useState(null);
  const { rows, format, label, note, accent } = series[metric];
  const year = +rows.at(-1)[0].slice(0, 4);
  const cutoff = String(year - period) + rows.at(-1)[0].slice(4);
  const data = rows.filter(([day]) => day >= cutoff);
  const carry = rows.findLast(([day]) => day < cutoff);
  if (metric === "rate" && carry && data[0][0] > cutoff)
    data.unshift([cutoff, carry[1]]);
  const idx = Math.min(hover ?? data.length - 1, data.length - 1);
  const display = ([day, v]) => format(v, day);
  const annual = data[0][0].length === 4;
  const values = data.map((r) => r[1]);
  const select = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const start = stamp(data[0][0]),
      target =
        start +
        ((stamp(data.at(-1)[0]) - start) * (e.clientX - box.left)) / box.width;
    setHover(
      data.reduce(
        (best, r, i) =>
          Math.abs(stamp(r[0]) - target) <
          Math.abs(stamp(data[best][0]) - target)
            ? i
            : best,
        0,
      ),
    );
  };
  return (
    <section
      className="panel nd-history"
      id="nd-chart"
      style={{ "--accent": accent }}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="nd-flex">
        <h2>{label}</h2>
        <div className="nd-options">
          {[...(annual ? [5, 10] : [1, 5, 10])]
            .filter(
              (p) => p === 5 || p === 1 || +rows[0][0].slice(0, 4) < year - 5,
            )
            .map((p) => (
              <button
                key={p}
                aria-pressed={period === p}
                disabled={period === p}
                onClick={() => {
                  setHover(null);
                  setPeriod(p);
                }}
              >
                {p}
                {t("A", "Y")}
              </button>
            ))}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Fechar gráfico", "Close chart")}
            title={t("Fechar gráfico", "Close chart")}
          >
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="nd-caption">
        <b>{display(data[idx])}</b> {date(data[idx][0])}
      </div>
      <div
        className="nd-plot"
        onPointerMove={select}
        onPointerDown={select}
        onPointerLeave={() => setHover(null)}
        tabIndex={0}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={data.length - 1}
        aria-valuenow={idx}
        aria-valuetext={date(data[idx][0]) + " " + display(data[idx])}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            setHover(
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? data.length - 1
                  : Math.max(
                      0,
                      Math.min(
                        data.length - 1,
                        idx + (e.key === "ArrowRight" ? 1 : -1),
                      ),
                    ),
            );
          }
        }}
      >
        <div className="nd-scale">
          {[Math.max(...values), Math.min(...values)].map((v, i) => (
            <span key={i}>{format(v, data.at(-1)[0])}</span>
          ))}
        </div>
        <Curve rows={data} index={idx} step={metric === "rate"} />
      </div>
      <div className="nd-axis">
        <span>{date(data[0][0])}</span>
        <span>{date(data.at(-1)[0])}</span>
      </div>
      <details>
        <summary>{t("Ver dados", "View data")}</summary>
        <div className="nd-data">
          {[...data].reverse().map((row) => (
            <div className="nd-flex" key={row[0]}>
              {date(row[0])}
              <b>{display(row)}</b>
            </div>
          ))}
        </div>
      </details>
      <div className="nd-sub">{note}</div>
    </section>
  );
}
function ImportsInfo() {
  const { t } = useLabels();
  const id = React.useId();
  const [position, setPosition] = useState(null);
  function show(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const width = Math.min(306, window.innerWidth - 32);
    const x = Math.max(
      16,
      Math.min(rect.left - width / 2, window.innerWidth - width - 16),
    );
    setPosition({
      width,
      left: x - rect.left,
      ...(rect.top < 165 ? { top: "100%" } : { bottom: "100%" }),
    });
  }
  return (
    <span className="nd-info" onMouseLeave={() => setPosition(null)}>
      <button
        type="button"
        aria-label={t(
          "O que são meses de importações?",
          "What are months of imports?",
        )}
        aria-describedby={id}
        onMouseEnter={show}
        onFocus={show}
        onBlur={() => setPosition(null)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setPosition(null);
        }}
      >
        <Info size={15} />
      </button>
      <span role="tooltip" id={id} hidden={!position} style={position}>
        {t(
          "Indica quantos meses de importações o país poderia pagar com as reservas internacionais. Dividimos as reservas pelo gasto médio mensal com bens e serviços importados.",
          "This shows how many months of imports the country could pay for with its reserves. We divide reserves by average monthly spending on imported goods and services.",
        )}
      </span>
    </span>
  );
}

function Insights({ model, debt }) {
  const { t, num, pct, pp, short, date } = useLabels();
  const { current: c, previous: p, year, total } = model;
  const [share, setShare] = useState(20);
  const res = debt.reserves.at(-1);
  const priorRate = debt.rates?.findLast(
    ([day]) => day <= +debt.asOf.slice(0, 4) - 1 + debt.asOf.slice(4),
  );
  const rateChange = priorRate ? debt.rates.at(-1)[1] - priorRate[1] : null;
  const last = debt.cpi.at(-1),
    before = debt.cpi.find(
      (x) => last && x[0] === +last[0].slice(0, 4) - 1 + last[0].slice(4),
    );
  return (
    <section className="panel nd-insights">
      <div>
        <h2>{t("O que pesa na conta", "What drives the numbers")}</h2>
        {c?.[0] != null && p?.[0] != null && (
          <p>
            <strong>
              {t("Dívida/PIB", "Debt/GDP")} {pp(c[0] - p[0])}
            </strong>{" "}
            {t("em ", "in ")}
            {year}.{" "}
            {c[0] > p[0]
              ? t(
                  "A dívida cresce em relação ao tamanho da economia.",
                  "Debt is rising relative to the size of the economy.",
                )
              : t(
                  "O peso da dívida no PIB está estável ou em queda.",
                  "Debt is stable or falling relative to output.",
                )}{" "}
            {c[2] != null && t("O FMI projeta ", "The IMF projects a ")}
            {c[2] != null &&
              (c[2] < 0
                ? t("déficit de ", "deficit of ")
                : t("superávit de ", "surplus of "))}
            {c[2] != null && pct(Math.abs(c[2])) + t(" do PIB.", " of GDP.")}
          </p>
        )}
        {rateChange != null && (
          <p>
            <strong>
              {t("Juros ", "Policy rate ")}
              {pp(rateChange)}
            </strong>{" "}
            {t("nos 12 meses até ", "over the year to ")}
            {date(debt.asOf)}.{" "}
            {t(
              "O efeito no custo da dívida depende de quando os títulos vencem ou têm a taxa reajustada.",
              "The impact on debt costs depends on when bonds mature or reprice.",
            )}
          </p>
        )}
        {before && (
          <p>
            <strong>
              {t("Inflação ", "Inflation ")}
              {pp(last[1] - before[1])}
            </strong>{" "}
            {t(
              "em relação à taxa de um ano antes. ",
              "compared with a year earlier. ",
            )}
            {date(last[0])} ·{" "}
            {last[1] > 0
              ? t(
                  "Os preços subiram em 12 meses.",
                  "Prices are up over the past 12 months.",
                )
              : t(
                  "O nível de preços não subiu nos últimos 12 meses.",
                  "The price level has not risen over 12 months.",
                )}
          </p>
        )}
        {res?.[2] != null && (
          <p>
            <strong>
              {num(res[2], 1)} {t("meses de importações", "months of imports")}
              <ImportsInfo />
            </strong>{" "}
            {t("em reservas em ", "in reserves in ")}
            {res[0]}.{" "}
            {t(
              "Ajudam a enfrentar choques externos. Não são caixa livre do Tesouro.",
              "They cushion external shocks. They are not unrestricted treasury cash.",
            )}
          </p>
        )}
      </div>
      {total != null && (
        <div className="nd-scenario">
          <label htmlFor="nd-share">
            {t(
              "Se os juros da nova dívida subirem 1 p.p.",
              "If new borrowing costs rise by 1 pp",
            )}
          </label>
          <div className="nd-flex">
            <span>{t("Parcela refinanciada", "Share refinanced")}</span>
            <b>{share}%</b>
          </div>
          <input
            id="nd-share"
            type="range"
            min="0"
            max="100"
            step="5"
            value={share}
            aria-label={t("Parcela refinanciada", "Share refinanced")}
            onChange={(e) => setShare(+e.target.value)}
          />
          <div>
            <b>+{short((total * share) / 10000, debt.currency)}</b>{" "}
            {t("em juros por ano", "in interest a year")}
            <Explain
              title={t("Juros a mais por ano", "Extra interest a year")}
              get={() => ({
                ...refinanceExplanation({
                  total,
                  share,
                  t: (en, br) => t(br, en),
                }),
                cur: debt.currency,
              })}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function Decisions({ debt, country }) {
  const { t, num, date, pp, pt } = useLabels();
  const { bank, decisions = [], rates = [] } = debt;
  const [year, setYear] = useState(""),
    [limit, setLimit] = useState(6);
  const has = decisions.length > 0;
  const entries = has ? decisions : rates;
  const list = entries
    .map(([day, value, source], i) => ({
      day,
      value,
      source,
      prior: entries[i - 1]?.[1],
    }))
    .filter((row, i) => (has || i > 0) && row.day.startsWith(year))
    .reverse();
  const archive = archives[bank],
    name = bank === "XM" && pt ? "BCE" : archive?.[0];
  return (
    <section className="panel nd-decisions" id="decisions">
      <div className="nd-flex">
        <h2>
          {has
            ? t("Decisões", "Decisions")
            : t("Mudanças de juros", "Rate changes")}
          {name ? " · " + name : ""}
        </h2>
        {!!entries.length && (
          <select
            aria-label={t("Filtrar por ano", "Filter by year")}
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setLimit(6);
            }}
          >
            <option value="">{t("Todos os anos", "All years")}</option>
            {[
              ...new Set(
                entries.slice(has ? 0 : 1).map((r) => r[0].slice(0, 4)),
              ),
            ]
              .reverse()
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        )}
      </div>
      <p>
        {has
          ? t("Comunicados e registros desde ", "Releases and records since ") +
            entries[0][0].slice(0, 4) +
            t(
              ", inclusive sem mudança na taxa.",
              ", including unchanged rates.",
            )
          : rates.length
            ? t(
                "O BIS registra as mudanças efetivas. Reuniões sem alteração não aparecem.",
                "BIS records effective changes. Meetings without a rate change are not shown.",
              )
            : t(
                "Sem série de juros para este país na base.",
                "No rate series available for this country.",
              )}
      </p>
      {list.slice(0, limit).map(({ day, value, source, prior }) => {
        const old = bank === "BR" && day < "1999-03-04";
        const change =
          value == null ||
          prior == null ||
          old ||
          (bank === "BR" && day === "1999-03-04") ||
          (bank === "XM" && day.startsWith("2024-09"))
            ? null
            : Math.round((value - prior) * 1000) / 1000;
        const href =
          typeof source === "string"
            ? source
            : archive?.[1] || "https://data.bis.org/topics/CBPOL";
        return (
          <a
            className="nd-event"
            key={day}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>
              {date(day)}
              {typeof source === "number" && <small> · #{source}</small>}
            </span>
            <span className={change > 0 ? "up" : change < 0 ? "down" : ""}>
              {change == null
                ? old
                  ? "TBC"
                  : "—"
                : change === 0
                  ? t("Manteve", "Held")
                  : pp(change)}
            </span>
            <b>{rateLabel(bank, day, value, num)}</b>
            <ArrowUpRight size={15} />
          </a>
        );
      })}
      {limit < list.length && (
        <button className="nd-more" onClick={() => setLimit(limit + 12)}>
          {t("Ver mais", "Show more")} ({list.length - limit}){" "}
          <ChevronDown size={15} />
        </button>
      )}
      <div className="nd-links">
        {archive && (
          <External href={archive[1]}>
            {t("Arquivo oficial", "Official archive")}
          </External>
        )}
        {bank === "BR" && (
          <External href="https://www.bcb.gov.br/publicacoes/atascopom">
            {t("Atas do Copom", "Copom minutes")}
          </External>
        )}
        {bank === "US" && (
          <External href="https://www.federalreserve.gov/monetarypolicy/fomc_historical.htm">
            {t("Atas históricas", "Historical minutes")}
          </External>
        )}
        {!has && (
          <External
            href={
              "https://news.google.com/search?q=" +
              encodeURIComponent(
                '"' + country + '" central bank interest rate decision',
              )
            }
          >
            {t("Buscar decisões", "Find decisions")}
          </External>
        )}
      </div>
    </section>
  );
}

function News({ code, country }) {
  const { t, date, pt } = useLabels();
  const [items, setItems] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () =>
      fetch("/api/debt-news?country=" + code, { signal: controller.signal })
        .then((r) => r.json())
        .then((results) =>
          setItems((old) => (results.length ? results : old || [])),
        )
        .catch(() => setItems((old) => old || []));
    refresh();
    const timer = setInterval(refresh, 1800000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [code]);
  const url =
    "https://news.google.com/search?q=" +
    encodeURIComponent(
      '"' +
        country +
        '" ' +
        t(
          '("dívida pública" OR inflação OR juros)',
          '("national debt" OR inflation OR "interest rates")',
        ),
    ) +
    (pt ? "&hl=pt-BR&gl=BR&ceid=BR:pt-419" : "&hl=en-US&gl=US&ceid=US:en");
  return (
    <section className="panel nd-news">
      <h2>{t("Notícias e comunicados", "News and releases")}</h2>
      <p>
        {country} · {t("Títulos no idioma original", "Original headlines")}
      </p>
      {items == null ? (
        <p>{t("Buscando notícias…", "Loading news…")}</p>
      ) : items.length ? (
        items.map((item) => (
          <a
            key={item.link}
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
          >
            <small>
              {date(item.date)} · {item.source}
            </small>
            {item.title} <ArrowUpRight size={14} />
          </a>
        ))
      ) : (
        <p>
          {t(
            "Sem manchetes disponíveis agora. Consulte a busca por país.",
            "No headlines available right now. Try the country search below.",
          )}
        </p>
      )}
      <External href={url}>
        {t("Mais notícias de economia", "More economic news")}
      </External>
    </section>
  );
}

function ExchangeNotes({ code, debt, format }) {
  const { t, date, num, pct } = useLabels();
  const { fx } = debt,
    stats = exchangeChange(fx);
  const us = code === "US";
  const correlations = us ? dollarCorrelations(debt) : null;
  const urls = {
    BCB: "https://www.bcb.gov.br/estabilidadefinanceira/cotacoesmoedas",
    Fed: "https://fred.stlouisfed.org/series/DTWEXBGS",
    IMF: "https://data.imf.org/datasets/ER",
    ECB: "https://data.ecb.europa.eu/data/datasets/EXR/EXR.M.USD.EUR.SP00.E",
  };
  return (
    <div className="nd-fx-note">
      {stats && (
        <p>
          <strong>
            {stats.change > 0 ? "+" : ""}
            {pct(stats.change)}
          </strong>{" "}
          {t("em 12 meses, de ", "over 12 months, from ")}
          {format(stats.base[1])} ({date(stats.base[0])}) {t("para ", "to ")}
          {format(fx.rows.at(-1)[1])}.
        </p>
      )}
      <p>
        {us
          ? t(
              "Uma alta indica fortalecimento do dólar frente à cesta de parceiros comerciais dos EUA. Janeiro de 2006 = 100.",
              "A rise means a stronger dollar against the US trading partner basket. January 2006 = 100.",
            )
          : t(
              "Se a cotação sobe, comprar US$ 1 exige mais moeda local. Isso pode encarecer importações e dívidas em dólar.",
              "When the quote rises, US$1 costs more in local currency. That can raise import and dollar borrowing costs.",
            )}{" "}
        <External href={urls[fx.source]}>{fx.source}</External>
      </p>
      {correlations && (
        <section>
          <h3>
            {t(
              "Correlação mensal com o dólar",
              "Monthly correlation with the dollar",
            )}
          </h3>
          <div className="nd-flex">
            <span>
              {t("Variação dos juros do Fed", "Change in the Fed rate")}
            </span>
            <strong>{num(correlations.rate, 2)}</strong>
          </div>
          <div className="nd-flex">
            <span>
              {t(
                "Variação da inflação em 12 meses",
                "Change in 12-month inflation",
              )}
            </span>
            <strong>{num(correlations.inflation, 2)}</strong>
          </div>
          <p>
            {date(correlations.from)} – {date(correlations.to)} ·{" "}
            {correlations.n}{" "}
            {t(
              "meses com dados completos. Pearson entre a variação percentual do índice e a mudança mensal das taxas em pontos percentuais. Valores próximos de zero indicam pouca relação linear no mesmo mês. A correlação não estabelece causa.",
              "complete monthly observations. Pearson correlation between percentage changes in the index and percentage point changes in each rate. Values near zero indicate little same-month linear association. Correlation does not imply causation.",
            )}
          </p>
        </section>
      )}
    </div>
  );
}
const survey = {
  share: 67,
  day: "2026-04-09",
  link: "https://www1.folha.uol.com.br/mercado/2026/04/67-dos-brasileiros-dizem-ter-dividas-financeiras-e-21-parcela-em-atraso-segundo-datafolha.shtml",
  cnc: "https://portaldocomercio.org.br/acoes-institucionais/cnc-endividamento-volta-a-subir-e-atinge-818-dos-brasileiros-em-novembro/",
  fed: "https://www.federalreserve.gov/publications/october-2026-changes-in-us-family-finances-from-2022-to-2025.htm",
};
function ExposureInput({ label }) {
  const { t, num } = useLabels();
  const [raw, setRaw] = useState("");
  const v = Number(raw.replace(",", "."));
  const valid = /^\d{1,3}([.,]\d{1,2})?$/.test(raw) && v <= 100;
  return (
    <label className="nd-exposure-input">
      <span>{label}</span>
      <span>
        <input
          inputMode="decimal"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="—"
          aria-invalid={!!raw && !valid}
        />{" "}
        %
      </span>
      <b>
        {valid
          ? num((v * survey.share) / 100, 2) + "%"
          : raw
            ? t("Use 0 a 100", "Use 0 to 100")
            : "—"}
      </b>
    </label>
  );
}

function creditLabels(t) {
  return {
    mortgage: t("Financiamento imobiliário", "Mortgages"),
    personal: t("Crédito pessoal", "Personal loans"),
    auto: t("Veículos", "Auto loans"),
    rural: t("Crédito rural", "Rural loans"),
    card: t("Cartão de crédito", "Credit cards"),
    overdraft: t("Cheque especial", "Overdrafts"),
    student: t("Crédito estudantil", "Student loans"),
    heloc: t("Linhas com garantia de imóvel", "Home equity lines"),
    other: t("Outros", "Other"),
    noInterest: t("Compras sem juros", "Interest-free purchases"),
    installment: t("Parcelado com juros", "Interest-bearing installments"),
    revolving: t("Rotativo", "Revolving credit"),
    total: t("Total", "Total"),
  };
}

function CreditMix({ credit }) {
  const { t, date, short, pct } = useLabels();
  if (!credit) return null;
  const { total, month, balances, card, series, source } = credit;
  const currency = card ? "BRL" : "USD";
  const seriesDate = "01/" + month.slice(5) + "/" + month.slice(0, 4);
  const labels = creditLabels(t);
  function rows(values, base) {
    return (
      <ul className="nd-balances">
        {Object.entries(values)
          .sort(([, a], [, b]) => b - a)
          .map(([key, value]) => {
            const share = (value / base) * 100;
            return (
              <li key={key} className={"balance-" + key}>
                <span>{labels[key]}</span>
                <b>{short(value, currency)}</b>
                <strong>{pct(share)}</strong>
                <div aria-hidden="true">
                  <i style={{ width: share + "%" }} />
                </div>
              </li>
            );
          })}
      </ul>
    );
  }
  return (
    <section className="nd-mix" id="credit-mix">
      <h3>
        {t("Composição da dívida das famílias", "Household debt composition")}
      </h3>
      <p className="nd-balance-total">
        <strong>{short(total, currency)}</strong> · {date(month)} ·{" "}
        {t("Participação no saldo devedor", "Share of outstanding debt")}
      </p>
      <div className="nd-house-grid">
        <div>{rows(balances, total)}</div>
        <div>
          <h3>{t("Dívida boa ou ruim?", "Good or bad debt?")}</h3>
          <p>
            {t(
              "Um financiamento pode ajudar a formar patrimônio se as parcelas couberem no orçamento. Já os juros do rotativo podem fazer a dívida crescer mesmo sem novas compras.",
              "A mortgage can help build equity if payments are affordable. Revolving interest can increase debt even without new purchases.",
            )}
          </p>
          {card ? (
            <>
              <h3>
                {t(
                  "Dentro do cartão de crédito",
                  "Within credit card balances",
                )}
              </h3>
              <p>
                <strong>
                  {pct(
                    (100 * (card.installment + card.revolving)) / balances.card,
                  )}
                </strong>{" "}
                {t(
                  "do saldo do cartão está no rotativo ou no parcelamento com juros. As compras sem juros incluem as parceladas pela loja.",
                  "of card balances are revolving or interest-bearing installments. Interest-free purchases include merchant installment plans.",
                )}
              </p>
              {rows(card, balances.card)}
            </>
          ) : (
            <>
              <h3>
                {t(
                  "Quanto do cartão gera juros?",
                  "How much card debt bears interest?",
                )}
              </h3>
              <p>
                {t(
                  "O Fed de Nova York inclui faturas que os clientes pagam integralmente. Esse levantamento não separa o saldo que gera juros.",
                  "The New York Fed includes statements paid in full. This dataset does not isolate interest-bearing balances.",
                )}{" "}
                <External href="https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr479_faq.pdf#page=3">
                  {t("Método", "Method")}
                </External>
              </p>
            </>
          )}
        </div>
      </div>
      {series ? (
        <details>
          <summary>
            {t(
              "Banco Central · Conferir as séries",
              "Brazilian central bank · Check series",
            )}
          </summary>
          <p>
            {t(
              "O Banco Central mede o crédito a pessoas físicas no Sistema Financeiro Nacional. “Outros” reúne o saldo das modalidades restantes. O total do cartão já inclui as três modalidades acima.",
              "Personal borrowing in Brazil’s national financial system. Other is the residual. The card total includes all three card categories.",
            )}{" "}
            <External href="https://www.bcb.gov.br/content/estatisticas/Documents/Estatisticas_mensais/Monetaria_credito/glossariocredito.pdf#page=4">
              {t("Glossário", "Glossary")}
            </External>
          </p>
          <div className="nd-credit-links">
            {Object.entries(series).map(([key, id]) => (
              <External
                key={id}
                href={
                  "https://api.bcb.gov.br/dados/serie/bcdata.sgs." +
                  id +
                  "/dados?formato=json&dataInicial=" +
                  seriesDate +
                  "&dataFinal=" +
                  seriesDate
                }
              >
                {labels[key]} · {id}
              </External>
            ))}
          </div>
        </details>
      ) : (
        <External href={source}>
          New York Fed · Household Debt and Credit (XLSX)
        </External>
      )}
    </section>
  );
}

function HouseholdDebt({ code, debt }) {
  const { t, num, pct, date, short } = useLabels();
  if (code === "US")
    return (
      <section className="nd-house panel" id="household-debt">
        <h2>{t("Endividamento das famílias", "Family debt")}</h2>
        <p>
          <strong>77% </strong>
          {t(
            "das famílias americanas tinham alguma dívida em 2025. O levantamento conta famílias. Não permite calcular quantas pessoas têm dívidas atreladas ao Fed ou à inflação.",
            "of US families held debt in 2025. This household survey does not measure the share of individuals exposed to Fed rates or inflation.",
          )}{" "}
          <External href={survey.fed}>
            Fed · Survey of Consumer Finances
          </External>
        </p>
        <CreditMix credit={debt.credit} />
      </section>
    );
  if (code !== "BR") return null;
  const { amounts, date: month } = debt.housing;
  const total = Object.values(amounts).reduce((s, n) => s + n, 0);
  const rate = debt.rates.findLast(([d]) => d <= survey.day)?.[1];
  const ipca = debt.cpi.find(([m]) => m === survey.day.slice(0, 7))?.[1];
  const latestCPI = debt.cpi.at(-1);
  return (
    <section className="nd-house panel" id="household-debt">
      <h2>{t("Quantas pessoas têm dívidas?", "How many people have debt?")}</h2>
      <div className="nd-house-grid">
        <div>
          <div className="nd-people">
            <b>{survey.share}%</b>
            <span>
              {t(
                "das pessoas de 16 anos ou mais declararam dívidas financeiras.",
                "of people aged 16 or older reported financial debt.",
              )}
            </span>
          </div>
          <div className="nd-meter">
            <i style={{ width: survey.share + "%" }} />
          </div>
          <div className="nd-sub">
            <External href={survey.link}>Datafolha</External> ·{" "}
            {t(
              "8 e 9 de abril de 2026 · 2.002 entrevistas · margem de ±2 p.p.",
              "April 8–9, 2026 · 2,002 interviews · ±2 pp margin",
            )}
          </div>
          <p>
            <strong>{num(81.8, 1)}%</strong>{" "}
            {t(
              "das famílias tinham dívidas em novembro de 2026. Essa pesquisa mede famílias, com outra amostra.",
              "of households had debt in November 2026. This survey uses a different sample and counts households.",
            )}{" "}
            <External href={survey.cnc}>CNC · Peic</External>
          </p>
        </div>
        <div>
          <table>
            <thead>
              <tr>
                <th>{t("Indicador", "Indicator")}</th>
                <th>{t("Abr. 2026", "Apr 2026")}</th>
                <th>{t("Último dado", "Latest")}</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Selic", rate, debt.rates.at(-1)[1], debt.asOf],
                [
                  t("IPCA · 12 meses", "IPCA · 12 months"),
                  ipca,
                  latestCPI[1],
                  latestCPI[0],
                ],
              ].map(([label, then, now, d]) => (
                <tr key={label}>
                  <th>{label}</th>
                  <td>{pct(then)}</td>
                  <td>
                    {pct(now)}
                    <small>{date(d)}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="nd-sub">
            {t(
              "Selic vigente na entrevista e IPCA acumulado até o fim daquele mês. Não há nova medição individual nesta série.",
              "Selic at the time of the survey and 12-month IPCA for the interview month. No later individual reading in this series.",
            )}
          </div>
        </div>
      </div>
      <CreditMix credit={debt.credit} />
      <div className="nd-house-grid nd-channels">
        <div>
          <h3>
            {t("Quem fica exposto aos juros?", "Who is exposed to rates?")}
          </h3>
          <p>
            {t(
              "Um contrato pós-fixado pode acompanhar a Selic ou o CDI. Mesmo com taxa fixa, os juros podem pesar na renovação ou no refinanciamento. A prestação fixa não muda automaticamente.",
              "Floating contracts can track Selic or CDI. Fixed-rate borrowers may face higher costs when refinancing. Fixed payments do not automatically change.",
            )}{" "}
            <External href="https://www.bcb.gov.br/controleinflacao/transmissaopoliticamonetaria">
              BCB
            </External>
          </p>
        </div>
        <div>
          <h3>{t("E a inflação?", "What about inflation?")}</h3>
          <p>
            {t(
              "O IPCA reajusta dívidas que usam esse índice. Nos demais contratos, preços maiores podem reduzir o dinheiro disponível para pagar as parcelas.",
              "IPCA adjusts contracts tied to this index. For other borrowers, rising prices can reduce the money available for repayments.",
            )}
          </p>
        </div>
      </div>
      <p>
        <strong>
          {t(
            "Exposição por pessoa indisponível.",
            "Individual exposure unavailable.",
          )}
        </strong>{" "}
        {t(
          "As fontes não informam quantos devedores únicos têm cada vínculo. Uma pessoa pode estar nos dois grupos.",
          "The sources do not count unique borrowers by exposure. The groups can overlap.",
        )}
      </p>
      <details>
        <summary>
          {t(
            "Ver dados observados do crédito imobiliário",
            "See observed housing credit data",
          )}
        </summary>
        <p>
          {date(month)} ·{" "}
          {t(
            "Participação no valor do crédito imobiliário de pessoas físicas por indexador. A TR tem cálculo próprio. Não a classificamos como Selic.",
            "Share of the value of individual housing credit by index. TR is calculated separately and is not classified as Selic.",
          )}
        </p>
        <table>
          <tbody>
            {[
              ["ipca", "IPCA"],
              ["tr", "TR"],
              ["prefixado", t("Prefixado", "Fixed")],
              ["outros", t("Outros", "Other")],
            ].map(([k, label]) => (
              <tr key={k}>
                <th>{label}</th>
                <td>{short(amounts[k], "BRL")}</td>
                <td>{pct((100 * amounts[k]) / total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <External href="https://dadosabertos.bcb.gov.br/dataset/informacoes-do-mercado-imobiliario">
          BCB · SCR
        </External>
      </details>
      <details>
        <summary>
          {t(
            "Simular exposição entre os endividados",
            "Model exposure among borrowers",
          )}
        </summary>
        <p>
          {t(
            "Hipótese pessoal. Informe a parcela dos devedores com exposição direta ou indireta a cada fator, contando cada pessoa uma vez por linha. Multiplicamos cada hipótese pelos 67% da pesquisa. Não some as linhas.",
            "Your scenario. Enter the share of debtors directly or indirectly exposed to each factor, counting each person once per row. Each share is multiplied by the survey’s 67%. Do not add the results.",
          )}
        </p>
        <div className="nd-exposure-input nd-sub">
          <span>{t("Fator", "Factor")}</span>
          <span>{t("Dos devedores", "Of debtors")}</span>
          <span>{t("Da população 16+", "Of people 16+")}</span>
        </div>
        <ExposureInput label="Selic" />
        <ExposureInput label={t("Inflação", "Inflation")} />
      </details>
    </section>
  );
}

function DebtComparison({ entries, now }) {
  const { t, names, pct, date, short, num, money } = useLabels();
  const points = entries.map(([code, debt]) => {
    const model = projection(debt.annual, code, now);
    const { current, year } = model;
    const { rates, bank, asOf, reserves, fx, cpi } = debt;
    const res = reserves.at(-1);
    const annualPrice = !cpi.length;
    const price = annualPrice ? current?.[4] : cpi.at(-1)[1];
    const dollar = exchangeChange(fx);
    return {
      code,
      ratio: current?.[0],
      values: [
        [pct(current?.[0]), year],
        [
          model.total == null ? (
            "—"
          ) : (
            <>
              <span className="debt-full">
                {money(model.total, debt.currency)}
              </span>
              <span
                className="debt-short"
                title={money(model.total, debt.currency)}
              >
                {short(model.total, debt.currency)}
              </span>
            </>
          ),
          debt.currency,
        ],
        [pct(current?.[2]), year],
        [
          rates?.length ? rateLabel(bank, asOf, rates.at(-1)[1], num) : "—",
          date(asOf),
        ],
        [
          pct(price),
          annualPrice
            ? t("Média anual · ", "Annual mean · ") + year
            : date(cpi.at(-1)[0]),
        ],
        [res ? short(res[1], "USD") : "—", res?.[0]],
        [res?.[2] == null ? "—" : num(res[2], 1), res?.[0]],
        [
          dollar ? (dollar.change > 0 ? "+" : "") + pct(dollar.change) : "—",
          dollar ? date(fx.rows.at(-1)[0]) : null,
        ],
      ],
    };
  });
  const creditRows = householdRows(entries.map(([, debt]) => debt.credit));
  const categories = creditLabels(t);
  const max = Math.max(100, ...points.map((p) => p.ratio ?? 0));
  const labels = [
    t("Dívida / PIB", "Debt / GDP"),
    t("Dívida estimada", "Estimated debt"),
    t("Resultado fiscal / PIB", "Fiscal balance / GDP"),
    t("Taxa de juros", "Policy rate"),
    t("Inflação", "Inflation"),
    t("Reservas", "Reserves"),
    <>
      {t("Meses de importações", "Months of imports")}
      <ImportsInfo />
    </>,
    t("Dólar · variação em 12 meses", "Dollar · 12-month change"),
  ];
  return (
    <section className="panel compare-table">
      <table>
        <thead>
          <tr>
            <th>{t("Indicador", "Indicator")}</th>
            {points.map(({ code }) => (
              <th key={code}>
                <Flag code={code} /> {names[code].name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, i) => (
            <tr key={i}>
              <th scope="row">{label}</th>
              {points.map(({ code, values, ratio }) => {
                const [v, d] = values[i];
                return (
                  <td key={code}>
                    <b>{v}</b>
                    {v !== "—" && d && <small>{d}</small>}
                    {i === 0 && ratio != null && (
                      <div className="compare-track">
                        <i style={{ width: (100 * ratio) / max + "%" }} />
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {creditRows.length > 0 && (
          <tbody className="nd-compare-credit" id="household-comparison">
            <tr>
              <th colSpan={3} scope="rowgroup">
                {t(
                  "Dívida das famílias · % do saldo devedor",
                  "Household debt · % of outstanding balance",
                )}
              </th>
            </tr>
            <tr>
              <th scope="col">{t("Modalidade", "Category")}</th>
              {entries.map(([code, { credit }]) => (
                <th scope="col" key={code}>
                  <Flag code={code} /> {names[code].name}
                  {credit && <small>{date(credit.month)}</small>}
                </th>
              ))}
            </tr>
            {creditRows.map(({ key, shares }) => (
              <tr key={key}>
                <th scope="row">{categories[key] ?? key}</th>
                {entries.map(([code, { credit, currency }], i) => (
                  <td key={code}>
                    {shares[i] == null ? (
                      <span className="nd-sub">—</span>
                    ) : (
                      <>
                        <b>{pct(shares[i])}</b>
                        <small>{short(credit.balances[key], currency)}</small>
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="credit-total">
              <th scope="row">{categories.total}</th>
              {entries.map(([code, { credit, currency }]) => (
                <td key={code}>
                  {credit ? (
                    <>
                      <b>100%</b>
                      <small>{short(credit.total, currency)}</small>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        )}
      </table>
      {creditRows.length > 0 && (
        <p>
          {t(
            "O traço (—) indica que não há dado separado para essa modalidade. A categoria “Outros” varia por país.",
            "A dash (—) means no separate figure is available. The contents of “Other” vary by country.",
          )}
          {entries.every(([, debt]) => debt.credit) &&
            t(
              " O Banco Central mede crédito a pessoas físicas. O Fed de Nova York usa registros de crédito.",
              " Brazil uses individual credit balances and the New York Fed uses credit reports.",
            )}
        </p>
      )}
      <p>
        {t(
          "A dívida está na moeda indicada. Compare o peso na economia pela dívida/PIB. O dólar é medido em moeda local ou, nos EUA, pelo índice amplo do Fed.",
          "Debt uses the currency shown. Compare debt burdens using debt/GDP. The dollar is measured in local currency or, for the US, by the Fed’s broad dollar index.",
        )}
      </p>
    </section>
  );
}

export function Debt({ code, debt, compare, peerDebt, now }) {
  const { t, names } = useLabels();
  const [peer, setPeer] = useState(false);
  const entries = compare
    ? [
        [code, debt],
        [compare, peerDebt],
      ]
    : [[code, debt]];
  const [active, activeDebt] = entries[peer ? 1 : 0];
  return (
    <div className="nd">
      <div className="nd-header">
        <h1>{t("Dívida pública", "National debt")}</h1>
        <CountryComparison code={code} compare={compare} />
      </div>
      {compare && (
        <>
          <DebtComparison entries={entries} now={now} />
          <div className="compare-detail">
            {t("Explorar detalhes", "Explore details")}
            {entries.map(([k], i) => (
              <button
                key={k}
                type="button"
                aria-pressed={active === k}
                onClick={() => setPeer(i === 1)}
              >
                <Flag code={k} />
                {names[k].name}
              </button>
            ))}
          </div>
        </>
      )}
      <DebtPanel key={active} code={active} debt={activeDebt} now={now} />
    </div>
  );
}

function DebtPanel({ code, debt, now }) {
  const { t, names, date, pct, pp, short, num } = useLabels();
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    function followMetric() {
      const key = location.hash.slice(1);
      setSelected(
        ["rate", "inflation", "reserves", "fx", "ratio"].includes(key)
          ? key
          : null,
      );
    }
    followMetric();
    window.addEventListener("hashchange", followMetric);
    return () => window.removeEventListener("hashchange", followMetric);
  }, []);
  const country = names[code].name,
    model = projection(debt.annual, code, now);
  const { year, current, previous } = model;
  const { annual, cpi, reserves, bank, asOf, rates = [] } = debt;
  const history = Object.entries(annual).filter(([y]) => y <= year);
  const ratio = history
    .filter(([, v]) => v[0] != null)
    .map(([y, v]) => [y, v[0]]);
  const prices = cpi.length
    ? cpi
    : history.filter(([, v]) => v[4] != null).map(([y, v]) => [y, v[4]]);
  const policy = [...rates];
  if (rates.length && rates.at(-1)[0] < asOf)
    policy.push([asOf, rates.at(-1)[1]]);
  const balance = reserves.map(([y, v]) => [y, v]);
  const fx = debt.fx;
  const us = code === "US";
  const change = exchangeChange(fx)?.change;
  const quote = (v) =>
    us
      ? num(v, 2) + " pts"
      : fx.unit === "BRL"
        ? "R$ " + num(v, 4)
        : fx.unit + " " + num(v, v < 0.01 ? 6 : v >= 100 ? 2 : 4);
  const series = {
    fx: {
      rows: fx.rows,
      format: quote,
      label: us
        ? t("Índice do dólar", "US dollar index")
        : t("Câmbio · US$ 1", "FX · US$1"),
      note: <ExchangeNotes code={code} debt={debt} format={quote} />,
      accent: "#b7a2fc",
    },
    ratio: {
      rows: ratio,
      format: pct,
      label: t("Dívida / PIB", "Debt / GDP"),
      accent: "var(--gold)",
      note: t(
        "Dívida bruta do governo geral em relação ao PIB nominal. O último ano pode ser uma projeção do FMI.",
        "Gross general government debt relative to nominal GDP. The latest year may be an IMF projection.",
      ),
    },
    rate: {
      rows: policy,
      format: (v, d) => rateLabel(bank, d, v, num),
      label:
        bank === "BR"
          ? t("Juros · Selic", "Policy rate · Selic")
          : bank === "US"
            ? t("Juros · Fed", "Fed target range")
            : bank === "XM"
              ? t("Juros · BCE", "ECB rate")
              : t("Taxa de juros", "Policy rate"),
      accent: "#87baff",
      note:
        t(
          "Taxa de referência anual. O custo médio da dívida depende também dos prazos e indexadores.",
          "Annual reference rate. Average debt costs also depend on maturities and indexation.",
        ) +
        (bank === "XM"
          ? t(
              " O BIS passou a usar a taxa de depósito em setembro de 2024.",
              " BIS switched to the deposit rate in September 2024.",
            )
          : ""),
    },
    inflation: {
      rows: prices,
      format: pct,
      label: cpi.length
        ? t("Inflação · 12 meses", "Inflation · 12 months")
        : t("Inflação média anual", "Annual inflation"),
      accent: "#fc967d",
      note: cpi.length
        ? t(
            "Variação dos preços ao consumidor em relação ao mesmo mês do ano anterior.",
            "Consumer prices compared with the same month a year earlier.",
          )
        : t(
            "Média anual do FMI. O ano corrente é uma projeção.",
            "IMF annual average. The current year is a forecast.",
          ),
    },
    reserves: {
      rows: balance,
      format: (v) => short(v, "USD"),
      label: t("Reservas internacionais", "International reserves"),
      accent: "var(--green)",
      note: t(
        "Reservas totais, incluindo ouro, em dólares correntes. Fonte · Banco Mundial.",
        "Total reserves including gold, in current US dollars. Source · World Bank.",
      ),
    },
  };
  const metric = series[selected]?.rows.length ? selected : null;
  function closeChart() {
    setSelected(null);
    window.history.replaceState(null, "", location.pathname + location.search);
    document.getElementById(metric)?.focus();
  }
  function chartAction(key) {
    if (!series[key].rows.length) return null;
    const open = metric === key;
    const Icon = open ? X : ChartLine;
    return (
      <span className="nd-chart-action">
        <Icon size={15} aria-hidden="true" />
        {open
          ? t("Fechar gráfico", "Close chart")
          : t("Ver gráfico", "View chart")}
      </span>
    );
  }
  function chartControl(key) {
    const expanded = metric === key;
    return {
      id: key,
      disabled: !series[key].rows.length,
      "aria-expanded": expanded,
      "aria-controls": expanded ? "nd-chart" : undefined,
      onClick(event) {
        if (expanded) return closeChart();
        setSelected(key);
        window.history.replaceState(null, "", "#" + key);
        // Measure the rendered chart so its time axis and the active card stay visible.
        const trigger = event.currentTarget;
        requestAnimationFrame(() => {
          const axis = document.querySelector("#nd-chart .nd-axis");
          if (!axis || trigger.getAttribute("aria-expanded") !== "true") return;
          const delta = Math.min(
            trigger.getBoundingClientRect().top - 12,
            axis.getBoundingClientRect().bottom + 16 - window.innerHeight,
          );
          if (delta > 0)
            window.scrollBy({
              top: delta,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "instant"
                : "smooth",
            });
        });
      },
      onKeyDown(event) {
        if (expanded && event.key === "Escape") closeChart();
      },
    };
  }
  return (
    <>
      <section className="panel nd-hero">
        <div className="nd-clock">
          <Counter code={code} debt={debt} start={now} />
          <div className="nd-scope">
            {t(
              "Dívida bruta do governo geral",
              "General government gross debt",
            )}{" "}
            · {debt.currency} · {t("FMI", "IMF")}{" "}
            <a href="#nd-method">{t("Como estimamos", "How we estimate")}</a>
          </div>
        </div>
        <button type="button" className="nd-ratio" {...chartControl("ratio")}>
          <span>
            {series.ratio.label} · {year}
          </span>
          <b>{pct(current?.[0])}</b>
          <small>
            {current?.[0] != null && previous?.[0] != null
              ? pp(current[0] - previous[0]) + " vs. " + (year - 1)
              : t("Sem comparação", "No comparison")}
          </small>
          {chartAction("ratio")}
        </button>
      </section>
      <div className="nd-stats">
        {["rate", "inflation", "reserves", "fx"].map((key) => {
          const { rows, format, label, accent } = series[key],
            last = rows.at(-1);
          const source =
            key === "rate"
              ? bank === "BR"
                ? "Copom"
                : bank === "XM"
                  ? t("BCE / BIS", "ECB / BIS")
                  : "BIS"
              : key === "fx"
                ? fx.source
                : key === "inflation"
                  ? cpi.length
                    ? debt.priceSource
                    : "IMF"
                  : t("Banco Mundial", "World Bank");
          return (
            <button
              type="button"
              className={"panel nd-stat nd-stat-" + key}
              style={{ "--accent": accent }}
              key={key}
              {...chartControl(key)}
            >
              <span>{label}</span>
              <div className="nd-flex">
                <b>
                  {last
                    ? format(last[1], last[0])
                    : key === "fx" && fx.unit === "USD"
                      ? t("Usa US$", "Uses USD")
                      : "—"}
                </b>
                {rows.length > 1 && (
                  <Curve
                    rows={rows.slice(key === "inflation" ? -36 : -16)}
                    step={key === "rate"}
                    mini
                  />
                )}
              </div>
              <small>
                {last
                  ? date(last[0]) +
                    " · " +
                    source +
                    ((key === "rate" ||
                      key === "fx" ||
                      (key === "inflation" && cpi.length)) &&
                    stamp(debt.date) - stamp(last[0]) > 180 * 86400000
                      ? t(" · histórico", " · historical")
                      : "")
                  : key === "fx" && fx.unit === "USD"
                    ? t("Moeda local · dólar", "Local currency · dollar")
                    : t("Sem observação", "No observation")}
                {key === "fx" && change != null && (
                  <span className="nd-fx-change">
                    {" "}
                    {change > 0 ? "+" : ""}
                    {pct(change)} · 12m
                  </span>
                )}
              </small>
              {chartAction(key)}
            </button>
          );
        })}
      </div>
      <div className="nd-grid" id="nd-history">
        {metric && (
          <History
            key={metric}
            metric={metric}
            series={series}
            onClose={closeChart}
          />
        )}
        <Insights debt={debt} model={model} />
      </div>
      <HouseholdDebt code={code} debt={debt} />
      <div className="nd-grid">
        <Decisions debt={debt} country={country} />
        <News code={code} country={country} />
      </div>
      <section className="panel nd-method" id="nd-method">
        <h2>{t("Fontes e método", "Sources and method")}</h2>
        <p>
          {t("Base atualizada em ", "Snapshot updated on ")}
          {date(debt.date)}.{" "}
          {t(
            "O contador distribui ao longo do ano a diferença entre dois saldos de fim de ano do FMI. Cada saldo é a dívida/PIB multiplicada pelo PIB nominal do respectivo ano. Não há leitura instantânea do Tesouro.",
            "The counter spreads the change between two IMF year-end debt estimates across the year. Each estimate multiplies that year's debt ratio by nominal GDP. This is not a live treasury reading.",
          )}
        </p>
        {current?.[0] != null && current[1] > 0 && (
          <p>
            {year} · {pct(current[0])} × {short(current[1], debt.currency)}{" "}
            {t("de PIB nominal", "nominal GDP")} ≈{" "}
            <strong>
              {short((current[0] * current[1]) / 100, debt.currency)}
            </strong>{" "}
            {t(
              "de dívida projetada no fim do ano.",
              "projected year-end debt.",
            )}
          </p>
        )}
        <p>
          {t(
            "As datas dos indicadores variam. As decisões vêm dos arquivos dos bancos centrais. Quando necessário, associamos a taxa efetiva do BIS após o anúncio. O cenário de refinanciamento mantém o saldo constante e aplica 1 ponto percentual só à parcela escolhida.",
            "Observation dates vary. Decisions come from central bank archives. Where needed we match the BIS rate effective after the release. The refinancing scenario holds debt constant and adds one percentage point only to the selected share.",
          )}
        </p>
        {bank === "BR" && (
          <p>
            {t(
              "O histórico do BC inclui decisões da presidência. Antes de março de 1999, a referência era a TBC, com periodicidade diferente da Selic atual.",
              "The archive includes decisions by the governor. Before March 1999, the TBC applied, with a different convention from today's Selic.",
            )}
          </p>
        )}
        <div className="nd-links">
          <External
            href={
              "https://www.imf.org/external/datamapper/GGXWDG_NGDP@WEO/" +
              names[code].iso3
            }
          >
            IMF · WEO
          </External>
          <External href="https://data.imf.org/Datasets/CPI">
            IMF · CPI
          </External>
          <External href="https://data.bis.org/topics/CBPOL">
            BIS · {t("Juros", "Rates")}
          </External>
          <External href="https://data.bis.org/topics/CPI">BIS · CPI</External>
          <External
            href={
              "https://data.worldbank.org/indicator/FI.RES.TOTL.CD?locations=" +
              code
            }
          >
            {t("Reservas", "Reserves")}
          </External>
          <External
            href={
              "https://data.worldbank.org/indicator/FI.RES.TOTL.MO?locations=" +
              code
            }
          >
            {t("Importações", "Imports")}
          </External>
        </div>
      </section>
    </>
  );
}
