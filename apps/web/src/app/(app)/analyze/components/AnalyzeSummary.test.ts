import { describe, expect, it } from "vitest";

import type { AnalyzeMetric, AnalyzeRangeSummary } from "@/domains/publishing";

import { buildSummaryTiles } from "./AnalyzeSummary";

const noData: AnalyzeMetric = { current: null, previous: null, change: null };

function summary(
  patch: Partial<AnalyzeRangeSummary> = {},
): AnalyzeRangeSummary {
  return {
    posts: {
      current: 14,
      previous: 10,
      change: { direction: "up", value: 40, unit: "percent" },
    },
    reach: {
      current: 9860,
      previous: 8575,
      change: { direction: "up", value: 15, unit: "percent" },
    },
    impressions: noData,
    reactions: {
      current: 712,
      previous: 742,
      change: { direction: "down", value: -4, unit: "percent" },
    },
    comments: {
      current: 78,
      previous: 60,
      change: { direction: "up", value: 30, unit: "percent" },
    },
    engagementRate: {
      current: 0.062,
      previous: 0.057,
      change: { direction: "up", value: 0.5, unit: "points" },
    },
    followers: noData,
    accounts: 4,
    ...patch,
  };
}

describe("buildSummaryTiles", () => {
  it("lists the eight tiles in the design order", () => {
    expect(buildSummaryTiles(summary()).map((t) => t.label)).toEqual([
      "Posts",
      "Reach",
      "Impressions",
      "Reactions",
      "Comments",
      "Eng. Rate",
      "Total Followers",
      "Accounts",
    ]);
  });

  it("calls the Followers tile Followers for one channel, and says No data yet without data", () => {
    const tiles = buildSummaryTiles(summary(), 1);
    const followers = tiles.find((t) => t.key === "followers");
    expect(followers?.label).toBe("Followers");
    expect(followers?.value).toBeNull();
    expect(followers?.change).toBeNull();
  });

  it("formats Followers with its change against the previous range", () => {
    const followers = buildSummaryTiles(
      summary({
        followers: {
          current: 3972,
          previous: 3840,
          change: { direction: "up", value: 3, unit: "percent" },
        },
      }),
      4,
    ).find((t) => t.key === "followers");
    expect(followers?.label).toBe("Total Followers");
    expect(followers?.value).toBe("3,972");
    expect(followers?.change?.value).toBe(3);
  });

  it("formats values and keeps each change", () => {
    const tiles = Object.fromEntries(
      buildSummaryTiles(summary()).map((t) => [t.key, t]),
    );
    expect(tiles.reach.value).toBe("9,860");
    expect(tiles.reach.change?.value).toBe(15);
    expect(tiles.engagementRate.value).toBe("6.2%");
    expect(tiles.reactions.change?.direction).toBe("down");
  });

  it("says no data, never 0, for a metric with nothing stored, and drops its badge", () => {
    const impressions = buildSummaryTiles(summary()).find(
      (t) => t.key === "impressions",
    );
    expect(impressions?.value).toBeNull();
    expect(impressions?.change).toBeNull();
  });

  it("has no Posts number for a range and previous range with no post, but keeps a real drop to 0", () => {
    const empty = buildSummaryTiles(
      summary({ posts: { current: 0, previous: 0, change: null } }),
    ).find((t) => t.key === "posts");
    expect(empty?.value).toBeNull();

    const dropped = buildSummaryTiles(
      summary({
        posts: {
          current: 0,
          previous: 5,
          change: { direction: "down", value: -100, unit: "percent" },
        },
      }),
    ).find((t) => t.key === "posts");
    expect(dropped?.value).toBe("0");
    expect(dropped?.change?.value).toBe(-100);
  });

  it("shows Accounts as a plain count with no badge, even with 0 channels", () => {
    const accounts = buildSummaryTiles(summary({ accounts: 0 })).find(
      (t) => t.key === "accounts",
    );
    expect(accounts?.value).toBe("0");
    expect(accounts?.change).toBeNull();
  });
});
