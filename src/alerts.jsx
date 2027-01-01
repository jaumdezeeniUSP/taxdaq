import React, { useState } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { normalize } from "./locale.js";
import { External, Note, SourceList } from "./common.jsx";
import { patience, periods, signals } from "./alerts.js";
import {
  agreementUrl,
  Figures,
  Freshness,
  openData,
  useLive,
  useText,
} from "./municipal.jsx";
import shapes from "../data/brazil-map.json" with { type: "json" };

const page = "/municipal-alerts";
const leniency =
  "https://www.gov.br/cgu/pt-br/assuntos/integridade-privada/acordo-leniencia/acordos-celebrados";
const states = {
  AC: "Acre",
  AL: "Alagoas",
  AM: "Amazonas",
  AP: "Amapá",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MG: "Minas Gerais",
  MS: "Mato Grosso do Sul",
  MT: "Mato Grosso",
  PA: "Pará",
  PB: "Paraíba",
  PE: "Pernambuco",
  PI: "Piauí",
  PR: "Paraná",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RO: "Rondônia",
  RR: "Roraima",
  RS: "Rio Grande do Sul",
  SC: "Santa Catarina",
  SE: "Sergipe",
  SP: "São Paulo",
  TO: "Tocantins",
};
// The class of each signal reuses a color of the audits page.
const tones = {
  default: "overdue",
  rejected: "closed",
  stalled: "open",
  suspended: "suspended",
};
const steps = [2, 4, 6, 9];
const share = ({ alerts, agreements }) => (100 * alerts) / agreements;
const shade = (value) => "shade-" + steps.filter((s) => value >= s).length;

function useWords() {
  const text = useText();
  const { t, num } = text;
  return {
    ...text,
    percent: (value) => num(value, 1) + "%",
    count: (n) =>
      num(n) + " " + (n === 1 ? t("alert", "alerta") : t("alerts", "alertas")),
    signals: {
      default: [
        t("In default", "Inadimplente"),
        t(
          "The government says the accounts or documents are overdue or were refused.",
          "O governo diz que contas ou documentos estão atrasados ou foram recusados.",
        ),
      ],
      rejected: [
        t("Accounts rejected", "Contas rejeitadas"),
        t(
          "The government looked at the accounts and did not accept them.",
          "O governo analisou a prestação de contas e não aceitou.",
        ),
      ],
      stalled: [
        t(
          `Accounts unresolved for over ${patience} years`,
          `Contas sem conclusão há mais de ${patience} anos`,
        ),
        t(
          `The agreement ended over ${patience} years ago and its accounts are still pending or under review.`,
          `O convênio terminou há mais de ${patience} anos e as contas ainda estão pendentes ou em análise.`,
        ),
      ],
      suspended: [
        t("Default suspended", "Inadimplência suspensa"),
        t(
          "The accounts were marked in default. That mark was put on hold after a request to a court or agency.",
          "As contas foram marcadas como inadimplentes. Essa marca foi suspensa depois de um pedido à Justiça ou a um órgão público.",
        ),
      ],
    },
  };
}

export function MunicipalAlerts({ alerts: initial }) {
  const query = initial?.town
    ? "?town=" + initial.town.code
    : initial?.state
      ? "?state=" + initial.state.state
      : "";
  const data = useLive(initial, "/api" + page + query);
  const { t } = useWords();
  return (
    <div className="muni">
      {!data ? (
        <>
          <h1>
            {t(
              "Federal agreements worth checking",
              "Convênios federais que merecem ser conferidos",
            )}
          </h1>
          <p>
            {t(
              "The first reading of the government file has not finished yet. Come back later.",
              "A primeira leitura do arquivo do governo ainda não terminou. Volte mais tarde.",
            )}
          </p>
        </>
      ) : data.town ? (
        <Town data={data} />
      ) : data.state ? (
        <State data={data} />
      ) : (
        <Brazil data={data} />
      )}
      <Method />
    </div>
  );
}

function Caution() {
  const { t } = useWords();
  return (
    <Note>
      {t(
        "An alert means the government itself recorded a pending issue. It does not prove a loss or a crime. The amount is the whole agreement, not money missing.",
        "Um alerta significa que o próprio governo registrou uma pendência. Não prova prejuízo nem crime. O valor é o do convênio inteiro, não o de dinheiro desviado.",
      )}
    </Note>
  );
}

function Brazil({ data }) {
  const { t, num, short, percent, url, signals: words } = useWords();
  const { totals } = data;
  const most = Math.max(...signals.map((k) => totals.signals[k][0]));
  return (
    <>
      <h1>
        {t(
          "Federal agreements worth checking",
          "Convênios federais que merecem ser conferidos",
        )}
      </h1>
      <p>
        {t(
          "The federal government sends money to town halls through agreements. Fixed rules read all of them and point at those with a pending issue on record.",
          "O governo federal envia dinheiro às prefeituras por meio de convênios. Regras fixas leem todos eles e apontam os que têm uma pendência registrada.",
        )}
      </p>
      <Freshness audits={data} />
      <Search />
      <Figures
        items={[
          [
            num(totals.agreements),
            t("agreements with town halls", "convênios com prefeituras"),
          ],
          [
            num(totals.alerts),
            t("have an alert", "têm um alerta") +
              " (" +
              percent(share(totals)) +
              ")",
          ],
          [
            short(totals.amount, "BRL"),
            t(
              "released to the agreements with an alert",
              "liberados para os convênios com alerta",
            ),
          ],
        ]}
      />
      <Caution />
      <section>
        <h2>{t("Where the alerts are", "Onde estão os alertas")}</h2>
        <p>
          {t(
            "Share of each state’s agreements that have an alert. Choose a state to see its towns.",
            "Parcela dos convênios de cada estado que tem alerta. Escolha um estado para ver os municípios.",
          )}
        </p>
        <Map rows={data.states} />
      </section>
      <section>
        <h2>{t("Why they were flagged", "Por que foram apontados")}</h2>
        <ul className="muni-bars">
          {signals.map((key) => (
            <li key={key}>
              <span>{words[key][0]}</span>
              <b>{num(totals.signals[key][0])}</b>
              <i aria-hidden="true">
                <i
                  className={tones[key]}
                  style={{ width: (100 * totals.signals[key][0]) / most + "%" }}
                />
              </i>
              <small>
                {words[key][1]} {short(totals.signals[key][1], "BRL")}
                {t(" released.", " liberados.")}
              </small>
            </li>
          ))}
        </ul>
        <p>
          {t("By the agreement’s end year: ", "Pelo ano final do convênio: ")}
          {periods
            .map(
              (key, i) =>
                (i
                  ? key + t("s", " a ") + (i && t("", +key + 9))
                  : t("before 2000", "antes de 2000")) +
                ", " +
                num(totals.periods[key]),
            )
            .join(" · ")}
          .
        </p>
      </section>
      <section>
        <h2>{t("The states", "Os estados")}</h2>
        <Table
          first={t("State", "Estado")}
          rows={data.states
            .map((row) => ({
              ...row,
              name: states[row.state],
              href: url(page) + "?state=" + row.state,
            }))
            .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))}
        />
      </section>
      <Back back={data.back} />
      <p>
        <a href={url("/municipal-audits")}>
          {t(
            "See what auditors found in ten towns drawn at random",
            "Veja o que os auditores encontraram em dez municípios sorteados",
          )}
        </a>
      </p>
    </>
  );
}

function Map({ rows }) {
  const { t, percent, num, url } = useWords();
  const [over, setOver] = useState(null);
  const by = Object.fromEntries(rows.map((row) => [row.state, row]));
  const label = (key) =>
    states[key] +
    ": " +
    (by[key]
      ? percent(share(by[key])) +
        t(" of agreements, ", " dos convênios, ") +
        num(by[key].alerts) +
        t(" alerts", " alertas")
      : t("no town halls", "não tem prefeituras"));
  const range = (i) =>
    i === 0
      ? t("under ", "menos de ") + steps[0] + "%"
      : i === steps.length
        ? steps[i - 1] + t("% or more", "% ou mais")
        : steps[i - 1] + t("% to ", "% a ") + steps[i] + "%";
  return (
    <div className="alert-map">
      <svg
        viewBox="0 0 600 600"
        role="group"
        aria-label={t("Map of Brazil", "Mapa do Brasil")}
      >
        {Object.entries(shapes).map(([key, path]) => {
          const shape = (
            <path
              d={path}
              className={by[key] ? shade(share(by[key])) : "shade-none"}
              onMouseEnter={() => setOver(key)}
              onMouseLeave={() => setOver(null)}
            >
              <title>{label(key)}</title>
            </path>
          );
          return by[key] ? (
            <a
              key={key}
              href={url(page) + "?state=" + key}
              aria-label={label(key)}
              onFocus={() => setOver(key)}
              onBlur={() => setOver(null)}
            >
              {shape}
            </a>
          ) : (
            <React.Fragment key={key}>{shape}</React.Fragment>
          );
        })}
      </svg>
      <div>
        <p className="alert-over">
          {over
            ? label(over)
            : t(
                "Choose a state to see its numbers.",
                "Escolha um estado para ver os números.",
              )}
        </p>
        <ul className="alert-legend">
          {[...steps, 0].map((_, i) => (
            <li key={i}>
              <i className={"shade-" + i} /> {range(i)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// The list of towns is only fetched when someone starts to search.
let towns;
function Search() {
  const { t, url, count } = useWords();
  const [text, setText] = useState("");
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);
  async function load() {
    try {
      setFailed(false);
      towns ??= fetch("/api" + page + "?search").then((r) => {
        if (!r.ok) throw Error(r.status);
        return r.json();
      });
      setList(await towns);
    } catch {
      towns = undefined;
      setFailed(true);
    }
  }
  const words = normalize(text);
  const found =
    words.length > 1 && list
      ? list
          .filter(([, name, state]) =>
            normalize(name + " " + state).includes(
              words.replace(/[,/]\s*/, " "),
            ),
          )
          .sort(
            ([, a], [, b]) =>
              normalize(b).startsWith(words) - normalize(a).startsWith(words) ||
              a.localeCompare(b, "pt-BR"),
          )
      : [];
  return (
    <div className="alert-search">
      <label htmlFor="town">
        {t("Find your town", "Encontre seu município")}
      </label>
      <input
        id="town"
        type="search"
        autoComplete="off"
        placeholder={t("Type a town", "Digite o nome do município")}
        value={text}
        onFocus={() => list || load()}
        onChange={(e) => {
          setText(e.target.value);
          if (!list) load();
        }}
      />
      <div role="status">
        {failed && (
          <p>
            {t(
              "The list of towns did not load. Try again.",
              "A lista de municípios não carregou. Tente de novo.",
            )}
          </p>
        )}
        {words.length > 1 && list && !found.length && (
          <p>
            {t("No town with that name.", "Nenhum município com esse nome.")}
          </p>
        )}
        {found.length > 0 && (
          <ul>
            {found.slice(0, 8).map(([code, name, state, alerts]) => (
              <li key={code}>
                <a href={url(page) + "?town=" + code}>
                  <span>
                    {name}, {state}
                  </span>
                  <small>{count(alerts)}</small>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Table({ first, rows }) {
  const { t, num, short, percent } = useWords();
  const heads = [
    t("Agreements", "Convênios"),
    t("With an alert", "Com alerta"),
    t("Share", "Parcela"),
    t("Released to those", "Liberado para esses"),
  ];
  return (
    <table className="muni-towns" role="table">
      <thead role="rowgroup">
        <tr role="row">
          {[first, ...heads].map((head) => (
            <th key={head} role="columnheader" scope="col">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => (
          <tr key={row.href} role="row">
            <th role="rowheader" scope="row">
              <a href={row.href}>{row.name}</a>
            </th>
            {[
              num(row.agreements),
              num(row.alerts),
              percent(share(row)),
              short(row.amount, "BRL"),
            ].map((value, i) => (
              <td key={i} role="cell" data-label={heads[i]}>
                {value}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PlaceFigures({ row }) {
  const { t, num, short, percent } = useWords();
  return (
    <Figures
      items={[
        [
          num(row.agreements),
          t("agreements with town halls", "convênios com prefeituras"),
        ],
        [
          num(row.alerts),
          t("have an alert", "têm um alerta") +
            " (" +
            percent(share(row)) +
            ")",
        ],
        [
          short(row.amount, "BRL"),
          t(
            "released to the agreements with an alert",
            "liberados para os convênios com alerta",
          ),
        ],
      ]}
    />
  );
}

const batch = 60;
function State({ data }) {
  const { t, num, url } = useWords();
  const [text, setText] = useState("");
  const [all, setAll] = useState(false);
  const words = normalize(text);
  const rows = data.towns
    .filter((town) => normalize(town.name).includes(words))
    .map((town) => ({ ...town, href: url(page) + "?town=" + town.code }));
  return (
    <>
      <a className="muni-back" href={url(page)}>
        <ArrowLeft size={15} /> {t("All of Brazil", "Brasil inteiro")}
      </a>
      <h1>{states[data.state.state]}</h1>
      <Freshness audits={data} />
      <PlaceFigures row={data.state} />
      <Caution />
      <section>
        <h2>{t("The towns", "Os municípios")}</h2>
        <div className="alert-search">
          <label htmlFor="filter">
            {t("Filter by name", "Filtrar pelo nome")}
          </label>
          <input
            id="filter"
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        {rows.length ? (
          <Table
            first={t("Town", "Município")}
            rows={all ? rows : rows.slice(0, batch)}
          />
        ) : (
          <p>
            {t("No town with that name.", "Nenhum município com esse nome.")}
          </p>
        )}
        {!all && rows.length > batch && (
          <button className="muni-fold" onClick={() => setAll(true)}>
            {t("Show all ", "Mostrar todos os ") + num(rows.length)}
          </button>
        )}
      </section>
      <Changes data={data} />
    </>
  );
}

function Town({ data }) {
  const { t, url, num } = useWords();
  const { town, alerts } = data;
  return (
    <>
      <a className="muni-back" href={url(page) + "?state=" + town.state}>
        <ArrowLeft size={15} /> {states[town.state]}
      </a>
      <h1>
        {town.name}, {town.state}
      </h1>
      <Freshness audits={data} />
      <PlaceFigures row={town} />
      <Caution />
      <section>
        <h2>{t("Agreements with an alert", "Convênios com alerta")}</h2>
        {alerts.length ? (
          <>
            <p>
              {t(
                "The most recent first. The purpose is quoted from the government file, in Portuguese.",
                "Do mais recente para o mais antigo. O objetivo reproduz o arquivo do governo.",
              )}
            </p>
            {alerts.map((alert) => (
              <Alert
                key={alert.number}
                alert={alert}
                open={alerts.length < 6}
              />
            ))}
          </>
        ) : (
          <p>
            {t(
              `None of the ${num(town.agreements)} agreements has an alert under these rules. This does not mean everything was checked.`,
              `Nenhum dos ${num(town.agreements)} convênios tem alerta por estas regras. Isso não significa que tudo foi conferido.`,
            )}
          </p>
        )}
      </section>
      <Back back={data.back} town />
      <Changes data={data} />
    </>
  );
}

// Money from leniency agreements. Only the recipients are shown, not the
// companies, and it is never added to or subtracted from the alerts.
function Back({ back, town }) {
  const { t, num, money, day, url } = useWords();
  const [all, setAll] = useState(false);
  if (!back?.payments.length) return null;
  const { payments, date } = back;
  const total = payments.reduce((sum, p) => sum + Math.round(p.value * 100), 0);
  const shown = town || all ? payments : payments.slice(0, 10);
  return (
    <section>
      <h2>{t("Money that came back", "Dinheiro que voltou")}</h2>
      <p>
        {town
          ? t(
              "In a leniency agreement, a company admits acts against the public administration and agrees to pay. The federal government records this payment to the town’s health fund. The official panel does not link it to any alert above.",
              "No acordo de leniência, uma empresa admite atos contra a administração pública e aceita pagar. O governo federal registra este pagamento ao fundo de saúde do município. O painel oficial não o liga a nenhum alerta acima.",
            )
          : t(
              `In a leniency agreement, a company admits acts against the public administration and agrees to pay. The federal government records ${num(payments.length)} payments to town health funds, ${money(total / 100, "BRL", 2)} in all. The official panel does not link them to the alerts.`,
              `No acordo de leniência, uma empresa admite atos contra a administração pública e aceita pagar. O governo federal registra ${num(payments.length)} pagamentos a fundos municipais de saúde, ${money(total / 100, "BRL", 2)} ao todo. O painel oficial não os liga aos alertas.`,
            )}
      </p>
      <ul className="muni-changes">
        {shown.map((p) => (
          <li key={p.agreement + p.date + p.name + p.value}>
            <span>
              {!town && (
                <>
                  {p.code ? (
                    <a href={url(page) + "?town=" + p.code}>
                      {p.name}, {p.state}
                    </a>
                  ) : (
                    p.name + ", " + p.state
                  )}
                  {" · "}
                </>
              )}
              <b>{money(p.value, "BRL", 2)}</b>
            </span>
            <small>
              {t("Paid on ", "Pago em ")}
              {day(p.date)}
              {t(" · agreement ", " · acordo ") + p.agreement}
            </small>
          </li>
        ))}
      </ul>
      {shown.length < payments.length && (
        <button className="muni-fold" onClick={() => setAll(true)}>
          {t("Show all ", "Mostrar todos os ") + num(payments.length)}
        </button>
      )}
      <p>
        {t(
          `Panel of ${day(date)}. This part is not updated every day. `,
          `Painel de ${day(date)}. Esta parte não é atualizada todo dia. `,
        )}
        <External href={leniency}>
          {t("See the official list", "Veja a lista oficial")}
        </External>
      </p>
    </section>
  );
}

function Alert({ alert, open }) {
  const { t, money, day, signals: words } = useWords();
  const [label, meaning] = words[alert.signal];
  return (
    <details className="muni-item" open={open}>
      <summary>
        <span className="muni-name">
          <h3 lang="pt-BR">
            {alert.purpose || t("No purpose given", "Objetivo não informado")}
          </h3>
          <small>
            {money(alert.released, "BRL")}
            {t(" · end date in ", " · vigência até ")}
            {alert.end.slice(0, 4)}
          </small>
        </span>
        <span className={"muni-step " + tones[alert.signal]}>{label}</span>
        <ChevronDown size={16} />
      </summary>
      <div className="muni-body">
        <p>{meaning}</p>
        <dl className="muni-facts">
          <div>
            <dt>{t("Agreement", "Convênio")}</dt>
            <dd>
              <External href={agreementUrl(alert.number)}>
                {alert.number}
              </External>
            </dd>
          </div>
          <div>
            <dt>{t("Official status", "Situação oficial")}</dt>
            <dd lang="pt-BR">{alert.status}</dd>
          </div>
          <div>
            <dt>{t("Agency", "Órgão")}</dt>
            <dd lang="pt-BR">{alert.agency}</dd>
          </div>
          <div>
            <dt>{t("Amount released", "Valor liberado")}</dt>
            <dd>{money(alert.released, "BRL", 2)}</dd>
          </div>
          <div>
            <dt>{t("Agreement end date", "Fim da vigência")}</dt>
            <dd>{day(alert.end)}</dd>
          </div>
        </dl>
      </div>
    </details>
  );
}

function Changes({ data }) {
  const { t, day, url } = useWords();
  if (!data.changes.length) return null;
  return (
    <section>
      <h2>{t("Recent changes", "Mudanças recentes")}</h2>
      <ul className="muni-changes">
        {data.changes.map((change) => (
          <li key={change.number + change.date}>
            <small>{day(change.date)}</small>
            <span>
              <External href={agreementUrl(change.number)}>
                {t("Agreement ", "Convênio ") + change.number}
              </External>
              {data.names[change.town] && (
                <>
                  {" · "}
                  <a href={url(page) + "?town=" + change.town}>
                    {data.names[change.town]}
                  </a>
                </>
              )}
            </span>
            <span>
              {change.from === null ? (
                <>
                  {t("New alert: ", "Novo alerta: ")}
                  <span lang="pt-BR">{change.to}</span>
                </>
              ) : (
                <>
                  {t("From ", "De ")}
                  <span lang="pt-BR">{change.from}</span>
                  {change.to === null ? (
                    t(
                      " to no longer in the file",
                      " para fora do arquivo do governo",
                    )
                  ) : (
                    <>
                      {t(" to ", " para ")}
                      <span lang="pt-BR">{change.to}</span>
                    </>
                  )}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Method() {
  const { t, tr } = useWords();
  return (
    <details>
      <summary>{tr("Method & sources")}</summary>
      <p>
        {t(
          "Every day we look for a new version of the government’s open file. We read the agreements signed by town halls and leave out charities, companies, people and states. No artificial intelligence takes part in choosing the alerts.",
          "Todo dia procuramos uma versão nova do arquivo aberto do governo. Lemos os convênios assinados por prefeituras e deixamos de fora entidades, empresas, pessoas e estados. Nenhuma inteligência artificial participa da escolha dos alertas.",
        )}
      </p>
      <p>
        {t(
          `An agreement has an alert when money was released and its official status is INADIMPLENTE (in default), INADIMPLÊNCIA SUSPENSA (default suspended) or PRESTAÇÃO DE CONTAS REJEITADA (accounts rejected). It also has one when it ended over ${patience} years before the date of the file and the accounts are still pending or under review.`,
          `Um convênio recebe alerta quando houve dinheiro liberado e a situação oficial é INADIMPLENTE, INADIMPLÊNCIA SUSPENSA ou PRESTAÇÃO DE CONTAS REJEITADA. Também recebe quando terminou mais de ${patience} anos antes da data do arquivo e as contas ainda estão pendentes ou em análise.`,
        )}
      </p>
      <p>
        {t(
          "Many alerts are old, and the pending issue may be the paperwork of a former mayor or a delay by the government itself. A place with more alerts is not necessarily more corrupt. Amounts are not adjusted for inflation.",
          "Muitos alertas são antigos, e a pendência pode ser da papelada de um ex-prefeito ou de atraso do próprio governo. Um lugar com mais alertas não é necessariamente mais corrupto. Os valores não foram corrigidos pela inflação.",
        )}
      </p>
      <p>
        {t(
          "The towns’ own money, automatic transfers such as those for school meals and health, and court cases are not here. Of the money that came back, only payments from federal leniency agreements to town health funds are shown.",
          "Não estão aqui o dinheiro próprio dos municípios, os repasses automáticos, como os da merenda e da saúde, e os processos na Justiça. Do dinheiro que voltou, só aparecem os pagamentos de acordos de leniência federais a fundos municipais de saúde.",
        )}
      </p>
      <SourceList
        items={[
          [
            t(
              "Transparency Portal · Agreements open data",
              "Portal da Transparência · Dados abertos de convênios",
            ),
            openData,
          ],
          [
            t(
              "CGU · Leniency agreements",
              "CGU · Acordos de leniência celebrados",
            ),
            leniency,
          ],
          [
            t(
              "IBGE · State map and town names",
              "IBGE · Mapa dos estados e nomes dos municípios",
            ),
            "https://servicodados.ibge.gov.br/api/docs/",
          ],
        ]}
      />
    </details>
  );
}
