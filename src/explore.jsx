import { indicator as get } from "./insights.js";
import { useLocale } from "./locale.js";
import React, { useState, useRef, useEffect } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import countries from "world-atlas/countries-110m.json";
import { codes, names, compareScore } from "./model.js";
import { Picker, Select, Flag, Note } from "./common.jsx";
import { pearson, position } from "./babel.js";
import { Explain } from "./explain.jsx";
import {
  explainedRankings,
  rankingExplanation,
  scoreExplanation,
} from "./explain-pages.js";
const tax = {
  tax: "Tax revenue / GDP",
  wage: "Effective personal rate",
  corp: "Corporate income / GDP",
  goods: "Goods & services / GDP",
  property: "Property / GDP",
  estate: "Estate, inheritance & gifts / GDP",
  capita: "Tax per resident · USD",
};
const quality = {
  hdi: "Human Development Index",
  life: "Life expectancy · years",
  education: "Lower secondary completion · %",
  safety: "Homicides per 100,000",
  electric: "Access to electricity · %",
  cpi: "Corruption Perceptions Index",
  growth: "Real GDP growth · %",
  gini: "Income inequality · Gini",
  sat: "Satisfaction with public administration · %",
};
const measures = {
  ...tax,
  ...quality,
  expenses: "Government consumption / GDP",
  gdpp: "GDP per capita · PPP",
  age: "Population aged 65+ · %",
};
const years = Object.fromEntries(
  Array.from({ length: 36 }, (_, i) => [1990 + i, 1990 + i]),
);
const rankings = {
  ...tax,
  workerDays: "Tax days · average worker",
  gdpDays: "Tax days · GDP equivalent",
  effort: "Tax-to-GDP ÷ HDI",
  cpi: "Corruption Perceptions Index",
};
const format = (num, pt) => (v, k) =>
  v == null
    ? "—"
    : k.endsWith("Days")
      ? num(v) + (pt ? " dias" : " days")
      : (k === "capita" ? (pt ? "US$ " : "$") : "") +
        num(v, k === "hdi" ? 3 : k === "capita" || k === "gdpp" ? 0 : 2) +
        ((k in tax && k !== "capita") || k === "expenses" ? "%" : "");
const map = feature(countries, countries.objects.countries);
const projection = geoPath(
  geoNaturalEarth1().fitExtent(
    [
      [8, 6],
      [992, 500],
    ],
    map,
  ),
).digits(1);
const shapes = map.features
  .filter((f) => f.id !== "010")
  .map((f) => [
    codes.find((k) => names[k].id && names[k].id === f.id),
    projection(f),
  ]);
function compare(k, y, tr) {
  return (
    { oecd: tr("OECD"), grd: "UNU-WIDER", taxwb: tr("World Bank") }[
      get(k, y, "source")
    ] || "—"
  );
}
function yearField(year, Y, tr) {
  return <Select value={year} set={Y} options={years} label={tr("Year")} />;
}
export function Countries({ code, indicator, yearFilter }) {
  const { tr, num, names, link, codes, url, pt } = useLocale();
  const val = format(num, pt);

  const [year, Y] = useState(
      Object.hasOwn(years, yearFilter) ? yearFilter : "2023",
    ),
    [field, F] = useState(
      Object.hasOwn(rankings, indicator) ? indicator : "tax",
    ),
    [a, setA] = useState(code),
    [b, setB] = useState(code === "CA" ? "US" : "CA"),
    [hover, H] = useState(null);
  function A(next) {
    if (next === b) setB(a);
    setA(next);
  }
  function B(next) {
    if (next === a) setA(b);
    setB(next);
  }
  let list = codes
      .filter((k) => get(k, year, field) != null)
      .sort((a, b) => get(b, year, field) - get(a, year, field)),
    m = Math.max(...list.map((k) => get(k, year, field)), 0.001);
  const color = (k) =>
    get(k, year, field) == null
      ? "#242931"
      : "hsl(39 62% " +
        (15 + 58 * Math.sqrt(Math.max(0, get(k, year, field)) / m)) +
        "%)";
  const label = (k) => names[k].name + " · " + val(get(k, year, field), field);
  return (
    <>
      <h1>{tr("Global tax ranking")}</h1>
      <p>
        {tr(
          "Choose a country on the map or in the ranking to compare it with a second country.",
        )}
      </p>
      <div className="controls">
        <Select
          value={field}
          set={F}
          options={rankings}
          label={tr("Indicator")}
        />
        {yearField(year, Y, tr)}
      </div>
      {field.endsWith("Days") && (
        <Note>
          {field === "workerDays"
            ? tr(
                "365 days × net personal tax rate at the average wage, single and childless. Excludes employer and consumption taxes.",
              )
            : tr(
                "365 days × the tax share of GDP, including business taxes. This describes the whole economy.",
              )}
        </Note>
      )}
      {field === "effort" && (
        <Note>
          {tr(
            "Tax share in GDP percentage points per unit of HDI. This ratio alone cannot measure government performance.",
          )}
        </Note>
      )}
      {field === "cpi" && (
        <Note>
          {tr(
            "Higher scores mean less perceived public-sector corruption on a scale of 0 to 100.",
          )}
        </Note>
      )}
      <div className="mapgrid">
        <div className="panel map">
          <div className="line">
            <strong>{label(hover || a)}</strong>
            <small>
              {list.length} {tr("observations")}
            </small>
          </div>
          <svg viewBox="0 0 1000 432" aria-label={tr("World tax map")}>
            {shapes.map(([k, d], i) => (
              <path
                key={i}
                d={d}
                fill={color(k)}
                stroke={k === a || k === hover ? "white" : "#101216"}
                strokeWidth={k === a ? 2 : 0.65}
                onMouseEnter={() => H(k)}
                onMouseLeave={() => H(null)}
                onClick={() => k && A(k)}
              >
                {k && <title>{label(k)}</title>}
              </path>
            ))}
          </svg>
          <div className="legend">
            {tr("Lower")} <i /> {tr("Higher")} <span /> {tr("Missing")}
          </div>
        </div>
        <div className="rank">
          {list.map((k, i) => (
            <button
              key={k}
              className={a === k ? "current" : ""}
              onClick={() => A(k)}
            >
              {i + 1}
              <Flag code={k} />
              <span>{names[k].name}</span>
              <b>{val(get(k, year, field), field)}</b>
            </button>
          ))}
          {!list.length && (
            <p>{tr("No reports for this indicator and year. Try 2023.")}</p>
          )}
        </div>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>
                {tr("Compare in")} {year}
              </th>
              <th>
                <Picker code={a} onChange={A} />
              </th>
              <th>
                <Picker code={b} onChange={B} />
              </th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(rankings).map(([k, t]) => (
              <tr key={k}>
                <td>
                  {tr(t)}
                  {explainedRankings.includes(k) && (
                    <Explain
                      title={tr(t) + " · " + names[a].name}
                      get={() =>
                        rankingExplanation({
                          code: a,
                          year,
                          field: k,
                          t: (en, br) => (pt ? br : en),
                        })
                      }
                    />
                  )}
                </td>
                {[a, b].map((c, i) => (
                  <td key={i}>{val(get(c, year, k), k)}</td>
                ))}
              </tr>
            ))}
            <tr>
              <td>{tr("Source for total")}</td>
              <td>{compare(a, year, tr)}</td>
              <td>{compare(b, year, tr)}</td>
            </tr>
            <tr>
              <td>{tr("Live estimates")}</td>
              {[a, b].map((c, i) => (
                <td key={i}>
                  <a href={link(c)}>{tr("Open clock →")}</a>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <Note>
        {tr(
          "Category values are receipts as a share of GDP. Effective personal rates use a single worker without children at the average wage. A dash means unavailable.",
        )}{" "}
        <a href={url("/sources")}>{tr("Method & sources")}</a>
      </Note>
      <details>
        <summary>{tr("All countries and territories")}</summary>
        <div className="directory">
          {codes.map((k) => (
            <a href={link(k)} key={k}>
              {names[k].name}
            </a>
          ))}
        </div>
      </details>
    </>
  );
}
export function Correlation({ code }) {
  const { tr, num, names, url, pt } = useLocale();
  const val = format(num, pt);

  const [year, Y] = useState("2023"),
    [x, X] = useState("tax"),
    [y, Yaxis] = useState("hdi"),
    [selected, S] = useState(code),
    [hover, H] = useState(null),
    [oecd, O] = useState(false);
  const ref = useRef(),
    rows = codes
      .filter(
        (c) =>
          get(c, year, x) != null &&
          get(c, year, y) != null &&
          (!oecd || get(c, year, "source") === "oecd"),
      )
      .map((c) => ({ c, x: get(c, year, x), y: get(c, year, y) }));
  const n = rows.length,
    r = pearson(
      rows.map((d) => d.x),
      rows.map((d) => d.y),
    );
  function axis(key) {
    let vs = rows.map((d) => d[key]),
      min = Math.min(...vs),
      max = Math.max(...vs),
      delta = max - min || 1;
    return {
      point: (v) => (100 * (v - min)) / delta,
      tick: (i) =>
        num(min + (i * delta) / 4, max > 200 ? 0 : delta > 10 ? 1 : 2),
    };
  }
  const ax = axis("x"),
    ay = axis("y"),
    groups = rows.map((d) => [{ x: ax.point(d.x), y: ay.point(d.y) }]);
  useEffect(() => {
    let field = ref.current;
    if (!field) return;
    const observer = new ResizeObserver(() => position(field, groups));
    observer.observe(field);
    return () => observer.disconnect();
  }, [year, x, y, selected, oecd]);
  const chosen = rows.find((d) => d.c === (hover || selected));
  const describe = (d) =>
    names[d.c].name + " · " + val(d.x, x) + " × " + val(d.y, y);
  return (
    <>
      <div className="line">
        <h1>{tr("Efficiency")}</h1>
        <a className="cta" href={url("/efficiency?country=" + code)}>
          {tr("Government efficiency ↗")}
        </a>
      </div>
      <h2>{tr("Tax vs. quality of life")}</h2>
      <div className="controls">
        <Select label={tr("Tax measure")} options={tax} value={x} set={X} />
        <Select label={tr("Outcome")} options={quality} value={y} set={Yaxis} />
        {yearField(year, Y, tr)}
        <label>
          <input
            type="checkbox"
            checked={oecd}
            onChange={(e) => O(e.target.checked)}
          />{" "}
          {tr("OECD tax data only")}
        </label>
      </div>
      <div className="panel">
        <div className="line">
          <h2>
            {tr("Pearson’s r")} &nbsp; {num(r, 3)}
          </h2>
          <span>
            {n} {tr("countries and territories")}
          </span>
          <Picker code={selected} onChange={S} />
        </div>
        {n > 1 ? (
          <>
            <p>{tr(quality[y])} ↑</p>
            <div className="field" ref={ref}>
              {[0, 1, 2, 3, 4].map((i) => (
                <React.Fragment key={i}>
                  <span className="vl" style={{ left: 25 * i + "%" }}>
                    <i>{ax.tick(i)}</i>
                  </span>
                  <span className="hl" style={{ bottom: 25 * i + "%" }}>
                    <i>{ay.tick(i)}</i>
                  </span>
                </React.Fragment>
              ))}
              <svg width="100%" height="100%" />
              {rows.map((d, i) => (
                <button
                  key={d.c}
                  className={"dot " + (d.c === selected ? "current" : "")}
                  title={describe(d)}
                  aria-label={describe(d)}
                  style={{
                    left: groups[i][0].x + "%",
                    bottom: groups[i][0].y + "%",
                  }}
                  onMouseEnter={() => H(d.c)}
                  onMouseLeave={() => H(null)}
                  onFocus={() => H(d.c)}
                  onBlur={() => H(null)}
                  onClick={() => S(d.c)}
                >
                  <Flag code={d.c} />
                </button>
              ))}
            </div>
            <p className="center">{tr(tax[x])} →</p>
            <div className="center gold">
              {chosen
                ? describe(chosen)
                : tr("No matching pair for") + " " + names[selected].name}
            </div>
          </>
        ) : (
          <p>{tr("No comparable sample for this year. Try 2023.")}</p>
        )}
      </div>
      <Note>
        {tr(
          "Each observation has equal weight. Lines connect displaced flags to their measured values. Pearson’s r measures linear association from −1 to +1. It cannot establish causation. Income, institutions, demographics and missing observations can change the relationship.",
        )}{" "}
        <a href={url("/sources")}>{tr("Sources")}</a>
      </Note>
      <p>
        {tr(
          "Safety uses homicides, infrastructure uses electricity access, and education uses lower secondary completion. Higher CPI scores mean less perceived corruption. Administrative satisfaction covers survey respondents in 2023.",
        )}
      </p>
    </>
  );
}
export function Efficiency({ code }) {
  const { tr, num, names, codes, pt } = useLocale();
  const val = format(num, pt);

  const [year, Y] = useState("2023"),
    [base, B] = useState(code),
    [out, U] = useState("life"),
    [income, I] = useState(40),
    [age, A] = useState(6),
    [weight, W] = useState(60),
    [resource, R] = useState(50);
  let peers = codes
    .map((k) =>
      Object.fromEntries([
        ["c", k],
        ...["gdpp", "age", "expenses", "tax", out].map((f) => [
          f,
          get(k, year, f),
        ]),
      ]),
    )
    .filter(
      (r) =>
        Object.values(r).every((v) => v != null) &&
        get(base, year, "gdpp") &&
        get(base, year, "age") != null &&
        Math.abs(r.gdpp / get(base, year, "gdpp") - 1) <= income / 100 &&
        Math.abs(r.age - get(base, year, "age")) <= age,
    );
  for (let row of peers) {
    let p = (key, low = true) => compareScore(peers, key, row, low);
    row.score =
      (weight / 100) * p(out, ["gini", "safety"].includes(out)) +
      (1 - weight / 100) *
        ((resource / 100) * p("tax") + (1 - resource / 100) * p("expenses"));
  }
  peers.sort((a, b) => b.score - a.score);
  const slide = (title, value, set, max = 100) => (
    <label>
      {title}
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  );
  return (
    <>
      <h1>{tr("Government efficiency")}</h1>
      <p>
        {tr(
          "Choose peers and decide how to balance outcomes against public resources.",
        )}
      </p>
      <div className="controls">
        <Picker code={base} onChange={B} />
        <Select label={tr("Outcome")} options={quality} value={out} set={U} />
        {yearField(year, Y, tr)}
      </div>
      <div className="panel sliders">
        {slide(tr("GDP per person · ±") + income + "%", income, I, 200)}
        {slide(tr("Age 65+ share · ±") + age + " " + tr("points"), age, A, 30)}
        {slide(
          tr("Outcome") +
            " " +
            weight +
            tr("% / Resources") +
            " " +
            (100 - weight) +
            "%",
          weight,
          W,
        )}
        {slide(
          tr("Resources · Taxes") +
            " " +
            resource +
            tr("% / Spending") +
            " " +
            (100 - resource) +
            "%",
          resource,
          R,
        )}
      </div>
      <p>
        {tr("Peers match")} {names[base].name}
        {pt ? "" : " "}
        {tr(
          "on GDP per person at purchasing power parity and population aged 65+. Scores combine within-group percentiles. Lower tax and government consumption shares earn more resource points. Lower homicide and Gini values earn more outcome points. Government consumption excludes transfers and investment.",
        )}
      </p>
      {peers.length > 1 ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{tr("Country")}</th>
                {["gdpp", "age", "tax", "expenses", out].map((f) => (
                  <th key={f}>{tr(measures[f])}</th>
                ))}
                <th>
                  {tr("Score")}
                  <Explain
                    title={tr("Score") + " · " + names[base].name}
                    get={() =>
                      scoreExplanation({
                        peers,
                        row: peers.find((r) => r.c === base),
                        out,
                        lower: ["gini", "safety"].includes(out),
                        weight,
                        resource,
                        names: {
                          outcome: tr(quality[out]),
                          tax: tr(measures.tax),
                          expenses: tr(measures.expenses),
                        },
                        t: (en, br) => (pt ? br : en),
                      })
                    }
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {peers.map((r) => (
                <tr key={r.c} className={r.c === base ? "gold" : ""}>
                  <td>
                    <Flag code={r.c} /> {names[r.c].name}
                  </td>
                  {["gdpp", "age", "tax", "expenses", out].map((k) => (
                    <td key={k}>{val(r[k], k)}</td>
                  ))}
                  <td>{num(r.score, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Note>
          {tr(
            "Fewer than two complete records. Widen your peer group or change year or outcome.",
          )}
        </Note>
      )}
      <Note>
        {tr(
          "These scores reflect your preferences. They cannot isolate the effect of government policy. Only complete records enter the ranking.",
        )}
      </Note>
    </>
  );
}
