import type {
  RangeChannelMetricAggregate,
  RangeMetricsResult,
  RangeMetricTotals,
  RangePostMetricRow,
  RangePostRows,
} from "./types";

/**
 * Most post rows `findRangePostRows` returns (newest first). The range can be
 * a year, and the answer goes to the browser with full captions, so it is
 * capped; the Posts tile counts every post, not only these rows. Rows beyond
 * the cap are reported through `RangePostRows.truncated`, never dropped
 * silently.
 */
export const RANGE_POST_ROWS_LIMIT = 500;

/**
 * Turns what the repository fetched with `LIMIT limit + 1` into the capped
 * rows plus the truncation flag: one extra row proves that more exist.
 */
export function capRangePostRows(
  fetched: RangePostMetricRow[],
  limit: number = RANGE_POST_ROWS_LIMIT,
): RangePostRows {
  if (fetched.length <= limit) {
    return { rows: fetched, truncated: false };
  }
  return { rows: fetched.slice(0, limit), truncated: true };
}

/**
 * Pure aggregation for the Analyze range read model (T-321). Turns the
 * per-channel sums returned by the repository into per-channel and workspace
 * totals. A range or channel with no metric row yields `null` metrics, never
 * 0 (the "No data yet" rule). The engagement rate is the mean of the stored
 * per-post rates, so the workspace value is weighted by metric rows, not an
 * average of channel averages.
 */
export function toMetricTotals(
  metricRows: number,
  sums: {
    reach: number;
    impressions: number | null;
    likes: number;
    comments: number;
    engagementRateSum: number;
    engagementRateRows?: number;
  },
): RangeMetricTotals {
  if (metricRows === 0) {
    return {
      metricRows: 0,
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      engagementRate: null,
    };
  }
  const rateRows = sums.engagementRateRows ?? metricRows;
  return {
    metricRows,
    reach: sums.reach,
    impressions: sums.impressions,
    likes: sums.likes,
    comments: sums.comments,
    engagementRate: rateRows === 0 ? null : sums.engagementRateSum / rateRows,
  };
}

export function buildRangeMetricsResult(
  aggregates: RangeChannelMetricAggregate[],
): RangeMetricsResult {
  const channels = aggregates
    .filter((aggregate) => aggregate.metricRows > 0)
    .map((aggregate) => ({
      connectedAccountId: aggregate.connectedAccountId,
      ...toMetricTotals(aggregate.metricRows, aggregate),
    }));

  const sums = aggregates.reduce(
    (acc, aggregate) => ({
      metricRows: acc.metricRows + aggregate.metricRows,
      reach: acc.reach + aggregate.reach,
      impressions:
        acc.impressions === null && aggregate.impressions === null
          ? null
          : (acc.impressions ?? 0) + (aggregate.impressions ?? 0),
      likes: acc.likes + aggregate.likes,
      comments: acc.comments + aggregate.comments,
      engagementRateSum: acc.engagementRateSum + aggregate.engagementRateSum,
      engagementRateRows:
        acc.engagementRateRows +
        (aggregate.engagementRateRows ?? aggregate.metricRows),
    }),
    {
      metricRows: 0,
      reach: 0,
      impressions: null as number | null,
      likes: 0,
      comments: 0,
      engagementRateSum: 0,
      engagementRateRows: 0,
    },
  );

  return { totals: toMetricTotals(sums.metricRows, sums), channels };
}
