import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { balance, totals } from "../src/leniency.js";
import { ledger } from "../src/cases.js";

const data = JSON.parse(readFileSync("data/leniency.json", "utf8"));
const cases = JSON.parse(readFileSync("data/cases.json", "utf8"));
const cents = (value) => Math.round(value * 100);
const inCents = (value) => Math.abs(value * 100 - cents(value)) < 1e-4;

test("every agreement has one ID, dated amounts and a known recipient kind", () => {
  const ids = data.agreements.map((agreement) => agreement.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const agreement of data.agreements) {
    const where = agreement.id;
    assert.equal(where, `BR-LENIENCY-${agreement.number}`);
    assert.match(agreement.signed, /^\d{4}-\d{2}-\d{2}$/, where);
    assert.ok(agreement.agreed > 0 && inCents(agreement.agreed), where);
    assert.ok(agreement.principal_paid >= 0, where);
    assert.ok(inCents(agreement.principal_paid), where);
    assert.ok(
      [null, "settled", "in_progress"].includes(agreement.status),
      where,
    );
    // A name is left out only when the record says why.
    assert.equal(agreement.company === null, "withheld" in agreement, where);
    const dates = agreement.payments.map((payment) => payment.date);
    assert.deepEqual(dates, [...dates].sort(), where);
    for (const payment of agreement.payments) {
      assert.match(payment.date, /^\d{4}-\d{2}-\d{2}$/, where);
      assert.ok(payment.date <= data.refreshed, where);
      assert.ok(payment.value > 0 && inCents(payment.value), where);
      assert.ok(data.kinds[data.recipients[payment.to]], payment.to);
    }
  }
});

test("the amounts agreed add up to the total the Comptroller General prints", () => {
  const { agreements, agreed } = totals(data);
  assert.equal(agreements, 38);
  assert.equal(agreed, data.sources.list.printed_total);
  assert.equal(agreed, 20193392359.76);
});

test("a fine, a court deposit and an inflation entry are not money coming back", () => {
  assert.deepEqual(totals(data).paid, {
    returned: 8962645632.82,
    penalty: 2194503371.48,
    court_account: 270291869.45,
    adjustment: 15377717.05,
  });
  assert.equal(data.recipients["União multas"], "penalty");
  assert.equal(data.recipients["Conta Judicial"], "court_account");
});

test("an agreement adds no cash until a payment is on record", () => {
  // Signed on 28 December 2022, with no payment in the source.
  const unpaid = data.agreements.find((a) => a.id === "BR-LENIENCY-37");
  assert.deepEqual(unpaid.payments, []);
  assert.equal(unpaid.principal_paid, 0);
  assert.deepEqual(totals({ ...data, agreements: [unpaid] }), {
    agreements: 1,
    agreed: 583977360.48,
    paid: {},
  });
  // Its whole amount is still owed.
  assert.equal(balance({ ...data, agreements: [unpaid] }).owed, 583977360.48);
});

test("totals can be read as of any day", () => {
  const { agreements, agreed, paid } = totals(data, "2017-12-31");
  assert.equal(agreements, 2);
  assert.equal(agreed, 585694510.7);
  assert.equal(
    Object.values(paid).reduce((sum, value) => sum + cents(value), 0),
    2991073460,
  );
  assert.deepEqual(totals(data, "2016-01-01"), {
    agreements: 0,
    agreed: 0,
    paid: {},
  });
});

test("principal paid is just over half of the amount agreed", () => {
  assert.deepEqual(balance(data), {
    day: "2026-12-30",
    agreed: 20193392359.76,
    principal: 11090809997.32,
    owed: 9102582412.18,
    // A missing status is counted as unknown. It is never read as settled.
    status: { in_progress: 12, settled: 25, unknown: 1 },
  });
});

test("the agreement already in the case ledger is the same money, to the cent", () => {
  const linked = data.agreements.filter((agreement) => agreement.case);
  assert.equal(linked.length, 1);
  for (const agreement of linked) {
    const record = cases.cases.find((c) => c.id === agreement.case);
    const sums = ledger(record).totals;
    const paid = {};
    for (const payment of agreement.payments) {
      const kind = data.recipients[payment.to];
      paid[kind] = (paid[kind] ?? 0) + cents(payment.value);
    }
    assert.deepEqual(paid, {
      returned: cents(sums.returned.BRL.known),
      penalty: cents(sums.penalty.BRL.known),
    });
  }
});
