import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alertsView, collector, signal } from "../src/alerts.js";
import { returned } from "../src/returned.js";
import { fetchAlerts } from "../src/alerts-feed.js";
import { stream, zip } from "./zip.js";

const date = "2026-12-11";
const row = (more) => ({
  number: "1",
  town: "0001",
  name: "Ourém",
  state: "PA",
  status: "CONCLUÍDO",
  purpose: "SCHOOL",
  agency: "Health",
  released: 100,
  end: "2010-01-01",
  ...more,
});

test("only the fixed rules raise an alert", () => {
  const of = (more) => signal(row(more), date);
  assert.equal(of({ status: "INADIMPLENTE" }), "default");
  assert.equal(of({ status: "INADIMPLÊNCIA SUSPENSA" }), "suspended");
  assert.equal(of({ status: "PRESTAÇÃO DE CONTAS REJEITADA" }), "rejected");
  assert.equal(of({ status: "INADIMPLENTE", released: 0 }), null);
  for (const status of ["CONCLUÍDO", "NORMAL", "ADIMPLENTE", "A NEW WORD"])
    assert.equal(of({ status }), null, status);
  const status = "PRESTAÇÃO DE CONTAS EM ANÁLISE";
  assert.equal(of({ status, end: "2021-12-10" }), "stalled");
  assert.equal(of({ status, end: "2021-12-11" }), null);
  assert.equal(of({ status, end: null }), null);
});

function gather(rows, old, day = date) {
  const found = collector(day, old);
  rows.forEach((r) => found.take(r));
  return found.finish();
}

test("totals count every agreement and lists hold only alerts", () => {
  const { index, states } = gather([
    row(),
    row({ number: "2", status: "INADIMPLENTE", released: 50 }),
    row({ number: "3", town: "0002", name: "Belém", released: 7 }),
  ]);
  assert.deepEqual(index.towns["0001"], {
    name: "Ourém",
    state: "PA",
    agreements: 2,
    released: 150,
    alerts: 1,
    amount: 50,
  });
  assert.equal(index.totals.agreements, 3);
  assert.deepEqual(index.totals.signals.default, [1, 50]);
  assert.deepEqual(
    states.PA.alerts.map((a) => a.number),
    ["2"],
  );
  // The first reading has nothing to compare with.
  assert.deepEqual(states.PA.changes, []);
  const list = { state: "PA", ...states.PA };
  const state = alertsView({ index, checked: null, list });
  assert.deepEqual(
    state.towns.map((t) => t.name),
    ["Belém", "Ourém"],
  );
  assert.equal(state.state.alerts, 1);
  const town = alertsView({ index, checked: null, list, town: "0002" });
  assert.deepEqual(town.alerts, []);
  assert.equal(alertsView({ index, checked: null }).states.length, 1);
});

test("new, changed and vanished alerts are recorded", () => {
  const first = gather([
    row({ number: "1", status: "INADIMPLENTE" }),
    row({ number: "2", status: "INADIMPLENTE" }),
    row({ number: "3" }),
    row({ number: "4", status: "INADIMPLENTE" }),
  ]);
  const second = gather(
    [
      row({ number: "1" }),
      row({ number: "3", status: "INADIMPLENTE" }),
      row({ number: "4", status: "INADIMPLENTE" }),
    ],
    first.states,
    "2027-01-08",
  );
  assert.deepEqual(
    second.states.PA.changes.map(({ number, from, to }) => [number, from, to]),
    [
      ["1", "INADIMPLENTE", "CONCLUÍDO"],
      ["3", null, "INADIMPLENTE"],
      ["2", "INADIMPLENTE", null],
    ],
  );
});

test("the file is filtered to town halls and refused when incomplete", async () => {
  const header = [
    "NÚMERO CONVÊNIO",
    "UF",
    "CÓDIGO SIAFI MUNICÍPIO",
    "NOME MUNICÍPIO",
    "SITUAÇÃO CONVÊNIO",
    "OBJETO DO CONVÊNIO",
    "NOME ÓRGÃO SUPERIOR",
    "TIPO CONVENENTE",
    "VALOR LIBERADO",
    "DATA FINAL VIGÊNCIA",
  ];
  const line = (number, state, town, kind) => [
    number,
    state,
    town,
    "OUREM",
    "INADIMPLENTE",
    "- SCHOOL   ROOF. ______ TYPED BY SOMEONE",
    "Health",
    kind,
    "1.234,56",
    "31/12/2008",
  ];
  const hall = "Administração Pública Municipal";
  const file = (count) =>
    zip(
      [
        header,
        ...Array.from({ length: count }, (_, i) =>
          line("9" + i, "PA", "t" + i, hall),
        ),
        line("1", "PA", "t1", "Pessoa Física"),
        line("2", "EX", "t2", hall),
        line("3", "-1", "t3", hall),
      ]
        .map((cells) => '"' + cells.join('";"') + '"')
        .join("\n"),
    );
  const get = (count) => async (address) =>
    address.endsWith(".zip")
      ? new Response(stream(file(count), 5000))
      : new Response('"ano" : "2026", "mes" : "12", "dia" : "11"');
  const old = async () => ({});
  const names = { t0: "Ourém" };
  const { index, states } = await fetchAlerts("", old, names, get(5000));
  assert.equal(index.totals.agreements, 5000);
  assert.equal(index.towns.t0.name, "Ourém");
  assert.equal(index.towns.t1.name, "OUREM");
  assert.deepEqual(Object.keys(states), ["PA"]);
  assert.equal(states.PA.alerts[0].purpose, "SCHOOL ROOF.");
  assert.equal(states.PA.alerts[0].released, 1234.56);
  assert.equal(await fetchAlerts(date, old, names, get(5000)), null);
  await assert.rejects(fetchAlerts("", old, names, get(10)), /Incomplete/);
});

test("a payment goes to one town, and is listed even without a match", () => {
  const pay = (to, value) => ({ date: "2022-05-30", to, value });
  const data = {
    recipients: {
      "FMS - Cabo Santo Agostinho/PE": "returned",
      "FMS - Dias D´avila/BA": "returned",
      "FMS - Areia/PB": "returned",
      "FES - Bahia": "returned",
      "FMS - Fine/PB": "penalty",
    },
    agreements: [
      {
        number: 30,
        payments: [
          pay("FMS - Cabo Santo Agostinho/PE", 3),
          pay("FMS - Dias D´avila/BA", 2),
          pay("FMS - Areia/PB", 1),
          pay("FES - Bahia", 9),
          pay("FMS - Fine/PB", 9),
        ],
      },
    ],
  };
  const towns = {
    "01": { name: "Cabo de Santo Agostinho", state: "PE" },
    "02": { name: "Dias d'Ávila", state: "BA" },
    "03": { name: "Areia", state: "RN" },
  };
  assert.deepEqual(
    returned(data, towns).map((p) => [p.code, p.name, p.value]),
    [
      ["01", "Cabo de Santo Agostinho", 3],
      ["02", "Dias d'Ávila", 2],
      [undefined, "Areia", 1],
    ],
  );
  towns["04"] = { name: "Cabo Santo Agostinho", state: "PE" };
  assert.equal(returned(data, towns)[0].code, undefined);
});

test("the payments to towns add up to the total in the research note", () => {
  const data = JSON.parse(readFileSync("data/leniency.json", "utf8"));
  const list = returned(data, {});
  assert.equal(list.length, 41);
  const cents = list.reduce((sum, p) => sum + Math.round(p.value * 100), 0);
  assert.equal(cents, 3404942348);
});
