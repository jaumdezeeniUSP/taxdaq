import React, { useEffect, useId, useMemo, useState } from "react";
import { Check, Copy, Download, Search } from "lucide-react";
import { parseEnglishAmount, parseReal, useLocale } from "./locale.js";
import { External, Note, Select, SourceList } from "./common.jsx";
import {
  bySize,
  ceilingHolds,
  combined,
  copied,
  digits,
  enoughBuyers,
  lookup,
  place,
  priceTyped,
  range,
  read,
  recordLink,
  regions,
  rowsLink,
  unitCount,
  unitName,
  unsold,
  warnings,
} from "./medicine-prices.js";
import study from "../data/medicine-reference.json" with { type: "json" };

const file = "/medicine-prices.json";
const example = "268856-comprimido"; // losartan 50 mg, one of the most bought
const repository = "https://github.com/Tokens4Humanity/taxdaq/blob/main/";

// A round quantity to start from.
const typical = (medicine) => Number(medicine.usual.toPrecision(1));

function useText() {
  const locale = useLocale();
  const { pt, num, money } = locale;
  return {
    ...locale,
    t: (en, br) => (pt ? br : en),
    percent: (share, d = 0) => num(100 * share, d) + "%",
    price: (value) => money(value, "BRL", digits(value)),
    parse: (text) => (pt ? parseReal : parseEnglishAmount)(text.trim()),
  };
}

export function MedicinePrices() {
  const { t } = useText();
  return (
    <div className="med">
      <h1>
        {t(
          "What should this medicine cost?",
          "Quanto deve custar este remédio?",
        )}
      </h1>
      <Answer />
      <Tool />
      <Uses />
      <Trust />
      <Method />
    </div>
  );
}

function Tool() {
  const { t, pt, num, lang } = useText();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [id, setId] = useState(example);
  const [amount, setAmount] = useState("");
  const [region, setRegion] = useState("any");
  const [paid, setPaid] = useState("");
  const [text, setText] = useState("");

  function load() {
    setFailed(false);
    fetch(file)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((raw) => {
        const list = read(raw);
        const query = new URLSearchParams(location.search);
        const asked = list.find((m) => m.id === query.get("medicine"));
        const first = asked ?? list.find((m) => m.id === example) ?? list[0];
        const gone = query.get("medicine") && !asked;
        const quantity = Number(query.get("quantity"));
        setData({ ...raw, list });
        // An old link must not show the price of another medicine.
        setId(gone ? null : first.id);
        setAmount(num(quantity > 0 ? quantity : typical(first)));
        if (Object.hasOwn(regions, query.get("region")))
          setRegion(query.get("region"));
      })
      .catch(() => setFailed(true));
  }
  useEffect(load, []);
  // Thousands separators differ between the languages.
  const { parse } = useText();
  const [written, setWritten] = useState(lang);
  if (written !== lang) {
    const old = pt ? parseEnglishAmount : parseReal;
    setWritten(lang);
    setAmount(old(amount) > 0 ? num(old(amount)) : "");
    setPaid("");
  }

  const medicine = data?.list.find((m) => m.id === id);
  const { found, noSalt } = useMemo(
    () => lookup(data?.list ?? [], text),
    [data, text],
  );
  // Text in the search box means the next medicine is not chosen yet. The old
  // price and its copy button must not stay on the page.
  const pending = data && text.trim();
  const quantity = parse(amount);
  useEffect(() => {
    if (!medicine || !(quantity > 0)) return;
    const query = new URLSearchParams(location.search);
    query.set("medicine", id);
    query.set("quantity", quantity);
    if (region === "any") query.delete("region");
    else query.set("region", region);
    history.replaceState(null, "", "?" + query + location.hash);
  }, [medicine, quantity, region]);

  return (
    <section className="med-tool" aria-label={t("Price finder", "Consulta")}>
      <div className="panel med-ask">
        <Finder
          {...{ medicine, text, setText, found, noSalt }}
          choose={(m) => {
            setText("");
            setId(m.id);
            setAmount(num(typical(m)));
            setPaid("");
          }}
        />
        <label>
          {medicine && !pending
            ? t(
                `Quantity (unit: ${unitName(medicine.unit, false)})`,
                `Quantidade (unidade: ${unitName(medicine.unit, true)})`,
              )
            : t("Quantity", "Quantidade")}
          <input
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <Select
          label={t("Region of the buyer", "Região de quem compra")}
          value={region}
          set={setRegion}
          options={{
            any: t("All of Brazil", "Brasil todo"),
            ...Object.fromEntries(
              Object.entries(regions).map(([k, v]) => [k, v[pt ? 1 : 0]]),
            ),
          }}
        />
        <label className="med-paid">
          {t(
            "Price you want to check, per unit (optional)",
            "Preço que você quer conferir, por unidade (opcional)",
          )}
          <input
            inputMode="decimal"
            autoComplete="off"
            placeholder="R$"
            value={paid}
            onChange={(e) => setPaid(e.target.value)}
          />
        </label>
      </div>
      <div className="panel med-result" aria-live="polite">
        {failed ? (
          <p>
            {t("The prices did not load. ", "Os preços não carregaram. ")}
            <button className="cta" onClick={load}>
              {t("Try again", "Tentar de novo")}
            </button>
          </p>
        ) : pending && found.length ? (
          <p className="med-pending">
            {t(
              "Choose a medicine from the list to see its price.",
              "Escolha um remédio da lista para ver o preço.",
            )}
          </p>
        ) : pending ? (
          <p className="med-none">
            {t(
              `We have no range for “${text.trim()}”. Search by the active substance, not the brand. Try the name alone, without the strength. If fewer than 5 public buyers bought it in 12 months, we give no range.`,
              `Não temos faixa para “${text.trim()}”. Busque pelo princípio ativo, não pela marca. Tente só o nome, sem a dose. Se menos de 5 compradores públicos compraram em 12 meses, não mostramos faixa.`,
            )}
          </p>
        ) : data && !medicine ? (
          <p>
            {t(
              "The medicine in this link has no range now. Search for it above.",
              "O remédio deste link não tem faixa agora. Busque de novo acima.",
            )}
          </p>
        ) : !medicine ? (
          <p>{t("Loading prices…", "Carregando os preços…")}</p>
        ) : !(quantity > 0) ? (
          <p>{t("Type a quantity.", "Digite uma quantidade.")}</p>
        ) : (
          <Result
            key={[medicine.id, quantity, region].join()}
            {...{ data, medicine, quantity, region }}
            paid={priceTyped(paid, pt)}
          />
        )}
      </div>
    </section>
  );
}

function Finder({ medicine, text, setText, found, noSalt, choose }) {
  const { t, pt, num } = useText();
  const id = useId();
  return (
    <div className="med-finder">
      <label htmlFor={id}>{t("Medicine", "Remédio")}</label>
      <div className="search">
        <Search size={18} />
        <input
          id={id}
          type="search"
          autoComplete="off"
          placeholder={t("Amoxicillin 500", "Amoxicilina 500")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // A combination, or another salt, needs a click.
            if (
              e.key === "Enter" &&
              found.length &&
              !noSalt &&
              !combined(found[0])
            ) {
              choose(found[0]);
            }
          }}
        />
      </div>
      {noSalt && (
        <p className="med-salt">
          {t(
            "We found no range with this salt. These have the same name without it. Check the salt before you choose.",
            "Não achamos faixa com este sal. Estes têm o mesmo nome, sem ele. Confira o sal antes de escolher.",
          )}
        </p>
      )}
      {text.trim() ? (
        <ul className="med-found">
          {found.map((m) => (
            <li key={m.id}>
              <button onClick={() => choose(m)}>
                <span lang="pt-BR">{m.name}</span>
                <small>
                  {unitName(m.unit, pt)} · {num(m.buyers)}{" "}
                  {t("buyers", "compradores")}
                </small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        medicine && (
          <p className="med-chosen">
            <b lang="pt-BR">{medicine.name}</b>
            <small>
              {unitName(medicine.unit, pt)} · CATMAT {medicine.code}
            </small>
          </p>
        )
      )}
    </div>
  );
}

function Result({ data, medicine, quantity, region, paid }) {
  const say = useText();
  const { t, pt, num, price, date, money } = say;
  const [done, setDone] = useState(false);
  const [refused, setRefused] = useState(false);
  const fair = range(medicine, quantity, data.regions[region] ?? 0);
  const unit = unitName(medicine.unit, pt);
  const { ceiling } = medicine;
  const where = place(paid, fair, ceilingHolds(medicine, fair) && ceiling);
  async function copy() {
    const text = copied(medicine, quantity, region, data, study, say);
    try {
      await navigator.clipboard.writeText(text + " " + location.href);
    } catch {
      setRefused(true);
      return;
    }
    setRefused(false);
    setDone(true);
    setTimeout(() => setDone(false), 2500);
  }
  const verdict = {
    unit: t(
      "This is more than ten times away from the middle price. First check the unit: it may be the price of a box.",
      "Está mais de dez vezes longe do preço mediano. Primeiro confira a unidade: pode ser o preço da caixa.",
    ),
    ceiling: t(
      "This is above the highest legal ceiling we found. This can be a missed product; it is not proof. Check the exact product in the CMED list.",
      "Está acima do maior teto legal que encontramos. Pode ser um produto que não achamos; não é prova. Confira o produto exato na lista da CMED.",
    ),
    "ceiling inside": t(
      "This is inside the range, but above the highest legal ceiling we found. This can be a missed product; it is not proof. Check the exact product in the CMED list.",
      "Está dentro da faixa, mas acima do maior teto legal que encontramos. Pode ser um produto que não achamos; não é prova. Confira o produto exato na lista da CMED.",
    ),
    above: t(
      "This is above the range. There can be good reasons: a small or direct purchase, urgency, a far town, a shortage. Or the unit is wrong. The purchase file should tell.",
      "Está acima da faixa. Pode haver boas razões: compra pequena ou sem licitação, urgência, cidade distante, falta do produto. Ou a unidade está errada. O processo da compra deve explicar.",
    ),
    inside: t("This is inside the range.", "Está dentro da faixa."),
    below: t(
      "This is below the range. Good, if somebody delivers at this price.",
      "Está abaixo da faixa. Ótimo, se alguém entrega por esse preço.",
    ),
  }[where];
  return (
    <>
      <h2>
        {t("Half of the prices are between", "Metade dos preços fica entre")}
      </h2>
      <p className="med-range">
        {price(fair.low)} <span>{t("and", "e")}</span> {price(fair.high)}
      </p>
      <Bar {...{ fair, paid, where }} />
      <p>
        {t(
          `The middle price for ${unitCount(fair.used, pt, num)} is `,
          `O preço mediano para ${unitCount(fair.used, pt, num)} é `,
        )}
        <b>{price(fair.middle)}</b>
        {t(` per ${unit}`, ` por ${unit}`)}
        {!fair.clamped &&
          t(
            `, or ${money(fair.middle * quantity, "BRL")} in total`,
            `, ou ${money(fair.middle * quantity, "BRL")} no total`,
          )}
        .
      </p>
      {verdict && <p className="med-verdict">{verdict}</p>}
      {warnings(medicine, quantity, fair, study, say).map((text) => (
        <p className="med-warn" key={text}>
          {text}
        </p>
      ))}
      <dl className="med-facts">
        <div>
          <dt>{t("Items bought", "Itens comprados")}</dt>
          <dd>
            {num(medicine.purchases)}{" "}
            <small>
              {t(
                `by ${num(medicine.buyers)} buyers`,
                `de ${num(medicine.buyers)} compradores`,
              )}
            </small>
          </dd>
        </div>
        <div>
          <dt>{t("Latest", "Mais recente")}</dt>
          <dd>{date(medicine.latest)}</dd>
        </div>
        <div>
          <dt>{t("Legal ceiling", "Teto legal")}</dt>
          <dd>
            {ceiling ? (
              <>
                {price(ceiling.low)} {t("to", "a")} {price(ceiling.high)}{" "}
                <small>
                  {ceiling.products === 1
                    ? t(
                        "one product, by state tax",
                        "um produto, conforme o ICMS",
                      )
                    : t(
                        `${ceiling.products} products, each with its own`,
                        `${ceiling.products} produtos, cada um com o seu`,
                      )}
                </small>
              </>
            ) : (
              <small>{t("No match found", "Não encontrado")}</small>
            )}
          </dd>
        </div>
      </dl>
      <div className="med-actions">
        <button className="cta" onClick={copy}>
          {done ? <Check size={16} /> : <Copy size={16} />}
          {done
            ? t("Copied", "Copiado")
            : t("Copy for the purchase file", "Copiar para o processo")}
        </button>
        <a className="cta" href={rowsLink(medicine.code)}>
          <Download size={16} />
          {t("Compras.gov.br rows (CSV)", "Itens do Compras.gov.br (CSV)")}
        </a>
      </div>
      {refused && (
        <p className="med-warn">
          {t(
            "The browser did not let us copy. Select the text on the page instead.",
            "O navegador não deixou copiar. Selecione o texto da página.",
          )}
        </p>
      )}
      <p>
        <small>
          {t(
            "The CSV comes from the government. It has the newest 500 items with this catalog code, in every package, and none from the health price bank. It names buyers and suppliers. So do the records below.",
            "O CSV vem do governo. Traz os 500 itens mais novos com este código, em todas as embalagens, e nenhum do Banco de Preços em Saúde. Ele cita compradores e fornecedores. Os registros abaixo também.",
          )}
        </small>
      </p>
      {medicine.records.length > 0 && (
        <p className="med-records">
          {t(
            "Public purchases that paid close to the middle price: ",
            "Compras públicas que pagaram perto do preço mediano: ",
          )}
          {medicine.records.map((r, i) => (
            <React.Fragment key={r}>
              {i > 0 && ", "}
              <External href={recordLink(r)}>
                {t("record ", "registro ")}
                {i + 1}
              </External>
            </React.Fragment>
          ))}
          .{" "}
          <small>
            {t(
              "The government site may ask you to show you are a person.",
              "O site do governo pode pedir para você provar que é uma pessoa.",
            )}
          </small>
        </p>
      )}
    </>
  );
}

function Bar({ fair, paid, where }) {
  const { t } = useText();
  const shown = where && where !== "unit" ? paid : null;
  const least = Math.min(fair.low, shown ?? fair.low) * 0.8;
  const most = Math.max(fair.high, shown ?? fair.high) * 1.12;
  const at = (v) => (100 * (v - least)) / (most - least) + "%";
  return (
    <div className="med-bar" aria-hidden="true">
      <i
        style={{
          left: at(fair.low),
          width: `calc(${at(fair.high)} - ${at(fair.low)})`,
        }}
      />
      <b style={{ left: at(fair.middle) }}>
        <small>{t("middle", "mediana")}</small>
      </b>
      {shown && (
        <em style={{ left: at(shown) }}>
          <small>{t("yours", "o seu")}</small>
        </em>
      )}
    </div>
  );
}

const test = study["test on July to December 2026"];
const { reference, "plain median": plain, "BPS alone": bps } = test;
const { published, spread } = study;
const parts =
  study["reference and plain median, by part (added after a review)"];
const facts = spread.explained["all together"].explained;
const usualGap = spread["upper over lower quarter"] - 1;
const market =
  study["no seller"]["other items, matched by text (added after a review)"];

function Answer() {
  const { t, num, percent } = useText();
  return (
    <>
      <p className="med-answer">
        {t(
          `Public records can give a price range for ${num(published.medicines)} pairs of medicine and package. We read what ${num(published.buyers)} public buyers in Brazil paid in the last 12 months. For a typical medicine, the upper quarter of prices starts ${percent(usualGap)} above the lower quarter. Quantity, region, date and the kind of buyer and purchase explain only about ${percent(facts)} of the differences.`,
          `Os registros públicos permitem uma faixa de preços para ${num(published.medicines)} pares de remédio e embalagem. Lemos quanto ${num(published.buyers)} compradores públicos do Brasil pagaram nos últimos 12 meses. No caso típico, o quarto mais caro dos preços começa ${percent(usualGap)} acima do quarto mais barato. Quantidade, região, data e o tipo de comprador e de compra explicam só cerca de ${percent(facts)} das diferenças.`,
        )}
      </p>
      <p>
        {t(
          "It is for a buyer with one afternoon, a citizen with a contract in hand and an auditor with a long list. Type a medicine and a quantity.",
          "Serve para quem compra e só tem uma tarde, para quem lê um contrato e para quem audita uma lista longa. Digite o remédio e a quantidade.",
        )}
      </p>
    </>
  );
}

function Uses() {
  const { t } = useText();
  const cards = [
    [
      t("You buy for a small town", "Você compra para uma cidade pequena"),
      t(
        "Copy the range into the purchase file, next to your other prices. Its warnings go along. Read the next section before you set the estimate.",
        "Copie a faixa para o processo, ao lado dos seus outros preços. Os avisos vão junto. Leia a próxima seção antes de fixar o valor estimado.",
      ),
    ],
    [
      t("You read a contract", "Você lê um contrato"),
      t(
        "Type the price in the contract. If it is above the range, ask the city for the price research in the purchase file. A high price is a question. It is not proof.",
        "Digite o preço do contrato. Se estiver acima da faixa, peça à prefeitura a pesquisa de preços do processo. Preço alto é uma pergunta. Não é prova.",
      ),
    ],
    [
      t("You audit purchases", "Você audita compras"),
      t(
        "Start with the prices furthest above the range and the largest quantities. Check the unit first: a box typed as one tablet looks like a high price. Direct purchases and those under 100 units often cost more.",
        "Comece pelos preços mais acima da faixa e pelas maiores quantidades. Confira antes a unidade: uma caixa digitada como comprimido parece preço alto. Compra sem licitação ou com menos de 100 unidades costuma custar mais.",
      ),
    ],
  ];
  return (
    <section>
      <h2>{t("What to do with the range", "O que fazer com a faixa")}</h2>
      <div className="med-cards">
        {cards.map(([title, text]) => (
          <div className="panel" key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </div>
      <Low />
    </section>
  );
}

// The chart: how often nobody sold, by the buyer's own estimate.
function Low() {
  const { t, pt, num, percent } = useText();
  const rows = market["by estimate"].filter((r) => r.items >= 100);
  const top = Math.max(...rows.map((r) => r.unsold));
  const times = (v) => num(v, v % 1 ? (v % 0.5 ? 2 : 1) : 0);
  return (
    <>
      <h2>
        {t(
          "Estimates below the middle price found no seller more often",
          "Valor estimado abaixo da mediana ficou mais vezes sem vencedor",
        )}
      </h2>
      <p>
        {t(
          `We followed ${num(market.items)} medicine items in ${num(market.purchases)} purchases by ${num(market.buyers)} buyers, from July to December 2026. When the buyer's estimate was just below our middle price, ${percent(unsold(study, 0.75))} found no seller. At 1.25 to 1.5 times the middle price, ${percent(unsold(study, 1.25))} found none, and the price paid was still close to the middle.`,
          `Acompanhamos ${num(market.items)} itens de remédio em ${num(market.purchases)} compras de ${num(market.buyers)} compradores, de julho a dezembro de 2026. Com o valor estimado pouco abaixo da nossa mediana, ${percent(unsold(study, 0.75))} ficaram desertos ou fracassados. Entre 1,25 e 1,5 vez a mediana, foram ${percent(unsold(study, 1.25))}, e o preço pago ainda ficou perto da mediana.`,
        )}
      </p>
      <table className="med-chart">
        <thead>
          <tr>
            <th scope="col">
              {t(
                "Estimate ÷ our middle price",
                "Valor estimado ÷ nossa mediana",
              )}
            </th>
            <th scope="col">
              {t("Items with no seller", "Itens desertos ou fracassados")}
            </th>
            <th scope="col">{t("Paid ÷ middle price", "Pago ÷ mediana")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const [from, to] = r["estimate over reference"];
            return (
              <tr key={from}>
                <th scope="row">
                  {times(from)} {t("to", "a")} {times(to)}
                </th>
                <td>
                  <span className="med-share">
                    <i style={{ width: (80 * r.unsold) / top + "%" }} />
                    <b>{percent(r.unsold)}</b>
                  </span>
                </td>
                <td>{num(r["paid over reference, median"], 2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        {t(
          "This shows what happened together, not what caused it. A low estimate also caps the price paid. We only see purchases where something was sold, so the true shares are higher.",
          "Isso mostra o que aconteceu junto, não a causa. O valor estimado baixo também limita o preço pago. Só vemos compras em que algo foi vendido, então as parcelas reais são maiores.",
        )}
      </p>
      <p>
        <b>{t("Check the rule first. ", "Confira antes a regra. ")}</b>
        {t(
          "If the estimate comes only from official price systems, it cannot be above their median (IN 65/2021, art. 6, § 6). With other sources, § 2 lets the buyer add or subtract a percentage, to attract sellers and avoid overpricing. The rule binds federal buyers. It also binds states and cities when they spend voluntary federal transfers (art. 1, § 2).",
          "Se o valor estimado vier só dos sistemas oficiais de preços, não pode passar da mediana deles (IN 65/2021, art. 6º, § 6º). Com outras fontes, o § 2º permite acrescentar ou subtrair um percentual, para atrair o mercado e evitar sobrepreço. A regra vale para órgãos federais. Vale também para estados e municípios quando usam transferências voluntárias da União (art. 1º, § 2º).",
        )}
      </p>
    </>
  );
}

function Trust() {
  const { t, num, percent } = useText();
  const hand = study["read one by one"];
  const read = hand.right + hand.wrong + hand["cannot tell"];
  const pair = test["reference, same purchases as BPS"];
  const rows = [
    [t("This range", "Esta faixa"), reference["typical error"]],
    [
      t(
        "The simple median of the same records",
        "A mediana simples dos mesmos registros",
      ),
      plain["typical error"],
    ],
    [
      t(
        `The Ministry of Health price bank alone (this range: ${percent(pair["typical error"])} on the same items)`,
        `Só o Banco de Preços em Saúde (esta faixa: ${percent(pair["typical error"])} nos mesmos itens)`,
      ),
      bps["typical error"],
    ],
  ];
  const real = bySize(study);
  const kinds = [
    [
      t("What the range promises", "O que a faixa promete"),
      { above: 0.25, inside: 0.5 },
    ],
    [t("All items", "Todos os itens"), real.all],
    [t("Under 10 units", "Menos de 10 unidades"), real["under 10 units"]],
    [t("10 to 99 units", "10 a 99 unidades"), real["10 to 99 units"]],
    [t("100 to 499 units", "100 a 499 unidades"), real["100 to 499 units"]],
    [t("Direct purchase, no auction", "Dispensa de licitação"), real.direct],
    [
      t("Each buyer counted once", "Cada comprador contado uma vez"),
      {
        above: reference["above, buyers equal"],
        inside: reference["inside, buyers equal"],
      },
    ],
  ];
  return (
    <section>
      <h2>{t("How far can you trust it?", "Até onde dá para confiar?")}</h2>
      <p>
        {t(
          `We hid July to December 2026 and built the range only from the 12 months before each month. Then we compared it with ${num(reference.purchases)} items really bought. The table shows how far each guess was from the price paid, in the typical case.`,
          `Escondemos julho a dezembro de 2026 e montamos a faixa só com os 12 meses anteriores a cada mês. Depois comparamos com ${num(reference.purchases)} itens comprados de verdade. A tabela mostra a distância de cada palpite até o preço pago, no caso típico.`,
        )}
      </p>
      <div className="med-table">
        <table>
          <tbody>
            {rows.map(([name, error]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{percent(error)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {t(
          "The range does not serve every buyer equally. This is where real prices fell in that test.",
          "A faixa não serve igualmente a todos. Veja onde os preços reais caíram nesse teste.",
        )}
      </p>
      <table className="med-chart med-kinds">
        <thead>
          <tr>
            <th scope="col">{t("Purchase", "Compra")}</th>
            <th scope="col">{t("Inside the range", "Dentro da faixa")}</th>
            <th scope="col">{t("Above it", "Acima dela")}</th>
          </tr>
        </thead>
        <tbody>
          {kinds.map(([name, r]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{percent(r.inside)}</td>
              <td>{percent(r.above)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="med-list">
        <li>
          {t(
            "Direct purchases and those under 100 units often cost more than the range says. The records give the kind of purchase and, in the health price bank, court orders. We do not adjust for them. The records do not say how far the delivery was or how the buyer pays.",
            "Compra sem licitação ou com menos de 100 unidades costuma custar mais do que a faixa mostra. Os registros dizem o tipo de compra e, no Banco de Preços em Saúde, se houve ordem judicial. Não ajustamos por isso. Os registros não dizem a distância da entrega nem como o comprador paga.",
          )}
        </li>
        <li>
          {t(
            `For medicines above R$300 a unit, the simple median was closer: ${percent(parts["R$ 300 or more"].plain)} away, against ${percent(parts["R$ 300 or more"].reference)} for this range. It was also closer for purchases from the health price bank: ${percent(parts.BPS.plain)} against ${percent(parts.BPS.reference)}.`,
            `Para remédios acima de R$ 300 a unidade, a mediana simples chegou mais perto: ${percent(parts["R$ 300 or more"].plain)} de distância, contra ${percent(parts["R$ 300 or more"].reference)} desta faixa. Também nas compras do Banco de Preços em Saúde: ${percent(parts.BPS.plain)} contra ${percent(parts.BPS.reference)}.`,
          )}
        </li>
        <li>
          {t(
            `We read ${read} matches one by one. No person has checked them yet. ${hand.wrong} were wrong and ${hand["cannot tell"]} unclear. In most of the others the buyer only repeats the catalog text. So the check shows that nothing contradicts the match, not that every match is right.`,
            `Lemos ${read} registros um a um. Nenhuma pessoa conferiu essa leitura ainda. ${hand.wrong} estavam errados e ${hand["cannot tell"]} não davam para saber. Na maioria dos outros, o comprador só repete o texto do catálogo. Ou seja, nada contradiz o registro, mas isso não prova que todos estão certos.`,
          )}
        </li>
      </ul>
    </section>
  );
}

function Method() {
  const { t, tr, num, date } = useText();
  return (
    <>
      <details>
        <summary>{tr("Method & sources")}</summary>
        <p>
          {t(
            `Two purchases are the same thing only if the catalog code (CATMAT), the unit and the content are equal. A tablet is never compared with a box. Each item won counts as one purchase. In the range, each buyer weighs the same, whatever its number of purchases. The price is adjusted for quantity and for the region of the buyer. A medicine needs 5 different buyers in 12 months. Under ${enoughBuyers}, we say the evidence is thin.`,
            `Duas compras são a mesma coisa só se o código do catálogo (CATMAT), a unidade e o conteúdo forem iguais. Comprimido nunca é comparado com caixa. Cada item vencido conta como uma compra. Na faixa, cada comprador pesa igual, não importa quantas compras fez. O preço é ajustado pela quantidade e pela região de quem compra. O remédio precisa de 5 compradores diferentes em 12 meses. Com menos de ${enoughBuyers}, avisamos que há poucos dados.`,
          )}
        </p>
        <p>
          {t(
            `The page covers ${num(published.purchases)} items bought from ${date(published.from)} to ${date(published.to)}. A price ten times away from the others is left out as a likely unit error. Medicine names are in Portuguese, as in the federal catalog. To see and filter single purchases, use Medicamentos Transparentes, by Transparência Brasil. It is a free price basket built from the national portal.`,
            `A página cobre ${num(published.purchases)} itens comprados de ${date(published.from)} a ${date(published.to)}. Preço dez vezes distante dos outros fica fora, como provável erro de unidade. Para ver e filtrar compra por compra, use o Medicamentos Transparentes, da Transparência Brasil. É uma cesta de preços gratuita, feita com os dados do portal nacional.`,
          )}
        </p>
        <p>
          {t(
            "The legal ceiling is the highest price allowed for sales to government. Each registered product has its own. We match by substance, strength and form, so check the exact product. Federal buyers follow rule IN 65/2021. It gives priority to official price systems and to similar public contracts of the last year, and asks for three prices or more. States and cities follow it when they spend voluntary federal transfers. Otherwise they can have their own rules.",
            "O teto legal é o maior preço permitido na venda ao governo. Cada produto registrado tem o seu. Cruzamos por substância, dose e forma, então confira o produto exato. Compradores federais seguem a IN 65/2021. Ela dá prioridade aos sistemas oficiais de preços e a contratações públicas similares do último ano, e pede três preços ou mais. Estados e municípios a seguem quando usam transferências voluntárias da União. Fora disso, podem ter regras próprias.",
          )}
        </p>
        <SourceList
          items={[
            [
              t(
                "Compras.gov.br · Open data, prices paid",
                "Compras.gov.br · Dados abertos, preços praticados",
              ),
              "https://dadosabertos.compras.gov.br/swagger-ui/index.html",
            ],
            [
              t(
                "Ministry of Health · Banco de Preços em Saúde",
                "Ministério da Saúde · Banco de Preços em Saúde",
              ),
              "https://dadosabertos.saude.gov.br/dataset/bps",
            ],
            [
              t(
                "Anvisa · CMED price ceilings",
                "Anvisa · Lista de preços da CMED",
              ),
              "https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/cmed/precos",
            ],
            [
              "Transparência Brasil · Medicamentos Transparentes",
              "https://medicamentos.transparencia.org.br/",
            ],
            [
              "IN SEGES/ME 65/2021",
              "https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-seges-me-no-65-de-7-de-julho-de-2021",
            ],
            [
              t(
                "Full study, tests and limits",
                "Estudo completo, testes e limites",
              ),
              repository + "research/medicine-reference.md",
            ],
            [
              t(
                "All ranges in one file (JSON)",
                "Todas as faixas em um arquivo (JSON)",
              ),
              file,
            ],
          ]}
        />
      </details>
      <Note>
        {t(
          "This is not legal or procurement advice. A price above the range does not mean anybody did wrong. Our file names no buyer and no company. The official records we link to do.",
          "Isto não é orientação jurídica nem de compras. Preço acima da faixa não quer dizer que alguém errou. Nosso arquivo não cita comprador nem empresa. Os registros oficiais dos links citam.",
        )}
      </Note>
    </>
  );
}
