import { asConnectedAccountId } from "@postific/shared";
import { describe, expect, it } from "vitest";

import { buildRangeMetricsResult } from "./range-metrics";
import type { RangeChannelMetricAggregate } from "./types";

const IG = asConnectedAccountId("ig");
const FB = asConnectedAccountId("fb");

function aggregate(
  overrides: Partial<RangeChannelMetricAggregate> &
    Pick<RangeChannelMetricAggregate, "connectedAccountId">,
): RangeChannelMetricAggregate {
  return {
    metricRows: 1,
    reach: 0,
    impressions: 0,
    likes: 0,
    comments: 0,
    engagementRateSum: 0,
    ...overrides,
  };
}

describe("buildRangeMetricsResult", () => {
  it("has no data, not zeros, when nothing was ingested in the range", () => {
    const result = buildRangeMetricsResult([]);
    expect(result.channels).toEqual([]);
    expect(result.totals).toEqual({
      metricRows: 0,
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      engagementRate: null,
    });
  });

  it("sums metrics across channels and averages the engagement rate over metric rows", () => {
    const result = buildRangeMetricsResult([
      aggregate({
        connectedAccountId: IG,
        metricRows: 3,
        reach: 300,
        impressions: 500,
        likes: 30,
        comments: 6,
        engagementRateSum: 0.3, // mean 0.10
      }),
      aggregate({
        connectedAccountId: FB,
        metricRows: 1,
        reach: 100,
        impressions: 120,
        likes: 5,
        comments: 1,
        engagementRateSum: 0.02, // mean 0.02
      }),
    ]);

    expect(result.totals).toEqual({
      metricRows: 4,
      reach: 400,
      impressions: 620,
      likes: 35,
      comments: 7,
      // Weighted by rows (0.32 / 4), not the mean of the two channel means (0.06).
      engagementRate: 0.08,
    });
    expect(result.channels[0].engagementRate).toBeCloseTo(0.1, 10);
    expect(result.channels[1].engagementRate).toBeCloseTo(0.02, 10);
    expect(result.channels).toMatchObject([
      {
        connectedAccountId: IG,
        metricRows: 3,
        reach: 300,
        impressions: 500,
        likes: 30,
        comments: 6,
      },
      {
        connectedAccountId: FB,
        metricRows: 1,
        reach: 100,
        impressions: 120,
        likes: 5,
        comments: 1,
      },
    ]);
  });

  it("a real zero reach is 0, a channel with no metric row is left out", () => {
    const result = buildRangeMetricsResult([
      aggregate({ connectedAccountId: IG, metricRows: 1, reach: 0 }),
      aggregate({ connectedAccountId: FB, metricRows: 0 }),
    ]);
    expect(result.totals.reach).toBe(0);
    expect(result.channels.map((c) => c.connectedAccountId)).toEqual([IG]);
  });
});

describe("buildRangeMetricsResult: stored 0 is not data", () => {
  it("a channel that reports no impressions and no rate adds nothing to those totals", () => {
    const result = buildRangeMetricsResult([
      aggregate({
        connectedAccountId: IG,
        metricRows: 2,
        reach: 80,
        impressions: null,
        engagementRateSum: 0,
        engagementRateRows: 0,
      }),
      aggregate({
        connectedAccountId: FB,
        metricRows: 1,
        reach: 100,
        impressions: 120,
        engagementRateSum: 0.04,
        engagementRateRows: 1,
      }),
    ]);

    expect(result.totals.impressions).toBe(120);
    // Mean over the one row that reports a rate, not over all three rows.
    expect(result.totals.engagementRate).toBeCloseTo(0.04, 10);
    expect(result.channels[0]).toMatchObject({
      connectedAccountId: IG,
      impressions: null,
      engagementRate: null,
    });
  });

  it("no impressions and no rate anywhere is no data, not 0", () => {
    const result = buildRangeMetricsResult([
      aggregate({
        connectedAccountId: IG,
        metricRows: 2,
        reach: 80,
        impressions: null,
        engagementRateRows: 0,
      }),
    ]);

    expect(result.totals.reach).toBe(80);
    expect(result.totals.impressions).toBeNull();
    expect(result.totals.engagementRate).toBeNull();
  });
});
