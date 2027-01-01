import React, { useState } from "react";
import { useLocale } from "./locale.js";
import { breakEven } from "./installments.js";
import {
  Icon,
  OPEN_DATA,
  period,
  Source,
  StepControls,
  useSteps,
} from "./installments.jsx";
import rates from "../data/loan-rates.json" with { type: "json" };

const FEBRABAN =
  "https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Composi%C3%A7%C3%A3o%20Spread_Site.pdf";
const CREDIT =
  "https://www.bcb.gov.br/content/estatisticas/hist_estatisticasmonetariascredito/202612_Texto_de_estatisticas_monetarias_e_de_credito.pdf";
// Shares of each R$100 of interest: funding, defaults, bank expenses, taxes, bank margin.
const shares = {
  personal: [17, 26, 21, 18, 18],
  payroll: [48, 13, 17, 11, 11],
  all: [40, 22, 14, 12, 12],
};
// Order in which people stop paying, or stop buying, so the highlighted ones look scattered.
const defaulters = [7, 17, 3, 21, 11, 14, 0, 23, 9, 19],
  buyers = [1, 4, 6, 3, 7, 0, 2, 5];
// Price growth %, Selic %, people buying, highlighted column.
const selicSteps = [
  [35, 25, 8, 2],
  [90, 25, 8, 0],
  [90, 88, 8, 1],
  [90, 88, 3, 2],
  [35, 88, 3, 0],
];
const Person = (props) => (
  <svg className="ic" viewBox="0 0 108 240" aria-hidden="true" {...props}>
    <use href="/loan-icons.svg#gente-g" />
  </svg>
);

export function InterestReasons() {
  const locale = useLocale(),
    { pt, num, money } = locale;
  const context = {
    ...locale,
    t: (en, br) => (pt ? br : en),
    brl: (v, d = 0) => money(v, "BRL", d),
    percent: (v, d = 2) => num(v, d) + "%",
  };
  const { t } = context;
  return (
    <>
      <Shares {...context} />
      <BankGame {...context} />
      <Collateral {...context} />
      <PayrollLoan {...context} />
      <section className="band">
        <div className="in">
          <h2>
            {t("Missed payments snowball", "O calote vira uma bola de neve")}
          </h2>
          <div className="volta">
            <div>
              <Icon id="sobe-g" />
              {t("1. Interest rises", "1. O juro sobe")}
            </div>
            <div>
              <Icon id="carteira-g" />
              {t(
                "2. The installment weighs on the budget",
                "2. A parcela pesa no bolso",
              )}
            </div>
            <div>
              <Icon id="atraso-g" />
              {t("3. More people fall behind", "3. Mais gente atrasa")}
            </div>
            <div>
              <Icon id="porcento-g" />
              {t(
                "4. The bank charges everyone more",
                "4. O banco cobra mais de todos",
              )}
            </div>
          </div>
          <p style={{ marginTop: 20 }}>
            {t(
              "In November 2026, R$8 of every R$100 lent to families in non-earmarked credit was more than 90 days late, the highest in the Central Bank’s series. And 82 of every 100 families had some debt, even if up to date.",
              "Em novembro de 2026, 8 de cada 100 reais emprestados às famílias no crédito livre estavam atrasados há mais de 90 dias. É o recorde da série do Banco Central. E 82 de cada 100 famílias tinham alguma dívida, mesmo que em dia.",
            )}
          </p>
          <Source>
            {t("arrears, ", "atraso, ")}
            <a href={CREDIT}>
              {t(
                "Central Bank, December 2026 credit report",
                "Banco Central, nota de crédito de dezembro de 2026",
              )}
            </a>
            {t(". Families in debt, ", ". Famílias com dívida, ")}
            <a href="https://portaldocomercio.org.br/acoes-institucionais/cnc-endividamento-volta-a-subir-e-atinge-818-dos-brasileiros-em-novembro/">
              {t("CNC, November 2026", "CNC, novembro de 2026")}
            </a>
            .
          </Source>
        </div>
      </section>
      <Selic {...context} />
      <section className="band">
        <div className="in">
          <h2>
            {t("And what moves your own rate?", "E o que pesa na sua taxa?")}
          </h2>
          <div className="exp">
            <div>
              <Icon id="sobe-g" className="gde" />
              <h3>{t("Usually raises it", "Costuma aumentar")}</h3>
              <p>
                {t(
                  "A bad credit record, income that is hard to prove, no collateral, heavy debt and borrowing in a hurry without comparing.",
                  "Nome sujo, renda difícil de comprovar, não ter garantia, já dever muito e pegar no aperto sem comparar.",
                )}
              </p>
            </div>
            <div>
              <Icon id="certo-g" className="gde" />
              <h3>{t("Usually lowers it", "Costuma diminuir")}</h3>
              <p>
                {t(
                  "Bills paid on time, proven income, collateral, payroll deduction and more than one offer in hand.",
                  "Conta em dia, renda comprovada, garantia, parcela descontada em folha e mais de uma proposta na mão.",
                )}
              </p>
            </div>
            <div>
              <Icon id="alerta-g" className="gde" />
              <h3>
                {t("Be careful with collateral", "Cuidado com a garantia")}
              </h3>
              <p>
                {t(
                  "Interest is lower because the risk moves to you. If you don’t pay, you can lose the car or the home.",
                  "O juro é menor porque o risco passa para você. Se não pagar, pode perder o carro ou a casa.",
                )}
              </p>
            </div>
          </div>
          <p style={{ marginTop: 26 }}>
            <a className="file" href="#loan" style={{ textDecoration: "none" }}>
              {t("See how much interest I paid", "Ver quanto paguei de juros")}
            </a>
          </p>
        </div>
      </section>
    </>
  );
}

function Shares({ t, brl }) {
  const [kind, setKind] = useState("personal"),
    values = shares[kind];
  const names = [
    t("Cost of money", "Custo do dinheiro"),
    t("Defaults", "Calote"),
    t("Bank expenses", "Gastos do banco"),
    t("Taxes", "Impostos"),
    t("Bank margin", "Margem do banco"),
  ];
  const notes = [
    t(
      "Banks borrow too. They pay interest to people who leave money there, even in your savings box.",
      "O banco também pega emprestado. Ele paga juros a quem deixa dinheiro lá, até na sua caixinha.",
    ),
    t(
      "People who pay on time cover the losses from those who don’t.",
      "Quem paga em dia cobre o prejuízo de quem não paga.",
    ),
    t(
      "Staff, branches, app, security.",
      "Funcionário, agência, aplicativo, segurança.",
    ),
    t(
      "These go to the government. A small part goes to the fund that protects depositors.",
      "Vão para o governo. Uma parte pequena vai para o fundo que protege quem tem dinheiro no banco.",
    ),
    t(
      "What is left of the interest for the bank. The fees it charges are separate.",
      "O que sobra dos juros para o banco. Tarifas que ele cobra são outra conta.",
    ),
  ];
  const study = (
    <>
      {t("Febraban and Oliver Wyman, ", "Febraban e Oliver Wyman, ")}
      <a href={FEBRABAN}>
        {t(
          "bank spread breakdown, October 2025",
          "Composição do spread bancário, outubro de 2025",
        )}
      </a>
      {t(
        ". Five-part grouping: ours.",
        ". Agrupamento em cinco partes: nosso.",
      )}
    </>
  );
  const text = {
    personal: {
      title: t(
        "Of every R$100 of personal loan interest:",
        "De cada R$ 100 de juros do empréstimo pessoal:",
      ),
      note: t(
        "Average interest here was 67.6% a year. With no collateral at all, defaults weigh the most: people who pay on time cover those who don’t.",
        "Aqui o juro médio foi de 67,6% ao ano. Sem garantia nenhuma, o que mais pesa é o calote: quem paga em dia cobre quem não paga.",
      ),
      method: t(
        "Consultancy Oliver Wyman and Febraban split the cost into five parts, using public Central Bank data. In 2024, of 67.6% a year: cost of money 11.3, defaults 17.5, bank expenses 14.1, taxes 12.3 and margin 12.4. Here they become parts of R$100.",
        "A consultoria Oliver Wyman e a Febraban dividiram o custo em cinco partes, com dados públicos do Banco Central. Em 2024, dos 67,6% ao ano: custo do dinheiro 11,3, calote 17,5, gastos do banco 14,1, impostos 12,3 e margem 12,4. Aqui, transformamos em partes de R$ 100.",
      ),
      warning: t(
        "Febraban is the banks’ federation, so whoever did the math has an interest in the subject. It is the 2024 market average, and your contract may differ.",
        "a Febraban é a federação dos bancos, então quem fez a conta tem interesse no assunto. É a média do mercado em 2024, e o seu contrato pode ser diferente.",
      ),
      source: study,
    },
    payroll: {
      title: t(
        "Of every R$100 of payroll loan interest:",
        "De cada R$ 100 de juros do consignado:",
      ),
      note: t(
        "Average interest here was 19.4% a year. The installment comes straight out of the paycheck or benefit, so defaults weigh much less.",
        "Aqui o juro médio foi de 19,4% ao ano. A parcela sai direto do salário ou do benefício, então o calote pesa bem menos.",
      ),
      method: t(
        "The same Febraban and Oliver Wyman study, with public Central Bank data. In 2024, of 19.4% a year: cost of money 9.4, defaults 2.6, bank expenses 3.2, taxes 2.2 and margin 2.2 (the sum differs slightly because of rounding).",
        "A mesma conta da Febraban e da Oliver Wyman, com dados públicos do Banco Central. Em 2024, dos 19,4% ao ano: custo do dinheiro 9,4, calote 2,6, gastos do banco 3,2, impostos 2,2 e margem 2,2 (a soma difere um pouco por arredondamento).",
      ),
      warning: t(
        "this number combines INSS, civil servants and private companies. The new CLT loan began in 2025, and we found no breakdown for it alone. It costs more than this average.",
        "esse número junta INSS, servidor público e empresa privada. O empréstimo CLT novo começou em 2025, e não encontramos uma divisão só dele. Ele é mais caro do que essa média.",
      ),
      source: study,
    },
    all: {
      title: t(
        "Of every R$100 of interest on all credit in the country:",
        "De cada R$ 100 de juros de todo o crédito do país:",
      ),
      note: t(
        "Average interest here was 20.9% a year. It includes housing, companies and everything else, so the average is much lower than for personal loans.",
        "Aqui o juro médio foi de 20,9% ao ano. Entram casa própria, empresas e todo o resto, por isso a média é bem menor que a do empréstimo pessoal.",
      ),
      method: t(
        "Every year the Central Bank works out what credit costs and splits it into five parts. The technical name is Credit Cost Indicator (ICC). In 2025: cost of money 39.75%, defaults 22.03%, bank expenses 13.81%, taxes and guarantee fund 12.37% and margin 12.04%.",
        "O Banco Central calcula todo ano quanto custa o crédito e divide em cinco partes. O nome técnico é Indicador de Custo do Crédito (ICC). Em 2025: custo do dinheiro 39,75%, calote 22,03%, gastos do banco 13,81%, impostos e fundo garantidor 12,37% e margem 12,04%.",
      ),
      warning: t(
        "it is from 2025. The other two options are from 2024 and another study, so compare the order of magnitude, not the cents.",
        "é de 2025. As outras duas opções são de 2024 e vêm de outro estudo, então compare a ordem de grandeza, não os centavos.",
      ),
      source: (
        <>
          {t("Central Bank, ", "Banco Central, ")}
          <a href="https://www.bcb.gov.br/content/publicacoes/ref/202605/RELESTAB202605-refPub.pdf">
            {t(
              "Financial Stability Report, May 2026",
              "Relatório de Estabilidade Financeira, maio de 2026",
            )}
          </a>
          {t(
            ", section 2.1, page 62. Summary in the ",
            ", seção 2.1, página 62. Resumo na ",
          )}
          <a href="https://www.bcb.gov.br/conteudo/home-ptbr/TextosApresentacoes/REF_maio_2026.pdf">
            {t(
              "report presentation, page 21",
              "apresentação do relatório, página 21",
            )}
          </a>
          .
        </>
      ),
    },
  }[kind];
  return (
    <header className="band">
      <div className="in">
        <h1>
          {t(
            "Why is interest so high in Brazil?",
            "Por que o juro é tão alto no Brasil?",
          )}
        </h1>
        <p style={{ marginTop: 14, fontSize: 20 }}>
          {t(
            "Choose a type of loan and see where your interest goes:",
            "Escolha o tipo de empréstimo e veja para onde vai o seu juro:",
          )}
        </p>
        <div
          className="seg"
          role="group"
          aria-label={t("Type of loan", "Tipo de empréstimo")}
        >
          {[
            ["personal", t("Personal loan", "Empréstimo pessoal")],
            ["payroll", t("Payroll loan", "Consignado")],
            ["all", t("All credit in the country", "Todo o crédito do país")],
          ].map(([k, label]) => (
            <button
              type="button"
              key={k}
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="pf">{text.title}</p>
        <div className="podio">
          {["moedas", "atraso", "equipe", "recibo", "predio"].map((id, i) => (
            <div key={id}>
              <Icon id={id + "-g"} />
              <i style={{ height: (values[i] / Math.max(...values)) * 205 }}>
                {brl(values[i])}
              </i>
            </div>
          ))}
        </div>
        <div className="nomes">
          {names.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <p style={{ margin: "26px 0 0", fontSize: 20, maxWidth: "none" }}>
          {text.note}
        </p>
        <div className="exp">
          {names.map((name, i) => (
            <div key={name}>
              <h3>{name}</h3>
              <p>{notes[i]}</p>
            </div>
          ))}
        </div>
        <div className="metodo">
          <h3>{t("How this number was made", "Como esse número foi feito")}</h3>
          <p>{text.method}</p>
          <p>
            <strong>{t("Note:", "Atenção:")}</strong>{" "}
            <span>{text.warning}</span>
          </p>
        </div>
        <Source>{text.source}</Source>
      </div>
    </header>
  );
}

function BankGame({ t, percent }) {
  const [missing, setMissing] = useState(2),
    [selic, setSelic] = useState(13.75);
  const late = defaulters.slice(0, missing),
    base = percent(selic);
  const people = (n) =>
    n === 0
      ? t("nobody", "nenhuma")
      : n === 1
        ? t("1 person", "1 pessoa")
        : n + t(" people", " pessoas");
  const slider = (value, set, min, max, step) => (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ "--p": ((value - min) / (max - min)) * 100 + "%" }}
      onChange={(e) => set(Number(e.target.value))}
    />
  );
  return (
    <section className="band paper">
      <div className="in">
        <h2>{t("Be the bank for a minute", "Seja o banco por um minuto")}</h2>
        <p style={{ marginTop: 10 }}>
          {t(
            "You lent R$100 to each of these 24 people. Drag the sliders to see what you must charge just to break even.",
            "Você emprestou R$ 100 para cada uma destas 24 pessoas. Arraste os botões e veja quanto precisa cobrar só para não ter prejuízo.",
          )}
        </p>
        <div
          className="turma"
          role="img"
          aria-label={t(
            "24 people. Those in gold do not pay.",
            "24 pessoas. Em dourado, as que não pagam.",
          )}
        >
          {Array.from({ length: 24 }, (_, i) => (
            <Person
              key={i}
              style={
                late.includes(i) ? { color: "var(--interest)" } : undefined
              }
            />
          ))}
        </div>
        <div className="jogo">
          <div className="ctl">
            <label>
              {t(
                "How many will not pay? (in gold)",
                "Quantas não vão pagar? (em dourado)",
              )}
              <b>{people(missing)}</b>
              {slider(missing, setMissing, 0, 10, 1)}
            </label>
            <label>
              {t(
                "Selic, the country’s base rate",
                "Selic, o juro básico do país",
              )}
              <b>
                {base} {t("a year", "ao ano")}
              </b>
              {slider(selic, setSelic, 2, 20, 0.25)}
            </label>
          </div>
          <div className="placar" aria-live="polite">
            {t(
              "To break even, you charge everyone",
              "Para empatar, você cobra de todo mundo",
            )}
            <b>
              {percent(breakEven(selic / 100, missing) * 100, missing ? 1 : 2)}
            </b>
            {t("a year", "ao ano")}
            <p style={{ margin: "12px 0 0" }}>
              {missing
                ? t(
                    `If everyone paid, it would be ${base}. The default of ${people(missing)} made it more expensive for the other ${24 - missing}.`,
                    `Se todo mundo pagasse, seriam ${base}. O calote de ${people(missing)} encareceu para as outras ${24 - missing}.`,
                  )
                : t(
                    "Everyone pays. You only charge what the money cost you.",
                    "Todo mundo paga. Você só cobra o que o dinheiro custou para você.",
                  )}
            </p>
          </div>
        </div>
        <p style={{ marginTop: 20, maxWidth: "none" }}>
          {t(
            "In real life, interest is far higher: 63.9% a year on average for families. Expenses, taxes and margin come on top, and lines such as credit cards have many more defaults.",
            "Na vida real, o juro é bem maior: 63,9% ao ano, em média, para as famílias. Ainda entram gastos, impostos e margem, e linhas como o cartão têm muito mais calote.",
          )}
        </p>
        <Source>
          {t(
            "our simulation. It assumes that people who default repay nothing. Average family rate in non-earmarked credit, November 2026: ",
            "simulação nossa. Supõe que quem não paga não devolve nada. Juro médio das famílias no crédito livre em novembro de 2026: ",
          )}
          <a href={CREDIT}>{t("Central Bank", "Banco Central")}</a>.
        </Source>
      </div>
    </section>
  );
}

function Collateral(context) {
  const { t, percent } = context;
  const rows = [
    ["chave", t("Home financing", "Financiamento da casa"), "home"],
    ["cracha", t("INSS payroll loan", "Consignado INSS"), "inss"],
    ["carro", t("Vehicle financing", "Financiamento de veículo"), "vehicle"],
    ["maleta", t("Private payroll loan (CLT)", "Consignado CLT"), "private"],
    ["nota", t("Personal loan", "Empréstimo pessoal"), "personal"],
  ]
    .map(([icon, name, key]) => ({ icon, name, v: rates.loans[key].middle }))
    .sort((a, b) => a.v - b.v);
  return (
    <section className="band">
      <div className="in">
        <h2>
          {t(
            "When the bank has collateral, interest plunges",
            "Quando o banco tem garantia, o juro despenca",
          )}
        </h2>
        <div className="two">
          <div>
            <p>
              {t(
                "In payroll loans, the installment comes straight out of the benefit or paycheck. For cars and homes, the bank can take the asset. The risk of not being paid falls, and interest falls with it.",
                "No consignado, a parcela sai direto do benefício ou do salário. No carro e na casa, o banco pode tomar o bem. O risco de ficar sem receber cai, e o juro cai junto.",
              )}
            </p>
            <p>
              {t(
                "In personal loans, there is usually nothing behind the debt. And collecting in court is slow: a 2020 World Bank study estimated recovery of about 18 cents on the dollar in Brazilian company insolvencies.",
                "No empréstimo pessoal, normalmente não tem nada segurando. E cobrar na Justiça demora: um estudo do Banco Mundial de 2020 estimou que se recuperavam cerca de 18 centavos por dólar em casos de falência de empresas no Brasil.",
              )}
            </p>
          </div>
          <div>
            {rows.map((r) => (
              <div className="gr" key={r.icon}>
                <Icon id={r.icon + "-g"} />
                <div>
                  <b>
                    <span>{r.name}</span>
                    <span>{percent(r.v)}</span>
                  </b>
                  <i style={{ width: (r.v / rows.at(-1).v) * 100 + "%" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <Source>
          {t(
            "middle rate among banks, a month, Central Bank, ",
            "taxa do meio entre os bancos, ao mês, Banco Central, ",
          )}
          {period("personal", context)} ({t("housing", "casa")}:{" "}
          {period("home", context)}).{" "}
          {t(
            "Housing also adds the TR. See the ",
            "Na casa, some a TR. Consulta nos ",
          )}
          <a href={OPEN_DATA}>{t("open data", "dados abertos")}</a>
          {t(
            ". Court recovery: World Bank, ",
            ". Recuperação na Justiça: Banco Mundial, ",
          )}
          <a href="https://subnational.doingbusiness.org/content/dam/doingBusiness/country/b/brazil/BRA.pdf">
            Doing Business 2020
          </a>
          .
        </Source>
      </div>
    </section>
  );
}

function PayrollLoan(context) {
  const { t, brl, percent } = context,
    { personal, private: clt } = rates.loans;
  const rows = [
    [
      t("CLT with collateral (cap)", "CLT com garantia (teto)"),
      1.99,
      "var(--saved)",
    ],
    [t("CLT, middle rate", "CLT, taxa do meio"), clt.middle],
    [
      t("Personal loan, middle rate", "Empréstimo pessoal, taxa do meio"),
      personal.middle,
    ],
  ].map(([name, rate, background]) => {
    const i = rate / 100,
      installment = (5000 * i) / (1 - (1 + i) ** -24);
    return {
      name,
      rate,
      background,
      installment,
      interest: installment * 24 - 5000,
    };
  });
  const top = Math.max(...rows.map((r) => r.interest)),
    normal = { fontStyle: "normal" };
  return (
    <section className="band paper">
      <div className="in">
        <h2>{t("Taking out the CLT loan?", "Vai pegar o empréstimo CLT?")}</h2>
        <p style={{ marginTop: 12, maxWidth: "none" }}>
          {t(
            "It is the loan for formally employed workers: the installment comes out of the paycheck. Since June 2026, part of the FGTS and severance can be offered as collateral. In that case, interest cannot exceed ",
            "É o empréstimo de quem tem carteira assinada: a parcela sai do salário. Desde junho de 2026, dá para oferecer parte do FGTS e da rescisão como garantia. Nesse caso, o juro não pode passar de ",
          )}
          <strong>{t("1.99% a month", "1,99% ao mês")}</strong>.
        </p>
        <p style={{ margin: "20px 0 14px", fontSize: 20, fontWeight: 600 }}>
          {t(
            "Interest alone on R$5,000 split into 24 installments:",
            "Quanto se paga só de juros em R$ 5.000 divididos em 24 vezes:",
          )}
        </p>
        <div>
          {rows.map((r) => (
            <div className="bar" key={r.name}>
              <b>
                <i style={normal}>
                  {r.name}:{" "}
                  {t(
                    `${percent(r.rate)} a month, installment of ${brl(r.installment)}`,
                    `${percent(r.rate)} ao mês, parcela de ${brl(r.installment)}`,
                  )}
                </i>
                <i style={normal}>{brl(r.interest)}</i>
              </b>
              <span
                style={{
                  width: (r.interest / top) * 100 + "%",
                  background: r.background,
                }}
              />
            </div>
          ))}
        </div>
        <div className="exp">
          <div>
            <h3>{t("Ask about collateral", "Pergunte pela garantia")}</h3>
            <p>
              {t(
                "Without it, there is no fixed cap. Ask for offers with and without it and compare the total.",
                "Sem ela, não existe um teto fixo. Peça a proposta com e sem garantia e compare o total a pagar.",
              )}
            </p>
          </div>
          <div>
            <h3>
              {t(
                "If you are laid off, the debt stays",
                "Se for demitido, a dívida continua",
              )}
            </h3>
            <p>
              {t(
                "With collateral, part of your severance, FGTS and even the whole dismissal penalty can go to the bank, right when you need it most.",
                "Com garantia, parte da rescisão, do FGTS e até a multa inteira podem ir para o banco, bem na hora em que você mais precisa.",
              )}
            </p>
          </div>
          <div>
            <h3>
              {t(
                "It can replace expensive debt",
                "Serve para trocar dívida cara",
              )}
            </h3>
            <p>
              {t(
                "It may be worth it to pay off a credit card or personal loan. For new debt, the savings math still applies.",
                "Pode valer a pena para quitar cartão ou empréstimo pessoal. Para fazer uma dívida nova, a conta da caixinha continua valendo.",
              )}
            </p>
          </div>
        </div>
        <Source>
          {t(
            "1.99% cap and collateral (up to 35% of severance, 10% of the FGTS and 100% of the penalty), ",
            "teto de 1,99% e garantias (até 35% das verbas rescisórias, 10% do FGTS e 100% da multa), ",
          )}
          <a href="https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/cgconsig-comite-gestor-das-operacoes-de-credito-consignado/resolucoes/resolucao-no-3-de-25-06-2026.pdf">
            {t(
              "Resolution CGCONSIG/MTE 3/2026, article 1",
              "Resolução CGCONSIG/MTE 3/2026, artigo 1º",
            )}
          </a>
          {t(
            `. Middle rates, ${percent(clt.middle)} (CLT) and ${percent(personal.middle)} (personal) a month, Central Bank, `,
            `. Taxas do meio, ${percent(clt.middle)} (CLT) e ${percent(personal.middle)} (pessoal) ao mês, Banco Central, `,
          )}
          {period("personal", context)},{" "}
          <a href={OPEN_DATA}>{t("open data", "dados abertos")}</a>
          {t(
            ". Our calculation, with fixed installments and no fees.",
            ". Conta nossa, com parcelas fixas e sem tarifas.",
          )}
        </Source>
      </div>
    </section>
  );
}

function Selic({ t }) {
  const steps = useSteps(selicSteps.length, 3600),
    [prices, selic, buying, focus] = selicSteps[steps.step];
  const story = [
    t(
      "Many people are buying. Stores are selling well.",
      "Muita gente comprando. As lojas vendem bem.",
    ),
    t("Prices start to rise fast.", "Os preços começam a subir rápido."),
    t(
      "The Central Bank raises the Selic to slow things down.",
      "O Banco Central sobe a Selic para frear.",
    ),
    t(
      "Buying in installments gets expensive. Many people give up.",
      "Comprar parcelado fica caro. Muita gente desiste.",
    ),
    t(
      "With fewer people buying, prices rise more slowly.",
      "Com menos gente comprando, os preços sobem mais devagar.",
    ),
  ][steps.step];
  const turn = (i) => (focus === i ? "vez" : "");
  return (
    <section className={"band paper" + (steps.playing ? "" : " para")} id="sel">
      <div className="in">
        <h2>
          {t("And the Selic, why is it high?", "E a Selic, por que é alta?")}
        </h2>
        <p style={{ marginTop: 10 }}>
          {t(
            "The Selic is Brazil’s base interest rate. When it rises, almost every loan gets more expensive. This is what it is for:",
            "A Selic é o juro básico do país. Quando ela sobe, quase todo empréstimo fica mais caro. Veja para que ela serve:",
          )}
        </p>
        <div className="hist" ref={steps.ref}>
          <p id="hf">{story}</p>
          <div className="palco">
            <div className={turn(0)}>
              <div className="tubo">
                <i style={{ height: prices + "%" }} />
              </div>
              {t("Prices rise", "Os preços sobem")}
              <em>
                {prices > 50 ? t("fast", "rápido") : t("slowly", "devagar")}
              </em>
            </div>
            <div className={turn(1)}>
              <div className="tubo s">
                <i style={{ height: selic + "%" }} />
              </div>
              {t("The Selic is", "A Selic está")}
              <em>{selic > 50 ? t("high", "alta") : t("low", "baixa")}</em>
            </div>
            <div className={turn(2)}>
              <div id="hg">
                {Array.from({ length: 8 }, (_, i) => (
                  <Person
                    key={i}
                    className={
                      "ic" + (buyers.indexOf(i) >= buying ? " foi" : "")
                    }
                  />
                ))}
              </div>
              {t("People buying", "Gente comprando")}
              <em>{buying > 4 ? t("many", "muita") : t("few", "pouca")}</em>
            </div>
          </div>
          <StepControls steps={steps} count={selicSteps.length} id="hp" />
        </div>
        <div className="dupla">
          <div>
            <h3>
              {t(
                "The government borrows too",
                "O governo também pega emprestado",
              )}
            </h3>
            <div className="troca">
              <Icon id="cofre-g" />
              <span className="voa v1">
                {t("lends R$100", "empresta R$ 100")}
              </span>
              <span className="voa v2">
                {t("repays R$100 + interest", "devolve R$ 100 + juros")}
              </span>
              <Icon id="predio-g" />
            </div>
            <p>
              {t(
                "When it spends more than it collects, the government borrows money and pays interest. If Brazil produced R$100 in a year, the debt would be R$83:",
                "Quando gasta mais do que arrecada, o governo pega dinheiro emprestado e paga juros. Se o Brasil produzisse R$ 100 em um ano, a dívida seria de R$\u00a083:",
              )}
            </p>
            <div className="pib">
              <i>{t("R$83 of debt", "R$ 83 de dívida")}</i>
            </div>
            <p style={{ margin: "14px 0 0" }}>
              {t(
                "If lenders think the risk has grown, they can ask for higher interest.",
                "Se quem empresta acha que o risco aumentou, pode pedir um juro maior.",
              )}
            </p>
          </div>
          <div>
            <h3>
              {t(
                "Economists disagree on the culprit",
                "Os economistas não concordam sobre o culpado",
              )}
            </h3>
            <div className="fala">
              <q>
                {t(
                  "It’s the government, which spends too much.",
                  "É o governo, que gasta demais.",
                )}
              </q>
              <q>
                {t(
                  "It’s the inflation target, which is too low and demands high interest.",
                  "É a meta de inflação, que é baixa demais e exige juro alto.",
                )}
              </q>
              <q>
                {t(
                  "It’s high interest abroad, which pulls ours up.",
                  "São os juros altos lá fora, que puxam os nossos.",
                )}
              </q>
            </div>
            <p style={{ margin: 0 }}>
              {t(
                "And there is a loop: high interest also makes the government’s debt grow.",
                "E tem um círculo: juro alto também faz a dívida do governo crescer.",
              )}
            </p>
          </div>
        </div>
        <Source>
          {t(
            "Selic at 13.75% a year in December 2026, ",
            "Selic de 13,75% ao ano em dezembro de 2026, ",
          )}
          <a href="https://dadosabertos.bcb.gov.br/dataset/432-taxa-de-juros---meta-selic-definida-pelo-copom">
            {t("Central Bank, series 432", "Banco Central, série 432")}
          </a>
          {t(
            ". Debt of 83.3% of GDP in October 2026 (first released as 83.7%), ",
            ". Dívida de 83,3% do PIB em outubro de 2026 (na primeira divulgação, 83,7%), ",
          )}
          <a href="https://dadosabertos.bcb.gov.br/dataset/13762-divida-bruta-do-governo-geral--pib---metodologia-utilizada-a-partir-de-2008">
            {t("Central Bank, series 13762", "Banco Central, série 13762")}
          </a>
          {t(
            ". Opinions: government spending, ",
            ". Opiniões: gastos do governo, ",
          )}
          <a href="https://blogdoibre.fgv.br/posts/os-juros-elevados-brasileiros">
            FGV Ibre
          </a>
          {t(
            "; inflation target and foreign interest, ",
            "; meta de inflação e juros lá fora, ",
          )}
          <a href="https://jornal.usp.br/wp-content/uploads/2026/01/NPE-082-interativo-1.pdf">
            Made/USP
          </a>
          {t(
            ". The animation is a simplification.",
            ". A animação é uma simplificação.",
          )}
        </Source>
      </div>
    </section>
  );
}
