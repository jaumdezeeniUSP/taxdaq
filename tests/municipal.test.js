import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { order, step, towns, view } from "../src/municipal.js";
import {
  fetchMunicipal,
  latest,
  merge,
  readAgreements,
} from "../src/municipal-feed.js";

const read = (name) => JSON.parse(readFileSync(`data/${name}.json`, "utf8"));
const data = read("municipal");
const snapshot = read("agreements");
const findings = (town) => town.items.flatMap((item) => item.findings);
const sum = (list) => list.reduce((total, n) => total + n, 0);

test("findings are unique and every agreement is in both files", () => {
  for (const town of data.towns) {
    const numbers = findings(town).map(([number]) => number);
    assert.equal(new Set(numbers).size, numbers.length, town.slug);
    for (const number of numbers) assert.match(number, /^\d+\.\d+\.\d+$/);
    assert.ok(town.audited > 0, town.slug);
    assert.ok(
      town.items.every((item) => item.findings.length),
      town.slug,
    );
  }
  assert.equal(sum(data.towns.map((town) => findings(town).length)), 540);
  const cited = data.towns.flatMap((town) =>
    town.items.map((item) => item.agreement).filter(Boolean),
  );
  const sorted = (list) => [...new Set(list)].sort();
  assert.deepEqual(sorted(cited), sorted(Object.keys(data.agreements)));
  assert.deepEqual(sorted(cited), sorted(Object.keys(snapshot.rows)));
  for (const [number, row] of Object.entries(snapshot.rows)) {
    assert.ok(row.status && row.value > 0 && row.released >= 0, number);
    assert.match(row.end, /^\d{4}-\d{2}-\d{2}$/, number);
  }
});

test("the shared list of towns is the list in the data", () => {
  assert.deepEqual(
    towns,
    data.towns.map((town) => [town.slug, town.name, town.state]),
  );
});

test("titles that point at one person or company stay out of the file", () => {
  const empty = data.towns.flatMap((town) =>
    findings(town)
      .filter(([, title]) => title === null)
      .map(([number]) => `${town.report} ${number}`),
  );
  assert.deepEqual(empty.sort(), [
    "867956 3.1.3",
    // Not withheld: the report itself prints only "X" as the title.
    "868075 2.1.1",
    "868075 3.2.7",
    "868115 4.1.1",
    "868281 1.1.3",
    "868281 3.1.6",
    "868450 4.4.12",
  ]);
  for (const town of data.towns)
    for (const [number, title] of findings(town))
      assert.ok(title === null || title.trim().length >= 5, number);
});

test("a contract whose number the report prints is linked", () => {
  const link = (slug, number) =>
    data.towns
      .find((town) => town.slug === slug)
      .items.find((item) => item.findings.some(([n]) => n === number))
      .agreement;
  // "Contrato de Repasse nº 2691.0166.892-81/2004", after a bank branch.
  assert.equal(link("alagoa", "4.1.1"), "509028");
  // "Contrato de Repasse nº 0171.092-04/2004", with no bank branch.
  assert.equal(link("divinesia", "2.1.1"), "518386");
  // "dossiê de nº 2640 0198446-45/2006", after a bank branch and a space.
  assert.equal(link("francisco-dantas", "5.1.1"), "584595");
});

test("a status the government adds later is never shown as settled", () => {
  assert.equal(step("CONCLUÍDO"), "completed");
  assert.equal(step("PRESTAÇÃO DE CONTAS APROVADA COM RESSALVAS"), "completed");
  assert.equal(step("INADIMPLÊNCIA SUSPENSA"), "suspended");
  assert.equal(step("INADIMPLENTE"), "overdue");
  assert.equal(step("PRESTAÇÃO DE CONTAS REJEITADA"), "overdue");
  assert.equal(step("ARQUIVADO"), "closed");
  assert.equal(step("EM EXECUÇÃO"), "open");
  assert.equal(step("SITUAÇÃO NOVA"), "open");
  assert.equal(step(undefined), "none");
  assert.equal(step(""), "none");
});

test("the totals add up and only the requested town has its items", () => {
  const all = view(data, snapshot, null);
  assert.equal(all.items, undefined);
  assert.equal(all.list.length, data.towns.length);
  for (const [i, town] of all.list.entries()) {
    assert.equal(town.items, undefined);
    assert.equal(town.findings, findings(data.towns[i]).length, town.slug);
    assert.deepEqual(Object.keys(town.steps), order);
    assert.equal(sum(Object.values(town.steps)), town.findings, town.slug);
  }
  const macapa = view(data, snapshot, null, "macapa");
  const source = data.towns.find((town) => town.slug === "macapa");
  assert.deepEqual(macapa.list, all.list);
  assert.equal(macapa.items.length, source.items.length);
  for (const [i, item] of macapa.items.entries()) {
    const { record, ...rest } = item;
    assert.deepEqual(rest, source.items[i]);
    assert.equal(record?.status, snapshot.rows[item.agreement]?.status);
    assert.equal(record?.process, data.agreements[item.agreement]?.process);
  }
  assert.equal(view(data, snapshot, null, "nowhere").items, undefined);
});

test("a change of status is listed only in the towns of that agreement", () => {
  const change = {
    agreement: "517135",
    date: "2027-01-08",
    from: "EXCLUÍDO",
    to: "CONCLUÍDO",
  };
  const feed = { ...snapshot, changes: [change] };
  const expected = [{ ...change, towns: ["sud-mennucci"] }];
  assert.deepEqual(view(data, feed, null).changes, expected);
  assert.deepEqual(view(data, feed, null, "sud-mennucci").changes, expected);
  assert.deepEqual(view(data, feed, null, "macapa").changes, []);
});

const listing = (...dates) =>
  dates
    .map((date) => date.split("-"))
    .map(([y, m, d]) => `{"ano" : "${y}", "mes" : "${m}", "dia" : "${d}"}`)
    .join(",");

test("the newest date on the page wins, in any order", () => {
  assert.equal(
    latest(listing("2026-11-13", "2026-12-11", "2025-12-31")),
    "2026-12-11",
  );
  assert.throws(() => latest("<title>Human Verification</title>"), /No date/);
});

const columns = [
  "NÚMERO CONVÊNIO",
  "SITUAÇÃO CONVÊNIO",
  "OBJETO DO CONVÊNIO",
  "VALOR CONVÊNIO",
  "VALOR LIBERADO",
  "DATA FINAL VIGÊNCIA",
];
const csv = (rows, names = columns) =>
  [names, ...rows]
    .map((row) => row.map((cell) => `"${cell}"`).join(";"))
    .join("\n");
const first = ["100001", "CONCLUÍDO", "AÇÃO; ÔNIBUS", "1234,56", "1000,00"];
const rows = [
  [...first, "31/12/2008"],
  ["100002", "NORMAL", "NOT FOLLOWED", "1,00", "1,00", "01/01/2010"],
  ["100003", "INADIMPLÊNCIA SUSPENSA", "OBRA", "50000,00", "0,00", ""],
];
const wanted = ["100001", "100003"];
const parsed = {
  100001: {
    status: "CONCLUÍDO",
    value: 1234.56,
    released: 1000,
    end: "2008-12-31",
  },
  100003: {
    status: "INADIMPLÊNCIA SUSPENSA",
    value: 50000,
    released: 0,
    end: null,
  },
};

// A local file header, the compressed bytes and what follows them in a ZIP.
function zip(text, level) {
  const body = deflateRawSync(Buffer.from(text, "latin1"), { level });
  const name = Buffer.from("20261211_Convenios.csv"),
    extra = Buffer.alloc(9),
    head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50, 0);
  head.writeUInt16LE(8, 8);
  head.writeUInt32LE(body.length, 18);
  head.writeUInt32LE(text.length, 22);
  head.writeUInt16LE(name.length, 26);
  head.writeUInt16LE(extra.length, 28);
  return Buffer.concat([head, name, extra, body, Buffer.from("PK\x01\x02end")]);
}
const stream = (bytes, size = bytes.length) => {
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(new Uint8Array(bytes.subarray(at, (at += size))));
    },
  });
};

test("the ZIP is read in pieces of any size", async () => {
  // Level 0 stores the text as it is, so a piece can end at any letter.
  for (const level of [0, 9]) {
    const bytes = zip(csv(rows), level);
    for (const size of [1, 2, 7, 29, 31, bytes.length])
      assert.deepEqual(
        await readAgreements(stream(bytes, size), wanted),
        parsed,
        `level ${level}, pieces of ${size}`,
      );
  }
});

test("a file that is incomplete or in another format is refused", async () => {
  const good = zip(csv(rows));
  const fails = (bytes, message, numbers = wanted) =>
    assert.rejects(readAgreements(stream(bytes, 5), numbers), message);
  await fails(good, /not found: 100009/, [...wanted, "100009"]);
  const renamed = columns.with(1, "SITUAÇÃO");
  await fails(zip(csv(rows, renamed)), /Missing column SITUAÇÃO CONVÊNIO/);
  await fails(good.subarray(0, 100), /ended early/);
  await fails(good.subarray(0, 20), /ended early/);
  const unsigned = Buffer.from(good);
  unsigned[0] = 0;
  await fails(unsigned, /Unexpected ZIP format/);
  // Letters read as a header announce a long name, so a page ends too soon.
  await fails(Buffer.from("<!DOCTYPE html>".repeat(200)), /ended early/);
});

const old = {
  date: "2026-12-11",
  rows: {
    100001: { ...parsed[100001], status: "INADIMPLENTE" },
    100003: parsed[100003],
  },
  changes: [
    { agreement: "100003", date: "2026-11-13", from: "NORMAL", to: "X" },
  ],
};
const change = {
  agreement: "100001",
  date: "2027-01-08",
  from: "INADIMPLENTE",
  to: "CONCLUÍDO",
};

test("a change is recorded once and the history is kept", () => {
  const before = structuredClone(old);
  const next = merge(old, "2027-01-08", parsed);
  assert.deepEqual(next, {
    date: "2027-01-08",
    rows: parsed,
    changes: [change, ...old.changes],
  });
  assert.deepEqual(old, before);
  assert.deepEqual(merge(next, "2027-02-12", parsed).changes, [
    change,
    ...old.changes,
  ]);
  // An agreement followed for the first time has no earlier status.
  const { 100001: _, ...fewer } = old.rows;
  assert.deepEqual(
    merge({ ...old, rows: fewer }, "2027-01-08", parsed).changes,
    old.changes,
  );
});

test("the live check downloads only a newer file and never goes back", async () => {
  const check = async (date, reply, numbers = wanted) => {
    const urls = [];
    const get = async (url) => {
      urls.push(String(url));
      return urls.length === 1 ? new Response(listing(date)) : reply;
    };
    return { result: await fetchMunicipal(old, numbers, get), urls };
  };
  const file = () => new Response(stream(zip(csv(rows)), 11));

  const same = await check("2026-12-11");
  assert.equal(same.result, old);
  assert.equal(same.urls.length, 1);

  await assert.rejects(check("2026-11-13", file()), /Older file/);

  const newer = await check("2027-01-08", file());
  assert.equal(newer.urls.length, 2);
  assert.match(newer.urls[1], /\/20270108_Convenios\.zip$/);
  assert.deepEqual(newer.result, merge(old, "2027-01-08", parsed));

  // An agreement added to the site is read even from a file already seen.
  const added = await check("2026-12-11", file(), [...wanted, "100002"]);
  assert.equal(added.urls.length, 2);
  assert.equal(added.result.rows[100002].status, "NORMAL");

  const down = () => new Response("", { status: 503 });
  await assert.rejects(check("2027-01-08", down()), /Agreements file 503/);
  await assert.rejects(
    fetchMunicipal(old, wanted, async () => down()),
    /Open data page 503/,
  );
});
