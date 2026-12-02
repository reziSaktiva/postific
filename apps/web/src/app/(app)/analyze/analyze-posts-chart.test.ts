import { asConnectedAccountId } from "@postific/shared";
import { describe, expect, it } from "vitest";

import {
  bucketAxisLabel,
  bucketPostsForChart,
  bucketPostsPerDay,
  bucketPostsPerWeek,
  bucketTitle,
  postsChartSummary,
  shadeSeriesColor,
  toChartRows,
} from "./analyze-posts-chart";

const ig = asConnectedAccountId("ig");
const tt = asConnectedAccountId("tt");
const JAKARTA = "Asia/Jakarta";
const LOS_ANGELES = "America/Los_Angeles";
const UTC = "UTC";

function post(id: typeof ig, iso: string) {
  return { connectedAccountId: id, publishedAt: new Date(iso) };
}

describe("bucketPostsPerDay", () => {
  it("counts a post on the day it was published in the user's zone, not the UTC day", () => {
    const posts = [
      // Nov 1 18:00Z is already Nov 2 in Jakarta (UTC+7) ...
      post(ig, "2026-11-01T18:00:00Z"),
      // ... and Nov 2 03:00Z is still Nov 1 in Los Angeles (UTC-8).
      post(tt, "2026-11-02T03:00:00Z"),
    ];
    const range = { startDate: "2026-11-01", endDate: "2026-11-02" };

    const jakarta = bucketPostsPerDay(posts, range, JAKARTA);
    expect(jakarta.map((b) => [b.startDate, b.byChannel])).toEqual([
      ["2026-11-01", {}],
      ["2026-11-02", { ig: 1, tt: 1 }],
    ]);

    const losAngeles = bucketPostsPerDay(posts, range, LOS_ANGELES);
    expect(losAngeles.map((b) => [b.startDate, b.byChannel])).toEqual([
      ["2026-11-01", { ig: 1, tt: 1 }],
      ["2026-11-02", {}],
    ]);
  });

  it("returns every day of the range, with zero for a day without posts", () => {
    const buckets = bucketPostsPerDay(
      [post(ig, "2026-11-03T10:00:00Z")],
      { startDate: "2026-11-02", endDate: "2026-11-04" },
      UTC,
    );
    expect(buckets.map((b) => [b.startDate, b.endDate, b.total])).toEqual([
      ["2026-11-02", "2026-11-02", 0],
      ["2026-11-03", "2026-11-03", 1],
      ["2026-11-04", "2026-11-04", 0],
    ]);
  });
});

describe("bucketPostsPerWeek", () => {
  // Nov 2 to Nov 20 is 19 days: weeks of Nov 2-8, Nov 9-15 and a short Nov 16-20.
  const range = { startDate: "2026-11-02", endDate: "2026-11-20" };

  it("groups seven days from the range start; the last week ends on the last day", () => {
    const weeks = bucketPostsPerWeek(
      [
        post(ig, "2026-11-02T10:00:00Z"),
        post(ig, "2026-11-08T10:00:00Z"),
        post(tt, "2026-11-09T10:00:00Z"),
        post(ig, "2026-11-20T10:00:00Z"),
      ],
      range,
      UTC,
    );
    expect(weeks).toEqual([
      {
        startDate: "2026-11-02",
        endDate: "2026-11-08",
        total: 2,
        byChannel: { ig: 2 },
      },
      {
        startDate: "2026-11-09",
        endDate: "2026-11-15",
        total: 1,
        byChannel: { tt: 1 },
      },
      {
        startDate: "2026-11-16",
        endDate: "2026-11-20",
        total: 1,
        byChannel: { ig: 1 },
      },
    ]);
  });

  it("puts a post in the week of its day in the user's zone", () => {
    // Nov 8 18:00Z is Nov 9 in Jakarta, so it falls in the second week there.
    const posts = [post(ig, "2026-11-08T18:00:00Z")];
    expect(bucketPostsPerWeek(posts, range, UTC).map((w) => w.total)).toEqual([
      1, 0, 0,
    ]);
    expect(
      bucketPostsPerWeek(posts, range, JAKARTA).map((w) => w.total),
    ).toEqual([0, 1, 0]);
  });
});

describe("bucketPostsForChart", () => {
  const posts = [post(ig, "2026-11-10T10:00:00Z")];

  it("uses days up to 31 days and weeks above that", () => {
    // 31 days: Nov 2 to Dec 2.
    const month = bucketPostsForChart(
      posts,
      { startDate: "2026-11-02", endDate: "2026-12-02" },
      JAKARTA,
    );
    expect(month.granularity).toBe("day");
    expect(month.buckets).toHaveLength(31);

    // 32 days: Nov 1 to Dec 2 becomes five weeks.
    const longer = bucketPostsForChart(
      posts,
      { startDate: "2026-11-01", endDate: "2026-12-02" },
      JAKARTA,
    );
    expect(longer.granularity).toBe("week");
    expect(longer.buckets).toHaveLength(5);
    expect(longer.buckets.reduce((sum, b) => sum + b.total, 0)).toBe(1);
  });
});

describe("chart text", () => {
  const day = {
    startDate: "2026-11-02",
    endDate: "2026-11-02",
    total: 0,
    byChannel: {},
  };
  const week = { ...day, endDate: "2026-11-08" };

  it("labels a day and a week for the axis and the tooltip", () => {
    expect(bucketAxisLabel(day)).toBe("Nov 2");
    expect(bucketAxisLabel(week)).toBe("Nov 2");
    expect(bucketTitle(day)).toBe("Nov 2, 2026");
    expect(bucketTitle(week)).toBe("Nov 2 – Nov 8, 2026");
  });

  it("builds one row per bar with one number per channel series", () => {
    const rows = toChartRows(
      [{ ...day, total: 2, byChannel: { ig: 2 } }],
      [
        { key: "ch0", connectedAccountId: "ig" },
        { key: "ch1", connectedAccountId: "tt" },
      ],
    );
    expect(rows).toEqual([
      { label: "Nov 2", title: "Nov 2, 2026", ch0: 2, ch1: 0 },
    ]);
  });

  it("summarises the chart for a screen reader", () => {
    expect(
      postsChartSummary({
        granularity: "day",
        buckets: [
          { ...day, total: 2, byChannel: { ig: 2 } },
          {
            ...day,
            startDate: "2026-11-03",
            endDate: "2026-11-03",
            total: 1,
            byChannel: { tt: 1 },
          },
        ],
        channels: [
          { label: "@brand on Instagram", total: 2 },
          { label: "@brand on TikTok", total: 1 },
        ],
      }),
    ).toBe(
      "Stacked bars of posts sent per day from Nov 2 to Nov 3, 2026, 3 posts in total. @brand on Instagram 2, @brand on TikTok 1.",
    );
  });
});

describe("shadeSeriesColor", () => {
  it("keeps the brand colour for the first series of a platform", () => {
    expect(shadeSeriesColor("#E4405F", 0)).toBe("#E4405F");
  });

  it("mixes later series of the same platform toward the card colour, never below 35%", () => {
    expect(shadeSeriesColor("#E4405F", 1)).toBe(
      "color-mix(in srgb, #E4405F 70%, var(--card))",
    );
    expect(shadeSeriesColor("#E4405F", 2)).toBe(
      "color-mix(in srgb, #E4405F 40%, var(--card))",
    );
    expect(shadeSeriesColor("#E4405F", 5)).toBe(
      "color-mix(in srgb, #E4405F 35%, var(--card))",
    );
  });
});
