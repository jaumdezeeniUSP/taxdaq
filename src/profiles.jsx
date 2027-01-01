import { SpendingSources } from "./spending.jsx";
import { TaxDays, EfficiencyRatio, CorruptionIndicators } from "./insights.jsx";
import { ClockSources } from "./macro.jsx";
import { useLocale, parseReal, parseEnglishAmount } from "./locale.js";
import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import US from "../data/US.json";
import CA from "../data/CA.json";
import MX from "../data/MX.json";
import BR from "../data/BR.json";
import { revenueGap, procurementScenario } from "./gap.js";
import { calculate, forState, taxInPrice, time } from "./model.js";
import {
  Picker,
  Flag,
  Switch,
  Select,
  More,
  Note,
  SourceList,
} from "./common.jsx";
import urls from "../data/sources.json";
import { Explain } from "./explain.jsx";
import {
  fundingExplanation,
  hiddenExplanation,
  indirectExplanation,
  payrollExplanation,
  workDaysExplanation,
} from "./explain-pages.js";
export const profiles = { US, CA, MX, BR },
  supported = Object.keys(profiles),
  currencies = { US: "USD", BR: "BRL", MX: "MXN", CA: "CAD" };

function NumericField({ label, value, set, currency }) {
  const { pt } = useLocale();
  const [draft, edit] = useState(null);
  const parse = pt ? parseReal : parseEnglishAmount;
  const invalid = draft !== null && parse(draft) === null;
  return (
    <label>
      {label}
      {currency && " · " + currency}
      <input
        type="text"
        inputMode="decimal"
        aria-invalid={invalid}
        value={
          draft ??
          new Intl.NumberFormat(pt ? "pt-BR" : "en-US", {
            maximumFractionDigits: 2,
          }).format(value)
        }
        onBlur={() => edit(null)}
        onChange={(e) => {
          const raw = e.target.value;
          const parsed = parse(raw);
          edit(raw);
          if (parsed !== null) set(parsed);
        }}
      />
      {invalid && (
        <small role="alert">
          {pt ? "Use o formato 1.000,00." : "Use the format 1,000.00."}
        </small>
      )}
    </label>
  );
}
export function Personal({ code, profile, payrollState }) {
  const { tr, pt, names, url } = useLocale();
  const compare = (
    <a className="cta" href={url("/salary?country=" + code)}>
      {pt ? "Calculadora de salários" : "Salary calculator"}{" "}
      <ArrowUpRight size={17} />
    </a>
  );
  if (!profile)
    return (
      <>
        <h1>{tr("Your life in taxes")}</h1>
        <p>
          {names[code].name} ·{" "}
          {pt
            ? "Calculadora individual indisponível."
            : "Personal calculator unavailable."}
        </p>
        {compare}
        <TaxDays code={code} />
      </>
    );
  return (
    <PersonalCalculator
      key={code}
      code={code}
      profile={profile}
      compare={compare}
      initialState={payrollState}
    />
  );
}
function PersonalCalculator({ code, profile, compare, initialState }) {
  const { tr, num, money, url, pt } = useLocale();

  const states = profile.personal.states;
  const [state, setState] = useState(
    states &&
      (Object.hasOwn(states, initialState)
        ? initialState
        : Object.keys(states)[0]),
  );
  // A shared link opens the same state.
  function chooseState(next) {
    const query = new URLSearchParams(location.search);
    query.set("state", next);
    history.replaceState(null, "", "?" + query + location.hash);
    setState(next);
  }
  const p = forState(profile.personal, state),
    [gross, G] = useState(p.income),
    [fixed, setFixed] = useState(p.monthly),
    [ratio, setRatio] = useState(p.monthly / p.income),
    [share, S] = useState(p.share * 100);
  // Keep the unrounded ratio through each keystroke, including an empty income.
  const linked = ratio !== null;
  const monthly = linked ? Math.round(+gross * ratio * 100) / 100 : fixed;
  function setExpenses(value) {
    if (linked && gross > 0) setRatio(+value / +gross);
    else {
      setRatio(null);
      setFixed(value);
    }
  }
  function toggleScaling() {
    if (linked) {
      setFixed(monthly);
      setRatio(null);
    } else {
      setRatio(gross > 0 ? +monthly / +gross : p.monthly / p.income);
    }
  }
  const calculation = calculate(code, p, +gross, +monthly, share / 100);
  const { income, payroll, indirect, burden, total } = calculation;
  const { monthlyBudget } = calculation;
  const days = burden == null ? null : Math.round(365 * burden);
  const fmt = (v) => money(v, currencies[code], 2);
  const t = (en, br) => (pt ? br : en);
  return (
    <>
      <div className="line">
        <h1>{tr("Your life in taxes")}</h1>
        <a className="cta" href={url("/hidden-tax?country=" + code)}>
          {tr("Hidden tax calculator")} <ArrowUpRight size={17} />
        </a>
      </div>
      <p>
        {tr(p.label)} · {currencies[code]}{" "}
        {tr("· Illustrative estimate. Your entries stay on this device.")}
      </p>
      {compare}
      <div className="split">
        <div className="panel inputs">
          {states && (
            <Select
              label={pt ? "Estado" : "State"}
              value={state}
              set={chooseState}
              options={Object.fromEntries(
                Object.entries(states).map(([key, { name }]) => [key, name]),
              )}
            />
          )}
          <NumericField
            currency={currencies[code]}
            label={tr("Annual gross income")}
            value={gross}
            set={G}
          />
          <NumericField
            currency={currencies[code]}
            label={tr("Monthly expenses including tax")}
            value={monthly}
            set={setExpenses}
          />
          <button
            type="button"
            className="scale-expenses"
            role="switch"
            aria-checked={linked}
            onClick={toggleScaling}
          >
            {pt ? "Ajustar à renda" : "Scale with income"}
            {linked && <span>{num(ratio * 1200, 2)}%</span>}
          </button>
          <label>
            {tr("Taxable share of expenses ·")} {share}%
            <input
              type="range"
              value={share}
              onChange={(e) => S(+e.target.value)}
            />
          </label>
          {[
            [
              code === "BR" ? "IRPF" : code === "MX" ? "ISR" : tr("Income tax"),
              income,
            ],
            [
              code === "BR" ? "INSS" : tr("Employee contributions"),
              payroll,
              () =>
                payrollExplanation({
                  code,
                  gross: +gross,
                  bands: p.payroll,
                  fmt,
                  num,
                  t,
                }),
            ],
            [
              code === "BR"
                ? pt
                  ? "ICMS · parcela tributada"
                  : "ICMS · taxable portion"
                : tr("Indirect taxes"),
              indirect,
              // Brazil has its own ICMS note below the list.
              code !== "BR" &&
                (() =>
                  indirectExplanation({
                    monthly: +monthly,
                    share: share / 100,
                    sales: p.sales,
                    t,
                  })),
            ],
            [pt ? "Total anual" : "Annual total", total],
          ].map(([l, v, get]) => (
            <div key={l} className="line cost">
              <span>
                {l}
                {get && (
                  <Explain
                    title={l}
                    get={() => ({ ...get(), cur: currencies[code] })}
                  />
                )}
              </span>
              <b>{money(v, currencies[code], 2)}</b>
            </div>
          ))}
          {code === "BR" && (
            <details className="brackets">
              <summary>
                {pt ? "Como calculamos o ICMS" : "How ICMS is calculated"}
              </summary>
              <p>
                {fmt(monthly)} × {num(share)}% × {num(taxInPrice(100, p.sales))}
                % × 12 = {fmt(indirect)}.
              </p>
              <p>
                {pt
                  ? `Este cenário usa a alíquota padrão do estado (${p.name}) na parte selecionada dos gastos. A comparação de salários é de São Paulo, estima vários tributos por categoria e já inclui o ICMS quando aplicável.`
                  : `This scenario uses the standard rate of the state (${p.name}) on the selected spending. The salary comparison is for São Paulo and includes multiple taxes by category, including ICMS where applicable.`}
              </p>
            </details>
          )}
          <Brackets code={code} profile={profile} calculation={calculation} />
        </div>
        <div className="panel">
          {days !== null ? (
            <>
              <div className="headline">
                {num(days)} {tr("days")}
                <Explain
                  title={
                    pt
                      ? "Dias de trabalho para pagar tributos"
                      : "Days of work to pay taxes"
                  }
                  get={() => ({
                    ...workDaysExplanation({
                      gross: +gross,
                      income,
                      payroll,
                      indirect,
                      t,
                    }),
                    cur: currencies[code],
                  })}
                />
              </div>
              <h3>
                {num(burden * 100, 1)}
                {tr("% of earnings ·")} {num(40 * burden, 1)}{" "}
                {tr("years over a 40-year career")}{" "}
              </h3>
              <div
                className="calendar"
                role="img"
                aria-label={days + " " + tr("of 365 days")}
              >
                {[31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map(
                  (n, i, a) => (
                    <div key={i}>
                      <small>
                        {
                          tr(
                            "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec",
                          ).split(" ")[i]
                        }
                      </small>
                      <div>
                        {Array.from({ length: n }, (_, j) => (
                          <i
                            key={j}
                            className={
                              a.slice(0, i).reduce((s, v) => s + v, 0) + j <
                              days
                                ? "paid"
                                : ""
                            }
                          />
                        ))}
                      </div>
                    </div>
                  ),
                )}
              </div>
              <p>
                {p.benchmark ? (
                  <a href="#tax-days">
                    {pt ? "Brasil" : "Brazil"} · IBPT {p.benchmark.year} ≈{" "}
                    {num(p.benchmark.rate * 3.65)} {tr("days")} ↓
                  </a>
                ) : (
                  tr(
                    "Red days represent taxes over a 365-day year at a constant burden.",
                  )
                )}{" "}
              </p>
            </>
          ) : gross > 0 ? (
            <div className="budget">
              <div role="status">
                <h2>
                  {pt
                    ? "Gastos acima da renda líquida"
                    : "Expenses exceed take-home pay"}
                </h2>
                <p>
                  {pt
                    ? "Confira a renda anual ou reduza os gastos mensais para ver o calendário."
                    : "Check your annual income or lower monthly expenses to see the calendar."}
                </p>
              </div>
              <div className="line cost">
                {pt ? "Renda bruta mensal" : "Monthly gross income"}
                <b>{fmt(gross / 12)}</b>
              </div>
              <div className="line cost">
                {pt
                  ? "Imposto e contribuições"
                  : "Income tax and contributions"}
                <b>−{fmt((income + payroll) / 12)}</b>
              </div>
              <div className="line cost">
                {pt ? "Renda líquida mensal" : "Monthly take-home pay"}
                <b>{fmt(monthlyBudget)}</b>
              </div>
              <div className="line cost">
                {pt ? "Gastos mensais" : "Monthly expenses"}
                <b>{fmt(monthly)}</b>
              </div>
              <button
                type="button"
                className="cta"
                onClick={() => setExpenses(monthlyBudget)}
              >
                {pt ? "Ajustar gastos para " : "Set expenses to "}
                {fmt(monthlyBudget)}
              </button>
            </div>
          ) : (
            <p>{tr("Enter a positive annual income to see the calendar.")}</p>
          )}
        </div>
      </div>
      <Note>
        {tr(p.note)} {tr("This estimate is for research only.")}
      </Note>
      <TaxDays code={code} burden={burden} benchmark={p.benchmark} />
      <More code={code} profile={profile} />
    </>
  );
}
function Brackets({ code, profile, calculation }) {
  const { money, num, pt, tr } = useLocale();
  const { deduction, taxable, federal, regional } = calculation;
  const p = profile.personal;
  const source = profile.sources.find(([label]) =>
    label.startsWith(
      {
        US: "IRS · 2026",
        BR: "Receita Federal · Annual",
        MX: "SAT · 2026",
        CA: "CRA · 2026",
      }[code],
    ),
  );
  const fmt = (v) => money(v, currencies[code], 2);
  const percent = (v) =>
    num(v * 100, Number.isInteger(+(v * 100).toFixed(2)) ? 0 : 2) + "%";
  return (
    <details className="brackets">
      <summary>
        {pt ? "Faixas do imposto de renda" : "Income tax brackets"} · 2026
      </summary>
      <div className="line cost">
        {pt ? "Dedução" : "Deduction"}
        <b>{fmt(deduction)}</b>
      </div>
      <div className="line cost">
        {pt ? "Base tributável" : "Taxable income"}
        <b>{fmt(taxable)}</b>
      </div>
      {[
        [federal, p, { US: "IRS", BR: "IRPF", MX: "ISR", CA: "CRA" }[code]],
        [regional, p.regional, "Alberta"],
      ].map(
        ([result, schedule, name]) =>
          result && (
            <div key={name}>
              <h3>
                {name} · {pt ? "Alíquota marginal" : "Marginal rate"}{" "}
                {percent(result.rate)}
              </h3>
              {schedule.brackets.map(([floor, rate], i) => (
                <div
                  className="line band"
                  key={floor}
                  aria-current={i === result.index ? "true" : undefined}
                >
                  <span>
                    {i === 0
                      ? (pt ? "Até " : "Up to ") +
                        fmt(
                          schedule.brackets[1][0] - (code === "MX" ? 0.01 : 0),
                        )
                      : (code === "MX"
                          ? pt
                            ? "A partir de "
                            : "From "
                          : pt
                            ? "Acima de "
                            : "Over ") + fmt(floor)}
                  </span>
                  <b>{percent(rate)}</b>
                </div>
              ))}
              <div className="line cost">
                {pt ? "Imposto calculado" : "Before relief"}
                <b>{fmt(result.before)}</b>
              </div>
              <div className="line cost">
                {pt ? "Redução e créditos" : "Relief and credits"}
                <b>{fmt(result.credit)}</b>
              </div>
              <div className="line cost">
                {tr("Income tax")} · {name}
                <b>{fmt(result.tax)}</b>
              </div>
            </div>
          ),
      )}
      {source && <a href={source[1]}>{source[0].split(" · ")[0]} ↗</a>}
    </details>
  );
}
function Product({ code, item }) {
  const { tr, pt, names, money, num } = useLocale();

  let [rate, fixed, price, unit, note] = profiles[code].products[item];
  let [val, V] = useState(price),
    tax = taxInPrice(val, rate) + fixed;
  return (
    <div className="panel">
      <h2>
        <Flag code={code} /> {names[code].name}
      </h2>
      <p>{tr(profiles[code].personal.label)}</p>
      <NumericField
        label={
          tr("Gross price per") + " " + tr(unit) + " · " + currencies[code]
        }
        value={val}
        set={V}
      />
      {val > 0 && val >= tax ? (
        <>
          <div className="headline">
            {num((tax / val) * 100, 1)}%
            <Explain
              title={
                tr(item) +
                " · " +
                (pt ? "tributos no preço" : "taxes in the price") +
                " · " +
                names[code].name
              }
              get={() => ({
                ...hiddenExplanation({
                  price: +val,
                  rate,
                  fixed,
                  t: (en, br) => (pt ? br : en),
                }),
                cur: currencies[code],
              })}
            />
          </div>
          <div className="bar">
            <i style={{ width: (100 * tax) / val + "%" }} />
          </div>
          {[
            [tr("Estimated taxes"), tax],
            [tr("Fixed component"), fixed],
            [tr("Percentage component"), tax - fixed],
            [tr("Remaining price"), val - tax],
          ].map(([label, v]) => (
            <div className="line cost" key={label}>
              {label}
              <b>{money(v, currencies[code], 2)}</b>
            </div>
          ))}
        </>
      ) : (
        <p>{tr("Enter a price that covers the fixed tax.")}</p>
      )}
      <p>{tr(note)}</p>
      <More code={code} profile={profiles[code]} />
    </div>
  );
}
export function Hidden({ code }) {
  const { tr } = useLocale();

  const [item, I] = useState("Gasoline"),
    [b, B] = useState(code === "US" ? "CA" : "US");
  return (
    <>
      <h1>{tr("Hidden tax calculator")}</h1>
      <p>
        {tr(
          "Compare the tax included in local prices. Prices are illustrative. Tax coverage varies by location and product.",
        )}
      </p>
      <div className="line">
        <Select
          label={tr("Product")}
          value={item}
          set={I}
          options={Object.fromEntries(
            Object.keys(profiles[code].products).map((k) => [k, k]),
          )}
        />
        <Picker
          code={b}
          list={supported.filter((k) => k !== code)}
          onChange={B}
        />
      </div>
      <div className="split even">
        {[code, b].map((k) => (
          <Product key={k + item} code={k} item={item} />
        ))}
      </div>
    </>
  );
}
export function Spending({ profile, code }) {
  const { tr, pt, names } = useLocale();
  if (!profile)
    return (
      <>
        <h1>{tr("Where does my money go?")}</h1>
        <p>
          {names[code].name} ·{" "}
          {pt
            ? "Detalhamento de gastos indisponível."
            : "Spending breakdown unavailable."}
        </p>
        <EfficiencyRatio code={code} />
      </>
    );
  return <SpendingBreakdown code={code} profile={profile} />;
}
function SpendingBreakdown({ profile, code }) {
  const { tr, pt, names, money, short } = useLocale();

  const [basis, setBasis] = useState("type");
  const s =
      basis === "function" && profile.byFunction
        ? profile.byFunction
        : profile.spending,
    [mode, M] = useState("tax"),
    amount = (v) =>
      mode === "tax"
        ? money((100 * v) / s.tax, currencies[code], 2)
        : short(v, currencies[code]);
  const gap = s.total - s.tax - s.other;
  return (
    <>
      <h1>{tr("Where does my money go?")}</h1>
      <p>
        {names[code].name} · {tr(s.period)} · {currencies[code]}
      </p>
      <div className="line">
        <Switch
          options={{ tax: tr("Per 100 in taxes"), annual: tr("Annual totals") }}
          value={mode}
          set={M}
        />
        {profile.byFunction && (
          <Switch
            value={basis}
            set={setBasis}
            label={tr("Spending")}
            options={{ type: "2025", function: "2024" }}
          />
        )}
      </div>
      <div className="split">
        <div>
          <div className="panel">
            <h2>{tr("Funding")}</h2>
            {[
              [tr("Tax receipts"), s.tax],
              [tr("Other revenue"), s.other],
              [gap >= 0 ? tr("Financing gap") : tr("Surplus"), Math.abs(gap)],
              [tr("Total spending"), s.total],
            ].map(([k, v], i) => (
              <div className="cost line" key={k}>
                <span>
                  {k}
                  {i > 1 && (
                    <Explain
                      title={k}
                      get={() => ({
                        ...fundingExplanation({
                          code,
                          s,
                          gap: i === 2,
                          perTax: mode === "tax",
                          byFunction: s === profile.byFunction,
                          period: tr(s.period),
                          t: (en, br) => (pt ? br : en),
                        }),
                        cur: currencies[code],
                      })}
                    />
                  )}
                </span>
                <b>{amount(v)}</b>
              </div>
            ))}
            <p>
              {tr(
                "Borrowing or drawing down assets can cover a shortfall. Spending includes funds beyond tax receipts.",
              )}
            </p>
          </div>
          <Note>{tr(s.note)}</Note>
        </div>
        <div className="panel">
          {s.items.map(([label, value]) => (
            <div className="distribution" key={label}>
              <div className="line">
                {tr(label)}
                <b>{amount(value)}</b>
              </div>
              <div className="bar">
                <i
                  style={{
                    width:
                      (100 * value) / Math.max(...s.items.map((x) => x[1])) +
                      "%",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <EfficiencyRatio code={code} />
      <More profile={profile} code={code} />
    </>
  );
}
export function History({ profile, code, temporary }) {
  const { tr, pt, names } = useLocale();

  const [tab, T] = useState(temporary ? "temporary" : "all");
  let list =
    tab === "all"
      ? (profile?.history || []).map((h) => ({ ...h, code }))
      : supported.flatMap((c) =>
          profiles[c].history
            .filter((h) => h.temporary)
            .map((h) => ({ ...h, code: c })),
        );
  return (
    <>
      <h1>
        {tab === "temporary"
          ? tr("Temporary Taxes That Became Permanent")
          : tr("History of taxation")}
      </h1>
      <Switch
        value={tab}
        set={T}
        options={{
          all: names[code].name,
          temporary:
            tab === "temporary"
              ? tr("Cross-country timeline")
              : tr("Temporary Taxes That Became Permanent"),
        }}
      />
      {tab === "temporary" && (
        <p>
          {tr(
            "Some laws had explicit expiry dates. Others were wartime measures whose future was left open. The distinction matters.",
          )}
        </p>
      )}
      {!list.length && (
        <p>
          {pt
            ? "Ainda não há uma cronologia para este país. Explore os estudos disponíveis abaixo."
            : "No timeline is available for this country yet. Explore the studies below."}
        </p>
      )}
      {list.map((h) => (
        <section className="story" key={h.name + h.code}>
          <h2>
            <Flag code={h.code} /> {tr(h.name)}
          </h2>
          {h.events.map(([year, text], i) => (
            <div key={i}>
              <strong>{year}</strong>
              <span>{tr(text)}</span>
            </div>
          ))}
          <More code={h.code} profile={profiles[h.code]} />
        </section>
      ))}
    </>
  );
}
const globalSources = [
  [
    "IMF · World Economic Outlook",
    "https://data.imf.org/en/datasets/IMF.RES:WEO",
  ],
  [
    "IMF · Quarterly National Economic Accounts",
    "https://data.imf.org/en/datasets/IMF.STA:QNEA",
  ],
  ["IBGE · PIB trimestral", "https://sidra.ibge.gov.br/tabela/1846"],
  ["Impostômetro · ACSP", "https://impostometro.com.br/"],
  [
    "Impostômetro · Metodologia",
    "https://www.impostometro.com.br/home/metodologiaimpostometro",
  ],
  [
    "OECD · Global Revenue Statistics",
    "https://www.oecd.org/en/data/datasets/global-revenue-statistics-database.html",
  ],
  [
    "US Treasury · Daily Treasury Statement, Table II",
    "https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/",
  ],
  [
    "UNU-WIDER via Our World in Data · Tax revenue including contributions",
    urls.grd,
  ],
  [
    "World Bank · Tax revenue (% GDP)",
    "https://data.worldbank.org/indicator/GC.TAX.TOTL.GD.ZS",
  ],
  ["OECD · Taxing Wages, net average personal rate", urls.tw],
  ["UNDP · Human Development Index", urls.hdi],
  [
    "Transparency International · Corruption Perceptions Index 2025",
    urls.cpi2025,
  ],
  [
    "World Bank · Bribery incidence",
    "https://data.worldbank.org/indicator/IC.FRM.BRIB.ZS",
  ],
  ["OECD · Government at a Glance, administrative satisfaction", urls.sat],
  ...Object.values(urls)
    .filter((v) => v.includes("worldbank.org"))
    .map((url) => [
      "World Bank · " + url.split("indicator/")[1].split("?")[0],
      url,
    ]),
];
function GapMethod({ code, clocks, now, gdp }) {
  const { num, pt, names, magnitude } = useLocale();
  const t = (en, br) => (pt ? br : en);
  const model = revenueGap(code);
  const clock = clocks[code];
  const year = time(now, code).year;
  const row = gdp?.[year];
  const forecast = row?.currency === clock.currency && row.forecast;
  if (!model || !forecast)
    return (
      <p>
        {t(
          "Insufficient data for a revenue scenario.",
          "Dados insuficientes para simular a receita.",
        )}
      </p>
    );
  const group = {
    LIC: t("low income", "renda baixa"),
    LMC: t("lower middle income", "renda média-baixa"),
    UMC: t("upper middle income", "renda média-alta"),
    HIC: t("high income", "renda alta"),
  }[model.group];
  const pct = (value) => num(value * 100, 2) + "%";
  return (
    <>
      <h2 id="revenue-gap">
        {names[code].name} ·{" "}
        {t(
          "Tax evasion · revenue gap scenario",
          "Sonegação fiscal · cenário de arrecadação",
        )}
      </h2>
      <p>
        {t(
          "This scenario asks how much more revenue a government might collect if its corruption indicators matched stronger peers. Many factors affect revenue. This comparison cannot isolate intentional evasion. A zero gap means the country meets the benchmark.",
          "A simulação estima quanto o governo poderia arrecadar a mais se seus indicadores de corrupção alcançassem os dos pares mais bem avaliados. Outros fatores afetam a arrecadação e o modelo não isola a sonegação intencional. Uma lacuna zero indica que o país já atingiu a referência.",
        )}
      </p>
      <p>
        {model.year} · {group} · {t("Percentile ranks", "Posições percentuais")}{" "}
        ·{" "}
        <a href="https://www.worldbank.org/en/publication/worldwide-governance-indicators">
          World Bank WGI ↗
        </a>{" "}
        {pct(model.wgi)}
        {model.cpi != null && (
          <>
            {" "}
            ·{" "}
            <a href="https://www.transparency.org/en/cpi/2025">
              Transparency International ↗
            </a>{" "}
            {pct(model.cpi)}
          </>
        )}
        {" · "}
        {t("Combined", "Resultado")} {pct(model.rank)}
      </p>
      <p>
        {t("We rank countries within", "Ordenamos os países por")}{" "}
        <a href="https://datahelpdesk.worldbank.org/knowledgebase/articles/906519-world-bank-country-and-lending-groups">
          {t("World Bank income groups", "grupos de renda do Banco Mundial")} ↗
        </a>
        .{" "}
        {t(
          "We average the control of corruption and perception ranks equally, using the World Bank alone if the CPI is missing. The sources can overlap.",
          "Calculamos a média simples das posições de controle e percepção da corrupção. Sem o índice de percepção, usamos apenas o Banco Mundial. As fontes podem se sobrepor.",
        )}
      </p>
      <p>
        <a href="https://www.imf.org/en/blogs/articles/2019/04/04/blog-fm-ch2-tackling-corruption-in-government">
          {t("IMF", "FMI")} 2019 ↗
        </a>{" "}
        {t(
          "reported a revenue difference of roughly four percentage points of GDP between groups. TAXDAQ assumes a straight line from 4% of GDP at the 12.5th percentile to zero at the 87.5th, holding each end constant beyond those ranks. These are our assumptions. The comparison cannot establish causation.",
          "encontrou uma diferença de arrecadação de cerca de quatro pontos percentuais do PIB entre grupos. O TAXDAQ supõe uma relação linear de 4% do PIB no percentil 12,5 até zero no percentil 87,5, com valores constantes fora desse intervalo. São hipóteses nossas. A comparação não demonstra causalidade.",
        )}
      </p>
      <p>
        {year} · {magnitude(forecast, clock.currency, 2)} ×{" "}
        {pct(model.fraction)} ≈{" "}
        {model.fraction
          ? magnitude(forecast * model.fraction, clock.currency, 2)
          : "0"}{" "}
        · {pct((forecast * model.fraction) / clock.total)}{" "}
        {t("of the annual tax clock", "da arrecadação anual estimada")}.{" "}
        {t(
          "The clock spreads the annual gap evenly over the year. Both scenarios hold the model shares fixed and compare nominal year-to-date amounts. Changes reflect GDP growth. A custom percentage replaces the model.",
          "O relógio distribui a lacuna anual uniformemente pelo ano. Os dois cenários mantêm as proporções fixas e comparam valores nominais acumulados até a mesma data. As variações refletem o crescimento do PIB. Uma porcentagem personalizada substitui o modelo.",
        )}
      </p>
    </>
  );
}

function ProcurementMethod({ code, clocks }) {
  const { pt, num, money } = useLocale();
  const t = (en, br) => (pt ? br : en);
  const r = clocks[code];
  if (!r.forecast) return null;
  const p = procurementScenario(code);
  const local = p.source === "OECD";
  return (
    <>
      <h2 id="kickbacks">
        {t(
          "Stolen public money · kickback scenario",
          "Dinheiro público desviado · cenário de propinas",
        )}
      </h2>
      <p>
        {r.year} · {money(r.forecast, r.currency)} × {num(p.share * 100, 3)}% ×{" "}
        {num(p.rate * 100, 1)}% ≈ {money(r.forecast * p.fraction, r.currency)}
      </p>
      <p>
        <a
          href={
            local
              ? "https://sdmx.oecd.org/public/rest/data/OECD.GOV.GIP,DSD_GOV@DF_GOV_PPROC_YU,1.0/A..GPROC....?startPeriod=2007&format=csvfilewithlabels"
              : "https://blogs.worldbank.org/en/developmenttalk/how-large-public-procurement"
          }
        >
          {local
            ? t(
                "OECD · procurement as a share of GDP",
                "OCDE · compras públicas em relação ao PIB",
              )
            : p.source === "group"
              ? t(
                  "World Bank · income group average",
                  "Banco Mundial · média do grupo de renda",
                )
              : t(
                  "World Bank · global share",
                  "Banco Mundial · proporção mundial",
                )}{" "}
          · {p.year} ↗
        </a>{" "}
        {local
          ? t(
              "We apply this country’s procurement share to projected nominal GDP.",
              "Aplicamos a parcela de compras públicas do país ao PIB nominal projetado.",
            )
          : t(
              "Without a country observation we use a proxy. National spending may differ significantly.",
              "Sem observação nacional, usamos uma aproximação. Os gastos do país podem ser muito diferentes.",
            )}
      </p>
      <p>
        <a href="https://documents1.worldbank.org/curated/en/850151531856335222/pdf/128558-REVISED-WB-CPIA-Report-July2018-ENG-final-web.pdf#page=49">
          {t("World Bank · table D.1", "Banco Mundial · tabela D.1")} ↗
        </a>{" "}
        {t(
          "The 2018 report lists expected gifts to secure public contracts at 1.8% of contract value across surveyed countries. We apply that historical benchmark to procurement and assume contractors recover the full cost through higher bids. Actual pass-through and theft are unknown. This scenario excludes other forms of diversion. Keep the two rows separate.",
          "O relatório de 2018 indica que os presentes esperados para obter contratos públicos equivaliam a 1,8% do valor contratado nos países pesquisados. Aplicamos essa referência histórica às compras públicas e supomos repasse integral aos preços das propostas. O repasse e o desvio reais são desconhecidos. O cenário exclui outras formas de desvio. Não some as duas linhas.",
        )}
      </p>
    </>
  );
}

export function Sources(props) {
  const { code, profile, clocks } = props;
  const { tr, names, pt } = useLocale();
  const t = (en, br) => (pt ? br : en);
  return (
    <>
      <h1>{tr("Sources & methodology")}</h1>
      <ClockSources {...props} />
      <SpendingSources {...props} />
      {profile?.personal?.benchmark && (
        <p>
          <a href={profile.personal.benchmark.url}>IBPT · 2026 ↗</a>{" "}
          {pt
            ? "O estudo estima 150 dias com base em tributos sobre renda (15,16%), patrimônio (3,06%) e consumo (22,88%). O cálculo individual utiliza sua renda e suas despesas."
            : "The study estimates 150 days from taxes on income (15.16%), property (3.06%) and consumption (22.88%). Your estimate uses your own income and expenses."}
        </p>
      )}
      {profile && (
        <details id="research">
          <summary>
            <Flag code={code} /> {tr("Sources for")} {names[code].name}
          </summary>
          <SourceList items={profile.sources} />
        </details>
      )}
      <CorruptionIndicators code={code} />
      {clocks[code] && (
        <>
          <GapMethod {...props} />
          <ProcurementMethod {...props} />
        </>
      )}
      <h2>{tr("Clock estimates")}</h2>
      <p>
        {t(
          "The ticker compares estimated taxes since January 1 with the same local date and time a year earlier. Each amount equals annual revenue × elapsed days (including today’s fraction) ÷ days in that year. The percentage is the difference divided by the prior amount. We prorate published totals because receipts vary by filing date and comparable daily data are limited.",
          "A faixa compara os tributos desde 1º de janeiro com a mesma data e hora local do ano anterior. Multiplicamos a receita anual pelos dias decorridos, incluindo a fração de hoje, e dividimos pelos dias do ano. A variação é a diferença dividida pelo valor anterior. Rateamos os totais anuais porque a arrecadação varia conforme os vencimentos e faltam dados diários comparáveis.",
        )}
      </p>
      <p>
        {t(
          "With equal year lengths, this model gives the same growth rate as the annual comparison. It cannot track daily changes in collections. National accounts supply completed quarters of nominal GDP where available. We spread the remaining forecast over unreported days. The year-to-date share compares taxes and GDP over the same period.",
          "Em anos com a mesma duração, a variação corresponde à dos totais anuais. O modelo não capta oscilações diárias na arrecadação. Usamos as contas nacionais para os trimestres disponíveis do PIB nominal. Distribuímos o saldo da projeção pelos dias sem dados publicados. A proporção acumulada compara tributos e PIB no mesmo período.",
        )}
      </p>
      <h2>{tr("What updates automatically?")}</h2>
      {code === "BR" ? (
        <p>
          {tr(
            "Cloudflare checks GDP daily and the São Paulo Commercial Association’s Impostômetro hourly. Its separate estimate uses the balance at midnight plus the published increment for each second in São Paulo. An expired reading disappears at midnight. Fines, interest, adjustments and estimates for pending releases can cause differences from the Treasury clock.",
          )}
        </p>
      ) : (
        <p>
          {t(
            "Cloudflare checks IMF GDP daily and OECD annual tax data weekly. The latest validated figures stay visible between releases.",
            "A Cloudflare consulta o PIB do FMI diariamente e os tributos anuais da OCDE semanalmente. Os últimos dados validados ficam disponíveis entre as publicações.",
          )}
        </p>
      )}
      {code === "US" && (
        <p>
          {tr(
            "Cloudflare checks US federal deposits hourly and OECD annual clock data weekly. The latest validated release remains visible between reports. US comparisons use the last published business day or 30 or 49 calendar days through that date, versus the previous equal window. A zero prior amount has no percentage change. Department groups sum the agency’s named lines in Table II and include non-tax receipts. Treasury operations exclude separate IRS lines. Refunds and other withdrawals are outside these deposit lines.",
          )}
        </p>
      )}
      <h2>{tr("Comparisons and scenarios")}</h2>
      <p>
        {tr(
          "Rankings use the same year for every country. Tax categories express revenue as a share of GDP. The personal rate covers a single worker without children earning the average wage, net of cash benefits. Per-person receipts use current USD. Survey coverage varies. Gaps remain missing. The research series cover 1990–2025 where available, reviewed December 2026.",
        )}
      </p>
      <p>
        {tr(
          "Household calculations apply marginal rates to annual taxable income, add employee contributions, then extract consumption tax from the taxable share of expenses. Prices include tax. For products the percentage component equals price × rate ÷ (1 + rate), with any fixed levy added separately. Estimates exclude unmodeled taxes and behavioral changes.",
        )}
      </p>
      <SourceList
        items={globalSources
          .filter(([name]) =>
            name.startsWith("US Treasury")
              ? code === "US"
              : /^(IBGE|Impostômetro)/.test(name)
                ? code === "BR"
                : true,
          )
          .map(([t, h]) => [
            t.replace("World Bank · ", tr("World Bank ·") + " "),
            h,
          ])}
      />
      <p>
        {tr("Adapted from")}{" "}
        <a href="https://github.com/Tokens4Humanity/babel">Babel</a>
        {tr(
          ". Data from OECD, UNDP, World Bank, UNU-WIDER and national agencies. Map geometry by Natural Earth via world-atlas. Flags by flag-icons.",
        )}{" "}
        <a href="https://github.com/Tokens4Humanity/taxdaq">
          {tr("Code and research notes")}
        </a>
      </p>
    </>
  );
}
