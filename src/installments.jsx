import React, { useEffect, useRef, useState } from "react";
import { useLocale, parseReal, parseEnglishAmount } from "./locale.js";
import {
  addMonths,
  installmentDays,
  loanCost,
  MINIMUM_NET,
  monthsToSave,
  paymentHistory,
  payoff,
  readLoan,
  saved,
  savingFrames,
  validContractRate,
  yearlyCdi,
} from "./installments.js";
import { Flag, Select } from "./common.jsx";
import { Explain } from "./explain.jsx";
import {
  loanInterestExplanation,
  loanRateExplanation,
  paidInterestExplanation,
  payoffExplanation,
} from "./explain-pages.js";
import { InterestReasons } from "./interest-reasons.jsx";
import rates from "../data/loan-rates.json" with { type: "json" };

export const OPEN_DATA =
  "https://dadosabertos.bcb.gov.br/dataset/taxas-de-juros-de-operacoes-de-credito";
const PAYOFF_RULE =
  "https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=5004";
const CDI_SOURCE =
  "https://api.bcb.gov.br/dados/serie/bcdata.sgs.4389/dados/ultimos/5?formato=json";
const SAVINGS_BOX = "https://nubank.com.br/nu/caixinhas";
// Fuel and cooking gas come from the same weekly report.
const FUEL =
  "https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/arq-sintese-semanal/2026/sintese-precos-51.pdf";
const GAS = 116.06,
  TANK = 6.45 * 50;
const banks = [
  "Caixa",
  "Banco do Brasil",
  "Itaú",
  "Bradesco",
  "Santander",
  "Nubank",
  "Inter",
  "C6",
  "Pan",
  "BMG",
  "Agibank",
  "PicPay",
  "Mercado Pago",
  "Safra",
  "BV",
  "Crefisa",
  "Banrisul",
  "Sicredi",
];
// Simple mean of the 27 capitals in Dieese's November 2026 report.
const FOOD = 849.43;
const numeric = [
  "principal",
  "count",
  "installment",
  "paid",
  "next",
  "salary",
  "deposit",
  "cdi",
];

// Accepts "2.000", "R$ 155,50" and "5 mil" in Portuguese, "2,000" and "5 thousand" in English.
export function readAmount(raw, pt) {
  const text = String(raw ?? "").trim(),
    thousand = /\b(mil|thousand)\b/i.test(text);
  const digits = text.replace(/R\$|\b(mil|thousand)\b|[\s%]/gi, "");
  const v = pt ? parseReal(digits) : parseEnglishAmount(digits);
  return typeof v === "number" ? v * (thousand ? 1000 : 1) : NaN;
}

// A rate has no thousands, so "1.825" and "1,825" both mean 1.825 in either language.
export const readRate = (raw) => {
  const text = String(raw ?? "").replace(/[\s%]/g, "");
  return /^\d+([.,]\d*)?$/.test(text) ? Number(text.replace(",", ".")) : NaN;
};

export function Icon({ id, className = "", box = "0 0 256 256" }) {
  return (
    <svg className={"ic " + className} viewBox={box} aria-hidden="true">
      <use href={"/loan-icons.svg#" + id} />
    </svg>
  );
}
const Field = ({ icon, label, children, className }) => (
  <label className={className}>
    <span className="l">
      {icon && <Icon id={icon} />}
      <span>{label}</span>
    </span>
    {children}
  </label>
);
// TAXDAQ's dropdown with the icon this form uses beside each label.
const Choice = ({ icon, ...props }) => (
  <Select {...props} icon={<Icon id={icon} />} />
);
export function Source({ children }) {
  const { pt } = useLocale();
  return (
    <p className="fonte">
      <strong>{pt ? "Fonte:" : "Source:"}</strong> {children}
    </p>
  );
}
export const period = (key, { date, pt }) =>
  rates.loans[key].period
    .map((d) =>
      d.length === 7 ? (pt ? d.split("-").reverse().join("/") : d) : date(d),
    )
    .join(pt ? " a " : " to ");

// Steps for the short animations. They stop off screen, on request and with reduced motion.
export function useSteps(count, delay, subject) {
  const [step, setStep] = useState(0),
    [playing, play] = useState(false),
    ref = useRef(null);
  useEffect(
    () => play(!matchMedia("(prefers-reduced-motion: reduce)").matches),
    [],
  );
  useEffect(() => setStep(0), [subject]);
  useEffect(() => {
    if (!playing || !count) return;
    let visible = false;
    const observer = new IntersectionObserver(
      ([entry]) => (visible = entry.isIntersecting),
      { threshold: 0.35 },
    );
    if (ref.current) observer.observe(ref.current);
    const timer = setInterval(() => {
      if (visible && !document.hidden) setStep((s) => (s + 1) % count);
    }, delay);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [playing, count, delay]);
  return {
    ref,
    playing,
    step: count ? step % count : 0,
    toggle: () => play(!playing),
    go: (i) => {
      play(false);
      setStep(i);
    },
  };
}
export function StepControls({ steps, count, id }) {
  const { pt } = useLocale();
  return (
    <div className="pts">
      <span style={{ display: "flex" }}>
        {Array.from({ length: count }, (_, i) => (
          <button
            type="button"
            className="b"
            key={i}
            aria-label={
              pt ? `Passo ${i + 1} de ${count}` : `Step ${i + 1} of ${count}`
            }
            aria-current={steps.step === i ? "step" : undefined}
            onClick={() => steps.go(i)}
          />
        ))}
      </span>
      <button type="button" id={id} onClick={steps.toggle}>
        {steps.playing ? (pt ? "Pausar" : "Pause") : pt ? "Tocar" : "Play"}
      </button>
    </div>
  );
}

export function Installments() {
  const { pt } = useLocale();
  const [why, setWhy] = useState(false);
  useEffect(() => {
    const read = () => setWhy(location.hash === "#why");
    const change = () => {
      read();
      scrollTo(0, 0);
    };
    read();
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  return (
    <div className="raiox">
      <p className="brasil">
        <Flag code="BR" />
        <span>
          <strong>{pt ? "Só para o Brasil." : "Brazil only."}</strong>{" "}
          {pt
            ? "Esta calculadora usa reais (R$), bancos e regras do Brasil."
            : "This calculator uses Brazilian reais (R$), banks and rules."}
        </span>
      </p>
      <nav aria-label={pt ? "Abas" : "Views"}>
        <a href="#loan" aria-current={why ? undefined : "page"}>
          <Icon id="calc" />
          {pt ? "Meu empréstimo" : "My loan"}
        </a>
        <a href="#why" aria-current={why ? "page" : undefined}>
          <Icon id="duvida" />
          {pt ? "Por que o juro é tão alto?" : "Why is interest so high?"}
        </a>
      </nav>
      {/* Hidden instead of unmounted, so switching views keeps what was typed. */}
      <div hidden={why}>
        <Calculator />
      </div>
      <div hidden={!why}>
        <InterestReasons />
      </div>
    </div>
  );
}

const blank = { date: "", value: "", covers: "1" };
function Calculator() {
  const locale = useLocale(),
    { pt, num } = locale;
  const t = (en, br) => (pt ? br : en);
  const plain = (v, d) => num(v, d ?? (Number.isInteger(v) ? 0 : 2));
  const [form, setForm] = useState({
      type: "personal",
      bank: "Nubank",
      use: "phone",
      kind: "equal",
      first: "1",
      grace: "added",
      start: "",
      firstDate: "",
      principal: plain(2000),
      count: "30",
      installment: "155",
      paid: "12",
      contract: "",
      next: "",
      deposit: "",
      cdi: plain(rates.cdi),
      salary: plain(MINIMUM_NET),
    }),
    [rows, setRows] = useState([]),
    [batch, setBatch] = useState({ count: "", value: "" }),
    [touched, touch] = useState(false),
    [written, setWritten] = useState(pt);
  // Rewrite typed numbers when the page changes language, because 2.000 and 2,000 swap meanings.
  if (written !== pt) {
    const convert = (raw) => {
      const v = readAmount(raw, written);
      return Number.isFinite(v) ? plain(v) : raw;
    };
    setWritten(pt);
    setForm({
      ...form,
      ...Object.fromEntries(numeric.map((k) => [k, convert(form[k])])),
    });
    setRows(rows.map((r) => ({ ...r, value: convert(r.value) })));
    setBatch({ ...batch, value: convert(batch.value) });
  }
  const read = (raw) => readAmount(raw, pt);
  const values = Object.fromEntries(numeric.map((k) => [k, read(form[k])]));
  const typed = rows.map((r) => ({
    date: r.date,
    value: read(r.value),
    covers: read(r.covers),
  }));
  const custom = form.kind === "custom",
    count = Math.round(values.count) || 0;
  const loan = readLoan({
    ...values,
    kind: form.kind,
    first: Number(form.first),
    interestOnly: form.grace === "paid",
    start: form.start,
    firstDate: form.firstDate,
    rows: typed,
  });
  const cost = loan.error
    ? null
    : loanCost(loan.principal, loan.paid, loan.due);
  // Housing is left out: its installments carry monthly insurance and the debt follows the TR.
  const asked = form.type !== "home" && form.contract.trim() !== "",
    contract = readRate(form.contract) / 100;
  const contractRate =
    asked && cost && validContractRate(contract, cost.rate) ? contract : null;

  function change(key, value) {
    const next = { ...form, [key]: value };
    if (!["salary", "deposit", "cdi"].includes(key)) touch(true);
    // Housing usually has falling installments, so the related choices move together.
    if ((key === "type" || key === "use") && value === "home") {
      next.type = next.use = "home";
      if (next.kind === "equal") next.kind = "falling";
    } else if ((key === "type" || key === "use") && form[key] === "home") {
      if (key === "type") next.use = "something";
      else next.type = "other";
      if (next.kind === "falling") next.kind = "equal";
    }
    if (
      key === "type" &&
      value === "vehicle" &&
      !["car", "motorcycle"].includes(next.use)
    )
      next.use = "car";
    if (key === "kind" && value === "custom" && !rows.length) setRows([blank]);
    setForm(next);
  }
  const box = (key, mode = "decimal", extra) => (
    <input
      inputMode={mode}
      autoComplete="off"
      value={form[key]}
      onChange={(e) => change(key, e.target.value)}
      {...extra}
    />
  );
  const financed = ["home", "vehicle"].includes(form.type);
  const context = {
    ...locale,
    t,
    form,
    values,
    loan,
    cost,
    contractRate,
    cdi: yearlyCdi(form.cdi, values.cdi, rates.cdi),
    refused: asked && contractRate === null,
    box,
    plain,
    brl: (v, d = 0) => locale.money(v, "BRL", d),
    percent: (v, d = 2) => num(v * 100, d) + "%",
    span: (m) => duration(m, pt),
  };
  return (
    <>
      <header className="band">
        <div className="in">
          <h1>
            {t(
              "How much did this loan really cost you?",
              "Quanto esse empréstimo te custou de verdade?",
            )}
          </h1>
          <p style={{ marginTop: 10 }}>
            {t(
              "Don’t know the rate? No problem. With the amount you got and the installments, the page works it out.",
              "Não sabe a taxa? Sem problema. Com o valor que você pegou e as parcelas, a conta sai sozinha.",
            )}
          </p>
          <div className="top">
            <form className="form" onSubmit={(e) => e.preventDefault()}>
              {!touched && (
                <p className="small">
                  <strong>{t("Example:", "Exemplo preenchido:")}</strong>{" "}
                  {t(
                    "a R$2,000 phone in 30 installments. Replace it with your numbers.",
                    "celular de R$ 2.000 em 30 vezes. Troque pelos seus números.",
                  )}
                </p>
              )}
              <div className="g8">
                <Choice
                  icon="papel"
                  label={t("Type of loan", "Tipo de empréstimo")}
                  value={form.type}
                  set={(v) => change("type", v)}
                  options={Object.fromEntries(loanTypes(t))}
                />
                <Choice
                  icon="predio"
                  label={t("Bank", "Banco")}
                  value={form.bank}
                  set={(v) => change("bank", v)}
                  options={Object.fromEntries([
                    ...banks.map((b) => [b, b]),
                    ["", t("Another bank", "Outro banco")],
                  ])}
                />
                <Choice
                  icon="sacola"
                  label={t(
                    "What was the money for?",
                    "Para que foi o dinheiro?",
                  )}
                  value={form.use}
                  set={(v) => change("use", v)}
                  options={Object.fromEntries([
                    ["phone", t("Phone", "Celular")],
                    ["tv", t("TV or appliance", "TV ou eletrodoméstico")],
                    ["motorcycle", t("Motorcycle", "Moto")],
                    ["car", t("Car", "Carro")],
                    ["home", t("House or apartment", "Casa ou apartamento")],
                    ["trip", t("Trip or party", "Viagem ou festa")],
                    ["health", t("Health", "Saúde")],
                    ["bill", t("Bill or other debt", "Conta ou outra dívida")],
                    ["something", t("Something else", "Outra coisa")],
                  ])}
                />
                <Field
                  icon="moedas"
                  label={
                    financed
                      ? t("Amount financed", "Valor financiado")
                      : t("How much you received", "Quanto você recebeu")
                  }
                >
                  {box("principal")}
                </Field>
                <Field
                  icon="calend"
                  label={t("Number of installments", "Total de parcelas")}
                >
                  {box("count", "numeric")}
                </Field>
                {!custom && (
                  <Choice
                    icon="espera"
                    label={t(
                      "When is the first one due?",
                      "Quando vence a 1ª?",
                    )}
                    value={form.first}
                    set={(v) => change("first", v)}
                    options={Object.fromEntries(
                      Array.from({ length: 18 }, (_, i) => [
                        String(i + 1),
                        pt
                          ? i
                            ? i + 1 + " meses depois"
                            : "1 mês depois"
                          : i
                            ? i + 1 + " months later"
                            : "1 month later",
                      ]),
                    )}
                  />
                )}
                <Choice
                  icon="iguais"
                  label={t(
                    "How are the installments?",
                    "Como são as parcelas?",
                  )}
                  value={form.kind}
                  set={(v) => change("kind", v)}
                  options={Object.fromEntries([
                    ["equal", t("Always the same", "Sempre iguais")],
                    ["falling", t("Lower every month", "Diminuem todo mês")],
                    [
                      "custom",
                      t("They changed or I prepaid", "Mudaram ou antecipei"),
                    ],
                  ])}
                />
                {!custom && (
                  <>
                    <Field
                      icon="recibo"
                      label={
                        form.kind !== "falling"
                          ? t("Each installment", "Valor da parcela")
                          : values.paid > 0
                            ? t(
                                "Last installment you paid",
                                "Última parcela que pagou",
                              )
                            : t("First installment", "Valor da 1ª parcela")
                      }
                    >
                      {box("installment")}
                    </Field>
                    <Field
                      icon="certo"
                      label={t("How many already paid", "Quantas já pagou")}
                    >
                      {box("paid", "numeric")}
                    </Field>
                    {form.first !== "1" && (
                      <div className="larga">
                        <Choice
                          icon="porcento"
                          label={t(
                            "What do you pay before the first one?",
                            "O que você paga antes da 1ª parcela?",
                          )}
                          value={form.grace}
                          set={(v) => change("grace", v)}
                          options={Object.fromEntries([
                            [
                              "added",
                              t(
                                "Nothing, interest joins the debt",
                                "Nada, os juros entram na dívida",
                              ),
                            ],
                            [
                              "paid",
                              t(
                                "Only the interest, every month",
                                "Só os juros, todo mês",
                              ),
                            ],
                          ])}
                        />
                      </div>
                    )}
                  </>
                )}
                {form.type !== "home" && (
                  <Field
                    icon="porcento"
                    className="larga"
                    label={t(
                      "Monthly interest rate in the contract, not the CET (optional)",
                      "Juros ao mês no contrato, sem ser o CET (opcional)",
                    )}
                  >
                    {box("contract", "decimal", {
                      placeholder: t("E.g. 1.82", "Ex.: 1,82"),
                    })}
                  </Field>
                )}
              </div>
              <p className="small">
                {form.type === "home"
                  ? t(
                      "Amount financed is the price of the home minus the down payment. If the contract says SAC, installments fall every month. If it says Price, choose “Always the same”. ",
                      'Valor financiado é o preço da casa menos a entrada. Se o contrato diz SAC, a parcela diminui todo mês. Se diz Price, escolha "Sempre iguais". ',
                    )
                  : form.type === "vehicle"
                    ? t(
                        "Amount financed is the price of the vehicle minus the down payment. ",
                        "Valor financiado é o preço do veículo menos a entrada. ",
                      )
                    : t(
                        "Use the amount that reached your account, not the contract amount. ",
                        "Use o valor que caiu na sua conta, não o valor do contrato. ",
                      )}
                {!custom &&
                  t(
                    "Had a grace period? Under “When is the first one due?”, choose how many months until the first installment. If it was 45 or 60 days, choose 2 months.",
                    'Teve carência? Em "Quando vence a 1ª?", escolha quantos meses até a primeira parcela. Se foram 45 ou 60 dias, escolha 2 meses.',
                  )}
              </p>
              {custom && (
                <Payments
                  {...context}
                  {...{
                    change,
                    rows,
                    setRows,
                    batch,
                    setBatch,
                    read,
                    touch,
                    count,
                  }}
                  history={paymentHistory({
                    rows: typed,
                    start: form.start,
                    count,
                  })}
                />
              )}
              <p className="small" style={{ margin: "14px 0 0" }}>
                {t(
                  "Your numbers stay in your browser. They are not saved or sent.",
                  "Seus números ficam só no seu navegador. Não são salvos nem enviados.",
                )}
              </p>
            </form>
            <section className="poster" aria-live="polite">
              {cost ? (
                <Cost {...context} />
              ) : (
                <p className="err">{problem(loan, context)}</p>
              )}
            </section>
          </div>
        </div>
      </header>
      {cost && (
        <>
          <Days {...context} />
          <Goods {...context} />
          <Growth {...context} />
          <Saving {...context} />
          {form.type !== "other" && <Compare {...context} />}
          <Next {...context} />
        </>
      )}
    </>
  );
}

const loanTypes = (t) => [
  ["personal", t("Personal loan", "Empréstimo pessoal")],
  ["vehicle", t("Vehicle financing", "Financiamento de veículo")],
  ["inss", t("INSS payroll loan", "Consignado INSS")],
  ["public", t("Civil servant payroll loan", "Consignado servidor")],
  ["private", t("Private payroll loan (CLT)", "Consignado CLT")],
  ["home", t("Home financing", "Financiamento da casa")],
  ["other", t("Other", "Outro")],
];

function duration(m, pt) {
  const months = (n) =>
    pt
      ? n === 1
        ? "1 mês"
        : n + " meses"
      : n === 1
        ? "1 month"
        : n + " months";
  if (m < 24) return months(m);
  const years = Math.floor(m / 12) + (pt ? " anos" : " years");
  return m % 12 ? years + (pt ? " e " : " and ") + months(m % 12) : years;
}

function problem(loan, { t, form, values, brl }) {
  const { error, settled, count } = loan;
  return (
    {
      principal: ["home", "vehicle"].includes(form.type)
        ? t(
            "Enter the amount financed, without the down payment.",
            "Informe o valor financiado, sem a entrada.",
          )
        : t("Enter how much you received.", "Informe quanto você recebeu."),
      count: t(
        "Enter the number of installments in the contract (up to 600).",
        "Informe o total de parcelas do contrato (até 600).",
      ),
      installment: t(
        "Enter the installment amount.",
        "Informe o valor da parcela.",
      ),
      paid: t(
        `You marked ${settled} installments as paid, but the contract has ${count}.`,
        `Você marcou ${settled} parcelas pagas, mas o contrato tem ${count}.`,
      ),
      falling: t(
        `With falling installments, each one would have to be more than ${brl(values.principal / count, 2)}. Check the numbers or choose “Always the same”.`,
        `Com parcelas que diminuem, cada uma teria que ser maior que ${brl(values.principal / count, 2)}. Confira os números ou escolha “Sempre iguais”.`,
      ),
      low: t(
        `${count} installments of ${brl(values.installment, 2)} add up to less than you received. Check the numbers.`,
        `Com ${count} parcelas de ${brl(values.installment, 2)}, você devolveria menos do que pegou. Confira os números.`,
      ),
      rows: t(
        "Add at least one payment in step 2.",
        "Coloque pelo menos um pagamento no passo 2.",
      ),
      dates: t(
        "A payment is dated on or before the day you received the money.",
        "Tem pagamento com data igual ou anterior ao dia em que você pegou o dinheiro.",
      ),
      covered: t(
        `The payments cover ${settled} installments, but the contract has ${count}. Check “Covers how many?”.`,
        `Os pagamentos somam ${settled} parcelas, mas o contrato tem ${count}. Confira “Quitou quantas?”.`,
      ),
      next: t(
        "Step 3 is missing: enter the next installment.",
        "Falta o passo 3: coloque o valor da próxima parcela.",
      ),
    }[error] ??
    (loan.principal < [...loan.paid, ...loan.due].reduce((s, c) => s + c.v, 0)
      ? t(
          "The interest is too high to calculate. Check the amounts.",
          "O juro ficou alto demais para calcular. Confira os valores.",
        )
      : null) ??
    t(
      "The installments add up to less than you received. Check the amounts.",
      "As parcelas somam menos do que você recebeu. Confira os valores.",
    )
  );
}

function Payments({
  t,
  form,
  values,
  box,
  change,
  rows,
  setRows,
  batch,
  setBatch,
  read,
  touch,
  plain,
  brl,
  history,
  count,
}) {
  const edit = (i, key, value) => {
    touch(true);
    setRows(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  };
  const date = (key) => (
    <input
      type="date"
      value={form[key]}
      onChange={(e) => change(key, e.target.value)}
    />
  );
  const many = (key, mode, placeholder) => (
    <input
      inputMode={mode}
      autoComplete="off"
      placeholder={placeholder}
      value={batch[key]}
      onChange={(e) => setBatch({ ...batch, [key]: e.target.value })}
    />
  );
  function fill() {
    const n = Math.round(read(batch.count)),
      value = read(batch.value);
    if (!(n > 0 && n <= 600 && value > 0)) return;
    const kept = rows.filter((r) => read(r.value) > 0);
    const last = kept
      .map((r) => r.date)
      .filter(Boolean)
      .sort()
      .at(-1);
    const from = last
      ? addMonths(last, 1)
      : form.firstDate || (form.start ? addMonths(form.start, 1) : "");
    setRows([
      ...kept,
      ...Array.from({ length: n }, (_, i) => ({
        date: from && addMonths(from, i),
        value: plain(value, 2),
        covers: "1",
      })),
    ]);
    setBatch({ count: "", value: "" });
    touch(true);
  }
  const { list, dated, left, usual, incomplete } = history,
    due = values.next > 0 ? values.next : usual;
  return (
    <div>
      <h3 className="ps">{t("1. When it started", "1. Quando começou")}</h3>
      <p className="small">
        {t(
          "Optional, but it makes the result more accurate.",
          "Opcional, mas deixa a conta mais certa.",
        )}
      </p>
      <div className="g8 dois">
        <Field
          label={t("Day you received the money", "Dia em que pegou o dinheiro")}
        >
          {date("start")}
        </Field>
        <Field
          label={t("First installment due date", "Vencimento da 1ª parcela")}
        >
          {date("firstDate")}
        </Field>
      </div>
      <h3 className="ps">
        {t("2. What you already paid", "2. O que você já pagou")}
      </h3>
      <p className="small">
        {t(
          "Several equal payments? Fill this in and the page creates the rows.",
          "Pagou várias iguais? Preencha aqui e o site cria as linhas.",
        )}
      </p>
      <div className="g8 tres">
        <Field label={t("How many installments", "Quantas parcelas")}>
          {many("count", "numeric", t("E.g. 5", "Ex.: 5"))}
        </Field>
        <Field label={t("Amount of each", "Valor de cada uma")}>
          {many("value", "decimal", t("E.g. 155.00", "Ex.: 155,00"))}
        </Field>
        <button type="button" onClick={fill}>
          {t("Create the rows", "Criar as linhas")}
        </button>
      </div>
      <p className="small">
        {t(
          "Paid a different amount or prepaid? Use one row per payment. If one payment settled 3 installments, type 3 under “Covers how many?”. Paid only interest during the grace period? Type 0.",
          "Pagou um valor diferente ou adiantou? Use uma linha para cada pagamento. Se um pagamento só quitou 3 parcelas, coloque 3 em “Quitou quantas?”. Pagou só os juros durante a carência? Coloque 0.",
        )}
      </p>
      <div className="row h">
        <span>{t("Payment date", "Dia do pagamento")}</span>
        <span>{t("Amount paid", "Valor pago")}</span>
        <span>{t("Covers how many?", "Quitou quantas?")}</span>
        <span />
      </div>
      <div id="rows">
        {rows.map((r, i) => (
          <div className="row" key={i}>
            <label className="inteira">
              <span>{t("Payment date", "Dia do pagamento")}</span>
              <input
                type="date"
                value={r.date}
                aria-label={t("Date, row ", "Data, linha ") + (i + 1)}
                onChange={(e) => edit(i, "date", e.target.value)}
              />
            </label>
            <label>
              <span>{t("Amount paid", "Valor pago")}</span>
              <input
                inputMode="decimal"
                value={r.value}
                aria-label={t("Amount, row ", "Valor, linha ") + (i + 1)}
                onChange={(e) => edit(i, "value", e.target.value)}
              />
            </label>
            <label>
              <span>{t("Covers how many?", "Quitou quantas?")}</span>
              <input
                inputMode="numeric"
                value={r.covers}
                aria-label={
                  t(
                    "Installments covered, row ",
                    "Quitou quantas parcelas, linha ",
                  ) +
                  (i + 1)
                }
                onChange={(e) => edit(i, "covers", e.target.value)}
              />
            </label>
            <button
              type="button"
              className="lite"
              aria-label={t("Remove row ", "Remover linha ") + (i + 1)}
              onClick={() => setRows(rows.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          margin: "10px 0 0",
        }}
      >
        <button
          type="button"
          className="lite"
          onClick={() => setRows([...rows, blank])}
        >
          {t("Add a payment", "Adicionar um pagamento")}
        </button>
        <button
          type="button"
          className="lite"
          onClick={() => {
            setRows([blank]);
            change("next", "");
          }}
        >
          {t("Clear all", "Apagar tudo")}
        </button>
      </div>
      <p className="small" style={{ margin: "10px 0 0" }}>
        {incomplete
          ? t(
              "To use dates, fill in the day you received the money and the date of every payment. For now, one payment a month is assumed.",
              "Para usar as datas, preencha o dia em que pegou o dinheiro e a data de todos os pagamentos. Por enquanto, estou contando um pagamento por mês.",
            )
          : dated
            ? t("Using the payment dates.", "Usando as datas dos pagamentos.")
            : ""}
      </p>
      <h3 className="ps">
        {t("3. What is still due", "3. O que ainda falta pagar")}
      </h3>
      <p style={{ margin: "0 0 10px" }}>
        {!list.length
          ? t(
              "First, fill in what you already paid.",
              "Primeiro, preencha o que você já pagou.",
            )
          : left < 0
            ? t(
                "There are too many installments in step 2.",
                "Tem parcela a mais no passo 2.",
              )
            : left === 0
              ? t(
                  "Nothing. You have paid them all.",
                  "Nada. Você já pagou todas.",
                )
              : t(
                  `${left} of ${count} installments are left. `,
                  `Faltam ${left} de ${count} parcelas. `,
                ) +
                (due
                  ? t(
                      `Counting ${left} of ${brl(due, 2)}. If it is another amount, correct it here:`,
                      `Estou contando ${left} de ${brl(due, 2)}. Se for outro valor, corrija aqui:`,
                    )
                  : t(
                      "How much is each one? Check your next bill or the bank’s app:",
                      "Quanto é cada uma? Veja no próximo boleto ou no aplicativo do banco:",
                    ))}
      </p>
      {list.length > 0 && left > 0 && (
        <div className="g8 dois">
          <Field label={t("Next installment", "Valor da próxima parcela")}>
            {box("next", "decimal", {
              placeholder: usual
                ? brl(usual, 2) + t(" (most common)", " (a mais comum)")
                : t("Check your next bill", "Veja no próximo boleto"),
            })}
          </Field>
        </div>
      )}
    </div>
  );
}

// Two towers in proportion. On wide screens they grow to match the column beside them.
function Towers({ t, brl, form, loan, cost, side }) {
  const [height, setHeight] = useState(340),
    ref = useRef(null),
    tries = useRef(0);
  const { principal } = loan,
    { total, interest } = cost;
  const fit = () => {
    const wide = innerWidth > 820 && side.current?.offsetHeight;
    if (!wide) return setHeight(340);
    const gap = wide - ref.current.offsetHeight;
    if (Math.abs(gap) >= 1 && tries.current++ < 4)
      setHeight((h) => Math.max(200, h + gap));
  };
  const restart = () => {
    tries.current = 0;
    fit();
  };
  useEffect(restart, [principal, total, form.use, t("en", "pt")]);
  useEffect(fit, [height]);
  useEffect(() => {
    const observer = new ResizeObserver(restart);
    observer.observe(side.current);
    return () => observer.disconnect();
  }, []);
  const low = (height * principal) / total,
    high = height - low;
  const block = (className, size, label, v) => (
    <>
      {size < 84 && (
        <div className="solta">
          {label}
          <strong>{brl(v)}</strong>
        </div>
      )}
      <div
        className={"bl " + className}
        style={
          size < 84
            ? { height: Math.max(3, size), padding: 0 }
            : { height: size }
        }
      >
        {size >= 84 && (
          <>
            {label}
            <strong>{brl(v)}</strong>
          </>
        )}
      </div>
    </>
  );
  const got = t("What you got", "O que você pegou"),
    base = block("", low, got, principal);
  const caption = ["phone", "tv", "trip"].includes(form.use)
    ? t("Paying cash", "Se pagasse à vista")
    : ["home", "car", "motorcycle"].includes(form.use)
      ? t("What you financed", "O que você financiou")
      : got;
  return (
    <div className="torres" ref={ref}>
      <div className="torre">
        {base}
        <p>
          {caption}
          <strong>{brl(principal)}</strong>
        </p>
      </div>
      <div className="torre">
        {interest >= 0.5 &&
          block("j", high, t("Interest and fees", "Juros e taxas"), interest)}
        {base}
        <p>
          {t("With the loan", "Com o empréstimo")}
          <strong>{brl(total)}</strong>
        </p>
      </div>
    </div>
  );
}

function Cost(context) {
  const { t, brl, percent, span, form, loan, cost } = context;
  const { contractRate, refused } = context;
  const [copied, setCopied] = useState(false),
    side = useRef(null);
  const { principal } = loan,
    { total, interest } = cost;
  const over = cost.remaining <= 0.005,
    times = total / principal,
    whole = Math.floor(times + 1e-6),
    extra = total - whole * principal;
  const bought = {
    phone: ["phone", "O celular"],
    tv: ["purchase", "A compra"],
    trip: ["trip", "A viagem"],
  }[form.use];
  const financed = {
    motorcycle: ["motorcycle", "na moto"],
    car: ["car", "no carro"],
    home: ["home", "na casa"],
  }[form.use];
  const A = brl(principal),
    T = brl(total);
  const heading = bought
    ? t(
        `The ${A} ${bought[0]} ${over ? "cost" : "will cost"} ${T}`,
        `${bought[1]} de ${A} ${over ? "saiu" : "vai sair"} por ${T}`,
      )
    : financed
      ? t(
          `The ${A} financed for the ${financed[0]} ${over ? "became" : "will become"} ${T}`,
          `Os ${A} financiados ${financed[1]} ${over ? "viraram" : "vão virar"} ${T}`,
        )
      : t(
          `You got ${A} and ${over ? "paid" : "will pay"} ${T}`,
          `Você pegou ${A} e ${over ? "pagou" : "vai pagar"} ${T}`,
        );
  const meaning =
    form.use === "phone" && whole >= 2
      ? t(
          `That money could buy ${whole} phones like it${extra >= 1 ? `, with ${brl(extra)} left over` : ""}.`,
          `Com esse dinheiro, dava para comprar ${whole} celulares iguais${extra >= 1 ? ` e ainda sobravam ${brl(extra)}` : ""}.`,
        )
      : times >= 4
        ? t(
            `More than ${whole} times what you got.`,
            `É mais de ${whole} vezes o que você pegou.`,
          )
        : times > 3
          ? t(
              "More than triple what you got.",
              "É mais que o triplo do que você pegou.",
            )
          : times > 2
            ? t(
                "More than double what you got.",
                "É mais que o dobro do que você pegou.",
              )
            : times >= 1.5
              ? t(
                  "You pay it all back, plus at least half of it again.",
                  "Você devolve tudo e ainda paga pelo menos metade de novo.",
                )
              : t(
                  `That is ${brl(interest)} more than you got.`,
                  `São ${brl(interest)} a mais do que você pegou.`,
                );
  const waiting = !cost.paid && loan.due[0]?.t > 1.5;
  const owed = payoff(
    loan.due,
    waiting ? loan.due[0].t : cost.last,
    contractRate ?? cost.rate,
  );
  const plan = savingPlan(context);
  async function copy() {
    const lines = [
      t("My loan X-ray", "Raio-x do meu empréstimo"),
      t(
        `I got ${A} and will pay back ${T}.`,
        `Peguei ${A} e vou devolver ${T}.`,
      ),
      t(
        `Interest and fees: ${brl(interest)} (${percent(cost.rate)} a month, ${percent(cost.yearly, 0)} a year).`,
        `Juros e taxas: ${brl(interest)} (${percent(cost.rate)} ao mês, ${percent(cost.yearly, 0)} ao ano).`,
      ),
      t(
        `I have paid ${brl(cost.paid)}, of which ${brl(cost.interestPaid)} was interest and fees.`,
        `Já paguei ${brl(cost.paid)}, sendo ${brl(cost.interestPaid)} de juros e taxas.`,
      ),
      plan.months &&
        !plan.urgent &&
        t(
          `Saving ${brl(plan.deposit)} a month, I would have it in ${span(plan.months)}.`,
          `Guardando ${brl(plan.deposit)} por mês, eu juntava em ${span(plan.months)}.`,
        ),
    ];
    try {
      await navigator.clipboard.writeText(lines.filter(Boolean).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }
  const split = (label, v, className, info) => (
    <div className={"pg " + className}>
      <b>
        <span>
          {label}
          {info}
        </span>
        <span>{brl(v)}</span>
      </b>
      <i style={{ width: Math.max(1, (v / cost.paid) * 100) + "%" }} />
    </div>
  );
  return (
    <div>
      <h2>{heading}</h2>
      <p id="r2">{meaning}</p>
      <div className="quadro">
        <Towers {...context} side={side} />
        <div id="dir" ref={side}>
          <p style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>
            {t(
              "What you pay on top, just in interest and fees:",
              "Você paga a mais, só de juros e taxas:",
            )}
          </p>
          <div className="big">
            {brl(interest)}
            <Explain
              title={t("Interest and fees", "Juros e taxas")}
              get={() => loanInterestExplanation({ cost, principal, t })}
            />
          </div>
          <div className="pago">
            {cost.paid > 0 ? (
              <>
                <h3>
                  {over
                    ? t("You have paid it all", "Você já pagou tudo")
                    : t(
                        `You have paid ${loan.settled} of ${loan.count} installments`,
                        `Você já pagou ${loan.settled} de ${loan.count} parcelas`,
                      )}
                  {t(
                    `. That was ${brl(cost.paid)}:`,
                    `. Foram ${brl(cost.paid)}:`,
                  )}
                </h3>
                {split(
                  t("Became interest and fees", "Virou juros e taxas"),
                  cost.interestPaid,
                  "j",
                  <Explain
                    title={t("Became interest and fees", "Virou juros e taxas")}
                    get={() => paidInterestExplanation({ cost, principal, t })}
                  />,
                )}
                {split(
                  t("Reduced your debt", "Diminuiu sua dívida"),
                  Math.max(0, cost.paid - cost.interestPaid),
                  "",
                )}
              </>
            ) : (
              <h3>
                {t(
                  "You have not paid any installment yet.",
                  "Você ainda não pagou nenhuma parcela.",
                )}
              </h3>
            )}
            {!over && (
              <>
                <div className="quita">
                  <span>
                    {waiting
                      ? t(
                          "When the first one is due, you will owe about",
                          "Quando a 1ª parcela vencer, você vai dever cerca de",
                        )
                      : t(
                          "To pay it off now, about",
                          "Para quitar agora, cerca de",
                        )}
                    <Explain
                      title={t("Payoff amount", "Valor para quitar")}
                      get={() =>
                        payoffExplanation({
                          due: loan.due,
                          owed,
                          rate: contractRate ?? cost.rate,
                          own: contractRate !== null,
                          percent,
                          t,
                        })
                      }
                    />
                  </span>
                  <b>{brl(owed)}</b>
                </div>
                {refused && (
                  <p>
                    {t(
                      `The contract rate you typed was not used. It has to be the monthly rate, and it cannot be higher than ${percent(cost.rate)}, the full cost of this loan per month.`,
                      `A taxa do contrato que você digitou não foi usada. Ela precisa ser a taxa ao mês e não pode passar de ${percent(cost.rate)}, o custo total deste empréstimo por mês.`,
                    )}
                  </p>
                )}
                <p>
                  {form.type === "home"
                    ? t(
                        "Ask the bank for the exact amount: the TR and insurance change it.",
                        "Peça o valor exato ao banco: a TR e o seguro mudam essa conta.",
                      )
                    : contractRate !== null
                      ? t(
                          `Uses the contract rate you typed, ${percent(contractRate)} a month. Ask the bank for the exact amount.`,
                          `Usa a taxa do contrato que você digitou, ${percent(contractRate)} ao mês. Peça o valor exato ao banco.`,
                        )
                      : t(
                          "The bank may ask for a few percent more, because tax, fees and insurance added to the loan are not discounted. For a closer number, type the contract rate in the form. Ask the bank for the exact amount.",
                          "O banco pode pedir um pouco mais, porque imposto, tarifas e seguro somados ao empréstimo não entram no desconto. Para chegar mais perto, coloque a taxa do contrato no formulário. Peça o valor exato ao banco.",
                        )}
                </p>
                {waiting && (
                  <p>
                    {t(
                      "You pay nothing during the grace period, but interest keeps running.",
                      "Na carência você não paga, mas o juro continua correndo.",
                    )}
                  </p>
                )}
                {cost.paid > 0 && cost.balance > principal + 1 && (
                  <p>
                    {t(
                      "You still owe more than you got: what you paid so far has not covered the interest.",
                      "Você ainda deve mais do que pegou: o que pagou até agora não cobriu os juros.",
                    )}
                  </p>
                )}
                <p>
                  {t(
                    `If you go to the end, another ${brl(cost.remaining)} leaves your pocket.`,
                    `Se for até o fim, ainda saem ${brl(cost.remaining)} do seu bolso.`,
                  )}
                </p>
                {loan.graceInterest > 0 && (
                  <p>
                    {t(
                      `During the grace period, interest alone comes to about ${brl(loan.graceInterest, 2)} a month. If your bill is very different, check the numbers.`,
                      `Na carência, só de juros, a conta dá cerca de ${brl(loan.graceInterest, 2)} por mês. Se o seu boleto for bem diferente, confira os números.`,
                    )}
                  </p>
                )}
                {form.type === "home" && (
                  <p>
                    {t(
                      "The real total is usually higher: the TR index adjusts the debt and insurance changes with age.",
                      "O total real costuma ser maior: a TR corrige a dívida e o seguro muda com a idade.",
                    )}
                  </p>
                )}
              </>
            )}
          </div>
          <button type="button" onClick={copy}>
            {copied
              ? t("Copied", "Copiado")
              : t("Copy summary", "Copiar resumo")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Days({ t, num, brl, box, form, values, loan, cost }) {
  const result = installmentDays({
    price: loan.principal,
    total: cost.total,
    salary: values.salary,
  });
  const days = (n) =>
    num(n) + " " + (n === 1 ? t("day", "dia") : t("days", "dias"));
  const thing = {
    phone: ["this phone", "esse celular"],
    tv: ["this purchase", "essa compra"],
    trip: ["this trip", "essa viagem"],
    motorcycle: ["this motorcycle", "essa moto"],
    car: ["this car", "esse carro"],
    home: ["this home", "essa casa"],
  }[form.use] || ["this loan", "esse empréstimo"];
  const product = ["phone", "tv", "motorcycle", "car", "home"].includes(
    form.use,
  )
    ? t("to pay for the product", "para pagar o produto")
    : t("to pay back what you got", "para pagar o que pegou");
  const block = (n, amount, text, className = "") => (
    <div
      className={"seg " + className}
      style={{
        minHeight: Math.max(
          104,
          (amount / Math.max(loan.principal, cost.total)) * 290,
        ),
      }}
    >
      <b>
        {className && "+ "}
        {days(n)}
      </b>
      <em>
        {t("of pay", "de salário")}
        <br />
        {text}
      </em>
    </div>
  );
  return (
    <section className="band" id="dias">
      <div className="in">
        <h2>
          {t(
            `How many days of pay does ${thing[0]} take?`,
            `Quantos dias de salário custa ${thing[1]}?`,
          )}
        </h2>
        <label className="sal">
          {t("Your monthly take-home pay", "Quanto cai na sua conta por mês")}
          {box("salary")}
        </label>
        <p
          className="fonte"
          style={{ margin: "8px 0 0", border: 0, padding: 0 }}
        >
          {t(
            "Starts at Brazil’s 2027 minimum wage after INSS (R$1,612.28). Type yours.",
            "Começa no salário mínimo de 2027 já sem o INSS (R$ 1.612,28). Coloque o seu.",
          )}
        </p>
        {result ? (
          <div>
            <div className="dl">
              <div>
                <div className="bar">
                  {block(result.cashDays, loan.principal, product)}
                </div>
                <span>
                  {["health", "bill", "something"].includes(form.use)
                    ? t("Without interest", "Sem juros")
                    : t("Paying cash", "À vista")}
                </span>
                <small>{brl(loan.principal)}</small>
              </div>
              <div>
                <b className="tot">
                  {days(result.totalDays)}
                  <small style={{ display: "block" }}>
                    {t("of pay in total", "de salário no total")}
                  </small>
                </b>
                <div className="bar">
                  {result.extraDays > 0 &&
                    block(
                      result.extraDays,
                      cost.interest,
                      t("just to pay interest", "só para pagar juros"),
                      "jr",
                    )}
                  {block(result.cashDays, loan.principal, product)}
                </div>
                <span>
                  {t(
                    `In ${loan.count} installments`,
                    `Em ${loan.count} parcelas`,
                  )}
                </span>
                <small>{brl(cost.total)}</small>
              </div>
            </div>
            {result.cashDays + result.extraDays !== result.totalDays && (
              <p className="fonte">
                {t(
                  "Each amount is rounded separately, so the sum differs from the total by one day.",
                  "Cada valor é arredondado separadamente. Por isso, a soma difere do total em um dia.",
                )}
              </p>
            )}
            <div id="dn">+ {days(result.extraDays)}</div>
            <p id="df">
              {result.extraDays
                ? t(
                    "of pay, only because of interest.",
                    "de salário a mais, só por causa dos juros.",
                  )
                : cost.interest >= 0.005
                  ? t(
                      "more. Here, interest is less than half a day of pay.",
                      "a mais. Aqui os juros não chegam a meio dia de salário.",
                    )
                  : t(
                      "more. There is no interest here.",
                      "a mais. Não há juros nesta conta.",
                    )}
              {result.extraDays >= 365 &&
                t(
                  ` That is about ${num(result.extraDays / 365, 1)} years.`,
                  ` São cerca de ${num(result.extraDays / 365, 1)} anos.`,
                )}
            </p>
          </div>
        ) : (
          <p className="fonte">
            {t(
              "Enter your pay to see the days.",
              "Preencha o seu salário para ver os dias.",
            )}
          </p>
        )}
        <p className="fonte">
          {t(
            "Calendar days: 12 salaries divided by 365, without the 13th salary. Interest includes fees and insurance in the installment. No inflation or pay raises. 2027 minimum wage: ",
            "Dias corridos: 12 salários divididos por 365, sem o 13º. Os juros incluem tarifas e seguros que vêm na parcela. Valores sem inflação nem reajuste de salário. Mínimo de 2027: ",
          )}
          <a href="https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13219.htm">
            {t("Decree 13,219", "Decreto 13.219")}
          </a>
          .
        </p>
      </div>
    </section>
  );
}

function Goods({ t, num, brl, cost }) {
  const years = cost.interest / FOOD >= 24;
  const list = [
    [
      "carro",
      69990,
      t("new economy car", "carro popular zero km"),
      t("new economy cars", "carros populares zero km"),
    ],
    [
      "moto",
      22531,
      t("new CG 160 motorcycle", "moto CG 160 zero km"),
      t("new CG 160 motorcycles", "motos CG 160 zero km"),
    ],
    [
      "geladeira",
      2700,
      t("two-door fridge", "geladeira duplex"),
      t("two-door fridges", "geladeiras duplex"),
    ],
    [
      "tv",
      2100,
      t("50-inch TV", "TV de 50 polegadas"),
      t("50-inch TVs", "TVs de 50 polegadas"),
    ],
    years
      ? [
          "comida",
          FOOD * 12,
          t("year of food for 1 person", "ano de comida para 1 pessoa"),
          t("years of food for 1 person", "anos de comida para 1 pessoa"),
        ]
      : [
          "comida",
          FOOD,
          t("month of food for 1 person", "mês de comida para 1 pessoa"),
          t("months of food for 1 person", "meses de comida para 1 pessoa"),
        ],
    [
      "bomba",
      TANK,
      t("full tank of gasoline", "tanque cheio de gasolina"),
      t("full tanks of gasoline", "tanques cheios de gasolina"),
    ],
    [
      "botijao",
      GAS,
      t("cooking gas cylinder", "botijão de gás"),
      t("cooking gas cylinders", "botijões de gás"),
    ],
  ]
    .map(([icon, price, one, many]) => ({
      icon,
      price,
      one,
      many,
      n: Math.floor(cost.interest / price + 1e-9),
    }))
    .filter(
      (g) =>
        g.n >= 1 && (g.n <= 60 || g.icon === "comida" || g.icon === "carro"),
    )
    .slice(0, 4);
  if (!list.length) return null;
  return (
    <section className="band paper">
      <div className="in">
        <h2>
          {t(
            `The ${brl(cost.interest)} in interest could buy ${list.length > 1 ? "one of these" : "this"}:`,
            `Com os ${brl(cost.interest)} de juros, dava para comprar ${list.length > 1 ? "uma destas opções" : "isto"}:`,
          )}
        </h2>
        <div className="cd">
          {list.map((g) => (
            <div key={g.icon}>
              <Icon id={g.icon + "-g"} />
              <b>{num(g.n)}</b>
              <span>{g.n === 1 ? g.one : g.many}</span>
              <small>
                {t("about ", "cerca de ")}
                {brl(g.price)}{" "}
                {g.icon === "comida"
                  ? years
                    ? t("a year", "por ano")
                    : t("a month", "por mês")
                  : g.n > 1
                    ? t("each", "cada")
                    : ""}
              </small>
            </div>
          ))}
        </div>
        <Source>
          {t(
            "cooking gas at R$116.06 and gasoline at R$6.45, 50-liter tank, ",
            "gás a R$ 116,06 e gasolina a R$ 6,45, tanque de 50 litros, ",
          )}
          <a href={FUEL}>
            {t("ANP, December 13 to 19, 2026", "ANP, 13 a 19/12/2026")}
          </a>
          {t(
            ". Month of food, basic items for one adult, ",
            ". Mês de comida, alimentos básicos para um adulto, ",
          )}
          <a href="https://www.dieese.org.br/analisecestabasica/2026/202611cestabasica.pdf">
            {t("Dieese, November 2026", "Dieese, novembro de 2026")}
          </a>
          {t(
            " (our average of the 27 capitals, not a supermarket’s ready-made basket). Car, Fiat Mobi or Renault Kwid on sale in December 2026, via ",
            " (média nossa das 27 capitais, não é a cesta pronta do mercado). Carro, Fiat Mobi ou Renault Kwid em promoção em dezembro de 2026, via ",
          )}
          <a href="https://www.tnh1.com.br/noticia/nid/carros-mais-baratos-do-brasil-custam-ainda-menos-em-dezembro-veja-lista/">
            TNH1
          </a>
          {t(
            ". Motorcycle, CG 160 Start, Fipe table of December 2026, via ",
            ". Moto, CG 160 Start, Tabela Fipe de dezembro de 2026, via ",
          )}
          <a href="https://theriders.com.br/honda-cg-160-2027-veja-quanto-custa-cada-versao-e-o-que-mudou-na-linha/">
            The Riders
          </a>
          {t(
            ". TV and fridge: approximate online prices, December 2026.",
            ". TV e geladeira: preço aproximado em lojas online, dezembro de 2026.",
          )}
        </Source>
      </div>
    </section>
  );
}

// "cdi" is null when the field has an invalid entry. Nothing that depends on it is shown then.
function Growth({ t, brl, percent, cdi, cost }) {
  const points = [0, 3, 6, 9, 12].map((m) => [
    m,
    100 * (1 + cost.rate) ** m,
    ...(cdi === null ? [] : [100 * (1 + cdi) ** (m / 12)]),
  ]);
  const top = Math.max(...points[4].slice(1));
  return (
    <section className="band">
      <div className="in">
        <h2>
          {t(
            `What does ${percent(cost.rate)} a month mean?`,
            `O que quer dizer ${percent(cost.rate)} ao mês?`,
          )}
          <Explain
            title={t("Monthly rate", "Taxa ao mês")}
            get={() => loanRateExplanation({ cost, percent, t })}
          />
        </h2>
        <p style={{ marginTop: 10 }}>
          {t(
            `Every R$100 you owe grows by ${brl(100 * cost.rate, 2)} in the first month. The next month, interest is charged on the larger amount. In a year, it comes to ${percent(cost.yearly, 0)}.`,
            `Cada R$ 100 que você deve cresce ${brl(100 * cost.rate, 2)} no primeiro mês. No outro mês, o juro é cobrado sobre o valor já aumentado. Em um ano, dá ${percent(cost.yearly, 0)}.`,
          )}
        </p>
        <div className="chave">
          <span>
            <i />
            {t("Your debt, paying nothing", "Sua dívida, sem pagar nada")}
          </span>
          {cdi !== null && (
            <span>
              <i />
              {t("The same money in savings", "O mesmo dinheiro na caixinha")}
            </span>
          )}
        </div>
        <div className="cresce">
          {points.map(([m, ...pair]) => (
            <div className="col" key={m}>
              {pair.map((v, i) => (
                <span key={i}>
                  {brl(v)}
                  <i style={{ height: (v / top) * 262 }} />
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="eixo">
          {points.map(([m]) => (
            <div key={m}>
              {m ? t(m + " months", m + " meses") : t("Today", "Hoje")}
            </div>
          ))}
        </div>
        <Source>
          {t(
            "the debt rate comes from the numbers you typed. Savings at 100% of the CDI, 13.65% a year in December 2026, before tax (",
            "a taxa da dívida é calculada com os números que você preencheu. Caixinha a 100% do CDI, de 13,65% ao ano em dezembro de 2026, antes do imposto (",
          )}
          <a href={CDI_SOURCE}>{t("Central Bank", "Banco Central")}</a>).
        </Source>
      </div>
    </section>
  );
}

function savingPlan({ form, values, loan, cost, cdi }) {
  const average =
    form.kind === "equal" ? values.installment : cost.total / loan.count;
  const deposit = values.deposit > 0 ? values.deposit : average;
  return {
    average,
    deposit,
    months: cdi === null ? null : monthsToSave(loan.principal, deposit, cdi),
    term: Math.max(
      loan.count,
      Math.round(Math.max(...[...loan.paid, ...loan.due].map((c) => c.t))),
    ),
    urgent: ["health", "bill"].includes(form.use),
  };
}
function Saving(context) {
  const { t, brl, span, box, form, loan, cost, cdi, plain } = context;
  const { average, deposit, months, term, urgent } = savingPlan(context);
  const home = form.use === "home",
    vehicle = ["car", "motorcycle"].includes(form.use);
  const frames =
    months && !urgent
      ? savingFrames({
          principal: loan.principal,
          deposit,
          months,
          term,
          cdi,
          rate: cost.rate,
          flows: [...loan.paid, ...loan.due],
          total: cost.total,
        })
      : [];
  const steps = useSteps(
    frames.length,
    4200,
    [loan.principal, deposit, months, term, cost.total, form.use].join(),
  );
  const f = frames[steps.step],
    top = Math.max(loan.principal, ...frames.map((x) => x.debt)) * 1.08;
  const icon =
    ({ car: "carro", motorcycle: "moto", tv: "tv", home: "chave" }[form.use] ||
      "sacola") + "-g";
  const buys = icon !== "sacola-g" || form.use === "phone";
  const P = brl(loan.principal);
  const story =
    f &&
    (f.t === 0
      ? t(
          `One borrows ${P} and ${buys ? "buys" : "uses the money"} now. The other starts saving ${brl(deposit)} a month.`,
          `Um pega ${P} emprestado e já ${buys ? "compra" : "usa o dinheiro"}. O outro começa a guardar ${brl(deposit)} por mês.`,
        )
      : f.bought && f.over && months === term
        ? t(
            `Both finish together. The loan cost ${brl(cost.total)}.`,
            `Os dois terminam juntos. O empréstimo custou ${brl(cost.total)}.`,
          )
        : f.t === months
          ? t(
              `The saver has it all and pays cash. ${f.over ? "The loan had already ended." : `The other still owes ${brl(f.debt)}.`}`,
              `Quem guardou juntou tudo e paga à vista. ${f.over ? "O empréstimo já tinha acabado." : `O outro ainda deve ${brl(f.debt)}.`}`,
            )
          : f.over
            ? t(
                `Only now does the loan end. It cost ${brl(cost.total)}.${f.bought ? "" : ` The saver already has ${brl(f.saved)}.`}`,
                `Só agora o empréstimo acaba. Custou ${brl(cost.total)}.${f.bought ? "" : ` Quem guarda já tem ${brl(f.saved)}.`}`,
              )
            : t(
                `The saver already has ${brl(f.saved)}. The other still owes ${brl(f.debt)}.`,
                `Quem guarda já tem ${brl(f.saved)}. O outro ainda deve ${brl(f.debt)}.`,
              ));
  return (
    <section className="band paper">
      <div className="in">
        <h2>
          {cdi === null
            ? t(
                "Correct the CDI to see how long saving takes",
                "Corrija o CDI para ver em quanto tempo você junta",
              )
            : !months
              ? t(
                  "At this amount, saving up would take too long",
                  "Guardando esse valor, demoraria demais para juntar",
                )
              : urgent
                ? t(
                    "Couldn’t wait? Then look ahead to next time",
                    "Não dava para esperar? Então olhe para a próxima vez",
                  )
                : t(
                    `Saving ${brl(deposit)} a month, you would have it all in ${span(months)}`,
                    `Guardando ${brl(deposit)} por mês, você juntava tudo em ${span(months)}`,
                  )}
        </h2>
        <p style={{ margin: "10px 0 20px" }}>
          {cdi === null
            ? t(
                "The CDI field is just below.",
                "O campo do CDI está logo abaixo.",
              )
            : !months
              ? t(
                  "Try a higher monthly amount.",
                  "Tente aumentar o valor guardado por mês.",
                )
              : urgent
                ? t(
                    `In an emergency, comparing with savings is unfair: you needed the money right away. A reserve helps. Saving ${brl(deposit)} a month after paying this off, in ${span(months)} you would have ${P} for the next squeeze.`,
                    `Em emergência, comparar com investimento não é justo: você precisava do dinheiro na hora. O que ajuda é ter reserva. Guardando ${brl(deposit)} por mês depois de quitar, em ${span(months)} você teria ${P} para o próximo aperto.`,
                  )
                : home
                  ? t(
                      "But a home is different: while you save, you pay rent, and the price may rise. Use this only as a reference. A larger down payment and prepaying when you can usually help.",
                      "Mas casa é diferente: enquanto junta, você paga aluguel, e o imóvel pode subir de preço. Use só como referência. O que costuma ajudar é dar uma entrada maior e amortizar quando sobrar dinheiro.",
                    )
                  : vehicle
                    ? t(
                        "That is the amount financed, owing nothing to anyone. If you needed the vehicle to work, the math changes: the income it brings also counts.",
                        "Seria o valor financiado, sem dever nada a ninguém. Se você precisava do veículo para trabalhar, a conta muda: a renda que ele traz também entra.",
                      )
                    : t(
                        `That is the cash price, owing nothing to anyone. Keep saving for ${span(term)}, the length of the loan, and you would have about ${brl(saved(deposit, term, cdi))}.`,
                        `Era o preço à vista, sem dever nada a ninguém. E se continuasse guardando por ${span(term)}, o prazo do empréstimo, teria cerca de ${brl(saved(deposit, term, cdi))} na caixinha.`,
                      )}
        </p>
        <div className="hist" id="jb" ref={steps.ref} hidden={!f}>
          {f && (
            <>
              <p className="mes">
                <Icon id="calend" />
                <span>
                  {f.t
                    ? t("After ", "Depois de ") + span(f.t)
                    : t("Today", "Hoje")}
                </span>
              </p>
              <p id="jf">{story}</p>
              <div className="palco duo">
                <div>
                  <h3>{t("The saver", "Quem guarda")}</h3>
                  <div className="cx">
                    <i
                      className="ok"
                      style={{ height: (f.saved / top) * 100 + "%" }}
                    />
                    <b
                      style={{
                        bottom: (loan.principal / top) * 100 - 0.8 + "%",
                      }}
                    />
                    <span
                      className={"ganha" + (f.bought ? " tem" : "")}
                      id="jg"
                    >
                      <Icon id={icon} />
                    </span>
                  </div>
                  <span>
                    {f.bought
                      ? t("Paid cash", "Pagou à vista")
                      : t("Saved so far", "Já juntou")}
                  </span>
                  <em>{brl(f.saved)}</em>
                  <small>
                    {f.bought
                      ? t("Took ", "Levou ") + span(months)
                      : t(
                          `Saves ${brl(deposit)} a month${home ? ", besides rent" : ""}`,
                          `Guarda ${brl(deposit)} por mês${home ? ", fora o aluguel" : ""}`,
                        )}
                  </small>
                </div>
                <div>
                  <h3>{t("The borrower", "Quem deve")}</h3>
                  <div className="cx">
                    <i style={{ height: (f.debt / top) * 100 + "%" }} />
                    <span
                      className={
                        "ganha tem" + (f.debt / top > 0.6 ? " covered" : "")
                      }
                    >
                      <Icon id={icon} />
                    </span>
                  </div>
                  <span>
                    {f.over
                      ? t("Paid in total", "Pagou no total")
                      : t("Still owes", "Ainda deve")}
                  </span>
                  <em>{brl(f.over ? cost.total : f.debt)}</em>
                  <small>
                    {f.over
                      ? t("Took ", "Levou ") + span(term)
                      : t("Has paid ", "Já pagou ") + brl(f.paid)}
                  </small>
                </div>
              </div>
              <StepControls steps={steps} count={frames.length} id="jp2" />
            </>
          )}
        </div>
        <div className="g">
          <Field icon="cofre" label={t("Save per month", "Guardar por mês")}>
            {box("deposit", "decimal", {
              placeholder: `${brl(average)} (${form.kind === "equal" ? t("your installment", "sua parcela") : t("average installment", "média das parcelas")})`,
            })}
          </Field>
          <Field
            icon="porcento"
            label={t("CDI per year (%)", "CDI ao ano (%)")}
          >
            {box("cdi", "decimal", {
              placeholder: plain(rates.cdi),
              "aria-invalid": cdi === null || undefined,
              "aria-describedby": cdi === null ? "cdi-error" : undefined,
            })}
          </Field>
        </div>
        {cdi === null && (
          <p className="small" id="cdi-error" role="alert">
            {t(
              `Type the CDI as a yearly percentage from 0 to 100, or leave it blank to use ${plain(rates.cdi)}%.`,
              `Digite o CDI como porcentagem ao ano, de 0 a 100, ou deixe em branco para usar ${plain(rates.cdi)}%.`,
            )}
          </p>
        )}
        <p className="small">
          {t(
            "Want to try another amount? Type it under “Save per month”. If you leave it blank, your installment is used.",
            'Quer simular outro valor? Digite em "Guardar por mês". Se deixar em branco, uso o valor da sua parcela.',
          )}
        </p>
        <Source>
          {t(
            "CDI at 13.65% a year in December 2026, ",
            "CDI de 13,65% ao ano em dezembro de 2026, ",
          )}
          <a href={CDI_SOURCE}>{t("Central Bank", "Banco Central")}</a>
          {t(
            ". The standard savings box pays 100% of it, ",
            ". A caixinha comum paga 100% dele, ",
          )}
          <a href={SAVINGS_BOX}>Nubank</a>
          {t(
            ". Income tax is already deducted. The CDI changes, so this is an estimate, not a promise.",
            ". O imposto de renda já está descontado. O CDI muda, então é estimativa, não promessa.",
          )}
        </Source>
      </div>
    </section>
  );
}

const bankText = (t) => ({
  personal: t("personal loans", "empréstimo pessoal"),
  vehicle: t("vehicle financing", "financiamento de veículo"),
  inss: t("INSS payroll loans", "consignado INSS"),
  public: t("civil servant payroll loans", "consignado de servidor"),
  private: t("private payroll loans (CLT)", "consignado CLT"),
  home: t("home financing", "financiamento da casa"),
});
function Compare(context) {
  const { t, percent, form, cost } = context;
  const group = rates.loans[form.type],
    mine = cost.rate * 100,
    gap = mine - group.middle,
    home = form.type === "home";
  const rows = [
    ...Object.entries(group.banks).map(([name, v]) => ({
      name,
      v,
      className: "",
    })),
    { name: t("Your rate", "Sua taxa"), v: mine, className: "eu" },
    {
      name: t("Middle rate", "Taxa do meio"),
      v: group.middle,
      className: "md",
    },
  ].sort((a, b) => b.v - a.v);
  const own = group.banks[form.bank];
  return (
    <section className="band">
      <div className="in">
        <h2>
          {Math.abs(gap) <= (home ? 0.2 : group.middle * 0.05)
            ? t(
                "Your rate is close to the middle of the market",
                "Sua taxa está perto do meio do mercado",
              )
            : gap > 0
              ? t(
                  "Your rate is above the middle of the market",
                  "Sua taxa está acima do meio do mercado",
                )
              : t(
                  "Your rate is below the middle of the market",
                  "Sua taxa está abaixo do meio do mercado",
                )}
        </h2>
        <div style={{ marginTop: 12 }}>
          <p>
            {t(
              `Monthly averages for ${bankText(t)[form.type]}. `,
              `Média ao mês em ${bankText(t)[form.type]}. `,
            )}
            {own
              ? t(
                  `At your bank (${form.bank}), the average is ${percent(own / 100)}.`,
                  `No seu banco (${form.bank}), a média é ${percent(own / 100)}.`,
                )
              : t(
                  "Your bank is not on this list.",
                  "Seu banco não está nesta lista.",
                )}
            {home &&
              t(
                " These averages leave out the TR index and mandatory insurance. Yours includes the insurance, because it comes in the installment.",
                " Essas médias não incluem a TR nem os seguros obrigatórios. A sua inclui os seguros, porque eles vêm na parcela.",
              )}
          </p>
          {rows.map((r) => (
            <div className={"bk " + r.className} key={r.name}>
              <div>{r.name}</div>
              <span
                style={{ width: Math.max(1, (r.v / rows[0].v) * 100) + "%" }}
              />
              <b>{percent(r.v / 100)}</b>
            </div>
          ))}
        </div>
        <h3 style={{ marginTop: 30, fontSize: 24 }}>
          {t(
            "Before you get angry at the bank",
            "Cuidado antes de se irritar com o banco",
          )}
        </h3>
        <p>
          {t(
            "These are averages. Banks price each person by risk, income, collateral and relationship.",
            "São médias. O banco cobra de cada pessoa conforme o risco, a renda, a garantia e o relacionamento.",
          )}
        </p>
        <div className="exp" style={{ marginTop: 16 }}>
          <div>
            <h3>{t("Is your rate higher?", "Sua taxa está maior?")}</h3>
            <p>
              {t(
                "It may be your score, a lack of collateral or when you borrowed. Insurance and fees in the installment also count.",
                "Pode ser seu score, falta de garantia ou o momento em que você pegou. Seguro e tarifa na parcela também contam.",
              )}
            </p>
          </div>
          <div>
            <h3>{t("Is your rate lower?", "Sua taxa está menor?")}</h3>
            <p>
              {t(
                "Your relationship with the bank may already have earned you a discount.",
                "Pode ser que seu relacionamento com o banco já tenha te dado um desconto.",
              )}
            </p>
          </div>
          <div>
            <h3>{t("Can you switch banks?", "Dá para trocar de banco?")}</h3>
            <p>
              {t(
                "You can ask. But the new bank does not have to accept you or charge the average.",
                "Você pode pedir. Mas o banco novo não é obrigado a te aceitar, nem a cobrar a média.",
              )}
            </p>
          </div>
        </div>
        <Source>
          {t("Central Bank, average for ", "Banco Central, média de ")}
          {period(form.type, context)}
          {home &&
            t(
              ", regulated lines adjusted by the TR",
              ", linhas com regras do SFH e correção pela TR",
            )}
          , <a href={OPEN_DATA}>{t("open data", "dados abertos")}</a>.
        </Source>
      </div>
    </section>
  );
}

function Next(context) {
  const { t, percent, form, cost } = context;
  // Prepaying saves interest at the contract rate, because tax and fees were already charged.
  const cdi = (1 + (context.cdi ?? 0)) ** (1 / 12) - 1,
    rate = context.contractRate ?? cost.rate,
    debt = percent(rate),
    savings = percent(cdi);
  const advice =
    cost.remaining <= 0.005 && context.cdi !== null
      ? t(
          `This debt is over. The installment can now become a reserve: savings yield about ${savings} a month before tax.`,
          `Essa dívida acabou. Agora a parcela pode virar reserva: a caixinha rende cerca de ${savings} ao mês antes do imposto.`,
        )
      : context.cdi === null
        ? t(
            "Correct the CDI above to compare your debt with savings.",
            "Corrija o CDI acima para comparar sua dívida com a caixinha.",
          )
        : form.type === "home"
          ? t(
              `Your debt costs ${debt} a month, plus the TR. Savings yield ${savings}, before tax. The two are close. Have an emergency reserve first. When prepaying, shortening the term usually cuts more interest than lowering the installment.`,
              `Sua dívida custa ${debt} ao mês, mais a TR. A caixinha rende ${savings}, antes do imposto. As duas ficam perto. Tenha primeiro um dinheiro para emergência. Se for amortizar, reduzir o prazo costuma cortar mais juros do que reduzir a parcela.`,
            )
          : rate > cdi
            ? t(
                `Your debt grows ${debt} a month. Savings yield ${savings}, before tax. Prepaying usually beats investing, as long as you keep some money for emergencies.`,
                `Sua dívida cresce ${debt} ao mês. A caixinha rende ${savings}, antes do imposto. Antecipar parcela costuma valer mais do que investir, desde que você mantenha um dinheiro para emergência.`,
              )
            : t(
                `Your debt costs ${debt} a month and savings yield ${savings}, before tax. The difference is small or favors saving. There is no rush to prepay.`,
                `Sua dívida custa ${debt} ao mês e a caixinha rende ${savings}, antes do imposto. A diferença é pequena ou a favor de guardar. Não há pressa para antecipar.`,
              );
  return (
    <section className="band paper">
      <div className="in">
        <h2>{t("What you can do now", "O que dá para fazer agora")}</h2>
        <div className="do">
          <div>
            <Icon id="cofre-g" className="gde" />
            <h3>
              {t(
                "Extra money? Compare before saving it",
                "Sobrou dinheiro? Compare antes de guardar",
              )}
            </h3>
            <p>{advice}</p>
          </div>
          <div>
            <Icon id="calend-g" className="gde" />
            <h3>
              {t(
                "Ask for the prepayment discount",
                "Peça o desconto para antecipar",
              )}
            </h3>
            <p>
              {t(
                "Paying early entitles you to a proportional interest discount (Brazil’s Consumer Defense Code, article 52). The discount per installment is usually larger on the last ones. Many banks show it in their own app.",
                "Pagando antes, você tem direito a desconto proporcional nos juros (Código de Defesa do Consumidor, art. 52). O desconto por parcela costuma ser maior nas últimas. Muitos bancos mostram esse valor no próprio aplicativo.",
              )}
            </p>
          </div>
          <div>
            <Icon id="ampulheta-g" className="gde" />
            <h3>
              {t(
                "Don’t trade a high installment for a long term",
                "Não troque parcela alta por prazo longo",
              )}
            </h3>
            <p>
              {t(
                "A smaller installment over more months can cost more in total. Always compare the total, not only the installment.",
                "Parcela menor com mais meses pode sair mais cara no total. Compare sempre o total a pagar, não só a parcela.",
              )}
            </p>
          </div>
        </div>
        <details style={{ marginTop: 26 }}>
          <summary>
            {t(
              "How it is calculated and where the data come from",
              "Como a conta é feita e de onde vêm os dados",
            )}
          </summary>
          <p>
            {t(
              "The rate is the one that brings every installment, discounted to the day of the loan, to exactly the amount you received. It includes tax, fees and insurance in the installment.",
              "A taxa é a que faz todas as parcelas, trazidas ao dia do empréstimo, darem exatamente o valor que você recebeu. Ela inclui imposto, tarifa e seguro que estejam na parcela.",
            )}
          </p>
          <p>
            {t(
              "With the loan date and every payment date, it uses real days. Without them, it assumes one installment a month. What is left is counted month by month after the last payment on the list.",
              "Com a data do empréstimo e de todos os pagamentos, a conta usa os dias reais. Sem elas, supõe uma parcela por mês. O que falta é contado mês a mês depois do último pagamento da lista.",
            )}
          </p>
          <p>
            {t(
              "Falling installments (SAC) have a fixed share of the debt plus interest on what is left. From the last installment paid, the page works out the others. For a grace period, you say whether interest was paid or joined the debt. The TR and insurance that rises with age are left out, so the real total is usually higher.",
              "Em parcelas que diminuem (SAC), cada uma tem uma parte fixa da dívida mais os juros sobre o que falta. Com a última parcela paga, o site calcula as outras. Na carência, a pessoa informa se pagou só os juros ou se eles entraram na dívida. A TR e o aumento do seguro com a idade não entram, então o total real costuma ser maior.",
            )}
          </p>
          <p>
            {t(
              "The payoff amount is an estimate on the date of the last payment. The official number is the bank’s, in the credit description document (Documento Descritivo do Crédito). In fixed-rate loans, banks must discount the installments at the contract rate (",
              "O valor para quitar é uma estimativa na data do último pagamento. O número oficial é o do banco, no Documento Descritivo do Crédito. Em empréstimos com taxa fixa, o banco deve descontar as parcelas pela taxa do contrato (",
            )}
            <a href={PAYOFF_RULE}>
              {t(
                "Resolution CMN 5,004/2022, articles 4 and 7",
                "Resolução CMN 5.004/2022, artigos 4º e 7º",
              )}
            </a>
            {t(
              "). Without that rate, the page uses the full cost, which includes tax and fees, so the estimate may run low. If insurance is charged inside each installment, the estimate with the contract rate may run high. Store credit outside the Central Bank’s supervision may follow other rules.",
              "). Sem essa taxa, a página usa o custo total, que inclui imposto e tarifas, e a estimativa pode ficar abaixo do valor real. Se houver seguro cobrado dentro de cada parcela, a estimativa com a taxa do contrato pode ficar acima. Crediário de loja fora da supervisão do Banco Central pode seguir outras regras.",
            )}
          </p>
          <p>
            {t(
              "Bank averages: Central Bank, ",
              "Médias por banco: Banco Central, ",
            )}
            {period("personal", context)} ({t("housing", "casa")}:{" "}
            {period("home", context)}),{" "}
            <a href={OPEN_DATA}>{t("open data", "dados abertos")}</a>.{" "}
            {t(
              "The “middle rate” is the median of the institutions: half charge more, half charge less, whatever their size. They do not update by themselves. An older contract may have been signed under different market rates. CDI at 13.65% a year, December 2026.",
              "A “taxa do meio” é a mediana das instituições: metade cobra mais e metade cobra menos, sem importar o tamanho. Não são atualizadas sozinhas. Um contrato antigo pode ter sido feito com juros de mercado diferentes. CDI de 13,65% ao ano, dezembro de 2026.",
            )}
          </p>
          <p>
            {t(
              "In the savings simulation, deposits are made at month end, with tax of 22.5% to 15% on the yield, depending on the time. The price of what you wanted may rise in that period, which is not counted.",
              "Na simulação de juntar, os depósitos são no fim de cada mês, com imposto de 22,5% a 15% sobre o rendimento, conforme o tempo. O preço do que você queria comprar pode subir nesse período, e isso não entra na conta.",
            )}
          </p>
          <p>
            {t(
              "Educational tool. Not investment advice or a credit offer. Adapted from ",
              "Ferramenta educativa. Não é recomendação de investimento nem oferta de crédito. Adaptada do ",
            )}
            <a href="https://github.com/jessianedholanda/raio-x-emprestimo">
              Raio-x do empréstimo
            </a>
            .
          </p>
        </details>
      </div>
    </section>
  );
}
