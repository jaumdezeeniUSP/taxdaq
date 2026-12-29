import React, { useEffect, useState } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { useLocale } from "./locale.js";
import { External, Note, SourceList, Switch } from "./common.jsx";
import { order, step } from "./municipal.js";

const reportUrl = (id) => "https://eaud.cgu.gov.br/relatorios/download/" + id;
export const agreementUrl = (number) =>
  "https://portaldatransparencia.gov.br/convenios/" + number;
export const openData =
  "https://portaldatransparencia.gov.br/download-de-dados/convenios";

const ministries = {
  22000: ["Agriculture", "Agricultura"],
  25000: ["Finance", "Fazenda"],
  26000: ["Education", "Educação"],
  28000: [
    "Development, Industry and Trade",
    "Desenvolvimento, Indústria e Comércio",
  ],
  30000: ["Justice", "Justiça"],
  33000: ["Social Security", "Previdência Social"],
  36000: ["Health", "Saúde"],
  41000: ["Communications", "Comunicações"],
  49000: ["Agrarian Development", "Desenvolvimento Agrário"],
  51000: ["Sport", "Esporte"],
  53000: ["National Integration", "Integração Nacional"],
  54000: ["Tourism", "Turismo"],
  55000: ["Social Development", "Desenvolvimento Social"],
  56000: ["Cities", "Cidades"],
};

export function useText() {
  const locale = useLocale();
  const { pt, lang, num } = locale;
  const t = (en, br) => (pt ? br : en);
  const format = (value, options) =>
    new Date(value).toLocaleString(lang, options);
  const long = { day: "numeric", month: "long", year: "numeric" };
  return {
    ...locale,
    t,
    day: (iso) => format(iso + "T00:00:00Z", { ...long, timeZone: "UTC" }),
    // Date and hour are joined by hand, so server and browser always agree.
    moment: (stamp) => {
      const timeZone = "America/Sao_Paulo";
      return (
        format(stamp, { ...long, timeZone }) +
        t(" at ", " às ") +
        new Date(stamp).toLocaleTimeString(lang, {
          timeZone,
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }) +
        t(" (Brasília time)", " (horário de Brasília)")
      );
    },
    ministry: (code) =>
      ministries[code]
        ? t(...ministries[code])
        : t("Ministry code ", "Ministério de código ") + code,
    findings: (n) =>
      num(n) +
      " " +
      (n === 1 ? t("finding", "constatação") : t("findings", "constatações")),
    steps: {
      completed: [
        t("Agreement completed", "Convênio concluído"),
        t(
          "The records show the agreement was closed after accounts were presented. They do not say what was done about the finding.",
          "Os registros mostram que o convênio foi encerrado depois da prestação de contas. Eles não dizem o que foi feito sobre a constatação.",
        ),
      ],
      suspended: [
        t("Default suspended", "Inadimplência suspensa"),
        t(
          "The accounts were marked in default. That mark was put on hold after a request to a court or agency.",
          "As contas foram marcadas como inadimplentes. Essa marca foi suspensa depois de um pedido à Justiça ou a um órgão público.",
        ),
      ],
      overdue: [
        t("In default", "Inadimplente"),
        t(
          "Accounts or documents are overdue or were rejected.",
          "Há contas ou documentos em atraso, ou que foram rejeitados.",
        ),
      ],
      closed: [
        t("Closed, no reason given", "Encerrado, sem motivo informado"),
        t(
          "The agreement was archived, cancelled or removed. The open file gives no reason.",
          "O convênio foi arquivado, cancelado ou excluído. O arquivo público não informa o motivo.",
        ),
      ],
      open: [
        t("In progress", "Em andamento"),
        t(
          "The records do not show a final step for the agreement yet.",
          "Os registros ainda não mostram uma etapa final para o convênio.",
        ),
      ],
      none: [
        t("No record to follow", "Sem registro para acompanhar"),
        t(
          "The report cites no agreement we could match, so the trail we can follow ends at the audit.",
          "O relatório não cita um convênio que conseguimos localizar. Por isso, a trilha que conseguimos seguir termina na auditoria.",
        ),
      ],
    },
  };
}

// Keeps an open page current. A failed request is tried again a minute later.
export function useLive(initial, address) {
  const [data, setData] = useState(initial);
  useEffect(() => {
    let last = Date.now(),
      busy = false;
    const abort = new AbortController();
    async function update() {
      if (document.hidden || busy || Date.now() - last < 900000) return;
      busy = true;
      try {
        const response = await fetch(address, {
          cache: "no-store",
          signal: abort.signal,
        });
        if (response.ok) {
          setData((await response.json()) ?? initial);
          last = Date.now();
        }
      } catch {
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [address]);
  return data;
}

const followed = ({ findings, steps }) => findings - steps.none;

export function MunicipalAudits({ audits: initial, town }) {
  const audits = useLive(
    initial,
    "/api/municipal-audits" + (town ? "?town=" + town : ""),
  );
  return (
    <div className="muni">
      {town ? (
        <Town audits={audits} town={audits.list.find((x) => x.slug === town)} />
      ) : (
        <Index audits={audits} />
      )}
      <Method audits={audits} town={town} />
    </div>
  );
}

function Index({ audits }) {
  const { t, num, url } = useText();
  const { list } = audits;
  const steps = Object.fromEntries(
    order.map((key) => [key, list.reduce((sum, x) => sum + x.steps[key], 0)]),
  );
  const total = list.reduce((sum, x) => sum + x.findings, 0);
  return (
    <>
      <h1>
        {t(
          "What happened after the audit?",
          "O que aconteceu depois da auditoria?",
        )}
      </h1>
      <p>
        {t(
          `Federal auditors inspected ${num(list.length)} Brazilian towns drawn at random. For each finding, we show the last step the public records reveal.`,
          `Auditores federais fiscalizaram ${num(list.length)} municípios brasileiros escolhidos por sorteio. Para cada constatação, mostramos a última etapa que aparece nos registros públicos.`,
        )}
      </p>
      <Freshness audits={audits} />
      <Figures
        items={[
          [num(total), t("audit findings", "constatações nas auditorias")],
          [
            num(total - steps.none),
            t(
              "belong to agreements we can follow",
              "são de convênios que podemos acompanhar",
            ),
          ],
          [
            num(steps.none),
            t(
              "have no record we can follow",
              "não têm registro que possamos acompanhar",
            ),
          ],
        ]}
      />
      <Caution />
      <section>
        <h2>
          {t(
            "Findings by last public step",
            "Constatações por última etapa pública",
          )}
        </h2>
        <Breakdown steps={steps} total={total} keys={order} />
      </section>
      <Towns list={list} />
      <p>
        <a href={url("/municipal-alerts")}>
          {t(
            "See the federal agreements worth checking in all of Brazil",
            "Veja os convênios federais que merecem ser conferidos no Brasil inteiro",
          )}
        </a>
      </p>
      <Changes audits={audits} />
    </>
  );
}

function Town({ audits, town }) {
  const { t, url, num, money } = useText();
  const items = audits.items ?? [];
  const [filter, setFilter] = useState("all");
  // Long pages start folded. A new round resets every block to `open`.
  const [fold, setFold] = useState({ open: items.length <= 12, round: 0 });
  const shown = items
    .map((item, index) => ({ ...item, index, step: step(item.record?.status) }))
    .filter(
      (item) =>
        filter === "all" || (item.step === "none") === (filter === "without"),
    );
  return (
    <>
      <a className="muni-back" href={url("/municipal-audits")}>
        <ArrowLeft size={15} /> {t("All towns", "Todos os municípios")}
      </a>
      <h1>
        {town.name}, {town.state}
      </h1>
      <p>
        {t(
          `Drawn in lottery ${town.lottery} of the federal audit program. See what the auditors reported and the last step the public records reveal.`,
          `Município escolhido no ${town.lottery}º sorteio do programa federal de fiscalização. Veja o que os auditores relataram e a última etapa que aparece nos registros públicos.`,
        )}{" "}
        <External href={reportUrl(town.report)}>
          {t("Read the full report (PDF)", "Leia o relatório completo (PDF)")}
        </External>
      </p>
      <Freshness audits={audits} />
      <Figures
        items={[
          [
            money(town.audited, "BRL"),
            t("in federal funds audited", "em recursos federais fiscalizados"),
          ],
          [num(town.findings), t("audit findings", "constatações")],
          [
            num(followed(town)),
            t(
              "belong to agreements we can follow",
              "são de convênios que podemos acompanhar",
            ),
          ],
          [
            num(town.steps.none),
            t(
              "have no record we can follow",
              "não têm registro que possamos acompanhar",
            ),
          ],
        ]}
      />
      <Caution />
      <section>
        <h2>{t("Last public step", "Última etapa pública")}</h2>
        <Breakdown
          steps={town.steps}
          total={town.findings}
          keys={order.filter((key) => town.steps[key])}
        />
      </section>
      <section>
        <h2>
          {t("What the auditors reported", "O que os auditores relataram")}
        </h2>
        <p>
          {t(
            "Each block is one audited item. Finding titles are quoted in the original Portuguese.",
            "Cada bloco é um item fiscalizado. Os títulos das constatações reproduzem o texto do relatório.",
          )}
        </p>
        <div className="muni-tools">
          <Switch
            label={t("Filter findings", "Filtrar constatações")}
            value={filter}
            set={setFilter}
            options={{
              all: t("All", "Todas") + " (" + num(town.findings) + ")",
              with:
                t("With a record", "Com registro") +
                " (" +
                num(followed(town)) +
                ")",
              without:
                t("Without a record", "Sem registro") +
                " (" +
                num(town.steps.none) +
                ")",
            }}
          />
          {shown.length > 0 && (
            <button
              className="muni-fold"
              onClick={() =>
                setFold(({ open, round }) => ({
                  open: !open,
                  round: round + 1,
                }))
              }
            >
              {fold.open
                ? t("Close all", "Fechar todos")
                : t("Open all", "Abrir todos")}
            </button>
          )}
        </div>
        {shown.map((item) => (
          <Item
            key={item.index + "-" + fold.round}
            item={item}
            town={town}
            open={fold.open}
          />
        ))}
        {!shown.length && (
          <p>
            {t(
              "No findings in this group.",
              "Nenhuma constatação neste grupo.",
            )}
          </p>
        )}
      </section>
      <Changes audits={audits} />
    </>
  );
}

function Item({ item, town, open }) {
  const { t, money, day, ministry, findings, steps } = useText();
  const { agreement, record } = item;
  const [label, meaning] = steps[item.step];
  return (
    <details className="muni-item" open={open}>
      <summary>
        <span className="muni-name">
          <h3>{ministry(item.ministry)}</h3>
          <small>
            {findings(item.findings.length)}
            {agreement && t(" · agreement ", " · convênio ") + agreement}
          </small>
        </span>
        <span className={"muni-step " + item.step}>{label}</span>
        <ChevronDown size={16} />
      </summary>
      <div className="muni-body">
        <p>{meaning}</p>
        {record?.state && (
          <p>
            {t(
              `The state government signed this agreement, not the town. The government file records it in ${record.town}.`,
              `Quem assinou este convênio foi o governo do estado, não o município. O arquivo do governo o registra em ${record.town}.`,
            )}
          </p>
        )}
        {(item.amount != null || record) && (
          <dl className="muni-facts">
            {item.amount != null && (
              <div>
                <dt>{t("Amount audited", "Valor fiscalizado")}</dt>
                <dd>{money(item.amount, "BRL")}</dd>
              </div>
            )}
            {record && (
              <>
                <div>
                  <dt>{t("Agreement", "Convênio")}</dt>
                  <dd>
                    <External href={agreementUrl(agreement)}>
                      {agreement}
                    </External>
                  </dd>
                </div>
                {record.status && (
                  <div>
                    <dt>{t("Official status", "Situação oficial")}</dt>
                    <dd lang="pt-BR">{record.status}</dd>
                  </div>
                )}
                {record.released != null && (
                  <div>
                    <dt>{t("Amount released", "Valor liberado")}</dt>
                    <dd>{money(record.released, "BRL")}</dd>
                  </div>
                )}
                {record.end && (
                  <div>
                    <dt>{t("Agreement end date", "Fim da vigência")}</dt>
                    <dd>{day(record.end)}</dd>
                  </div>
                )}
              </>
            )}
          </dl>
        )}
        <ul className="muni-findings">
          {item.findings.map(([number, title], i) => (
            <li key={i}>
              <b>{number}</b>
              {title === null ? (
                <span>
                  {t(
                    "The text is withheld or missing in the summary. ",
                    "O texto foi omitido ou não consta no resumo. ",
                  )}
                  <External href={reportUrl(town.report)}>
                    {t("Check the report", "Consulte o relatório")}
                  </External>
                </span>
              ) : (
                <span lang="pt-BR">{title}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

export function Freshness({ audits }) {
  const { t, day, moment } = useText();
  return (
    <p className="muni-fresh">
      {t("Government file of ", "Arquivo do governo de ")}
      {day(audits.date)}
      {". "}
      {audits.checked
        ? t("Last checked on ", "Última verificação em ") +
          moment(audits.checked) +
          "."
        : t(
            "This is the copy saved with the site.",
            "Esta é a cópia salva com o site.",
          )}
    </p>
  );
}

export function Figures({ items }) {
  return (
    <dl className="muni-figures">
      {items.map(([value, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Caution() {
  const { t } = useText();
  return (
    <Note>
      {t(
        "A finding is what the auditors reported. It is not a conviction. The status describes the whole agreement, not the finding.",
        "Uma constatação é o que os auditores relataram. Não é uma condenação. A situação se refere ao convênio inteiro, não à constatação.",
      )}
    </Note>
  );
}

function Breakdown({ steps, total, keys }) {
  const { num, steps: text } = useText();
  return (
    <ul className="muni-bars">
      {keys.map((key) => (
        <li key={key}>
          <span>{text[key][0]}</span>
          <b>{num(steps[key])}</b>
          <i aria-hidden="true">
            <i
              className={key}
              style={{ width: (100 * steps[key]) / total + "%" }}
            />
          </i>
          <small>{text[key][1]}</small>
        </li>
      ))}
    </ul>
  );
}

function Towns({ list }) {
  const { t, num, money, url } = useText();
  const heads = [
    t("Amount audited", "Valor fiscalizado"),
    t("Findings", "Constatações"),
    t("Can be followed", "Dá para acompanhar"),
    t("In default or suspended", "Inadimplência ativa ou suspensa"),
  ];
  const rows = [...list].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return (
    <section>
      <h2>{t("The towns", "Os municípios")}</h2>
      {/* Explicit roles keep the table readable when phones restyle it. */}
      <table className="muni-towns" role="table">
        <thead role="rowgroup">
          <tr role="row">
            {[t("Town", "Município"), ...heads].map((head) => (
              <th key={head} role="columnheader" scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((town) => (
            <tr key={town.slug} role="row">
              <th role="rowheader" scope="row">
                <a href={url("/municipal-audits/" + town.slug)}>
                  {town.name}, {town.state}
                </a>
              </th>
              {[
                money(town.audited, "BRL"),
                num(town.findings),
                num(followed(town)),
                num(town.steps.suspended + town.steps.overdue),
              ].map((value, i) => (
                <td key={i} role="cell" data-label={heads[i]}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Changes({ audits }) {
  const { t, day, url, steps } = useText();
  const names = Object.fromEntries(audits.list.map((x) => [x.slug, x]));
  return (
    <section>
      <h2>{t("Recent status changes", "Mudanças recentes de situação")}</h2>
      {audits.changes.length ? (
        <ul className="muni-changes">
          {audits.changes.map((change) => (
            <li key={change.agreement + change.date + change.to}>
              <small>{day(change.date)}</small>
              <span>
                <External href={agreementUrl(change.agreement)}>
                  {t("Agreement ", "Convênio ") + change.agreement}
                </External>
                {change.towns.map((slug) => (
                  <React.Fragment key={slug}>
                    {" · "}
                    <a href={url("/municipal-audits/" + slug)}>
                      {names[slug].name}, {names[slug].state}
                    </a>
                  </React.Fragment>
                ))}
              </span>
              <span>
                {t("From ", "De ")}
                <span lang="pt-BR">{change.from}</span>
                {t(" to ", " para ")}
                <span lang="pt-BR">{change.to}</span>
                {" · "}
                {steps[step(change.to)][0]}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {t(
            `No status has changed since ${day(audits.since)}.`,
            `Nenhuma situação mudou desde ${day(audits.since)}.`,
          )}
        </p>
      )}
    </section>
  );
}

function Method({ audits, town }) {
  const { t, tr, num } = useText();
  const reports = audits.list.filter((x) => !town || x.slug === town);
  return (
    <details>
      <summary>{tr("Method & sources")}</summary>
      <p>
        {t(
          "The findings come from the reports of the Office of the Comptroller General (CGU). When a report cites a federal agreement, we look for it in the government’s open file by number and town. Some agreements were signed by the state government, and their pages say so.",
          "As constatações vêm dos relatórios da Controladoria-Geral da União (CGU). Quando o relatório cita um convênio federal, nós o procuramos no arquivo aberto do governo pelo número e pelo município. Alguns convênios foram assinados pelo governo do estado, e isso aparece em cada um.",
        )}
      </p>
      <p>
        {t(
          "Statuses cover agreements only. Court cases, decisions by the Federal Court of Accounts (TCU) and repayments are not connected yet. Having no record here does not mean nothing was done.",
          "As situações valem só para convênios. Processos na Justiça, decisões do Tribunal de Contas da União (TCU) e devoluções de dinheiro ainda não estão conectados. A falta de registro aqui não significa que nada foi feito.",
        )}
      </p>
      <p>
        {t(
          `Amounts are the reais audited, not adjusted for inflation. They are not losses. The ${num(audits.list.length)} towns were drawn at random, but they are too few to represent Brazil.`,
          `Os valores são os reais fiscalizados, sem correção pela inflação. Não são prejuízos. Os ${num(audits.list.length)} municípios foram sorteados, mas são poucos para representar o Brasil.`,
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
          ...reports.map((x) => [
            t("CGU · Audit report, ", "CGU · Relatório de fiscalização, ") +
              x.name +
              ", " +
              x.state,
            reportUrl(x.report),
          ]),
        ]}
      />
    </details>
  );
}
