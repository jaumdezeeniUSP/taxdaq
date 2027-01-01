import React, {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useLocale } from "./locale.js";
import { External, Flag, Note, Switch } from "./common.jsx";
import { areaIcon } from "./spending.jsx";
import {
  DAY,
  arc,
  day,
  difference,
  doubt,
  funding,
  functions,
  lines,
  minuteAt,
  option,
  point,
  ranking,
  reading,
  scaled,
  schedule,
} from "./nine-to-five.js";

const source = "https://data.imf.org/en/Datasets/GFS_COFOG";
const method =
  "https://github.com/Tokens4Humanity/taxdaq/blob/main/research/nine-to-five.md";
// The same icons as the spending table on the country pages.
const icons = Object.fromEntries(
  Object.entries({
    interest: "Debt interest",
    pensions: "Old-age benefits",
    social: "Other social protection",
    benefits: "Social protection",
    health: "Healthcare",
    education: "Education",
    safety: "Defense",
    economy: "Economic affairs",
    other: "Other public services",
  }).map(([key, name]) => [key, areaIcon(name)]),
);
// These names take a singular verb in English.
const single = ["interest", "health", "education"];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function useText() {
  const locale = useLocale();
  const { pt, tr, num } = locale;
  const t = (en, br) => (pt ? br : en);
  return {
    ...locale,
    t,
    areas: {
      interest: tr("Debt interest"),
      pensions: tr("Pensions & senior benefits"),
      social: tr("Other social programs"),
      benefits: tr("Pensions & social benefits"),
      health: tr("Health"),
      education: tr("Education"),
      safety: t("Safety, justice & defense", "Segurança, justiça e defesa"),
      economy: tr("Economy & transport"),
      other: tr("Other public services"),
      rest: t("Rest of GDP", "Restante do PIB"),
    },
    brief: {
      all: t("All", "Tudo"),
      interest: t("Interest", "Juros"),
      pensions: t("Pensions", "Previdência"),
      social: t("Social", "Sociais"),
      benefits: t("Benefits", "Benefícios"),
      health: tr("Health"),
      education: tr("Education"),
      safety: t("Safety", "Segurança"),
      economy: t("Economy", "Economia"),
      other: t("Other", "Outros"),
    },
    clock: (minute) => reading(minute, pt).join(" ").trim(),
    percent: (share, digits = 1) => num(share, digits) + "%",
    minutes: (n) =>
      n + " " + (n === 1 ? t("minute", "minuto") : t("minutes", "minutos")),
    lower: (text) => text[0].toLowerCase() + text.slice(1),
  };
}

export function NineToFive({ code, accounts, indicator }) {
  const { countries, omitted } = accounts;
  const record = countries[code];
  const [choice, setChoice] = useState(() => option(record, indicator));
  function choose(next) {
    const key = option(record, next);
    const address = new URL(location.href);
    if (key === "all") address.searchParams.delete("indicator");
    else address.searchParams.set("indicator", key);
    history.replaceState(null, "", address);
    setChoice(key);
  }
  const shared = { code, countries, choice, choose };
  return (
    <div className="nine">
      {record ? (
        <Day record={record} {...shared} />
      ) : (
        <Missing code={code} row={omitted[code]} />
      )}
      <Wall {...shared} />
      <Explained countries={countries} omitted={omitted} />
    </div>
  );
}

function Title({ code }) {
  const { t, names } = useText();
  return (
    <h1>
      {names[code].name}
      {t(", 9 to 5", ", das 9h às 17h")}
    </h1>
  );
}

// Where the chosen function ends, or all spending when nothing is chosen.
const closing = (plan) => (plan.findLast((p) => p.chosen) ?? plan.at(-1)).to;

function Day({ code, record, countries, choice, choose }) {
  const { t, areas, brief, clock, lower, percent, pt } = useText();
  const [minute, setMinute] = useState(null);
  const [hover, setHover] = useState(null);
  const [announced, announce] = useState("");
  const plan = schedule(record, choice);
  const end = plan.at(-1).to;
  const goal = closing(plan);
  const rest = {
    key: "rest",
    share: 100 - record.total,
    from: end,
    to: DAY,
  };
  const under =
    minute === null ? null : (plan.find((p) => minute < p.to) ?? rest);
  const focus = hover ?? under?.key;
  const strong = ({ key, chosen }) =>
    focus ? key === focus : choice === "all" || chosen;
  const subject = (key) =>
    key === "all"
      ? t("public spending", "o gasto público")
      : t(lower(areas[key]) + " alone", "só o gasto com " + lower(areas[key]));
  const before = t(
    `If all of the country’s GDP in ${record.year} were made in this one day, `,
    `Se todo o PIB do país em ${record.year} fosse produzido neste único dia, `,
  );
  const after = t(
    " would equal everything made by",
    " equivaleria ao que seria produzido até as",
  );
  function pick(key) {
    const next = key === choice ? "all" : key;
    announce(
      before +
        subject(next) +
        after +
        " " +
        clock(closing(schedule(record, next))),
    );
    setHover(null);
    choose(next);
  }
  const [digits, half] = reading(minute ?? goal, pt);
  return (
    <section className="nine-day">
      <div className="nine-head">
        <Title code={code} />
        <p className="nine-lead">
          {under ? (
            <span>
              <b>{areas[under.key]}</b>
              <br />
              {t(
                `${clock(under.from)} to ${clock(under.to)}`,
                `Das ${clock(under.from)} às ${clock(under.to)}`,
              )}{" "}
              · {percent(under.share)} {t("of GDP", "do PIB")}
            </span>
          ) : (
            <span>
              {before}
              <b>{subject(choice)}</b>
              {after}
            </span>
          )}
        </p>
        <div className="nine-digits">
          {digits}
          {half && <small>{half}</small>}
        </div>
        <p className="nine-status" role="status">
          {announced}
        </p>
      </div>
      <Clock
        record={record}
        plan={plan}
        end={end}
        goal={goal}
        minute={minute}
        setMinute={setMinute}
        strong={strong}
        name={(under ?? { key: null }).key}
      />
      <div className="nine-list">
        <div className="nine-row nine-labels" aria-hidden="true">
          <span>{t("Starts", "Início")}</span>
          <span>
            {choice === "all"
              ? t("Longest first", "Do maior para o menor")
              : t(
                  `${brief[choice]}, then longest`,
                  `${brief[choice]}, depois os maiores`,
                )}
          </span>
          <span>{t("% of GDP", "% do PIB")}</span>
          <span>{t("Lasts", "Dura")}</span>
        </div>
        <ol className="nine-agenda">
          {plan.map((part) => {
            const { key, share, from, to, chosen } = part;
            const Icon = icons[key];
            return (
              <li key={key}>
                <button
                  className={"nine-row" + (strong(part) ? "" : " nine-off")}
                  data-key={key}
                  aria-pressed={chosen}
                  onClick={() => pick(key)}
                  // Entering is not enough: rows also slide under a resting mouse.
                  onPointerMove={(e) =>
                    e.pointerType === "mouse" && setHover(key)
                  }
                  onPointerLeave={() => setHover(null)}
                >
                  <span className="nine-from">{reading(from, pt)[0]}</span>
                  <Icon size={18} aria-hidden="true" />
                  <span className="nine-name">
                    {areas[key]} <Place code={code} rows={countries} of={key} />
                  </span>
                  <span className="nine-share">{percent(share)}</span>
                  <em>{to - from} min</em>
                </button>
              </li>
            );
          })}
          <li>
            <div
              className={
                "nine-row nine-remaining" +
                (focus && focus !== "rest" ? " nine-off" : "")
              }
            >
              <span className="nine-from">{reading(end, pt)[0]}</span>
              <span className="nine-name">{areas.rest}</span>
              <span className="nine-share">{percent(rest.share)}</span>
              <em>{DAY - end} min</em>
            </div>
          </li>
        </ol>
        <Funds record={record} />
        <Doubts record={record} />
      </div>
    </section>
  );
}

// Only a podium place is worth a word next to the name, and only when the share
// comes straight from the country’s table.
const Place = memo(function Place({ code, rows, of }) {
  const { t, pt } = useText();
  const known = ranking(rows, of).filter((row) => row.place);
  const { place } = known.find((row) => row.code === code);
  if (place > 3 || scaled(rows[code], of)) return null;
  return (
    <small>
      {place === 1
        ? t("longest", "maior")
        : pt
          ? place + "º"
          : ["2nd", "3rd"][place - 2]}{" "}
      {t(`of ${known.length} countries`, `entre ${known.length} países`)}
    </small>
  );
});

function Funds({ record }) {
  const { t, clock, minutes } = useText();
  const { tax, revenue, gap } = funding(record);
  const taxes = (
    <u>
      {t("Taxes and social contributions", "Tributos e contribuições sociais")}
    </u>
  );
  const other = (
    <u className="nine-other">{t("other revenue", "outras receitas")}</u>
  );
  return (
    <p className="nine-funds">
      {gap > 0 ? (
        <>
          {taxes} {t("cover spending until", "cobrem o gasto até as")}{" "}
          {clock(tax)}
          {t(", ", " e ")}
          {other} {t("until", "até as")} {clock(revenue)}.{" "}
          {gap === 1
            ? t("The last minute is the", "O último minuto é o")
            : t(
                `The last ${gap} minutes are the`,
                `Os últimos ${gap} minutos são o`,
              )}{" "}
          <u className="nine-gap">{t("deficit", "déficit")}</u>.
        </>
      ) : (
        <>
          {taxes} {t("reach", "chegam até as")} {clock(tax)}. {t("With", "Com")}{" "}
          {other}
          {t(", the money lasts until ", ", o dinheiro dura até as ")}
          {clock(revenue)}
          {gap < 0 &&
            t(
              `, ${minutes(-gap)} past spending`,
              `, ${minutes(-gap)} além do gasto`,
            )}
          .
        </>
      )}
    </p>
  );
}

// Say it next to the clock when the accounts behind it disagree.
function Doubts({ record }) {
  const { t, minutes, percent } = useText();
  const gap = difference(record);
  const coverage = percent((100 * record.byFunction) / record.total, 0);
  return (
    <>
      {gap !== 0 && (
        <p className="nine-doubt">
          ≈{" "}
          {t(
            `The IMF outlook that sets TAXDAQ’s totals puts ${record.year} spending at ${percent(record.outlook)} of GDP, ${minutes(Math.abs(gap))} ${gap > 0 ? "less" : "more"}.`,
            `O relatório do FMI que define os totais do TAXDAQ põe o gasto de ${record.year} em ${percent(record.outlook)} do PIB, ${minutes(Math.abs(gap))} a ${gap > 0 ? "menos" : "mais"}.`,
          )}
        </p>
      )}
      {scaled(record) && (
        <p className="nine-doubt">
          {t(
            `The country’s table by function adds up to ${coverage} of this total. We scaled every function except interest to match it.`,
            `A tabela por função do país soma ${coverage} deste total. Ajustamos todas as funções, menos os juros, na mesma proporção.`,
          )}
        </p>
      )}
    </>
  );
}

const roman = "XII I II III IIII V VI VII VIII IX X XI".split(" ");
// Distances from the center of the clock. The coin has a radius of 180.
const radius = {
  badge: 203,
  line: 224,
  rest: 264,
  dim: 276,
  full: 311,
  funds: 320,
  label: 329,
  hour: 366,
};
const view = "-392 -392 784 784";

function Clock({ record, plan, end, goal, minute, setMinute, strong, name }) {
  const { t, areas, clock } = useText();
  const dial = useRef(null);
  const grip = useRef(null);
  const { tax, revenue, gap } = funding(record);
  const live = minute !== null;
  const now = minute ?? goal;
  useEffect(() => {
    if (!live) return;
    const outside = (e) => {
      if (!dial.current.contains(e.target)) setMinute(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [live]);
  // Chrome ignores touch-action on a shape inside an SVG. Without this the page
  // scrolls and takes the finger away from the lines.
  useEffect(() => {
    const path = grip.current;
    const hold = (e) => e.preventDefault();
    path.addEventListener("touchstart", hold, { passive: false });
    return () => path.removeEventListener("touchstart", hold);
  }, []);
  function follow(e) {
    const box = dial.current.getBoundingClientRect();
    setMinute(
      minuteAt(
        e.clientX - box.x - box.width / 2,
        e.clientY - box.y - box.height / 2,
      ),
    );
  }
  function keydown(e) {
    const last = DAY - 1;
    const stops = [...plan.map((p) => p.from), end];
    const target = {
      ArrowRight: now + 1,
      ArrowUp: now + 1,
      ArrowLeft: now - 1,
      ArrowDown: now - 1,
      PageUp: stops.find((m) => m > now) ?? last,
      PageDown: stops.findLast((m) => m < now) ?? 0,
      Home: 0,
      End: last,
    }[e.key];
    if (e.key === "Escape") setMinute(null);
    if (target === undefined) return;
    e.preventDefault();
    setMinute(Math.max(0, Math.min(last, target)));
  }
  const label = (from, to, text) => (
    <text className="nine-arc-label">
      <textPath
        href="#nine-label"
        startOffset={(100 * (from + to)) / 2 / DAY + "%"}
      >
        {text}
      </textPath>
    </text>
  );
  return (
    <div className="nine-clock">
      <div
        className="nine-dial"
        ref={dial}
        data-live={live || undefined}
        style={{ "--hand": now, "--lit": end }}
        role="slider"
        tabIndex={0}
        aria-label={t("Minute of the day", "Minuto do dia")}
        aria-valuemin={0}
        aria-valuemax={DAY - 1}
        aria-valuenow={Math.min(now, DAY - 1)}
        aria-valuetext={
          clock(now) +
          ". " +
          (live ? areas[name] : t("End of spending", "Fim do gasto"))
        }
        onKeyDown={keydown}
        onBlur={() => setMinute(null)}
      >
        <img src="/tributum.webp" alt="" width="1254" height="1254" />
        <svg viewBox={view} aria-hidden="true">
          <defs>
            <path id="nine-label" d={arc(0, DAY, radius.label)} />
          </defs>
          {roman.map((hour, i) => {
            const m = ((i + 3) % 12) * 60;
            const [x, y] = point(m, radius.hour);
            return (
              <text
                key={hour}
                className={m > DAY ? "nine-hour nine-night" : "nine-hour"}
                x={x.toFixed(1)}
                y={(y + 9).toFixed(1)}
              >
                {hour}
              </text>
            );
          })}
          <path
            className="nine-rest"
            d={lines(0, DAY, radius.line, radius.rest)}
          />
          <path className="nine-paid" d={arc(0, tax, radius.funds)} />
          {revenue > tax && (
            <path
              className="nine-paid nine-other"
              d={arc(tax + 1, revenue, radius.funds)}
            />
          )}
          {gap > 0 && (
            <path
              className="nine-paid nine-gap"
              d={arc(revenue + 1, end, radius.funds)}
            />
          )}
          {tax > 40 && label(0, Math.min(tax, 60), t("taxes", "tributos"))}
          {gap > 27 && label(revenue, end, t("deficit", "déficit"))}
          <g
            className="nine-ring"
            onPointerDown={(e) => {
              if (e.pointerType !== "mouse")
                e.currentTarget.setPointerCapture(e.pointerId);
              follow(e);
            }}
            onPointerMove={(e) => {
              if (e.pointerType === "mouse" || e.buttons) follow(e);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setMinute(null);
            }}
            onPointerCancel={() => setMinute(null)}
          >
            {/* Phones can still scroll the page from the rest of the ring. */}
            <path ref={grip} d={arc(0, end, 268)} />
            <path d={arc(end, DAY, 268)} />
          </g>
        </svg>
        <svg className="nine-lines" viewBox={view} aria-hidden="true">
          {plan.map((part) => {
            const { key, from, to } = part;
            const Icon = icons[key];
            const outer = strong(part) ? radius.full : radius.dim;
            const [x, y] = point((from + to) / 2, radius.badge);
            return (
              <g key={key} className={strong(part) ? undefined : "nine-off"}>
                <path data-key={key} d={lines(from, to, radius.line, outer)} />
                {key === "benefits" && (
                  <path
                    className="nine-second"
                    d={lines(from, to, radius.line, outer, 2)}
                  />
                )}
                {to - from >= 16 && (
                  <g data-key={key}>
                    <Icon x={x - 11} y={y - 11} size={22} />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        <svg viewBox={view} aria-hidden="true">
          <g className="nine-hand">
            <path d="M-3.4 34L-1.2 -311L1.2 -311L3.4 34Z" />
            <circle r="8.5" />
          </g>
        </svg>
      </div>
      <p className="nine-source">
        <b>{record.year}</b>
        <External href={source}>{t("Source: IMF", "Fonte: FMI")}</External>
      </p>
    </div>
  );
}

function Missing({ code, row }) {
  const { t, names, percent } = useText();
  const { name } = names[code];
  const gdp = (share) => percent(share) + t(" of GDP", " do PIB");
  const reason = {
    outlook: () =>
      t(
        `The government account at the IMF puts ${row.year} spending at ${gdp(row.total)}. The IMF outlook that sets TAXDAQ’s totals puts it at ${gdp(row.outlook)}. We leave out countries where the two differ by more than 20 minutes of this day.`,
        `A conta do governo no FMI põe o gasto de ${row.year} em ${gdp(row.total)}. O relatório do FMI que define os totais do TAXDAQ põe em ${gdp(row.outlook)}. Deixamos de fora os países em que os dois diferem em mais de 20 minutos deste dia.`,
      ),
    account: () =>
      t(
        `The IMF table by function adds up to ${gdp(row.byFunction)} in ${row.year}, but the government account says ${gdp(row.total)}. We cannot tell which one describes the whole government.`,
        `A tabela do FMI por função soma ${gdp(row.byFunction)} em ${row.year}, mas a conta do governo indica ${gdp(row.total)}. Não dá para saber qual delas cobre o governo inteiro.`,
      ),
    sum: () =>
      t(
        `In the ${row.year} IMF table the functions add up to ${gdp(row.parts)}, below the table’s own total of ${gdp(row.byFunction)}.`,
        `Na tabela do FMI de ${row.year}, as funções somam ${gdp(row.parts)}, abaixo do total da própria tabela, de ${gdp(row.byFunction)}.`,
      ),
    interest: () =>
      t(
        `The ${row.year} IMF accounts do not give debt interest and revenue that fit the table by function.`,
        `As contas de ${row.year} no FMI não trazem juros e receitas compatíveis com a tabela por função.`,
      ),
  }[row?.reason];
  return (
    <>
      <Title code={code} />
      <p className="nine-missing">
        {reason
          ? reason()
          : t(
              `${name}: the IMF has no complete table of public spending by function since 2022.`,
              `${name}: o FMI não tem uma tabela completa do gasto público por função desde 2022.`,
            )}
      </p>
    </>
  );
}

// Every clock keeps the same scale and starts at the same 9:00.
function Wall({ code, countries, choice, choose }) {
  const { t, areas, brief, clock, lower, minutes, names, pt, url } = useText();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState("");
  const list = useRef(null);
  const places = useRef(null);
  const rows = ranking(countries, choice);
  const known = rows.filter((row) => row.place);
  const own = known.find((row) => row.code === code);
  const latest = Math.max(...rows.map((row) => row.record.year));
  const combined = countries[code]?.shares.pensions === null;
  const options = [
    "all",
    ...(choice === "benefits" || combined
      ? functions.filter((k) => k !== "pensions")
      : functions
    ).map((k) =>
      k === "social" && (choice === "benefits" || combined) ? "benefits" : k,
    ),
  ];
  // Start every hand at 9:00 until the wall scrolls into view.
  useEffect(() => {
    if (calm() || list.current.getBoundingClientRect().top < innerHeight)
      return;
    setPhase("nine-asleep");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setPhase("nine-waking");
      },
      { threshold: 0.08 },
    );
    observer.observe(list.current);
    return () => observer.disconnect();
  }, []);
  const spots = () =>
    new Map(
      [...list.current.children]
        .filter((item) => item.offsetParent)
        .map((item) => [item.id, [item.offsetLeft, item.offsetTop]]),
    );
  function sort(next) {
    if (!calm()) places.current = spots();
    setPhase("");
    choose(next);
  }
  // Slide each clock from its old place in the order to the new one.
  useLayoutEffect(() => {
    const old = places.current;
    places.current = null;
    if (!old) return;
    for (const [id, [left, top]] of spots()) {
      const from = old.get(id);
      if (!from || (from[0] === left && from[1] === top)) continue;
      document.getElementById(id).animate(
        {
          transform: [
            `translate(${from[0] - left}px, ${from[1] - top}px)`,
            "none",
          ],
        },
        { duration: 480, easing: "cubic-bezier(.2,0,0,1)" },
      );
    }
  }, [choice]);
  useLayoutEffect(() => {
    if (open) list.current.children[16].firstChild.focus();
  }, [open]);
  const approximate = (record) =>
    difference(record) !== 0 || scaled(record, choice);
  function describe({ code: k, record, minutes: stop }) {
    const about = approximate(record);
    const start = names[k].name + ", " + record.year + ". ";
    if (stop === null)
      return (
        start +
        t(
          "Pensions are not reported apart.",
          "Aposentadorias não são informadas à parte.",
        )
      );
    if (choice === "all")
      return (
        start +
        t(
          `Public spending equals the GDP made by ${about ? "about " : ""}${clock(stop)}.`,
          `O gasto público equivale ao PIB produzido até ${about ? "cerca de" : "as"} ${clock(stop)}.`,
        )
      );
    return `${start}${areas[choice]}: ${about ? t("about ", "cerca de ") : ""}${minutes(stop)}.`;
  }
  return (
    <section className="nine-wall">
      <div className="nine-title">
        <h2>
          {choice === "all"
            ? t(
                "Where public spending ends latest",
                "Onde o gasto público termina mais tarde",
              )
            : t(
                `Where ${lower(areas[choice])} ${single.includes(choice) ? "takes" : "take"} longest`,
                `Onde dura mais: ${lower(areas[choice])}`,
              )}
        </h2>
        {own && (
          <p>
            {names[code].name}:{" "}
            {t(
              `${ordinal(own.place)} of ${known.length}`,
              `${own.place}º de ${known.length}`,
            )}
          </p>
        )}
      </div>
      <Switch
        label={t("Start the day with", "Começar o dia com")}
        value={choice}
        set={sort}
        options={Object.fromEntries(
          options.map((key) => {
            const Icon = icons[key];
            return [
              key,
              <span data-key={key} key={key}>
                {Icon && <Icon size={15} aria-hidden="true" />}
                {brief[key]}
              </span>,
            ];
          }),
        )}
      />
      <ol
        className={["nine-clocks", phase, open && "nine-open"]
          .filter(Boolean)
          .join(" ")}
        ref={list}
      >
        {rows.map((row) => {
          const { code: k, record, minutes: stop } = row;
          return (
            <li
              key={k}
              id={"nine-" + k}
              className={stop === null ? "nine-none" : undefined}
            >
              <a
                href={url(
                  "/nine-to-five?country=" +
                    k +
                    (choice === "all" ? "" : "&indicator=" + choice),
                )}
                aria-current={k === code ? "page" : undefined}
                aria-label={describe(row)}
                title={names[k].name}
              >
                <SmallClock record={record} choice={choice} stop={stop ?? 0} />
                <b>
                  <Flag code={k} lazy />
                  {names[k].iso3}
                </b>
                <span>
                  {stop !== null && approximate(record) && "≈"}
                  {stop === null
                    ? "-"
                    : choice === "all"
                      ? reading(stop, pt)[0]
                      : stop + " min"}
                  {record.year !== latest && (
                    <small>’{String(record.year).slice(2)}</small>
                  )}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
      {!open && (
        <button className="cta nine-more" onClick={() => setOpen(true)}>
          {t(
            `Show all ${rows.length} countries`,
            `Mostrar os ${rows.length} países`,
          )}
        </button>
      )}
    </section>
  );
}

function ordinal(n) {
  const suffix = { one: "st", two: "nd", few: "rd", other: "th" };
  return n + suffix[new Intl.PluralRules("en", { type: "ordinal" }).select(n)];
}

function SmallClock({ record, choice, stop }) {
  const plan = schedule(record, choice);
  const { end } = day(record);
  return (
    <svg viewBox="-38 -38 76 76" aria-hidden="true">
      <circle r="35" />
      <path d={arc(end, DAY, 28)} />
      {plan
        .filter((p) => p.to > p.from)
        .map(({ key, from, to, chosen }) => (
          <g
            key={key}
            className={
              choice === "all" ? undefined : chosen ? "nine-on" : "nine-off"
            }
          >
            <path data-key={key} d={arc(from, to, 28)} />
            {key === "benefits" && (
              <path className="nine-second" d={arc(from, to, 28)} />
            )}
          </g>
        ))}
      <line style={{ "--at": stop }} y1="4" y2="-24" />
    </svg>
  );
}

function Explained({ countries, omitted }) {
  const { t, lang, names, url } = useText();
  const list = (codes) =>
    new Intl.ListFormat(lang, { type: "conjunction" }).format(
      codes.map((k) => names[k].name).sort((a, b) => a.localeCompare(b, lang)),
    );
  const count = Object.keys(countries).length;
  const left = (outlook) =>
    list(
      Object.keys(omitted).filter(
        (k) => (omitted[k].reason === "outlook") === outlook,
      ),
    );
  return (
    <Note>
      <p>
        {t(
          `Each line around the coin is one minute, or 1/480 of a year’s GDP. The outer line shows how far each source of money reaches, not which function it pays for. Spending is compared with GDP, not taken out of it: pensions and interest go to people and lenders, who can spend them again. GDP can also be far from what residents earn: it is higher in ${names.IE.name} and lower in ${names.KI.name}. Interest is gross and includes the part that makes up for inflation. For the tax on your own pay, see `,
          `Cada traço em volta da moeda é um minuto, ou 1/480 do PIB de um ano. A linha externa mostra até onde vai cada fonte de dinheiro, não qual função ela paga. O gasto é comparado com o PIB, não descontado dele: aposentadorias e juros vão para pessoas e credores, que podem gastá-los de novo. O PIB também pode ficar longe da renda dos moradores: é maior que ela na ${names.IE.name} e menor em ${names.KI.name}. Os juros são brutos e incluem a parte que repõe a inflação. Para o imposto sobre a sua renda, veja `,
        )}
        <a href={url("/my-taxes")}>{t("My Taxes", "Meus impostos")}</a>.
      </p>
      <p>
        {t(
          `The ${count} clocks are the countries with a complete IMF table by function for all levels of government, in 2024 or in the year marked ’23 or ’22. Most countries have none since 2022, including ${list(["EG", "IN", "MX"])}. We also leave out ${left(true)} because that account differs by more than 20 minutes from the IMF outlook that sets TAXDAQ’s totals, and ${left(false)} because their IMF figures do not fit together. ≈ marks a difference of ${doubt} to 20 minutes, or functions we scaled by more than 5% to reach the total.`,
          `Os ${count} relógios são os países com tabela completa do FMI por função para todas as esferas de governo, em 2024 ou no ano marcado como ’23 ou ’22. A maioria dos países não tem essa tabela desde 2022, entre eles ${list(["EG", "IN", "MX"])}. Também deixamos de fora ${left(true)} porque essa conta difere em mais de 20 minutos do relatório do FMI que define os totais do TAXDAQ, e ${left(false)} porque seus próprios números no FMI não batem. ≈ marca uma diferença de ${doubt} a 20 minutos, ou funções ajustadas em mais de 5% para chegar ao total.`,
        )}{" "}
        <External href={method}>
          {t("Method & sources", "Método e fontes")}
        </External>
      </p>
    </Note>
  );
}
