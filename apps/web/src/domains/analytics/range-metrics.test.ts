import {
  asConnectedAccountId,
  asPostId,
  SocialPlatform,
} from "@postific/shared";
import { describe, expect, it } from "vitest";

import {
  buildRangeFollowers,
  buildRangeMetricsResult,
  capRangePostRows,
  RANGE_POST_ROWS_LIMIT,
} from "./range-metrics";
import type { RangeChannelMetricAggregate, RangePostMetricRow } from "./types";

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

describe("capRangePostRows", () => {
  const rowsOf = (count: number): RangePostMetricRow[] =>
    Array.from({ length: count }, (_, index) => ({
      postId: asPostId(`p${index}`),
      connectedAccountId: IG,
      platform: SocialPlatform.Instagram,
      caption: `post ${index}`,
      publishedAt: new Date(Date.UTC(2026, 10, 1) - index * 1000),
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      engagementRate: null,
      contentFormat: "post",
    }));

  it("keeps every row and is not truncated below the limit", () => {
    const result = capRangePostRows(rowsOf(3), 5);
    expect(result.rows).toHaveLength(3);
    expect(result.truncated).toBe(false);
  });

  it("is not truncated when the range holds exactly the limit", () => {
    const result = capRangePostRows(rowsOf(5), 5);
    expect(result.rows).toHaveLength(5);
    expect(result.truncated).toBe(false);
  });

  it("drops the probe row and is truncated when one more than the limit was fetched", () => {
    const fetched = rowsOf(6);
    const result = capRangePostRows(fetched, 5);
    expect(result.rows).toEqual(fetched.slice(0, 5));
    expect(result.truncated).toBe(true);
  });

  it("defaults to the repository's row limit", () => {
    const result = capRangePostRows(rowsOf(RANGE_POST_ROWS_LIMIT + 1));
    expect(result.rows).toHaveLength(RANGE_POST_ROWS_LIMIT);
    expect(result.truncated).toBe(true);
  });
});

describe("buildRangeFollowers (T-331)", () => {
  const current = { startDate: "2026-12-01", endDate: "2026-12-07" };
  const previous = { startDate: "2026-11-24", endDate: "2026-11-30" };
  const row = (id: typeof IG, day: string, followersCount: number) => ({
    connectedAccountId: id,
    day: new Date(`${day}T00:00:00.000Z`),
    followersCount,
  });
  const build = (
    rows: ReturnType<typeof row>[],
    channelIds = [IG, FB],
    growthChannelIds = [IG],
  ) =>
    buildRangeFollowers({
      rows,
      current,
      previous,
      channelIds,
      growthChannelIds,
    });

  it("says No data yet, never 0, for a range with fewer than two days of data", () => {
    const result = build([row(IG, "2026-12-03", 100)]);

    expect(result.total).toBeNull();
    expect(result.channels[0]).toMatchObject({
      days: 1,
      atStart: null,
      now: null,
    });
    expect(result.growth).toEqual([]);
  });

  it("shows no Growth when one wanted channel lacks data, rather than the other channel's net as the total", () => {
    const IG2 = "ig-2" as typeof IG;
    const result = build(
      [
        row(IG, "2026-12-01", 100),
        row(IG, "2026-12-02", 103),
        row(IG2, "2026-12-02", 50),
      ],
      [IG, IG2],
      [IG, IG2],
    );

    expect(result.channels[0]).toMatchObject({ now: 103 });
    expect(result.growth).toEqual([]);
  });

  it("gives start, now and a total over the channels that have two days, and drops the others from it", () => {
    const result = build([
      row(IG, "2026-12-01", 100),
      row(IG, "2026-12-05", 110),
      row(FB, "2026-12-05", 999),
      row(IG, "2026-11-30", 90),
    ]);

    expect(result.channels[0]).toMatchObject({
      atStart: 100,
      now: 110,
      days: 2,
    });
    expect(result.channels[1]).toMatchObject({ atStart: null, now: null });
    expect(result.total).toEqual({
      now: 110,
      previousNow: 90,
      includedChannelIds: [IG],
    });
  });

  it("has no previous total unless every included channel has a count in the previous range", () => {
    const result = build([
      row(IG, "2026-12-01", 100),
      row(IG, "2026-12-02", 101),
      row(FB, "2026-12-01", 50),
      row(FB, "2026-12-02", 52),
      row(IG, "2026-11-30", 90),
    ]);

    expect(result.total).toEqual({
      now: 153,
      previousNow: null,
      includedChannelIds: [IG, FB],
    });
  });

  it("keeps a real count of 0 as data", () => {
    const result = build(
      [row(IG, "2026-12-01", 0), row(IG, "2026-12-02", 0)],
      [IG],
    );

    expect(result.total?.now).toBe(0);
    expect(result.channels[0]).toMatchObject({ atStart: 0, now: 0 });
  });

  it("computes Growth as today minus yesterday, with a down day negative, using the day before the range", () => {
    const result = build(
      [
        row(IG, "2026-11-30", 98),
        row(IG, "2026-12-01", 100),
        row(IG, "2026-12-02", 99),
        row(IG, "2026-12-03", 104),
      ],
      [IG],
    );

    expect(result.growth).toEqual([
      { day: "2026-12-01", net: 2 },
      { day: "2026-12-02", net: -1 },
      { day: "2026-12-03", net: 5 },
    ]);
  });

  it("leaves out a day after a gap instead of guessing", () => {
    const result = build(
      [
        row(IG, "2026-12-01", 100),
        row(IG, "2026-12-02", 101),
        row(IG, "2026-12-05", 110),
      ],
      [IG],
    );

    expect(result.growth).toEqual([{ day: "2026-12-02", net: 1 }]);
  });

  it("counts only the growth channels in Growth, not the other selected channels", () => {
    const result = build([
      row(IG, "2026-12-01", 100),
      row(IG, "2026-12-02", 103),
      row(FB, "2026-12-01", 500),
      row(FB, "2026-12-02", 900),
    ]);

    expect(result.growth).toEqual([{ day: "2026-12-02", net: 3 }]);
    expect(result.growthChannelIds).toEqual([IG]);
  });

  it("returns the stored counts of the current range only, oldest first", () => {
    const result = build([
      row(IG, "2026-12-02", 101),
      row(IG, "2026-11-30", 90),
      row(IG, "2026-12-01", 100),
    ]);

    expect(result.series.map((p) => p.day)).toEqual([
      "2026-12-01",
      "2026-12-02",
    ]);
  });
});

describe("buildRangeFollowers: user day and stopped capture (T-331)", () => {
  const at = (id: typeof IG, iso: string, followersCount: number) => ({
    connectedAccountId: id,
    day: new Date(`${iso.slice(0, 10)}T00:00:00.000Z`),
    followersCount,
    capturedAt: new Date(iso),
  });
  const current = { startDate: "2026-12-01", endDate: "2026-12-07" };
  const previous = { startDate: "2026-11-24", endDate: "2026-11-30" };
  const run = (
    rows: ReturnType<typeof at>[],
    timeZone: string,
    todayKey: string,
  ) =>
    buildRangeFollowers({
      rows,
      current,
      previous,
      channelIds: [IG],
      growthChannelIds: [IG],
      timeZone,
      todayKey,
    });

  it("New York: a row of the next UTC day captured in the user's evening is Now of the user's last day", () => {
    // 2026-12-08T02:00Z is 2026-12-07 21:00 in New York.
    const result = run(
      [
        at(IG, "2026-12-06T15:00:00.000Z", 100),
        at(IG, "2026-12-08T02:00:00.000Z", 110),
      ],
      "America/New_York",
      "2026-12-07",
    );
    expect(result.channels[0]).toMatchObject({ atStart: 100, now: 110 });
    expect(result.total?.now).toBe(110);
  });

  it("Asia/Jakarta: a row captured late on the UTC day belongs to the user's next day", () => {
    // 2026-12-06T20:00Z is 2026-12-07 03:00 in Jakarta.
    const result = run(
      [
        at(IG, "2026-12-05T03:00:00.000Z", 100),
        at(IG, "2026-12-06T20:00:00.000Z", 120),
      ],
      "Asia/Jakarta",
      "2026-12-07",
    );
    expect(result.series.map((p) => p.day)).toEqual([
      "2026-12-05",
      "2026-12-07",
    ]);
    expect(result.channels[0].now).toBe(120);
  });

  it("keeps the latest capture when two rows land on one user day", () => {
    const result = run(
      [
        at(IG, "2026-12-02T15:00:00.000Z", 100),
        at(IG, "2026-12-03T02:00:00.000Z", 105),
        at(IG, "2026-12-03T14:00:00.000Z", 107),
      ],
      "America/New_York",
      "2026-12-07",
    );
    expect(result.series.find((p) => p.day === "2026-12-02")?.followers).toBe(
      105,
    );
  });

  it("treats a channel whose capture stopped as No data yet and leaves it out of the total", () => {
    const result = buildRangeFollowers({
      rows: [
        row(IG, "2026-12-01", 100),
        row(IG, "2026-12-06", 110),
        row(FB, "2026-12-01", 50),
        row(FB, "2026-12-03", 60),
      ],
      current,
      previous,
      channelIds: [IG, FB],
      growthChannelIds: [IG],
      todayKey: "2026-12-07",
    });
    expect(result.channels[0].now).toBe(110);
    expect(result.channels[1]).toMatchObject({ atStart: null, now: null });
    expect(result.total).toMatchObject({ now: 110, includedChannelIds: [IG] });
  });

  it("judges a range that ends in the future by today, not by its last day", () => {
    const result = buildRangeFollowers({
      rows: [row(IG, "2026-12-01", 100), row(IG, "2026-12-03", 110)],
      current: { startDate: "2026-12-01", endDate: "2026-12-31" },
      previous,
      channelIds: [IG],
      growthChannelIds: [],
      todayKey: "2026-12-03",
    });
    expect(result.total?.now).toBe(110);
  });

  function row(id: typeof IG, day: string, followersCount: number) {
    return {
      connectedAccountId: id,
      day: new Date(`${day}T00:00:00.000Z`),
      followersCount,
    };
  }
});
