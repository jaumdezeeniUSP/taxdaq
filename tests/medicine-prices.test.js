import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  search,
  thin,
  unitCount,
  unitName,
  warnings,
} from "../src/medicine-prices.js";

const raw = readFileSync("public/medicine-prices.json", "utf8");
const data = JSON.parse(raw);
const list = read(data);
const study = JSON.parse(readFileSync("data/medicine-reference.json", "utf8"));
const speak = (pt) => ({
  pt,
  num: (v, d = 0) =>
    v.toLocaleString(pt ? "pt-BR" : "en-US", { maximumFractionDigits: d }),
  price: (v) => "R$" + v.toFixed(digits(v)),
  date: (v) => v,
});
const find = (id) => list.find((m) => m.id === id);

test("every medicine has enough buyers, ordered quartiles and dates inside the window", () => {
  assert.ok(list.length > 2000);
  assert.equal(new Set(list.map((m) => m.id)).size, list.length);
  for (const m of list) {
    assert.ok(m.buyers >= 5, m.id);
    assert.ok(m.purchases >= m.buyers, m.id);
    assert.ok(m.logs[0] <= m.logs[1] && m.logs[1] <= m.logs[2], m.id);
    assert.ok(m.seen[0] <= m.usual && m.usual <= m.seen[1], m.id);
    assert.ok(m.latest >= data.from && m.latest <= data.to, m.id);
    if (m.ceiling) {
      assert.ok(m.ceiling.low > 0 && m.ceiling.low <= m.ceiling.high, m.id);
      assert.ok(m.ceiling.products >= 1, m.id);
    }
  }
});

test("the file names no buyer and no supplier", () => {
  assert.deepEqual(data.fields.length, data.medicines[0].length);
  assert.doesNotMatch(raw, /prefeitura|municipio de|ltda|cnpj|\b\d{14}\b/i);
  for (const m of list)
    for (const r of m.records) {
      assert.match(r, /^\d{17}$/);
      assert.match(recordLink(r), /^https:\/\/cnetmobile\.estaleiro\.serpro/);
    }
});

test("search works with English and Portuguese names, accents and glued strengths", () => {
  const first = (text) => search(list, text)[0]?.name ?? "";
  assert.match(first("simvastatin 20mg"), /^Sinvastatina, 20 mg/);
  assert.match(first("amoxicillin 500"), /^Amoxicilina, 500 mg/);
  assert.match(first("omeprazole"), /^Omeprazol/);
  assert.match(first("Ácido acetilsalicílico 100"), /^Ácido acetilsalicílico/);
  assert.match(first("aspirin"), /^Ácido acetilsalicílico/);
  assert.match(first("warfarin"), /^Varfarina/);
  assert.match(first("hydrochlorothiazide"), /^Hidroclorotiazida/);
  assert.match(first("soro fisiologico"), /^Cloreto de sódio, 0,9/);
  assert.match(first("vitamin c"), /^Ácido ascórbico/);
  assert.deepEqual(search(list, "  "), []);
  assert.deepEqual(search(list, "xyzzy"), []);
  assert.deepEqual(search(list, "Kadcyla"), []);
});

test("search finds a medicine by its usual name, with the salt first", () => {
  const all = (text, name) => {
    const { found, noSalt } = lookup(list, text);
    assert.ok(found.length, text);
    assert.equal(noSalt, false, text);
    for (const m of found) assert.match(m.name, name, text);
  };
  all("cloridrato de metformina 850 mg", /^Metformina cloridrato.*\b850 mg/);
  all("maleato de enalapril", /^Enalapril maleato/);
  all("besilato de anlodipino", /^Anlodipino besilato/);
  all("succinato de metoprolol", /^Metoprolol, sal succinato/);
  all("metformin hydrochloride", /^Metformina cloridrato/);
  all("losartan potassium 50 mg", /^Losartana potássica.*\b50\b/);
  assert.match(
    search(list, "sulfato de magnésio heptaidratado")[0].name,
    /^Sulfato de magnésio/,
  );
  all("metformina850mg", /^Metformina cloridrato.*\b850 mg/);
  all("metformin hcl", /^Metformina cloridrato/);
  all("penicilina g benzatina", /^Benzilpenicilina/);
  all("vitamina e", /^Racealfatocoferol/);
  // The strength still has to match.
  assert.deepEqual(search(list, "cloridrato de metformina 85 mg"), []);
});

test("a name found only in combinations is marked, so Enter does not choose it", () => {
  for (const text of [
    "enantato de estradiol",
    "valerato de estradiol",
    "acetato de betametasona",
    "maleato de timolol",
    "enantato de noretisterona",
  ])
    assert.equal(combined(search(list, text)[0]), true, text);
  for (const text of [
    "cloridrato de metformina 850 mg",
    "maleato de enalapril",
  ])
    assert.equal(combined(search(list, text)[0]), false, text);
  assert.ok(search(list, "fosfato dissódico de betametasona").length);
});

test("no text in the search box breaks the page", () => {
  for (const text of [
    "constructor",
    "__proto__",
    "(((",
    "\\",
    "[a-z",
    "💊",
    "%",
  ])
    assert.ok(Array.isArray(search(list, text)), text);
});

test("every medicine is found by its own name and strength", () => {
  for (const m of list) {
    const own = m.name.split(", ").slice(0, 2).join(" ");
    assert.ok(search(list, own, Infinity).includes(m), own);
  }
});

test("a salt the catalog leaves out is reported, and never becomes another medicine", () => {
  const { found, noSalt } = lookup(list, "cloridrato de fluoxetina 20 mg");
  assert.equal(noSalt, true);
  for (const m of found) assert.match(m.name, /^Fluoxetina, 20 mg/);
  assert.equal(lookup(list, "fluoxetina").noSalt, false);
  // Without the salt nothing is left to look for.
  assert.deepEqual(search(list, "sulfato de cálcio"), []);
  assert.match(
    search(list, "cloreto de cálcio di-hidratado")[0].name,
    /^Cloreto de cálcio/,
  );
  assert.match(search(list, "calcitriol")[0].name, /^Calcitriol/);
});

test("a strength must match in full: 5 mg never finds 50 mg", () => {
  for (const m of search(list, "losartana 50", 50))
    assert.match(m.name, /\b50\b/);
  assert.deepEqual(search(list, "losartana 5"), []);
});

test("larger quantities do not raise the price of losartan, and regions move it", () => {
  const losartan = find("268856-comprimido");
  const small = range(losartan, 1000);
  const large = range(losartan, 1000000);
  assert.ok(large.middle < small.middle);
  const north = range(losartan, 1000, data.regions.N);
  assert.ok(north.middle > small.middle);
  assert.deepEqual(Object.keys(data.regions), Object.keys(regions));
});

test("outside the quantities seen the nearest one is used, and the page can say so", () => {
  const m = { logs: [0, 1, 2], slope: -0.1, seen: [10, 1000] };
  assert.equal(range(m, 10).clamped, false);
  assert.deepEqual(range(m, 5), { ...range(m, 10), clamped: true });
  assert.equal(range(m, 1e9).used, 1000);
});

test("a typed price is placed without a verdict on anybody", () => {
  const fair = { low: 1, middle: 1.5, high: 2 };
  assert.equal(place(1, fair), "inside");
  assert.equal(place(2, fair), "inside");
  assert.equal(place(0.9, fair), "below");
  assert.equal(place(2.1, fair), "above");
  assert.equal(place(15, fair), "unit");
  assert.equal(place(0.15, fair), "unit");
  assert.equal(place(5, fair, { low: 3, high: 4 }), "ceiling");
  assert.equal(place(3.5, fair, { low: 3, high: 4 }), "above");
  assert.equal(place("", fair), null);
  assert.equal(place(null, fair), null);
});

test("no ceiling verdict when normal prices are above the ceiling", () => {
  const above = list.filter(
    (m) => m.ceiling && !ceilingHolds(m, range(m, m.usual)),
  );
  assert.equal(
    above.length,
    study["above the ceiling"]["medicines with the middle price above it"],
  );
  for (const m of above)
    for (const quantity of [1, m.usual, 1e6]) {
      const fair = range(m, quantity);
      assert.equal(ceilingHolds(m, fair), false, m.id);
      assert.equal(
        place(fair.middle, fair, ceilingHolds(m, fair) && m.ceiling),
        "inside",
      );
      assert.match(
        warnings(m, quantity, fair, study, speak(false)).join(" "),
        /above the highest legal ceiling we found. We may have missed/,
      );
    }
  // A normal price never gets the ceiling message, in any medicine.
  for (const m of list) {
    const fair = range(m, m.usual);
    assert.equal(
      place(fair.middle, fair, ceilingHolds(m, fair) && m.ceiling),
      "inside",
      m.id,
    );
  }
  const losartan = find("268856-comprimido");
  const fair = range(losartan, 1000);
  assert.equal(ceilingHolds(losartan, fair), true);
  assert.equal(ceilingHolds({ ...losartan, ceiling: 0 }, fair), false);
});

test("the copied text uses the quantity of the range and carries every warning", () => {
  const thinOne = list.find(thin);
  const strange = list.find(
    (m) => m.ceiling && !ceilingHolds(m, range(m, m.usual)),
  );
  for (const pt of [false, true])
    for (const m of [find("268856-comprimido"), thinOne, strange])
      for (const quantity of [1, 20, 300, 5000, 1e9])
        for (const region of ["any", "N"]) {
          const say = speak(pt);
          const text = copied(m, quantity, region, data, study, say);
          const fair = range(m, quantity, data.regions[region] ?? 0);
          const notes = warnings(m, quantity, fair, study, say);
          for (const note of notes) assert.ok(text.includes(note), note);
          const start = pt ? "Para " : "For ";
          assert.ok(text.includes(start + unitCount(fair.used, pt, say.num)));
          if (fair.clamped)
            assert.ok(!text.includes(start + unitCount(quantity, pt, say.num)));
          assert.ok(text.includes(say.price(fair.middle)));
          assert.equal(text.includes(pt ? "Norte" : "North"), region === "N");
          assert.match(text, pt ? /desertos ou fracassados/ : /no seller/);
        }
  const text = copied(thinOne, 20, "any", data, study, speak(false));
  assert.match(text, new RegExp(`only ${thinOne.buyers} buyers`));
});

test("a price inside the range but above the ceiling gets its own message", () => {
  const fair = { low: 3.73, middle: 5, high: 7.46 };
  const ceiling = { high: 7.2 };
  assert.equal(place(7.4, fair, ceiling), "ceiling inside");
  assert.equal(place(7.5, fair, ceiling), "ceiling");
  assert.equal(place(7.1, fair, ceiling), "inside");
  assert.equal(place(7.4, fair, false), "inside");
});

test("a price that starts with zero is a decimal in both languages", () => {
  for (const pt of [true, false])
    for (const text of ["0.069", "0,069", "R$ 0.069", " R$0,069 "])
      assert.equal(priceTyped(text, pt), 0.069, text);
  assert.equal(priceTyped("1.234", true), 1234);
  assert.equal(priceTyped("1,234", false), 1234);
  assert.equal(priceTyped("9.018,71", true), 9018.71);
  assert.equal(priceTyped("0", true), 0);
  assert.equal(priceTyped("", true), "");
});

test("direct purchases of 500 units or more get their share too", () => {
  const m = find("268856-comprimido");
  const share =
    Math.round(100 * bySize(study)["direct, 500 units or more"].above) + "%";
  for (const pt of [false, true])
    for (const quantity of [499, 500, 600, 1e6]) {
      const text = copied(m, quantity, "any", data, study, speak(pt));
      const line = pt
        ? `Na dispensa de licitação com 500 unidades ou mais, ${share} dos preços reais ficaram acima da faixa, e não 25%.`
        : `In direct purchases (no auction) of 500 units or more, ${share} of real prices were above the range, not 25%.`;
      assert.equal(text.includes(line), quantity >= 500);
      const notes = warnings(m, quantity, range(m, quantity), study, speak(pt));
      assert.equal(notes.includes(line), quantity >= 500);
      assert.ok(
        text.includes(
          pt ? "Isso não prova a causa." : "This is not proof of cause.",
        ),
      );
    }
});

test("small quantities get the share of real prices above the range", () => {
  const m = find("268856-comprimido");
  const note = (quantity, pt = false) =>
    warnings(m, quantity, range(m, quantity), study, speak(pt)).join(" ");
  const real = bySize(study);
  const share = (name) => Math.round(100 * real[name].above) + "%";
  assert.match(
    note(9),
    new RegExp(`under 10 units, ${share("under 10 units")}`),
  );
  assert.match(
    note(10),
    new RegExp(`10 to 99 units, ${share("10 to 99 units")}`),
  );
  assert.match(
    note(499, true),
    new RegExp(`100 a 499 unidades, ${share("100 to 499 units")}`),
  );
  assert.match(
    note(20),
    new RegExp(`500 units, ${share("direct, under 500 units")}`),
  );
  assert.doesNotMatch(note(500), /Small purchases/);
  const num = String;
  assert.equal(unitCount(1, true, num), "1 unidade");
  assert.equal(unitCount(2, true, num), "2 unidades");
  assert.equal(unitCount(1, false, num), "1 unit");
});

test("thin evidence, small prices and units read well", () => {
  assert.equal(thin({ buyers: enoughBuyers - 1 }), true);
  assert.equal(thin({ buyers: enoughBuyers }), false);
  assert.equal(digits(0.0498), 4);
  assert.equal(digits(12.3), 2);
  assert.equal(unitName("Frasco 100 ml", false), "bottle of 100 ml");
  assert.equal(unitName("Frasco 100 ml", true), "frasco de 100 ml");
  assert.equal(unitName("Capsula", true), "cápsula");
  for (const m of list)
    assert.notEqual(unitName(m.unit, false), m.unit.toLowerCase(), m.unit);
});

test("the figures quoted on the page hold together", () => {
  const tests = study["test on July to December 2026"];
  assert.ok(tests.reference.loss < tests["plain median"].loss);
  assert.ok(
    tests.reference["typical error"] * 10 <
      tests["another medicine (placebo)"]["typical error"],
  );
  const sum = study["value above and below"];
  assert.ok(
    sum["prices below the range"].share > sum["prices above the range"].share,
  );
  const market = study["no seller"];
  assert.ok(
    market["other items, matched by text (added after a review)"].purchases <
      market["purchases drawn"],
  );
  const rows = readFileSync("data/medicine-reference-check.csv", "utf8")
    .trim()
    .split("\n")
    .slice(1);
  assert.equal(rows.length, 200);
  assert.equal(
    rows.filter((r) => r.includes(",wrong,")).length,
    study["read one by one"].wrong,
  );
});
