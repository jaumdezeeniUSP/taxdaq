import {
  Amount,
  Change,
  Spark,
  lossSign,
  EstimateControls,
  EstimateLabels,
  estimateWindows,
} from "./quotes.jsx";
import { SpendingClock } from "./spending.jsx";
import { brazilGroups } from "./brazil.js";
import { useLocale } from "./locale.js";
import React, { useState, useEffect } from "react";
import {
  Activity,
  ReceiptText,
  Landmark,
  Pause,
  Play,
  Info,
  Users,
  Building2,
  ShoppingCart,
  House,
  BriefcaseBusiness,
  Coins,
  Clock3,
  CalendarDays,
  Timer,
  Wallet,
  Globe2,
} from "lucide-react";
import { Flag, Switch, Note } from "./common.jsx";
import { clockAmounts, time, yearFractions, ytdComparison } from "./model.js";
import { revenueGap, procurementScenario } from "./gap.js";
import { scenario } from "./insights.js";
import { gdpToDate } from "./current.js";
import { rolling } from "./feed.js";
import { Explain } from "./explain.jsx";
import {
  clockExplanation,
  collectionExplanation,
  customExplanation,
  depositExplanation,
  evasionExplanation,
  kickbackExplanation,
} from "./explain.js";
import { gdpShareExplanation } from "./explain-pages.js";
export const tape = [
  "US",
  "CA",
  "MX",
  "BR",
  "GB",
  "CN",
  "JP",
  "DE",
  "FR",
  "AU",
  "IN",
  "IT",
  "ES",
  "KR",
];
export function Ticker({ clocks, now }) {
  const { tr, names, short, link, pt, num } = useLocale();
  const [paused, P] = useState(false),
    [tip, show] = useState(null);
  const close = () => show(null);
  const active = tip && clocks[tip.code];
  const local = active && time(now, tip.code);
  const matched = active && ytdComparison(active, local);
  const cutoff =
    active &&
    new Date(Date.UTC(+local.year, 0, 1 + local.elapsed)).toLocaleDateString(
      pt ? "pt-BR" : "en-US",
      { timeZone: "UTC", day: "numeric", month: "short" },
    );
  useEffect(() => {
    if (!active) return;
    const dismiss = (e) => {
      if (e.key === "Escape") show(null);
    };
    document.addEventListener("keydown", dismiss);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", close);
    };
  }, [!!active]);
  function reveal(e, code) {
    const rect = e.currentTarget.getBoundingClientRect();
    show({ code, x: rect.left + rect.width / 2 });
  }
  const quotes = tape.map((code) => {
    const r = clocks[code];
    if (!r) return null;
    const { amount, prior } = ytdComparison(r, time(now, code));
    return (
      <a
        key={code}
        href={link(code)}
        onMouseEnter={(e) => reveal(e, code)}
        onFocus={(e) => reveal(e, code)}
        onBlur={close}
        aria-describedby={tip?.code === code ? "ticker-comparison" : undefined}
      >
        <Flag code={code} />
        <b>{names[code].iso3}</b>
        {short(amount, r.currency)}
        <Change a={amount} b={prior} />
      </a>
    );
  });
  return (
    <div className="ticker-wrap" onMouseLeave={close}>
      <div
        className="ticker"
        aria-label={
          pt
            ? "Tributos no ano e variação desde o mesmo período do ano anterior"
            : "Estimated year-to-date tax collections and change from the same period last year"
        }
      >
        <div className={"marquee " + (paused || active ? "paused" : "")}>
          <div>{quotes}</div>
          <div aria-hidden="true">
            {quotes.map(
              (quote) => quote && React.cloneElement(quote, { tabIndex: -1 }),
            )}
          </div>
        </div>
        <button
          onMouseEnter={close}
          title={paused ? tr("Play ticker") : tr("Pause ticker")}
          onClick={() => P(!paused)}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      </div>
      {active && (
        <div
          className="ticker-tip"
          role="tooltip"
          id="ticker-comparison"
          style={{ "--anchor": tip.x + "px" }}
        >
          <strong>
            <Flag code={tip.code} />
            {names[tip.code].name} · {active.currency}
          </strong>
          <p>
            {pt ? "1º jan." : "Jan 1"} – {cutoff} · {local.stamp.slice(0, 5)}{" "}
            {pt ? "hora local" : "local"}
          </p>
          {active.prior > 0 ? (
            <>
              <div className="line">
                <b>{pt ? "Tributos no ano" : "Taxes YTD"}</b>
                <Change a={matched.amount} b={matched.prior} />
              </div>
              <div className="line">
                <span>
                  {active.year}
                  {active.basis ? " · est." : ""}
                </span>
                <span>{short(matched.amount, active.currency)}</span>
              </div>
              <div className="line">
                <span>
                  {active.year - 1}
                  {active.priorEstimated || active.source !== "oecd"
                    ? " · est."
                    : pt
                      ? " · proporcional"
                      : " · prorated"}
                </span>
                <span>{short(matched.prior, active.currency)}</span>
              </div>
              <div className="line">
                <span>{pt ? "Diferença" : "Difference"}</span>
                <span>
                  {matched.amount > matched.prior ? "+" : ""}
                  {short(matched.amount - matched.prior, active.currency)}
                </span>
              </div>
              <p className="ticker-math">
                {short(active.total, active.currency)} ×{" "}
                {num(yearFractions(local).current * 100, 2)}% ≈{" "}
                {short(matched.amount, active.currency)}
              </p>
              {active.basis && (
                <p>
                  {active.signal
                    ? pt
                      ? "Projeção com dados federais e PIB nominal."
                      : "Projected from federal figures and nominal GDP."
                    : pt
                      ? "Projeção pelo crescimento do PIB nominal."
                      : "Projected using nominal GDP growth."}
                </p>
              )}
            </>
          ) : (
            <p>{tr("Annual comparison unavailable.")}</p>
          )}
        </div>
      )}
    </div>
  );
}
function icon(name) {
  return /withheld|personal/i.test(name)
    ? Users
    : /contrib|retirement/i.test(name)
      ? Wallet
      : /goods/i.test(name)
        ? ShoppingCart
        : /property/i.test(name)
          ? House
          : /corporate/i.test(name)
            ? Building2
            : /payroll/i.test(name)
              ? BriefcaseBusiness
              : /central|federal/i.test(name)
                ? Landmark
                : /state|local/i.test(name)
                  ? Building2
                  : /customs/i.test(name)
                    ? Globe2
                    : Coins;
}
function Board({ code, r, daily, seconds, fractions, amounts, rate, gdp }) {
  const { tr, date, money, num, url, pt } = useLocale();
  const t = (en, br) => (pt ? br : en);
  const clock = { year: r.year, days: r.days, seconds, fractions };
  const ratio = seconds / (r.days * 86400);

  const [view, V] = useState("categories"),
    [range, R] = useState("24"),
    [focus, F] = useState("");
  const [agency, A] = useState("tax"),
    [estimated, E] = useState("today");
  const isUS = code === "US",
    reported = view === "deposits",
    duration = range === "24" ? 1 : +range;
  const rows = reported
      ? rolling(daily, duration, agency === "agency")
      : r[view],
    cur = r.currency;
  const scale =
    estimated === "today"
      ? ratio
      : estimated === "ytd"
        ? fractions.current
        : Number(estimated) / r.days;
  const windowName = estimateWindows(pt)[estimated];
  let total = reported ? rows.reduce((s, t) => s + t[1], 0) : r.total;
  const prev = reported ? tr("Previous period") : r.year - 1,
    window = duration === 1 ? tr("Last report") : duration + " " + tr("days");
  return (
    <section className="board" id="collections">
      <div className="line">
        <h2>{tr("Tax collections")}</h2>
        <Switch
          value={view}
          set={(v) => {
            V(v);
            F("");
          }}
          options={{
            categories: tr("By category"),
            levels: tr("By government"),
            ...(isUS && { deposits: tr("Treasury deposits") }),
          }}
        />
      </div>
      <div className="line sub">
        {reported ? (
          <>
            <Switch
              value={agency}
              set={A}
              options={{ tax: tr("Tax lines"), agency: tr("Departments") }}
            />
            <span>
              {tr("Reported through")} {date(daily[0][0])}
            </span>
            <Switch
              value={range}
              set={R}
              options={{ 24: tr("24H"), 30: tr("30D"), 49: tr("7W") }}
            />
          </>
        ) : (
          <EstimateControls
            year={r.year}
            comparable={r.prior != null}
            value={estimated}
            set={E}
          />
        )}
      </div>
      {reported && agency === "agency" && (
        <Note>
          {tr(
            "Department deposits include non-tax receipts, such as insurance premiums and loan payments. These totals overlap customs and exclude dedicated IRS tax lines. Do not add them to the tax clock.",
          )}
        </Note>
      )}
      {rows.length ? (
        <>
          <div className="quotes">
            {reported ? (
              <div className="quote labels">
                <span>
                  {agency === "agency" ? tr("Department") : tr("Treasury line")}
                </span>
                <span>{window}</span>
                <span>{tr("Prior total")}</span>
                <span>{tr("Share")}</span>
                <span>{tr("Daily trend")}</span>
                <span>{tr("Change")}</span>
              </div>
            ) : (
              <EstimateLabels
                label={
                  view === "levels"
                    ? tr("Government level")
                    : tr("Tax category")
                }
                period={estimated}
              />
            )}
            {rows.map(([name, v, b, series]) => {
              const included =
                code === "BR" &&
                view === "categories" &&
                Object.keys(brazilGroups).find(
                  (tax) => brazilGroups[tax] === name,
                );
              let Icon = icon(name);
              const a = reported ? v : v * fractions.current;
              const prior = reported || b == null ? b : b * fractions.previous;
              return (
                <React.Fragment key={name}>
                  <button
                    className="quote"
                    aria-expanded={focus === name}
                    onClick={() => F(focus === name ? "" : name)}
                  >
                    <span>
                      <i>
                        <Icon size={17} />
                      </i>
                      {name === "Unallocated"
                        ? pt
                          ? "Não atribuído"
                          : name
                        : name === "Net adjustment"
                          ? pt
                            ? "Ajuste líquido"
                            : name
                          : tr(name)}
                    </span>
                    <span>
                      {<Amount v={reported ? v : v * scale} cur={cur} />}
                    </span>
                    <span>
                      {
                        <Amount
                          v={
                            reported
                              ? b
                              : estimated === "today"
                                ? v / r.days / 86400
                                : estimated === "ytd"
                                  ? prior
                                  : b == null
                                    ? null
                                    : b * scale
                          }
                          cur={cur}
                        />
                      }
                    </span>
                    <span>{num((v / total) * 100, 1)}%</span>
                    <span>
                      <Spark series={series} up={!b || v >= b} />
                    </span>
                    <Change a={a} b={prior} />
                  </button>
                  {focus === name && (
                    <div className="expand">
                      {included && (
                        <div className="clock-tax-scope">
                          {pt ? (
                            <>
                              O {included} faz parte desta categoria. O valor
                              reúne a arrecadação nacional de vários tributos.
                            </>
                          ) : (
                            <>
                              {included} is one component of this national total
                              across several taxes.
                            </>
                          )}{" "}
                          <a href={url("/salary?country=BR#br-taxes")}>
                            {pt
                              ? "Ver o cálculo no salário"
                              : "See the salary calculation"}{" "}
                            →
                          </a>
                        </div>
                      )}
                      {reported
                        ? window
                        : r.year + " " + (pt ? "no ano" : "YTD")}{" "}
                      · {money(a, cur)} &nbsp; / &nbsp; {prev} ·{" "}
                      {money(prior, cur)}{" "}
                      {b != null && (
                        <>
                          {" "}
                          &nbsp; / &nbsp; {tr("Difference ·")}{" "}
                          {money(a - prior, cur)}
                        </>
                      )}
                      <Explain
                        title={
                          (name === "Unallocated"
                            ? pt
                              ? "Não atribuído"
                              : name
                            : name === "Net adjustment"
                              ? pt
                                ? "Ajuste líquido"
                                : name
                              : tr(name)) +
                          " · " +
                          (reported ? window : windowName)
                        }
                        get={() => ({
                          ...(reported
                            ? depositExplanation({ name, duration, t })
                            : collectionExplanation({
                                r,
                                gdp,
                                name,
                                annual: v,
                                period: estimated,
                                clock,
                                t,
                              })),
                          value: reported ? v : v * scale,
                          cur,
                          live: !reported,
                          method: "/sources?country=" + code + "#annual",
                        })}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </>
      ) : (
        <Note>
          {tr("No verified breakdown for this country.")}{" "}
          <a href={url("/countries")}>{tr("Explore available indicators")}</a>
        </Note>
      )}
      <Leak
        key={code}
        {...{ r, code, amounts, cur, rate, fractions, gdp, clock }}
        standalone={reported || !rows.length}
        period={reported ? "today" : estimated}
        windowName={reported ? tr("Today") : windowName}
      />
      <div className="line board-links">
        <a
          className="board-method"
          href={url("/sources?country=" + code + "#annual")}
        >
          {tr("Method & sources")} →
        </a>
        <a
          className="leak-source"
          href={url("/sources?country=" + code + "#leak")}
        >
          <picture>
            <source
              media="(prefers-reduced-motion: reduce)"
              srcSet="/bucket.png"
            />
            <img src="/bucket.gif" width="27" height="31" alt="" />
          </picture>
          {pt ? "Cenários de perdas" : "Loss scenarios"} <Info size={14} />
        </a>
      </div>
    </section>
  );
}
const CollectionRates = React.memo(function CollectionRates({ rate, cur }) {
  const { tr, money, short } = useLocale();
  const [active, setActive] = useState(null);
  useEffect(() => {
    if (active === null) return;
    const dismiss = (event) => {
      if (event.key === "Escape" || !event.target.closest(".stats button"))
        setActive(null);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [active]);
  return (
    <div className="stats">
      {[
        [Activity, tr("Per second"), 1],
        [Timer, tr("Per minute"), 60],
        [Clock3, tr("Per hour"), 3600],
        [CalendarDays, tr("Per day"), 86400],
      ].map(([Icon, label, n], index) => {
        const amount = rate * n;
        const compact = short(amount, cur, 2);
        const full = money(amount, cur, 2);
        const open = active === n;
        return (
          <button
            key={n}
            type="button"
            aria-label={label + " · " + full}
            aria-expanded={open}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setActive(n);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setActive(null);
            }}
            onFocus={(e) => {
              if (e.currentTarget.matches(":focus-visible")) setActive(n);
            }}
            onBlur={() => setActive(null)}
            onClick={() => setActive(open ? null : n)}
          >
            <span className="rate-label">
              <Icon size={17} />
              {label}
            </span>
            <strong
              key={compact}
              style={{
                "--fit": 154 / compact.length + "cqi",
                animationDelay: index * 45 + "ms",
              }}
            >
              {compact}
            </strong>
            {open && (
              <span className="rate-full" aria-hidden="true">
                {full}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});

export function Clock({
  code,
  clocks,
  daily,
  now,
  opened,
  gdp: forecasts,
  profile,
  spending,
}) {
  const { tr, pt, num, sign, magnitude, names, url } = useLocale();

  const [period, P] = useState("today"),
    [reverse, R] = useState(false);
  let r = clocks[code];
  if (!r)
    return (
      <div className="page">
        <h1>{names[code].name}</h1>
        <p>
          {tr(
            "No recent annual tax base could be verified. The clock is unavailable here.",
          )}
        </p>
        <a className="cta" href={url("/countries")}>
          {tr("Explore other countries")}
        </a>
      </div>
    );
  const periodData = clockAmounts(r, now, opened, code);
  const { year, days, seconds, stamp, rate, amounts } = periodData;
  const fractions = yearFractions(periodData);
  const cur = r.currency;
  const value = amounts[period];
  const readable = magnitude(value, cur);
  const row = forecasts?.[year];
  const economy = row?.currency === cur && gdpToDate(row, periodData);
  const sources = url("/sources?country=" + code + "#clock");
  let [big, small] = num(value, 2).split(pt ? "," : ".");
  const units =
    big.replaceAll(pt ? "." : ",", "").length * 0.59 +
    (big.split(pt ? "." : ",").length - 1) * 0.23 +
    sign(cur).trim().length * 0.65 +
    (pt ? 0.25 : 0) +
    1.03;
  let titles = {
    today: tr("Taxes collected today"),
    year: tr("Taxes since January 1"),
    open: tr("Taxes since you arrived"),
    capita: tr("Taxes per resident year-to-date"),
  };
  const sym = sign(cur);
  return (
    <>
      <div className="hero">
        <div className="engraving">
          <button
            aria-label={tr("Discover the inscription")}
            aria-pressed={reverse}
            onClick={() => R(!reverse)}
            className={reverse ? "flipped" : ""}
          >
            <img src="/tributum.webp" alt="" />
            <span>
              TRIBVTVM<small>{tr("Tribute, tax")}</small>FISCVS
              <small>{tr("Public treasury")}</small>
            </span>
          </button>
        </div>
        <div className="heroin">
          <div className="topline">
            <div className="explained">
              <h1>{titles[period]}</h1>
              <Explain
                title={titles[period]}
                get={() => ({
                  ...clockExplanation({
                    r,
                    gdp: forecasts,
                    period,
                    clock: { ...periodData, fractions },
                    opened,
                    now,
                    t: (en, br) => (pt ? br : en),
                  }),
                  value,
                  cur,
                  live: true,
                  method: "/sources?country=" + code + "#clock",
                })}
              />
            </div>
            <a className="live" href={sources} title={tr("Method & sources")}>
              <i />
              {tr("Live estimate")} · {year}
            </a>
          </div>
          <div
            className="digits"
            style={{
              "--size": Math.min(106, 785 / units) + "px",
              "--fit": 100 / units + "cqi",
            }}
          >
            <span>{sym}</span>
            {big}
            <small>
              {pt ? "," : "."}
              {small}
            </small>
          </div>
          <div className="identity">
            {readable && <strong>≈ {readable}</strong>}
            <div className="time">
              <Flag code={code} />
              {names[code].name} <em /> {cur}
              <em /> <Clock3 size={15} /> {stamp}{" "}
              {names[code].zone
                .split("/")
                .at(-1)
                .replaceAll("_", " ")
                .replace("Sao Paulo", "São Paulo")
                .replace("Warsaw", pt ? "Varsóvia" : "Warsaw")
                .replace("New York", pt ? "Nova York" : "New York")
                .replace(
                  "Mexico City",
                  pt ? "Cidade do México" : "Mexico City",
                )}
            </div>
          </div>
          {economy?.total > 0 && (
            <div className="gdp-line">
              <a href={sources} className="gdp" title={tr("Method & sources")}>
                {pt ? "Tributos no ano" : "Taxes YTD"} ≈{" "}
                {num((amounts.year / economy.total) * 100, row.proxy ? 1 : 2)}%{" "}
                {pt ? "do PIB" : "of GDP"}
                {row.proxy && (pt ? " · indireto" : " · indirect")}
              </a>
              <Explain
                title={
                  pt
                    ? "Tributos no ano em relação ao PIB"
                    : "Taxes YTD, share of GDP"
                }
                get={() =>
                  gdpShareExplanation({
                    taxes: amounts.year,
                    economy,
                    year,
                    code,
                    cur,
                    proxy: row.proxy,
                    t: (en, br) => (pt ? br : en),
                  })
                }
              />
            </div>
          )}
          <Switch
            label={tr("Clock period")}
            value={period}
            set={P}
            options={{
              today: tr("Today"),
              year: tr("This year"),
              open: tr("Since opening"),
              ...(amounts.capita !== null && { capita: tr("Per capita") }),
            }}
          />
        </div>
      </div>
      <CollectionRates rate={rate} cur={cur} />
      <Board
        code={code}
        r={{ ...r, days }}
        daily={daily}
        amounts={amounts}
        rate={rate}
        seconds={seconds}
        gdp={forecasts}
        fractions={fractions}
      />
      <SpendingClock
        key={code}
        code={code}
        record={r}
        profile={profile}
        feed={spending}
        gdp={forecasts}
        year={year}
        days={days}
        fractions={fractions}
        seconds={seconds}
      />
    </>
  );
}

function ThiefIcon() {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.6 8a7.5 6 0 0 1 14.8 0" />
      <rect x="3" y="8" width="18" height="3.3" rx="1.4" />
      <path d="M4.8 15.5C5.4 19.3 8.3 22 12 22s6.6-2.7 7.2-6.5" />
      <path
        fill="currentColor"
        stroke="none"
        fillRule="evenodd"
        d="M3.3 12h17.4v2.3c0 3.2-4.1 4.7-6.6 2.8l-1.3-1a1.3 1.3 0 0 0-1.6 0l-1.3 1c-2.5 1.9-6.6.4-6.6-2.8zm3 1.5c0 2.6 3.3 2.8 3.9.9zM17.7 13.5c0 2.6-3.3 2.8-3.9.9z"
      />
      <path d="M10.8 19.2h2.4" />
    </svg>
  );
}

function Leak(props) {
  const { code, standalone, windowName, period } = props;
  const { tr, pt } = useLocale();
  const t = (en, br) => (pt ? br : en);
  return (
    <div className="leak">
      {standalone && (
        <div className="quote labels">
          <span>{t("Loss scenarios", "Cenários de perdas")}</span>
          <span>
            {windowName} {tr("· Est.")}
          </span>
          <span>
            {period === "today"
              ? tr("Per second")
              : period === "ytd"
                ? pt
                  ? "Ano anterior"
                  : "Prior YTD"
                : tr("Prior pace")}
          </span>
          <span>{t("% of taxes", "% dos tributos")}</span>
          <span>{pt ? "No ano" : "YTD trend"}</span>
          <span>{pt ? "Var. no ano" : "YTD change"}</span>
        </div>
      )}
      <LossRow
        {...props}
        Icon={ReceiptText}
        model={revenueGap(code)}
        explain={evasionExplanation}
        method={"/sources?country=" + code + "#revenue-gap"}
        label={t("Tax evasion", "Sonegação fiscal")}
        detail={t("Revenue gap scenario", "Cenário de arrecadação")}
        description={t(
          "This broader revenue gap cannot isolate deliberate evasion.",
          "A lacuna de arrecadação inclui outros fatores além da sonegação.",
        )}
      />
      <LossRow
        {...props}
        Icon={ThiefIcon}
        model={procurementScenario(code)}
        explain={kickbackExplanation}
        method={"/sources?country=" + code + "#kickbacks"}
        label={t("Stolen public money", "Dinheiro público desviado")}
        detail={t("Kickback scenario", "Cenário de propinas")}
        description={t(
          "Assumes contractors pass all kickbacks to taxpayers through higher prices. Actual losses are unknown.",
          "Supõe repasse integral das propinas aos preços dos contratos públicos. As perdas reais são desconhecidas.",
        )}
      />
    </div>
  );
}

function LossRow({
  period,
  r,
  amounts,
  cur,
  rate,
  model,
  label,
  detail,
  description,
  Icon,
  fractions,
  windowName,
  gdp,
  clock,
  explain,
  method,
}) {
  const { tr, pt, num, money } = useLocale();
  const t = (en, br) => (pt ? br : en);
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);
  const custom = draft !== "";
  const share = custom
    ? scenario(draft)
    : model && r.forecast > 0
      ? (model.fraction * r.forecast) / r.total
      : null;
  const invalid = custom && share === null;
  const ytd = share == null ? null : share * r.total * fractions.current;
  const previous =
    !custom && model && r.priorGDP
      ? r.priorGDP * model.fraction * fractions.previous
      : null;
  const series = previous == null ? [] : [previous, ytd];
  const today = period === "today";
  const amount =
    share == null
      ? null
      : period === "ytd"
        ? ytd
        : share * (today ? amounts.today : (r.total * Number(period)) / r.days);
  const pace = today
    ? share == null
      ? null
      : rate * share
    : period === "ytd"
      ? previous
      : previous == null
        ? null
        : (r.priorGDP * model.fraction * Number(period)) / r.days;
  return (
    <>
      <button
        className="quote"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span>
          <i>
            <Icon size={17} />
          </i>
          <span>
            {label}
            <small>
              {custom
                ? t("Your scenario", "Sua simulação")
                : share == null
                  ? t("Insufficient data", "Dados insuficientes")
                  : detail}
            </small>
          </span>
        </span>
        <span>
          <Amount loss v={amount} cur={cur} />
        </span>
        <span>
          <Amount loss v={pace} cur={cur} />
        </span>
        <span>{share == null ? "—" : num(share * 100, 2) + "%"}</span>
        <span>
          <Spark series={series} up={ytd >= previous} flat />
        </span>
        <Change a={ytd} b={previous} flat />
      </button>
      {expanded && (
        <div className="loss-details">
          <div className="line">
            <span>
              {description}
              {share != null && (
                <Explain
                  title={label + " · " + windowName}
                  get={() => ({
                    ...(custom ? customExplanation : explain)({
                      r,
                      gdp,
                      model,
                      share,
                      period,
                      clock,
                      t,
                    }),
                    value: amount,
                    cur,
                    loss: true,
                    live: true,
                    method,
                  })}
                />
              )}
            </span>
            <label>
              {t("Simulate % of taxes", "Simular % dos tributos")}
              <span>
                <input
                  aria-label={label + " (%)"}
                  aria-invalid={invalid}
                  type="text"
                  inputMode="decimal"
                  maxLength={7}
                  placeholder="—"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                %
              </span>
            </label>
            {custom && (
              <button className="cta" onClick={() => setDraft("")}>
                {t("Reset", "Restaurar")}
              </button>
            )}
          </div>
          {invalid && (
            <p role="alert">
              {t(
                "Enter a percentage from 0 to 100.",
                "Digite um valor de 0 a 100.",
              )}
            </p>
          )}
          {share != null && (
            <div className="line loss-values">
              <span>
                {t("Share of taxes", "Parcela da arrecadação")}{" "}
                <b>{num(share * 100, 2)}%</b>
              </span>
              {[
                [r.year + (pt ? " no ano" : " YTD"), ytd],
                ...(previous == null
                  ? []
                  : [[r.year - 1 + (pt ? " no ano" : " YTD"), previous]]),
                [tr("Per second"), rate * share],
                [tr("Since opening"), amounts.open * share],
              ].map(([label, v]) => (
                <span key={label}>
                  {label}{" "}
                  <b>
                    {lossSign(v)}
                    {money(v, cur, 2)}
                  </b>
                </span>
              ))}
            </div>
          )}
          {previous > 0 && (
            <p className="loss-note">
              {t(
                `Both years use the same share of GDP. The change from ${r.year - 1} follows nominal GDP and is not a measured change in losses.`,
                `Os dois anos usam a mesma proporção do PIB. A variação em relação a ${r.year - 1} acompanha o PIB nominal e não é uma mudança medida nas perdas.`,
              )}
            </p>
          )}
        </div>
      )}
    </>
  );
}
