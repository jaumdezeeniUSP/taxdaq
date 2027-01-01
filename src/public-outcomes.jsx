import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
} from "lucide-react";
import { useLocale } from "./locale.js";
import { External, Flag, Note, Select, SourceList } from "./common.jsx";
import { position } from "./babel.js";
import { Explain } from "./explain.jsx";
import {
  costExplanation,
  interestRatioExplanation,
  spentExplanation,
} from "./explain-pages.js";
import { areaIcon, plainNames } from "./spending.jsx";
import { time } from "./model.js";
import {
  agencyFor,
  answerDue,
  channels,
  cmap,
  coins,
  functions,
  measured,
  minimumPeers,
  pisa,
  requestText,
  returns,
  reviewCounts,
  suggestions,
} from "./public-outcomes.js";

const repository = "https://github.com/Tokens4Humanity/taxdaq";

function useText() {
  const locale = useLocale();
  const { pt, tr, lang, names } = locale;
  const t = (en, br) => (pt ? br : en);
  return {
    ...locale,
    t,
    areaName: (area) => tr(plainNames[area] ?? area),
    day: (iso) =>
      new Date(iso + "T00:00:00Z").toLocaleDateString(lang, {
        timeZone: "UTC",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    list: (codes) =>
      new Intl.ListFormat(lang, { type: "conjunction" }).format(
        codes.map((k) => names[k].name),
      ),
  };
}

function useResults() {
  const { t, num } = useText();
  const labels = {
    Healthcare: {
      unit: t("years of life expectancy", "anos de expectativa de vida"),
      axis: t("Life expectancy · years", "Expectativa de vida · anos"),
      gain: t("longer lives", "vida mais longa"),
    },
    Education: {
      unit: t("points in PISA mathematics", "pontos em matemática no PISA"),
      axis: t("PISA mathematics · points", "Matemática no PISA · pontos"),
      gain: t("higher test scores", "notas mais altas"),
    },
    "Public order and safety": {
      unit: t("homicides per 100,000", "homicídios por 100 mil"),
      axis: t(
        "Homicides per 100,000 · fewer is higher",
        "Homicídios por 100 mil · menos fica acima",
      ),
      gain: t("fewer homicides", "menos homicídios"),
    },
  };
  return (area) => {
    const { digits } = measured[area];
    return { ...labels[area], digits, show: (value) => num(value, digits) };
  };
}

export function PublicOutcomes({ code, now, portfolio }) {
  const { t, tr } = useText();
  const [area, setArea] = useState("Healthcare");
  const form = useRef(null);
  const channel = channels[code];
  function ask(next) {
    setArea(next);
    form.current.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    form.current.focus({ preventScroll: true });
  }
  return (
    <div className="prag">
      <h1>{tr("Public Outcomes")}</h1>
      <p>
        {t(
          "In 1907 the philosopher William James asked what concrete difference an idea makes in anyone’s actual life. Ask the same of public spending. See what each area delivered, what was left when the year ended and which records you can demand.",
          "Em 1907, o filósofo William James perguntou que diferença concreta uma ideia faz na vida real de alguém. Faça a mesma pergunta ao gasto público. Veja o que cada área entregou, o que sobrou quando o ano acabou e quais documentos você pode exigir.",
        )}
      </p>
      <Delivered code={code} portfolio={portfolio} ask={channel && ask} />
      {channel ? (
        <>
          <LeftBehind code={code} />
          <Demand
            code={code}
            now={now}
            area={area}
            setArea={setArea}
            form={form}
          />
        </>
      ) : (
        <section>
          <h2>
            {t(
              "What it left behind and what you can demand",
              "O que sobrou e o que você pode exigir",
            )}
          </h2>
          <p>
            {t(
              "So far we have checked interest, public assets and the official request channel only for Brazil and the United States.",
              "Até agora conferimos juros, patrimônio público e canal oficial de pedidos só para o Brasil e os Estados Unidos.",
            )}{" "}
            <External href={repository}>
              {t(
                "Suggest an official source for another country",
                "Sugira a fonte oficial de outro país",
              )}
            </External>
          </p>
        </section>
      )}
      <Method code={code} portfolio={portfolio} />
    </div>
  );
}

function Delivered({ code, portfolio, ask }) {
  const { t, names, money, areaName } = useText();
  const result = useResults();
  const [open, setOpen] = useState("Healthcare");
  const title = <h2>{t("What it delivered", "O que entregou")}</h2>;
  if (!portfolio)
    return (
      <section>
        {title}
        <p>
          {names[code].name}:{" "}
          {t(
            "there is no recent international data on spending by area to compare.",
            "não há dados internacionais recentes de gasto por área para comparar.",
          )}
        </p>
      </section>
    );
  const others = functions.filter((area) => !measured[area]);
  const heads = {
    cost: t("Spent per person", "Gasto por pessoa"),
    result: t("Result", "Resultado"),
    better: t("Do better for less", "Fazem melhor com menos"),
  };
  return (
    <section>
      {title}
      <p>
        {t(
          `Public spending per person in ${portfolio.year}, in US dollars adjusted for local prices. We compare countries with a similar income per person, up to 40% above or below.`,
          `Gasto público por pessoa em ${portfolio.year}, em dólares ajustados pelo custo de vida. A comparação usa países com renda por pessoa parecida, até 40% acima ou abaixo.`,
        )}
      </p>
      <div className="prag-rows">
        <div className="prag-row labels" aria-hidden="true">
          <span>{t("Area", "Área")}</span>
          <span>{heads.cost}</span>
          <span>{heads.result}</span>
          <span>{heads.better}</span>
        </div>
        {portfolio.areas.map((row) => {
          const Icon = areaIcon(row.area);
          const { unit, show } = result(row.area);
          const enough = row.peers.length >= minimumPeers;
          const expanded = enough && open === row.area;
          const better = row.peers.filter((p) => p.verdict === "better");
          return (
            <React.Fragment key={row.area}>
              <button
                className="prag-row"
                disabled={!enough}
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? "" : row.area)}
              >
                <span>
                  <i aria-hidden="true">
                    <Icon size={17} />
                  </i>
                  {areaName(row.area)}
                </span>
                <span data-label={heads.cost}>
                  <b>{money(row.cost, "USD")}</b>
                </span>
                <span data-label={heads.result}>
                  <b>{row.value == null ? "—" : show(row.value)}</b>
                  <small>
                    {row.value == null
                      ? t("no recent result", "sem resultado recente")
                      : unit + ", " + row.year}
                  </small>
                </span>
                <span data-label={heads.better}>
                  <b>{enough ? better.length : "—"}</b>
                  <small>
                    {enough
                      ? t("of ", "de ") +
                        row.peers.length +
                        t(" countries", " países")
                      : t("too few to compare", "poucos para comparar")}
                  </small>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {expanded && (
                <Comparison
                  code={code}
                  row={row}
                  ask={ask}
                  year={portfolio.year}
                  mixYear={portfolio.mixYear}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
      <Note>
        {t(
          "The comparison shows where to ask why. It cannot prove cause, because population age, private spending and history also weigh on each result. ",
          "A comparação mostra onde vale perguntar por quê. Ela não prova causa, porque idade da população, gasto privado e história também pesam em cada resultado. ",
        )}
        {t(
          "These areas have no result measured the same way across countries: ",
          "Estas áreas não têm um resultado medido do mesmo jeito em vários países: ",
        )}
        {others.map((area) => areaName(area).toLowerCase()).join("; ")}.
      </Note>
    </section>
  );
}

function Comparison({ code, row, ask, year, mixYear }) {
  const { t, names, num, money, areaName, list } = useText();
  const { axis, digits, gain, unit, show } = useResults()(row.area);
  const field = useRef(null);
  const [focus, setFocus] = useState(null);
  const own = { code, cost: row.cost, value: row.value, year: row.year };
  const { points, tick } = useMemo(() => {
    const all = [own, ...row.peers];
    const scale = (key) => {
      const values = all.map((d) => d[key]);
      const low = Math.min(...values);
      return { low, span: Math.max(...values) - low || 1 };
    };
    const cost = scale("cost"),
      value = scale("value");
    // A better result always sits higher, so the homicide axis is reversed.
    const up = measured[row.area].better > 0;
    const height = (v) => (100 * (v - value.low)) / value.span;
    return {
      points: all.map((d) => ({
        ...d,
        x: (100 * (d.cost - cost.low)) / cost.span,
        y: up ? height(d.value) : 100 - height(d.value),
      })),
      tick: {
        x: (i) => cost.low + (i * cost.span) / 4,
        y: (i) => value.low + ((up ? i : 4 - i) * value.span) / 4,
      },
    };
  }, [row]);
  useEffect(() => {
    const groups = points.map((d) => [d]);
    const observer = new ResizeObserver(() => position(field.current, groups));
    observer.observe(field.current);
    return () => observer.disconnect();
  }, [points]);
  const describe = (d) =>
    `${names[d.code].name}: ${money(d.cost, "USD")} ${t("per person", "por pessoa")}, ${show(d.value)} ${unit}, ${d.year}`;
  const better = row.peers.filter((d) => d.verdict === "better"),
    worse = row.peers.filter((d) => d.verdict === "worse").length,
    rest = row.peers.filter((d) => d.verdict !== "better");
  const total = row.peers.length;
  const count = better.length;
  const sampled = (codes) =>
    row.area === "Education"
      ? points.map((d) => d.code).filter((k) => codes.includes(k))
      : [];
  const caution = sampled(pisa.caution),
    partial = sampled(pisa.partial);
  const [first] = points;
  const shown = points.find((d) => d.code === focus) ?? first;
  const line = (d) => (
    <tr
      key={d.code}
      className={d.code === code ? "gold" : undefined}
      onMouseEnter={() => setFocus(d.code)}
      onMouseLeave={() => setFocus(null)}
    >
      <td>
        <Flag code={d.code} /> {names[d.code].name}
      </td>
      <td>{money(d.cost, "USD")}</td>
      <td>{show(d.value)}</td>
    </tr>
  );
  return (
    <div className="prag-detail">
      <p>
        {count
          ? t(
              `${count} of ${total} countries with similar income ${count === 1 ? "gets" : "get"} ${gain} for less money per person.`,
              `${count} dos ${total} países com renda parecida ${count === 1 ? "consegue" : "conseguem"} ${gain} gastando menos por pessoa.`,
            )
          : t(
              `None of the ${total} countries with similar income gets ${gain} for less money per person.`,
              `Nenhum dos ${total} países com renda parecida consegue ${gain} gastando menos por pessoa.`,
            )}{" "}
        {worse
          ? t(
              `${worse} ${worse === 1 ? "pays" : "pay"} more for a worse result.`,
              `${worse} ${worse === 1 ? "gasta mais e tem" : "gastam mais e têm"} resultado pior.`,
            )
          : t(
              "None pays more for a worse result.",
              "Nenhum gasta mais e tem resultado pior.",
            )}
      </p>
      <div className="prag-compare">
        <div>
          <div className="prag-key">
            <small>{axis} ↑</small>
            <small>
              <i /> {t("Better for less", "Melhor com menos")}
            </small>
          </div>
          <div className="field" ref={field} aria-hidden="true">
            <div
              className="prag-zone"
              style={{ width: first.x + "%", height: 100 - first.y + "%" }}
            />
            {[0, 1, 2, 3, 4].map((i) => (
              <React.Fragment key={i}>
                <span className="vl" style={{ left: 25 * i + "%" }}>
                  <i>{num(tick.x(i))}</i>
                </span>
                <span className="hl" style={{ bottom: 25 * i + "%" }}>
                  <i>{num(tick.y(i), digits)}</i>
                </span>
              </React.Fragment>
            ))}
            <svg width="100%" height="100%" />
            {points.map((d) => (
              <span
                key={d.code}
                className={
                  "dot" +
                  (d.code === code || d.code === focus ? " current" : "")
                }
                title={describe(d)}
                style={{ left: d.x + "%", bottom: d.y + "%" }}
                onMouseEnter={() => setFocus(d.code)}
                onMouseLeave={() => setFocus(null)}
              >
                <Flag code={d.code} />
              </span>
            ))}
          </div>
          <small className="prag-axis">
            {t("Spent per person · US$ PPP →", "Gasto por pessoa · US$ PPC →")}
          </small>
          <div className="center gold">{describe(shown)}</div>
        </div>
        <div
          className="prag-peers"
          tabIndex={0}
          role="region"
          aria-label={t(
            "Countries with similar income",
            "Países com renda parecida",
          )}
        >
          <table>
            <thead>
              <tr>
                <th>{t("Country", "País")}</th>
                <th>
                  {t("Per person", "Por pessoa")}
                  <Explain
                    title={
                      areaName(row.area) +
                      " · " +
                      t("spent per person", "gasto por pessoa") +
                      " · " +
                      names[code].name
                    }
                    get={() =>
                      costExplanation({
                        factors: row.factors,
                        year,
                        mixYear,
                        area: areaName(row.area),
                        t,
                      })
                    }
                  />
                </th>
                <th>{t("Result", "Resultado")}</th>
              </tr>
            </thead>
            <tbody>{line(own)}</tbody>
            {count > 0 && (
              <tbody>
                <tr>
                  <th colSpan={3} scope="rowgroup">
                    {t("Better for less", "Melhor com menos")}, {count}
                  </th>
                </tr>
                {better.map(line)}
              </tbody>
            )}
            {rest.length > 0 && (
              <tbody className="prag-rest">
                <tr>
                  <th colSpan={3} scope="rowgroup">
                    {t("Other similar incomes", "Outros com renda parecida")},{" "}
                    {rest.length}
                  </th>
                </tr>
                {rest.map(line)}
              </tbody>
            )}
          </table>
        </div>
      </div>
      {caution.length + partial.length > 0 && (
        <p className="prag-small">
          {caution.length > 0 &&
            t(
              "In PISA 2025, the OECD advises caution with these samples: ",
              "No PISA 2025, a OCDE recomenda cautela com estas amostras: ",
            ) +
              list(caution) +
              ". "}
          {partial.length > 0 &&
            t(
              "Ukraine tested 17 of its 27 regions.",
              "A Ucrânia avaliou 17 de suas 27 regiões.",
            )}
        </p>
      )}
      {ask && (
        <button className="cta" onClick={() => ask(row.area)}>
          {t("Ask for the records on ", "Pedir os documentos de ")}
          {areaName(row.area).toLowerCase()} <ArrowDown size={15} />
        </button>
      )}
    </div>
  );
}

function LeftBehind({ code }) {
  const { t, money, num, areaName } = useText();
  const { year, ratio, parts, amounts } = returns(code);
  const currency = code === "BR" ? "BRL" : "USD";
  const labels = {
    rest: t(
      "Services, wages, pensions and benefits",
      "Serviços, salários, aposentadorias e benefícios",
    ),
    interest: t("Debt interest", "Juros da dívida"),
    wear: t("Replacing worn-out assets", "Reposição do que se desgastou"),
    added: t("New public assets", "Patrimônio público novo"),
  };
  const counts = reviewCounts(code);
  const top = counts[0].count;
  const sum = counts.reduce((total, { count }) => total + count, 0);
  const amount = (share) => money(share, currency, 2);
  return (
    <section>
      <h2>{t("What it left behind", "O que sobrou")}</h2>
      <div className="split even">
        <div className="panel prag-spent">
          <h3>
            {t(
              `Of every ${money(100, currency)} governments spent in ${year}`,
              `De cada ${money(100, currency)} gastos pelos governos em ${year}`,
            )}
            <Explain
              title={t(
                `Government spending in ${year}`,
                `Gasto público em ${year}`,
              )}
              get={() => spentExplanation({ code, amounts, labels, t })}
            />
          </h3>
          <div
            className="prag-coins"
            role="img"
            aria-label={parts
              .map(({ key, share }) => labels[key] + " " + amount(share))
              .join(", ")}
          >
            {coins(parts).map((key, i) => (
              <i key={i} className={"prag-" + key} />
            ))}
          </div>
          <ul className="prag-legend">
            {parts.map(({ key, share }) => (
              <li key={key}>
                <i className={"prag-" + key} aria-hidden="true" />
                {labels[key]}
                <b>{amount(share)}</b>
              </li>
            ))}
          </ul>
          <p className="prag-small">
            {t(
              "Part of the interest makes up for inflation. Teaching and vaccination last for years but do not count as assets.",
              "Parte dos juros repõe a inflação. Ensino e vacinação duram anos, mas não contam como patrimônio.",
            )}
          </p>
          <p className="prag-ratio">
            {t(
              `For each ${money(1, currency)} in new public assets, governments paid ${amount(ratio)} in debt interest.`,
              `Para cada ${money(1, currency)} em patrimônio público novo, os governos pagaram ${amount(ratio)} em juros da dívida.`,
            )}
            <Explain
              title={t(
                `Interest paid for each ${money(1, currency)} in new assets`,
                `Juros pagos para cada ${money(1, currency)} em patrimônio novo`,
              )}
              get={() => interestRatioExplanation({ code, amounts, labels, t })}
            />
          </p>
        </div>
        <div className="panel">
          <h3>
            {code === "BR"
              ? t(
                  `${sum} federal evaluations since 2020, by area`,
                  `${sum} avaliações federais desde 2020, por área`,
                )
              : t(
                  `${sum} priority audit recommendations open at ${counts.length} federal agencies`,
                  `${sum} recomendações prioritárias de auditoria em aberto em ${counts.length} órgãos federais`,
                )}
          </h3>
          <p>
            {t(
              "An investor checks the result before putting in more money. ",
              "Quem investe confere o resultado antes de pôr mais dinheiro. ",
            )}
            {code === "BR"
              ? t(
                  "In Brazil’s federal government, a council called CMAP publishes those evaluations.",
                  "No governo federal, quem publica essas avaliações é o CMAP, o conselho de monitoramento e avaliação de políticas públicas.",
                )
              : t(
                  "In the US, the Government Accountability Office (GAO) audits programs for Congress and lists what each agency still has to fix. Counts from June and July 2026.",
                  "Nos EUA, o Government Accountability Office (GAO) audita os programas para o Congresso e lista o que cada órgão ainda precisa corrigir. Contagem de junho e julho de 2026.",
                )}
          </p>
          <div className="prag-bars">
            {counts.map(({ area, short, count, url }) => (
              <div className="distribution" key={area}>
                <div className="line">
                  {url ? (
                    <External href={url}>
                      {areaName(area)} ({short})
                    </External>
                  ) : (
                    <span>{areaName(area)}</span>
                  )}
                  <b>{num(count)}</b>
                </div>
                <div className="bar">
                  <i style={{ width: (100 * count) / top + "%" }} />
                </div>
              </div>
            ))}
          </div>
          {code === "BR" && (
            <External href={cmap}>
              {t("Read the evaluations", "Ler as avaliações")}
            </External>
          )}
        </div>
      </div>
    </section>
  );
}

function Demand({ code, now, area, setArea, form }) {
  const { t, pt, areaName, day } = useText();
  const options = useMemo(() => suggestions(code, area), [code, area]);
  const [picked, setPicked] = useState(null);
  const [typed, setTyped] = useState("");
  const [draft, setDraft] = useState(null);
  const [copied, setCopied] = useState(false);
  const letter = useRef(null);
  const chosen = typed
    ? null
    : (options.find((o) => o.name === picked) ?? options[0]);
  const today = time(now, code);
  const date = new Date(Date.UTC(+today.year, 0, 1 + today.elapsed))
    .toISOString()
    .slice(0, 10);
  const text =
    draft ??
    requestText(
      code,
      typed.trim() || (chosen ?? options[0]).name,
      today.year - 1,
    );
  const channel = channels[code];
  const agency = agencyFor(code, area);
  const due = useMemo(() => answerDue(code, date), [code, date]);
  useEffect(() => choose(null), [area]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  // A new program rewrites the letter, including any edits to the old one.
  function choose(name, text = "") {
    setPicked(name);
    setTyped(text);
    setDraft(null);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Without clipboard permission, leave the letter selected to copy by hand.
      letter.current.select();
      if (!document.execCommand("copy")) return;
    }
    setCopied(true);
  }
  return (
    <section id="request" ref={form} tabIndex={-1}>
      <h2>{t("What you can demand", "O que você pode exigir")}</h2>
      <p>
        {t(
          "A watchdog works from records, and the law lets anyone ask for them. A government that invests for results keeps four for each program: the goal, the measured result, the evaluation and the decision that followed. The agency must hand them over, justify a refusal or say they do not exist.",
          "Quem fiscaliza trabalha com documentos, e a lei permite que qualquer pessoa peça. Um Estado que investe para ter resultado guarda quatro de cada programa: a meta, o resultado medido, a avaliação e a decisão tomada depois. O órgão tem de entregar, justificar a recusa ou dizer que o documento não existe.",
        )}
      </p>
      <div className="prag-form">
        <div>
          <Select
            label={t("Area", "Área")}
            value={area}
            set={setArea}
            options={Object.fromEntries(
              functions.map((name) => [name, areaName(name)]),
            )}
          />
          <div
            className="prag-programs"
            role="group"
            aria-label={t("Programs", "Programas")}
          >
            {options.map(({ name, year }) => (
              <button
                key={name}
                aria-pressed={name === chosen?.name}
                onClick={() => choose(name)}
              >
                <span>{name}</span>
                {year && (
                  <small>
                    {t("evaluated in ", "avaliado em ")}
                    {year}
                  </small>
                )}
              </button>
            ))}
          </div>
          <p className="prag-small">
            {chosen?.url ? (
              <External href={chosen.url}>
                {t(
                  "Read the published evaluation first",
                  "Leia antes a avaliação publicada",
                )}
              </External>
            ) : (
              t(
                "Name one program. Agencies can refuse requests that are too broad.",
                "Escolha um programa só. O órgão pode recusar pedidos genéricos.",
              )
            )}
          </p>
          <label>
            {t("Or name another program", "Ou escreva outro programa")}
            <input
              value={typed}
              maxLength={160}
              placeholder={code === "BR" ? "Farmácia Popular" : "Head Start"}
              onChange={(e) => choose(null, e.target.value)}
            />
          </label>
        </div>
        <div>
          <label>
            {t("Your request", "Seu pedido")}
            {code === "BR" && !pt && " (in Portuguese, for the agency)"}
            {code === "US" && pt && " (em inglês, a língua do órgão)"}
            <textarea
              ref={letter}
              lang={code === "BR" ? "pt-BR" : "en"}
              value={text}
              spellCheck={false}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <div className="prag-actions">
            <button className="cta prag-copy" onClick={copy}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied
                ? t("Copied", "Copiado")
                : t("Copy request", "Copiar pedido")}
            </button>
            <a
              className="cta"
              href={channel.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Open ", "Abrir ")}
              {channel.name} <ArrowUpRight size={15} />
            </a>
            <span aria-live="polite" className="prag-live">
              {copied && t("Request copied", "Pedido copiado")}
            </span>
          </div>
        </div>
      </div>
      <ol className="prag-steps">
        <li>
          <b>{t("Send it", "Envie")}</b>
          {code === "BR"
            ? t(
                "Paste the request on Fala.BR and choose the agency that runs the program. States and cities that joined the site answer there too.",
                "Cole o pedido no Fala.BR e escolha o órgão que cuida do programa. Estados e municípios que aderiram ao site também respondem por lá.",
              )
            : t(
                `Paste the request on FOIA.gov and choose the ${agency}.`,
                `Cole o pedido no FOIA.gov e escolha este órgão: ${agency}.`,
              )}
          {agency === "Department of Education" && (
            <>
              {" "}
              {t(
                "Many of its programs are moving to other departments. ",
                "Muitos dos seus programas estão indo para outros departamentos. ",
              )}
              <External href="https://www.edweek.org/policy-politics/see-which-ed-dept-programs-are-moving-to-new-agencies-a-tracker/2026/04">
                {t("Check who runs yours", "Confira quem cuida do seu")}
              </External>
            </>
          )}
        </li>
        <li>
          <b>{t("Mark the date", "Marque a data")}</b>
          {code === "BR"
            ? t(
                `Sent today, it is due around ${day(due)}. The agency can take 10 more days if it explains why.`,
                `Enviado hoje, o pedido vence por volta de ${day(due)}. O órgão pode levar mais 10 dias se explicar o motivo.`,
              )
            : t(
                `Sent today, it is due around ${day(due)}, after 20 working days. Unusual cases can take 10 more.`,
                `Enviado hoje, o pedido vence por volta de ${day(due)}, depois de 20 dias úteis. Casos incomuns podem levar mais 10.`,
              )}
        </li>
        <li>
          <b>{t("Appeal a refusal", "Recorra da recusa")}</b>
          {code === "BR"
            ? t(
                "You have 10 days to appeal on the same site, up to the federal comptroller (CGU). With no answer after 30 days, file a complaint there.",
                "Você tem 10 dias para recorrer no mesmo site, até chegar à Controladoria-Geral da União (CGU). Sem resposta depois de 30 dias, registre ali uma reclamação.",
              )
            : t(
                "You have at least 90 days to appeal to the head of the agency.",
                "Você tem pelo menos 90 dias para recorrer ao chefe do órgão.",
              )}
        </li>
      </ol>
      <Note>
        {t(
          "In Brazil, cities audited at random later had ",
          "No Brasil, cidades auditadas por sorteio tiveram depois ",
        )}
        <a href="https://www.nber.org/papers/w22443">
          {t("8% less corruption", "8% menos corrupção")}
        </a>
        {t(". In Indonesian villages, ", ". Em vilas da Indonésia, ")}
        <a href="https://www.nber.org/papers/w11753">
          {t(
            "the certainty of a government audit",
            "a certeza de uma auditoria do governo",
          )}
        </a>
        {t(
          " cut missing road funds by eight percentage points. Inviting residents to meetings changed little on average. That is why your request goes to an agency that has to answer.",
          " reduziu em oito pontos percentuais o dinheiro que sumia das estradas. Chamar moradores para reuniões mudou pouco, em média. Por isso o seu pedido vai para um órgão que tem de responder.",
        )}
      </Note>
    </section>
  );
}

function Method({ code, portfolio }) {
  const { t, tr } = useText();
  return (
    <details>
      <summary>{tr("Method & sources")}</summary>
      {portfolio && (
        <>
          <p>
            {t(
              `Spending per person multiplies three figures: government spending as a share of GDP (IMF, ${portfolio.year}), the share of each area in the country’s latest breakdown (${portfolio.mixYear}) and GDP per person at purchasing power parity (World Bank, ${portfolio.year}). Results are the latest published since 2020.`,
              `O gasto por pessoa multiplica três números: a despesa do governo em relação ao PIB (FMI, ${portfolio.year}), a parcela de cada área no detalhamento mais recente do país (${portfolio.mixYear}) e o PIB por pessoa em paridade do poder de compra (Banco Mundial, ${portfolio.year}). Os resultados são os últimos publicados desde 2020.`,
            )}
          </p>
          <p>
            {t(
              `A country does better for less when it spends less per person and has a better result. PISA tests 15-year-olds. We need at least ${minimumPeers} countries to compare.`,
              `Um país faz melhor com menos quando gasta menos por pessoa e tem resultado melhor. O PISA avalia estudantes de 15 anos. Só comparamos quando há pelo menos ${minimumPeers} países.`,
            )}
          </p>
        </>
      )}
      {channels[code] && (
        <p>
          {t(
            "New public assets are net investment: what governments bought or built minus the wear on what they already had. The figures cover all levels of government.",
            "Patrimônio público novo é o investimento líquido: o que os governos compraram ou construíram menos o desgaste do que já tinham. Os números cobrem todas as esferas de governo.",
          )}{" "}
          {code === "BR"
            ? t(
                "Each evaluation counts in the area of the program it covers. Brazil’s 20 days include weekends. A due date on a weekend or national holiday moves to the next working day.",
                "Cada avaliação conta na área do programa avaliado. Os 20 dias são corridos. O prazo que cai em fim de semana ou feriado nacional passa para o próximo dia útil.",
              )
            : t(
                "Each agency appears under the area closest to its main job. Due dates skip weekends and federal holidays.",
                "Cada órgão aparece na área mais próxima da sua função principal. Os prazos pulam fins de semana e feriados federais.",
              )}
        </p>
      )}
      <SourceList
        items={[
          [
            "William James · Pragmatism",
            "https://www.gutenberg.org/ebooks/5116",
          ],
          [
            "IMF · World Economic Outlook",
            "https://data.imf.org/en/Datasets/WEO",
          ],
          ["IMF · GFS COFOG", "https://data.imf.org/en/Datasets/GFS_COFOG"],
          [
            t(
              "World Bank · Life expectancy",
              "Banco Mundial · Expectativa de vida",
            ),
            "https://data.worldbank.org/indicator/SP.DYN.LE00.IN",
          ],
          [
            t("World Bank · Homicides", "Banco Mundial · Homicídios"),
            "https://data.worldbank.org/indicator/VC.IHR.PSRC.P5",
          ],
          [
            t(
              "OECD · PISA 2025 via Our World in Data",
              "OCDE · PISA 2025 via Our World in Data",
            ),
            "https://ourworldindata.org/grapher/pisa-test-score-mean-performance-on-the-mathematics-scale",
          ],
          ...({
            BR: [
              [
                "Tesouro Nacional · Contas do governo geral 2025",
                "https://apiapex.tesouro.gov.br/aria/v1/leiloes/custom/publicacao?hash=1694623&id=54232",
              ],
              [t("CMAP · Evaluations", "CMAP · Avaliações"), cmap],
              [
                "Lei nº 12.527/2011",
                "https://www2.camara.leg.br/legin/fed/lei/2011/lei-12527-18-novembro-2011-611802-publicacaooriginal-134287-pl.html",
              ],
            ],
            US: [
              [
                "BEA via FRED · Total government expenditures",
                "https://fred.stlouisfed.org/series/W068RC1A027NBEA",
              ],
              [
                "BEA via FRED · Gross government investment",
                "https://fred.stlouisfed.org/series/A782RC1A027NBEA",
              ],
              [
                "BEA via FRED · Consumption of fixed capital",
                "https://fred.stlouisfed.org/series/A264RC1A027NBEA",
              ],
              [
                "GAO · Priority recommendations",
                "https://www.gao.gov/priority-recommendations",
              ],
              [
                "5 U.S.C. § 552 · FOIA",
                "https://www.law.cornell.edu/uscode/text/5/552",
              ],
            ],
          }[code] ?? []),
        ]}
      />
    </details>
  );
}
