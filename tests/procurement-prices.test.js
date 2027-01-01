import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  evaluateTender,
  parseTimestampMs,
  priorComparables,
  replay,
} from "../src/procurement-prices.js";

const record = JSON.parse(readFileSync("data/procurement-prices.json", "utf8"));

test("every tender has valid dates, bulk flag, positive unit math and official PNCP URL", () => {
  assert.equal(record.timezone, "America/Sao_Paulo");
  assert.equal(record.tenders.length, 7);
  for (const t of record.tenders) {
    assert.match(
      t.pncp_url,
      /^https:\/\/pncp\.gov\.br\/app\/editais\/\d{14}\/\d{4}\/\d+$/,
    );
    const pubMs = parseTimestampMs(t.published_at);
    const openMs = parseTimestampMs(t.bid_open_at);
    const closeMs = parseTimestampMs(t.bid_close_at);
    const resPubMs = parseTimestampMs(t.result_published_at);
    const resUpdMs = parseTimestampMs(t.result_updated_at);
    assert.ok(
      pubMs !== null &&
        openMs !== null &&
        closeMs !== null &&
        resPubMs !== null &&
        resUpdMs !== null,
    );
    assert.ok(pubMs <= closeMs, `${t.id} published <= close`);
    assert.ok(openMs <= closeMs, `${t.id} bid_open <= bid_close`);
    assert.ok(resPubMs <= resUpdMs, `${t.id} result published <= updated`);
    assert.ok(
      t.result_date <= t.result_published_at.slice(0, 10),
      `${t.id} result date <= result published`,
    );
    assert.equal(
      t.bulk,
      t.quantity >= record.item.bulk_min_quantity,
      `${t.id} bulk matches bulk_min_quantity`,
    );
    assert.equal(
      Math.round(t.winning_unit_brl * t.quantity * 100) / 100,
      t.ceiling_total_brl,
      `${t.id} unit * qty == ceiling`,
    );
    assert.equal(t.item_cash_spent_brl, null);
    if (t.supplier_budget_context) {
      assert.equal(
        t.supplier_budget_context.tcesp_checked_period,
        record.sources.tcesp.period_covered,
      );
    }
  }
});

test("prior comparables use publication timestamps, exclude ties, and handle timezones safely", () => {
  // Santo André was awarded on 2025-12-12, but published on PNCP on 2025-12-19.
  // A cutoff on 2025-12-15 must see Mauá only, never Santo André.
  const midDecember = priorComparables(record, "SBC-2026-70-6", {
    cutoff: "2025-12-15T00:00:00",
  });
  assert.deepEqual(
    midDecember.map((t) => t.id),
    ["MAU-2025-61-2"],
  );

  // Exact timestamp tie must be excluded (strictly before cutoff).
  const exactTie = priorComparables(record, "SBC-2026-70-6", {
    cutoff: "2025-12-19T16:24:11",
  });
  assert.deepEqual(
    exactTie.map((t) => t.id),
    ["MAU-2025-61-2"],
  );

  // Explicit UTC cutoff equal to 2025-12-19T16:24:11-03:00 is 19:24:11Z (tie excluded).
  const utcTie = priorComparables(record, "SBC-2026-70-6", {
    cutoff: "2025-12-19T19:24:11Z",
  });
  assert.deepEqual(
    utcTie.map((t) => t.id),
    ["MAU-2025-61-2"],
  );

  // One second later in UTC includes Santo André.
  const utcAfter = priorComparables(record, "SBC-2026-70-6", {
    cutoff: "2025-12-19T19:24:12Z",
  });
  assert.deepEqual(
    utcAfter.map((t) => t.id),
    ["MAU-2025-61-2", "SA-2025-268-19"],
  );

  // Peer with explicit -03:00 offset 1 minute after a UTC cutoff must never leak.
  const mixed = structuredClone(record);
  mixed.tenders.push({
    ...mixed.tenders[2],
    id: "FUTURE-OFFSET",
    result_published_at: "2026-03-13T09:31:00-03:00",
  });
  const utcClose = priorComparables(mixed, "SBC-2026-70-6", {
    cutoff: "2026-03-13T12:30:00Z",
  });
  assert.deepEqual(
    utcClose.map((t) => t.id),
    ["MAU-2025-61-2", "SA-2025-268-19"],
  );

  // São Bernardo's March 2026 bid close must never see June 2026 awards.
  const sbcPriors = priorComparables(record, "SBC-2026-70-6");
  assert.deepEqual(
    sbcPriors.map((t) => t.id),
    ["MAU-2025-61-2", "SA-2025-268-19"],
  );

  // Rio Grande da Serra entered PNCP on 2026-06-08 and was edited on 2026-08-06.
  // A cutoff in July 2026 must exclude RGS because its row was edited after cutoff,
  // while a cutoff after 2026-08-06 includes it again.
  const julyCutoff = priorComparables(record, "SBC-2026-70-6", {
    cutoff: "2026-07-01T00:00:00",
  });
  assert.deepEqual(
    julyCutoff.map((t) => t.id),
    ["MAU-2025-61-2", "SA-2025-268-19", "RPI-2026-48-29"],
  );
  const sepCutoff = priorComparables(record, "SBC-2026-70-6", {
    cutoff: "2026-09-01T00:00:00",
  });
  assert.deepEqual(
    sepCutoff.map((t) => t.id),
    ["MAU-2025-61-2", "SA-2025-268-19", "RGS-2026-17-65", "RPI-2026-48-29"],
  );

  // An unparseable result_updated_at fails closed and excludes that peer.
  const badUpd = structuredClone(record);
  badUpd.tenders.find((t) => t.id === "MAU-2025-61-2").result_updated_at =
    "not-a-timestamp";
  assert.deepEqual(
    priorComparables(badUpd, "SBC-2026-70-6").map((t) => t.id),
    ["SA-2025-268-19"],
  );
});

test("missing or invalid cutoffs fail closed and unknown stages throw", () => {
  assert.deepEqual(
    priorComparables(record, "SBC-2026-70-6", { cutoff: null }),
    [],
  );
  assert.deepEqual(
    priorComparables(record, "SBC-2026-70-6", { cutoff: "not-a-date" }),
    [],
  );

  const missingClose = structuredClone(record);
  const sbc = missingClose.tenders.find((t) => t.id === "SBC-2026-70-6");
  sbc.bid_close_at = null;
  assert.deepEqual(priorComparables(missingClose, "SBC-2026-70-6"), []);

  assert.throws(
    () => priorComparables(record, "SBC-2026-70-6", { stage: "bogus" }),
    /Unknown stage/,
  );
  assert.throws(
    () => evaluateTender(record, "SBC-2026-70-6", { stage: "bogus" }),
    /Unknown stage/,
  );
});

test("São Bernardo simvastatin 20 mg is flagged as unusual_price against its bid-close benchmark while estimates stay reference_only", () => {
  const res = evaluateTender(record, "SBC-2026-70-6");

  // Retrospective award check against the benchmark frozen at bid close (2026-03-13):
  // Mauá + Santo André were already public on PNCP with a R$ 0.0582 median;
  // PNCP published São Bernardo's R$ 0.1260 winning price on 2026-03-20.
  const award = res.retrospective_award_check;
  assert.equal(award.status, "flagged");
  assert.equal(award.flagged, true);
  assert.equal(award.flag_level, "unusual_price");
  assert.equal(award.prior_count, 2);
  assert.equal(award.expected_median_brl, 0.0582);
  assert.equal(award.expected_min_brl, 0.0475);
  assert.equal(award.expected_max_brl, 0.0689);
  assert.equal(award.ratio_vs_median, 2.1649);
  assert.equal(award.ratio_vs_max_prior, 1.8287);
  assert.equal(award.ceiling_gap_vs_median_brl, 1047510);
  assert.equal(award.ceiling_gap_vs_max_prior_brl, 882195);

  // Initial city estimates report ratio_vs_median for reference without triggering alert levels.
  const est = res.publication_estimate_check;
  assert.equal(est.status, "reference_only");
  assert.equal(est.flagged, false);
  assert.equal(est.flag_level, null);
  assert.equal(est.ratio_vs_median, 2.5773);

  // Price ceiling stays distinct from actual budget cash spent despite PNCP srp=false.
  assert.equal(res.budget_execution.pncp_srp_flag, false);
  assert.equal(res.budget_execution.is_price_registration_ceiling, true);
  assert.equal(res.budget_execution.ceiling_total_brl, 1946700);
  assert.equal(res.budget_execution.item_cash_spent_brl, null);
  assert.equal(
    res.budget_execution.supplier_tcesp_context.all_pncp_items_same_supplier,
    35,
  );
  assert.equal(
    res.budget_execution.supplier_tcesp_context.tcesp_paid_2026_ytd_brl,
    3579111.22,
  );
});

test("chronological bulk replay has no false alarms on later June 2026 awards", () => {
  const rows = replay(record);
  assert.deepEqual(
    rows.map((r) => [
      r.id,
      r.retrospective_award_check.status,
      r.retrospective_award_check.flag_level,
    ]),
    [
      ["MAU-2025-61-2", "insufficient_history", null],
      ["SA-2025-268-19", "insufficient_history", null],
      ["SBC-2026-70-6", "flagged", "unusual_price"],
      ["RGS-2026-17-65", "ok", null],
      ["RPI-2026-48-29", "ok", null],
    ],
  );

  // Both June 2026 neighbors cleared at 0.87x of the three-city prior median (R$ 0.0689),
  // and their high city estimates remain unflagged (reference_only).
  const rgs = rows.find((r) => r.id === "RGS-2026-17-65");
  const rpi = rows.find((r) => r.id === "RPI-2026-48-29");
  assert.equal(rgs.retrospective_award_check.expected_median_brl, 0.0689);
  assert.equal(rgs.retrospective_award_check.flagged, false);
  assert.equal(rgs.retrospective_award_check.flag_level, null);
  assert.equal(rgs.publication_estimate_check.status, "reference_only");
  assert.equal(rgs.publication_estimate_check.flagged, false);
  assert.equal(rgs.publication_estimate_check.flag_level, null);
  assert.equal(rpi.retrospective_award_check.expected_median_brl, 0.0689);
  assert.equal(rpi.retrospective_award_check.flagged, false);
  assert.equal(rpi.retrospective_award_check.flag_level, null);
  assert.equal(rpi.publication_estimate_check.status, "reference_only");
  assert.equal(rpi.publication_estimate_check.flagged, false);
  assert.equal(rpi.publication_estimate_check.flag_level, null);

  // Rio Grande da Serra shows a price ceiling (R$ 21,564) with R$ 0 paid on TCESP.
  assert.equal(rgs.budget_execution.ceiling_total_brl, 21564);
  assert.equal(
    rgs.budget_execution.supplier_tcesp_context.tcesp_paid_2026_ytd_brl,
    0,
  );

  // openOnly excludes ME/EPP reserved lots from replay and peer pools.
  const openRows = replay(record, { openOnly: true });
  assert.deepEqual(
    openRows.map((r) => r.id),
    ["MAU-2025-61-2", "SA-2025-268-19", "SBC-2026-70-6", "RPI-2026-48-29"],
  );
  const openWithSmall = priorComparables(record, "SBC-2026-70-6", {
    minQuantity: 1,
    openOnly: true,
  });
  assert.deepEqual(
    openWithSmall.map((t) => t.id),
    ["DIA-2025-26-1789683", "MAU-2025-61-2", "SA-2025-268-19"],
  );
});

test("sensitivity check including Diadema small 2025 lots keeps São Bernardo flagged at look_again", () => {
  const res = evaluateTender(record, "SBC-2026-70-6", { minQuantity: 1 });
  assert.equal(res.retrospective_award_check.prior_count, 4);
  assert.equal(res.retrospective_award_check.expected_median_brl, 0.06445);
  assert.equal(res.retrospective_award_check.flagged, true);
  assert.equal(res.retrospective_award_check.flag_level, "look_again");
  assert.equal(res.retrospective_award_check.ratio_vs_median, 1.955);
});

test("hiding the published winning price returns missing_price and no alert (retrospective check)", () => {
  for (const badPrice of [null, undefined, 0, -0.05]) {
    const mutated = structuredClone(record);
    const sbc = mutated.tenders.find((t) => t.id === "SBC-2026-70-6");
    sbc.estimated_unit_brl = badPrice;
    sbc.winning_unit_brl = badPrice;
    const res = evaluateTender(mutated, "SBC-2026-70-6");
    assert.equal(res.retrospective_award_check.status, "missing_price");
    assert.equal(res.retrospective_award_check.flagged, null);
    assert.equal(res.retrospective_award_check.flag_level, null);
    assert.equal(res.retrospective_award_check.ratio_vs_median, null);
    assert.equal(res.retrospective_award_check.expected_median_brl, 0.0582);
    assert.equal(res.publication_estimate_check.status, "missing_price");
    assert.equal(res.publication_estimate_check.flagged, null);
    assert.equal(res.publication_estimate_check.flag_level, null);
  }

  // Peers with zero or undefined winning_unit_brl are excluded from comparables.
  const badPeer = structuredClone(record);
  badPeer.tenders.find((t) => t.id === "MAU-2025-61-2").winning_unit_brl = 0;
  badPeer.tenders.find((t) => t.id === "SA-2025-268-19").winning_unit_brl =
    undefined;
  assert.deepEqual(priorComparables(badPeer, "SBC-2026-70-6"), []);
});

test("two-level winning-bid thresholds use exact scaled integer comparison and reject inverted ratios", () => {
  // Peers [0.6001, 0.6002] => median 0.60015; exact 1.5x is 0.900225 and exact 2.0x is 1.2003.
  const makeTarget = (id, winningPrice, estimatePrice = 1.5) => ({
    id,
    city: "C",
    published_at: "2025-03-01T00:00:00",
    bid_close_at: "2025-03-10T00:00:00",
    result_date: "2025-03-15",
    result_published_at: "2025-03-15T00:00:00",
    quantity: 100000,
    lot_scope: "open",
    estimated_unit_brl: estimatePrice,
    winning_unit_brl: winningPrice,
    pncp_srp_flag: true,
    is_price_registration_ceiling: true,
    ceiling_total_brl: Math.round(winningPrice * 100000 * 100) / 100,
    item_cash_spent_brl: null,
  });

  const synthetic = {
    item: { bulk_min_quantity: 50000 },
    rules: {
      min_prior_comparables: 2,
      flag_ratio_vs_prior_median: 1.5,
      unusual_ratio_vs_prior_median: 2,
    },
    tenders: [
      {
        id: "P1",
        city: "A",
        published_at: "2025-01-01T00:00:00",
        bid_close_at: "2025-01-10T00:00:00",
        result_date: "2025-01-15",
        result_published_at: "2025-01-15T00:00:00",
        quantity: 100000,
        lot_scope: "open",
        estimated_unit_brl: 0.7,
        winning_unit_brl: 0.6001,
        pncp_srp_flag: true,
        is_price_registration_ceiling: true,
        ceiling_total_brl: 60010,
        item_cash_spent_brl: null,
      },
      {
        id: "P2",
        city: "B",
        published_at: "2025-02-01T00:00:00",
        bid_close_at: "2025-02-10T00:00:00",
        result_date: "2025-02-15",
        result_published_at: "2025-02-15T00:00:00",
        quantity: 100000,
        lot_scope: "open",
        estimated_unit_brl: 0.7,
        winning_unit_brl: 0.6002,
        pncp_srp_flag: true,
        is_price_registration_ceiling: true,
        ceiling_total_brl: 60020,
        item_cash_spent_brl: null,
      },
      makeTarget("TARGET-BELOW-15", 0.9002),
      makeTarget("TARGET-LOOK-AGAIN", 0.9003),
      makeTarget("TARGET-BELOW-20", 1.2002),
      makeTarget("TARGET-UNUSUAL", 1.2003),
    ],
  };

  // 0.9002 has exact ratio 1.4999583... (< 1.5), which rounds to 1.5000 at 4 decimals.
  const below15 = evaluateTender(synthetic, "TARGET-BELOW-15");
  assert.equal(below15.retrospective_award_check.expected_median_brl, 0.60015);
  assert.equal(below15.retrospective_award_check.ratio_vs_median, 1.5);
  assert.equal(below15.retrospective_award_check.flagged, false);
  assert.equal(below15.retrospective_award_check.flag_level, null);
  assert.equal(below15.retrospective_award_check.status, "ok");

  // City estimate at 1.5000 (2.4994x) stays reference_only without alert levels.
  assert.equal(below15.publication_estimate_check.status, "reference_only");
  assert.equal(below15.publication_estimate_check.flagged, false);
  assert.equal(below15.publication_estimate_check.flag_level, null);

  // 0.9003 exceeds 0.900225 => look_again.
  const lookAgain = evaluateTender(synthetic, "TARGET-LOOK-AGAIN");
  assert.equal(lookAgain.retrospective_award_check.status, "flagged");
  assert.equal(lookAgain.retrospective_award_check.flagged, true);
  assert.equal(lookAgain.retrospective_award_check.flag_level, "look_again");

  // 1.2002 is strictly below exact 2.0x (1.2003) => stays look_again.
  const below20 = evaluateTender(synthetic, "TARGET-BELOW-20");
  assert.equal(below20.retrospective_award_check.status, "flagged");
  assert.equal(below20.retrospective_award_check.flagged, true);
  assert.equal(below20.retrospective_award_check.flag_level, "look_again");

  // 1.2003 hits exact 2.0x => unusual_price.
  const unusual = evaluateTender(synthetic, "TARGET-UNUSUAL");
  assert.equal(unusual.retrospective_award_check.status, "flagged");
  assert.equal(unusual.retrospective_award_check.flagged, true);
  assert.equal(unusual.retrospective_award_check.flag_level, "unusual_price");

  // Invalid or inverted thresholds fail fast.
  assert.throws(
    () => evaluateTender(record, "SBC-2026-70-6", { flagRatio: 0 }),
    /Invalid flagRatio/,
  );
  assert.throws(
    () =>
      evaluateTender(record, "SBC-2026-70-6", {
        flagRatio: 1.5,
        unusualRatio: 1.5,
      }),
    /Invalid unusualRatio/,
  );

  // Passing { cutoff } without stage overrides only retrospective_award_check.
  const withBidCloseCutoff = evaluateTender(record, "SBC-2026-70-6", {
    cutoff: "2025-12-15T00:00:00",
  });
  assert.equal(withBidCloseCutoff.retrospective_award_check.prior_count, 1);
  assert.equal(withBidCloseCutoff.publication_estimate_check.prior_count, 2);
});
