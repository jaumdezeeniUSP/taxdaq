// Unit prices are stored in ten-thousandths of a Brazilian real (0.0001 BRL)
// so comparisons and ceiling gaps never drift from floating-point rounding.
const micro = (value) => Math.round(value * 10000);
const roundCents = (value) => Math.round(value * 100) / 100;
const isPositivePrice = (value) =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const ISO_WITH_TZ =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const ISO_NAIVE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;
const VALID_STAGES = new Set(["bid_close", "publication"]);

// Parse ISO-8601 timestamps to epoch milliseconds. Naive PNCP timestamps without
// an offset default to America/Sao_Paulo (-03:00, fixed since Brazil ended DST in 2019).
export function parseTimestampMs(value, defaultOffset = "-03:00") {
  if (typeof value !== "string" || !value) return null;
  let normalized;
  if (ISO_WITH_TZ.test(value)) {
    normalized = value;
  } else if (ISO_NAIVE.test(value)) {
    normalized = `${value}${defaultOffset}`;
  } else {
    return null;
  }
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

// Twice the median in 0.0001 BRL units (always an exact integer, avoiding
// .5 rounding when the peer count is even).
function medianTwiceMicro(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid] * 2
    : sorted[mid - 1] + sorted[mid];
}

// Comparable bids published and last updated strictly before the target cutoff.
// Uses result_published_at and result_updated_at (not result_date) so neither
// publication delays nor post-cutoff PNCP edits can leak future information.
// Returns [] if the cutoff is missing or unparseable (fail closed).
export function priorComparables(record, targetId, options = {}) {
  const target = record.tenders.find((t) => t.id === targetId);
  if (!target) throw new Error(`Unknown tender id: ${targetId}`);

  const stage = options.stage ?? "bid_close";
  if (!VALID_STAGES.has(stage)) {
    throw new Error(`Unknown stage: ${stage}`);
  }

  const cutoffRaw =
    options.cutoff !== undefined
      ? options.cutoff
      : stage === "publication"
        ? target.published_at
        : target.bid_close_at;
  const cutoffMs = parseTimestampMs(cutoffRaw);
  if (cutoffMs === null) return [];

  const minQuantity =
    options.minQuantity ?? record.item?.bulk_min_quantity ?? 50000;
  const openOnly = options.openOnly ?? false;

  return record.tenders
    .filter((t) => {
      if (t.id === target.id) return false;
      const pubMs = parseTimestampMs(t.result_published_at);
      if (pubMs === null || pubMs >= cutoffMs) return false;
      if (t.result_updated_at !== undefined && t.result_updated_at !== null) {
        const updMs = parseTimestampMs(t.result_updated_at);
        if (updMs === null || updMs >= cutoffMs) return false;
      }
      if (!isPositivePrice(t.winning_unit_brl)) return false;
      if (
        typeof t.quantity !== "number" ||
        !Number.isFinite(t.quantity) ||
        t.quantity < minQuantity
      ) {
        return false;
      }
      if (openOnly && t.lot_scope !== "open") return false;
      return true;
    })
    .sort((a, b) => {
      const diff =
        parseTimestampMs(a.result_published_at) -
        parseTimestampMs(b.result_published_at);
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });
}

// Evaluate one tender's later published winning bid retroactively against a
// benchmark frozen at bid close (and check the city's initial estimate against
// comparables frozen at publication) without reading future awards.
export function evaluateTender(record, targetId, options = {}) {
  const target = record.tenders.find((t) => t.id === targetId);
  if (!target) throw new Error(`Unknown tender id: ${targetId}`);

  const { cutoff, stage, bidCloseCutoff, publicationCutoff, ...sharedOptions } =
    options;
  if (stage !== undefined && !VALID_STAGES.has(stage)) {
    throw new Error(`Unknown stage: ${stage}`);
  }

  const minPrior = options.minPrior ?? record.rules?.min_prior_comparables ?? 2;
  const flagRatio =
    options.flagRatio ?? record.rules?.flag_ratio_vs_prior_median ?? 1.5;
  if (
    typeof flagRatio !== "number" ||
    !Number.isFinite(flagRatio) ||
    flagRatio <= 0
  ) {
    throw new Error(`Invalid flagRatio: ${flagRatio}`);
  }
  const unusualRatio =
    options.unusualRatio ?? record.rules?.unusual_ratio_vs_prior_median ?? 2;
  if (
    typeof unusualRatio !== "number" ||
    !Number.isFinite(unusualRatio) ||
    unusualRatio <= flagRatio
  ) {
    throw new Error(`Invalid unusualRatio: ${unusualRatio}`);
  }
  const flagRatioScaled = Math.round(flagRatio * 10000);
  const unusualRatioScaled = Math.round(unusualRatio * 10000);

  const bidCloseOpts = { ...sharedOptions, stage: "bid_close" };
  if (bidCloseCutoff !== undefined) {
    bidCloseOpts.cutoff = bidCloseCutoff;
  } else if (
    cutoff !== undefined &&
    (stage === undefined || stage === "bid_close")
  ) {
    bidCloseOpts.cutoff = cutoff;
  }

  const pubOpts = { ...sharedOptions, stage: "publication" };
  if (publicationCutoff !== undefined) {
    pubOpts.cutoff = publicationCutoff;
  } else if (cutoff !== undefined && stage === "publication") {
    pubOpts.cutoff = cutoff;
  }

  const priorAtBidClose = priorComparables(record, targetId, bidCloseOpts);
  const priorAtPublication = priorComparables(record, targetId, pubOpts);

  // Two alert levels (look_again at 1.5x, unusual_price at 2.0x) apply to
  // retrospective winning-bid checks only; city estimates stay reference_only.
  const summarize = (peers, candidatePrice, applyAlertLevels) => {
    const prices = peers.map((p) => micro(p.winning_unit_brl));
    if (prices.length < minPrior) {
      return {
        status: "insufficient_history",
        prior_count: prices.length,
        prior_ids: peers.map((p) => p.id),
        expected_median_brl: null,
        expected_min_brl: null,
        expected_max_brl: null,
        ratio_vs_median: null,
        ratio_vs_max_prior: null,
        flagged: null,
        flag_level: null,
        ceiling_gap_vs_median_brl: null,
        ceiling_gap_vs_max_prior_brl: null,
      };
    }

    const medTwice = medianTwiceMicro(prices);
    const minMicro = Math.min(...prices);
    const maxMicro = Math.max(...prices);
    const expectedMedian = medTwice / 20000;
    const expectedMin = minMicro / 10000;
    const expectedMax = maxMicro / 10000;

    if (!isPositivePrice(candidatePrice)) {
      return {
        status: "missing_price",
        prior_count: prices.length,
        prior_ids: peers.map((p) => p.id),
        expected_median_brl: expectedMedian,
        expected_min_brl: expectedMin,
        expected_max_brl: expectedMax,
        ratio_vs_median: null,
        ratio_vs_max_prior: null,
        flagged: null,
        flag_level: null,
        ceiling_gap_vs_median_brl: null,
        ceiling_gap_vs_max_prior_brl: null,
      };
    }

    const candMicro = micro(candidatePrice);
    // Exact integer comparison: (candMicro / (medTwice / 2)) >= (ratioScaled / 10000)
    const lookAgain =
      applyAlertLevels && candMicro * 20000 >= medTwice * flagRatioScaled;
    const unusualPrice =
      applyAlertLevels && candMicro * 20000 >= medTwice * unusualRatioScaled;
    const flagLevel = unusualPrice
      ? "unusual_price"
      : lookAgain
        ? "look_again"
        : null;
    const flagged = applyAlertLevels ? lookAgain : false;
    const status = !applyAlertLevels
      ? "reference_only"
      : flagged
        ? "flagged"
        : "ok";
    const ratioVsMedian = Number((candidatePrice / expectedMedian).toFixed(4));
    const ratioVsMax = Number((candidatePrice / expectedMax).toFixed(4));
    const ceilingGapMedian = roundCents(
      ((candMicro * 2 - medTwice) * target.quantity) / 20000,
    );
    const ceilingGapMax = roundCents(
      ((candMicro - maxMicro) * target.quantity) / 10000,
    );

    return {
      status,
      prior_count: prices.length,
      prior_ids: peers.map((p) => p.id),
      expected_median_brl: expectedMedian,
      expected_min_brl: expectedMin,
      expected_max_brl: expectedMax,
      ratio_vs_median: ratioVsMedian,
      ratio_vs_max_prior: ratioVsMax,
      flagged,
      flag_level: flagLevel,
      ceiling_gap_vs_median_brl: ceilingGapMedian,
      ceiling_gap_vs_max_prior_brl: ceilingGapMax,
    };
  };

  return {
    id: target.id,
    city: target.city,
    published_at: target.published_at,
    bid_close_at: target.bid_close_at,
    result_date: target.result_date,
    result_published_at: target.result_published_at,
    quantity: target.quantity,
    lot_scope: target.lot_scope,
    estimated_unit_brl: target.estimated_unit_brl,
    revealed_winning_unit_brl: target.winning_unit_brl,
    publication_estimate_check: summarize(
      priorAtPublication,
      target.estimated_unit_brl,
      false,
    ),
    retrospective_award_check: summarize(
      priorAtBidClose,
      target.winning_unit_brl,
      true,
    ),
    // Keep price-registration ceilings strictly separate from actual budget cash spent.
    budget_execution: {
      pncp_srp_flag: target.pncp_srp_flag,
      is_price_registration_ceiling: target.is_price_registration_ceiling,
      ceiling_total_brl: target.ceiling_total_brl,
      item_cash_spent_brl: target.item_cash_spent_brl,
      supplier_tcesp_context: target.supplier_budget_context ?? null,
    },
  };
}

// Chronological replay of all eligible tenders in bid-closing order.
export function replay(record, options = {}) {
  const minQuantity =
    options.minQuantity ?? record.item?.bulk_min_quantity ?? 50000;
  const openOnly = options.openOnly ?? false;
  return record.tenders
    .filter(
      (t) =>
        typeof t.quantity === "number" &&
        Number.isFinite(t.quantity) &&
        t.quantity >= minQuantity &&
        (!openOnly || t.lot_scope === "open"),
    )
    .sort((a, b) => {
      const aMs = parseTimestampMs(a.bid_close_at) ?? Number.POSITIVE_INFINITY;
      const bMs = parseTimestampMs(b.bid_close_at) ?? Number.POSITIVE_INFINITY;
      return aMs !== bMs ? aMs - bMs : a.id.localeCompare(b.id);
    })
    .map((t) => evaluateTender(record, t.id, options));
}
