import { describe, expect, it } from "vitest";

import {
  bucketFollowers,
  followersChartSummary,
  formatSigned,
  summarizeGrowth,
} from "./analyze-followers";

const point = (id: string, day: string, followers: number) => ({
  connectedAccountId: id as never,
  day,
  followers,
});

describe("bucketFollowers", () => {
  const week = { startDate: "2026-12-01", endDate: "2026-12-07" };

  it("draws one point per stored day for a short range, with the count of that day", () => {
    const { granularity, buckets } = bucketFollowers(
      [point("ig", "2026-12-02", 100), point("ig", "2026-12-04", 104)],
      ["ig"],
      week,
    );

    expect(granularity).toBe("day");
    expect(buckets.map((b) => [b.endDate, b.total])).toEqual([
      ["2026-12-02", 100],
      ["2026-12-04", 104],
    ]);
  });

  it("does not draw a day before every channel has a count, so the total never jumps from a missing value", () => {
    const { buckets } = bucketFollowers(
      [
        point("ig", "2026-12-01", 100),
        point("ig", "2026-12-02", 101),
        point("fb", "2026-12-02", 50),
        point("ig", "2026-12-03", 102),
        point("fb", "2026-12-03", 52),
      ],
      ["ig", "fb"],
      week,
    );

    expect(buckets.map((b) => [b.endDate, b.total])).toEqual([
      ["2026-12-02", 151],
      ["2026-12-03", 154],
    ]);
  });

  it("uses the end-of-week count for a range over 31 days", () => {
    const range = { startDate: "2026-11-01", endDate: "2026-12-10" };
    const { granularity, buckets } = bucketFollowers(
      [
        point("ig", "2026-11-03", 90),
        point("ig", "2026-11-07", 95),
        point("ig", "2026-11-12", 99),
      ],
      ["ig"],
      range,
    );

    expect(granularity).toBe("week");
    expect(buckets.map((b) => [b.startDate, b.endDate, b.total])).toEqual([
      ["2026-11-01", "2026-11-07", 95],
      ["2026-11-08", "2026-11-14", 99],
    ]);
  });
});

describe("Growth summary", () => {
  it("adds up the net change and finds the best and the worst day", () => {
    const summary = summarizeGrowth([
      { day: "2026-12-01", net: 5 },
      { day: "2026-12-02", net: -3 },
      { day: "2026-12-03", net: 9 },
    ]);

    expect(summary).toEqual({
      net: 11,
      bestDay: { day: "2026-12-03", net: 9 },
      worstDay: { day: "2026-12-02", net: -3 },
    });
  });

  it("has no summary without days", () => {
    expect(summarizeGrowth([])).toBeNull();
  });

  it("writes signed numbers with a real minus and a plain 0", () => {
    expect(formatSigned(132)).toBe("+132");
    expect(formatSigned(-5)).toBe("−5");
    expect(formatSigned(0)).toBe("0");
  });

  it("describes the Growth chart for a screen reader", () => {
    const growth = summarizeGrowth([{ day: "2026-12-01", net: 4 }]);
    expect(
      followersChartSummary({ view: "growth", buckets: [], growth }),
    ).toContain("+4 in total");
  });
});
