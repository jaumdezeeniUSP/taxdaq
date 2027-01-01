import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const kept = JSON.parse(readFileSync("data/school-works.json", "utf8"));
const works = kept.works.map((row) =>
  Object.fromEntries(kept.fields.map((field, i) => [field, row[i]])),
);
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 864e5;
const completed = (list) => [
  list.filter((w) => w.status_later === "Concluída").length,
  list.length,
];
const behind = (w) =>
  (100 * days(w.signed, kept.then)) / days(w.signed, w.deadline) - w.built;
const known = works.filter((w) => w.status_later);
const newer = known.filter((w) => w.signed >= "2016-01-01");
const older = known.filter((w) => w.signed < "2016-01-01");

test("every work was unfinished in May 2017, 90 to 450 days before its deadline", () => {
  assert.equal(works.length, 1743);
  assert.equal(new Set(works.map((w) => w.id)).size, works.length);
  for (const w of works) {
    assert.ok(w.signed < kept.then && w.built >= 0 && w.built < 100, w.id);
    const left = days(kept.then, w.deadline);
    assert.ok(left >= 90 && left <= 450, w.id);
    assert.ok(days(w.deadline, kept.later) >= 90, w.id);
    assert.ok(w.inspected === null || w.inspected <= kept.then, w.id);
  }
});

test("the counts on the page follow from the records", () => {
  assert.deepEqual(completed(older), [325, 1170]);
  assert.deepEqual(completed(newer), [130, 558]);
  const band = (list, low, high) =>
    completed(list.filter((w) => behind(w) > low && behind(w) <= high));
  assert.deepEqual(band(newer, -Infinity, 0), [60, 100]);
  assert.deepEqual(band(newer, 0, 20), [39, 104]);
  assert.deepEqual(band(newer, 20, 40), [18, 153]);
  assert.deepEqual(band(newer, 40, 60), [10, 148]);
  assert.deepEqual(band(newer, 60, Infinity), [3, 53]);
  assert.deepEqual(band(older, 20, Infinity), [59, 650]);
  const almost = newer.filter(
    (w) => w.status_later !== "Concluída" && w.built_later >= 95,
  );
  assert.equal(almost.length, 49);
  assert.equal(almost.filter((w) => behind(w) > 20).length, 323 - 304);
  const both = known.filter((w) => w.deadline_later);
  const moved = both.filter((w) => w.deadline_later > w.deadline);
  assert.deepEqual([moved.length, both.length], [1335, 1682]);
});

test("the school of the timeline matches the page", () => {
  const { city, signed, deadline, built, inspected_later } = works.find(
    (w) => w.id === 1010653,
  );
  assert.deepEqual(
    [city, signed, deadline, built, inspected_later],
    ["Viana", "2017-01-02", "2017-10-29", 23.03, "2018-04-27"],
  );
  assert.equal(days(deadline, "2018-04-13"), 166);
});
