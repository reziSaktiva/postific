import { asConnectedAccountId } from "@postific/shared";
import { describe, expect, it } from "vitest";

import {
  bucketPostsByDay,
  checkCustomDateRange,
  computeEngagementRateChange,
  computeRelativeChange,
  countRangeDays,
  previousRange,
  resolveAnalyzeViewState,
  resolvePresetRange,
  toInstantRange,
} from "./analyze-range";

const JAKARTA = "Asia/Jakarta";
const UTC = "UTC";

// 2026-12-01 18:30Z is already Dec 2 01:30 in Jakarta (UTC+7).
const NOW = new Date("2026-12-01T18:30:00Z");

describe("resolvePresetRange", () => {
  it.each([
    ["7d", { startDate: "2026-11-26", endDate: "2026-12-02" }],
    ["30d", { startDate: "2026-11-03", endDate: "2026-12-02" }],
    ["mtd", { startDate: "2026-12-01", endDate: "2026-12-02" }],
    ["last-month", { startDate: "2026-11-01", endDate: "2026-11-30" }],
  ] as const)(
    "%s ends on today in the user's zone (Jakarta, already Dec 2)",
    (preset, expected) => {
      expect(
        resolvePresetRange({ preset, now: NOW, timeZone: JAKARTA }),
      ).toEqual(expected);
    },
  );

  it("uses the same instant as Dec 1 in a zone that has not reached midnight", () => {
    expect(
      resolvePresetRange({ preset: "30d", now: NOW, timeZone: UTC }),
    ).toEqual({
      startDate: "2026-11-02",
      endDate: "2026-12-01",
    });
  });

  it("last month of January is the whole of December of the year before", () => {
    expect(
      resolvePresetRange({
        preset: "last-month",
        now: new Date("2027-01-15T12:00:00Z"),
        timeZone: UTC,
      }),
    ).toEqual({ startDate: "2026-12-01", endDate: "2026-12-31" });
  });

  it("last month in March of a leap year ends on Feb 29", () => {
    expect(
      resolvePresetRange({
        preset: "last-month",
        now: new Date("2028-03-10T12:00:00Z"),
        timeZone: UTC,
      }).endDate,
    ).toBe("2028-02-29");
  });

  it("7 days crossing a month boundary counts calendar days", () => {
    expect(
      resolvePresetRange({
        preset: "7d",
        now: new Date("2026-03-03T12:00:00Z"),
        timeZone: UTC,
      }),
    ).toEqual({ startDate: "2026-02-25", endDate: "2026-03-03" });
  });

  it("custom returns the given range", () => {
    const custom = { startDate: "2026-10-01", endDate: "2026-10-15" };
    expect(
      resolvePresetRange({
        preset: "custom",
        now: NOW,
        timeZone: JAKARTA,
        custom,
      }),
    ).toEqual(custom);
  });

  it("custom without a usable range falls back to the default 30 days", () => {
    const fallback = resolvePresetRange({
      preset: "30d",
      now: NOW,
      timeZone: JAKARTA,
    });
    expect(
      resolvePresetRange({ preset: "custom", now: NOW, timeZone: JAKARTA }),
    ).toEqual(fallback);
    expect(
      resolvePresetRange({
        preset: "custom",
        now: NOW,
        timeZone: JAKARTA,
        custom: { startDate: "2026-10-15", endDate: "2026-10-01" },
      }),
    ).toEqual(fallback);
  });
});

describe("previousRange", () => {
  it("is the range of equal length that ends the day before the range starts", () => {
    // Nov 2 - Dec 1 is 30 days; the previous one is Oct 3 - Nov 1.
    const current = { startDate: "2026-11-02", endDate: "2026-12-01" };
    expect(countRangeDays(current)).toBe(30);
    expect(previousRange(current)).toEqual({
      startDate: "2026-10-03",
      endDate: "2026-11-01",
    });
  });

  it("a one-day range compares with the day before", () => {
    expect(
      previousRange({ startDate: "2026-12-01", endDate: "2026-12-01" }),
    ).toEqual({
      startDate: "2026-11-30",
      endDate: "2026-11-30",
    });
  });

  it("does not overlap the current range and crosses a year boundary", () => {
    const previous = previousRange({
      startDate: "2027-01-01",
      endDate: "2027-01-31",
    });
    expect(previous).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    });
  });

  it("keeps the length for a whole calendar month (Last month, 28 days)", () => {
    const previous = previousRange({
      startDate: "2027-02-01",
      endDate: "2027-02-28",
    });
    expect(countRangeDays(previous)).toBe(28);
    expect(previous.endDate).toBe("2027-01-31");
  });
});

describe("toInstantRange", () => {
  it("is half-open from local midnight of the first day to local midnight after the last", () => {
    const range = toInstantRange(
      { startDate: "2026-11-02", endDate: "2026-11-04" },
      JAKARTA,
    );
    expect(range.start.toISOString()).toBe("2026-11-01T17:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-11-04T17:00:00.000Z");
  });

  it("counts whole calendar days across a DST change", () => {
    const range = toInstantRange(
      { startDate: "2026-03-07", endDate: "2026-03-09" },
      "America/New_York",
    );
    expect(range.start.toISOString()).toBe("2026-03-07T05:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-03-10T04:00:00.000Z");
  });

  it("two adjacent day ranges share no instant", () => {
    const first = toInstantRange(
      { startDate: "2026-11-01", endDate: "2026-11-03" },
      JAKARTA,
    );
    const second = toInstantRange(
      { startDate: "2026-11-04", endDate: "2026-11-06" },
      JAKARTA,
    );
    expect(first.end.getTime()).toBe(second.start.getTime());
  });
});

describe("change badges", () => {
  it("relative change is a whole percent, up or down", () => {
    expect(computeRelativeChange(150, 100)).toEqual({
      direction: "up",
      value: 50,
      unit: "percent",
    });
    expect(computeRelativeChange(92, 100)).toEqual({
      direction: "down",
      value: -8,
      unit: "percent",
    });
  });

  it("shows no badge when either side has no data", () => {
    expect(computeRelativeChange(null, 100)).toBeNull();
    expect(computeRelativeChange(100, null)).toBeNull();
  });

  it("shows no badge when the previous value is 0", () => {
    expect(computeRelativeChange(10, 0)).toBeNull();
  });

  it("shows no badge when the change rounds to 0", () => {
    expect(computeRelativeChange(1004, 1000)).toBeNull();
    expect(computeRelativeChange(100, 100)).toBeNull();
  });

  it("engagement rate change is in percentage points with one decimal", () => {
    // 0.065 vs 0.071 is -0.6 points.
    expect(computeEngagementRateChange(0.065, 0.071)).toEqual({
      direction: "down",
      value: -0.6,
      unit: "points",
    });
    expect(computeEngagementRateChange(0.08, 0.05)).toEqual({
      direction: "up",
      value: 3,
      unit: "points",
    });
  });

  it("engagement rate shows no badge for no data, previous 0 or a change that rounds to 0", () => {
    expect(computeEngagementRateChange(null, 0.05)).toBeNull();
    expect(computeEngagementRateChange(0.05, 0)).toBeNull();
    expect(computeEngagementRateChange(0.05004, 0.05)).toBeNull();
  });
});

describe("bucketPostsByDay", () => {
  const ig = asConnectedAccountId("ig");
  const fb = asConnectedAccountId("fb");

  it("returns every day of the range, zero for days without posts, split by channel", () => {
    const buckets = bucketPostsByDay(
      [
        {
          connectedAccountId: ig,
          publishedAt: new Date("2026-11-02T03:00:00Z"),
        },
        {
          connectedAccountId: ig,
          publishedAt: new Date("2026-11-02T10:00:00Z"),
        },
        {
          connectedAccountId: fb,
          publishedAt: new Date("2026-11-04T01:00:00Z"),
        },
      ],
      { startDate: "2026-11-02", endDate: "2026-11-04" },
      UTC,
    );
    expect(buckets).toEqual([
      { date: "2026-11-02", total: 2, byChannel: { ig: 2 } },
      { date: "2026-11-03", total: 0, byChannel: {} },
      { date: "2026-11-04", total: 1, byChannel: { fb: 1 } },
    ]);
  });

  it("assigns a post to the day in the user's zone, not the UTC day", () => {
    // Nov 1 18:00Z is Nov 2 01:00 in Jakarta.
    const buckets = bucketPostsByDay(
      [
        {
          connectedAccountId: ig,
          publishedAt: new Date("2026-11-01T18:00:00Z"),
        },
      ],
      { startDate: "2026-11-01", endDate: "2026-11-02" },
      JAKARTA,
    );
    expect(buckets.map((b) => [b.date, b.total])).toEqual([
      ["2026-11-01", 0],
      ["2026-11-02", 1],
    ]);
  });

  it("ignores posts outside the range", () => {
    const buckets = bucketPostsByDay(
      [
        {
          connectedAccountId: ig,
          publishedAt: new Date("2026-10-31T12:00:00Z"),
        },
      ],
      { startDate: "2026-11-01", endDate: "2026-11-01" },
      UTC,
    );
    expect(buckets).toEqual([{ date: "2026-11-01", total: 0, byChannel: {} }]);
  });
});

describe("resolveAnalyzeViewState (URL state)", () => {
  const owned = [
    asConnectedAccountId("ig"),
    asConnectedAccountId("fb"),
    asConnectedAccountId("tt"),
  ];
  const context = { now: NOW, timeZone: JAKARTA, ownedChannelIds: owned };
  const last30 = { startDate: "2026-11-03", endDate: "2026-12-02" };

  it("ignores values that are not strings (Server Action input is not typed at runtime)", () => {
    const state = resolveAnalyzeViewState(
      {
        dateRange: "custom",
        start: [["2026-11-03"]],
        end: [["2026-11-10"]],
        "channels[]": [["ig"]],
      } as unknown as Record<string, string | string[] | undefined>,
      context,
    );
    expect(state.preset).toBe("30d");
    expect(state.current).toEqual(last30);
    expect(state.channelIds).toEqual(owned);
  });

  it("an empty URL is 30 days over every owned channel", () => {
    const state = resolveAnalyzeViewState({}, context);
    expect(state.preset).toBe("30d");
    expect(state.current).toEqual(last30);
    expect(state.previous).toEqual(previousRange(last30));
    expect(state.channelIds).toEqual(owned);
  });

  it("reads a preset and the repeated channels[] key", () => {
    const state = resolveAnalyzeViewState(
      { dateRange: "mtd", "channels[]": ["fb", "ig"] },
      context,
    );
    expect(state.preset).toBe("mtd");
    expect(state.current).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-02",
    });
    expect(state.channelIds).toEqual(["fb", "ig"]);
  });

  it("accepts a single channels[] value as a plain string", () => {
    expect(
      resolveAnalyzeViewState({ "channels[]": "tt" }, context).channelIds,
    ).toEqual(["tt"]);
  });

  it("reads a valid custom range", () => {
    const state = resolveAnalyzeViewState(
      { dateRange: "custom", start: "2026-10-01", end: "2026-10-10" },
      context,
    );
    expect(state.preset).toBe("custom");
    expect(state.current).toEqual({
      startDate: "2026-10-01",
      endDate: "2026-10-10",
    });
    expect(state.previous).toEqual({
      startDate: "2026-09-21",
      endDate: "2026-09-30",
    });
  });

  it.each([
    ["an unknown preset", { dateRange: "yesterday" }],
    ["custom without dates", { dateRange: "custom" }],
    [
      "custom with a reversed range",
      { dateRange: "custom", start: "2026-10-10", end: "2026-10-01" },
    ],
    [
      "custom with a malformed date",
      { dateRange: "custom", start: "10/01/2026", end: "2026-10-10" },
    ],
    [
      "custom with a date that does not exist",
      { dateRange: "custom", start: "2026-02-30", end: "2026-03-05" },
    ],
    [
      "custom starting in year 100 (its previous range would leave the calendar)",
      { dateRange: "custom", start: "0100-01-01", end: "0100-01-10" },
    ],
    [
      "custom starting before 2000-01-01",
      { dateRange: "custom", start: "1999-12-31", end: "2000-01-10" },
    ],
    [
      "custom longer than 366 days",
      { dateRange: "custom", start: "2025-11-01", end: "2026-11-02" },
    ],
  ])("%s falls back to 30 days", (_name, params) => {
    const state = resolveAnalyzeViewState(params, context);
    expect(state.preset).toBe("30d");
    expect(state.current).toEqual(last30);
  });

  it("accepts the edges: a range of exactly 366 days and a start on 2000-01-01", () => {
    const longest = resolveAnalyzeViewState(
      { dateRange: "custom", start: "2025-11-01", end: "2026-11-01" },
      context,
    );
    expect(longest.preset).toBe("custom");
    expect(longest.current).toEqual({
      startDate: "2025-11-01",
      endDate: "2026-11-01",
    });

    const earliest = resolveAnalyzeViewState(
      { dateRange: "custom", start: "2000-01-01", end: "2000-01-31" },
      context,
    );
    expect(earliest.preset).toBe("custom");
    expect(earliest.previous).toEqual({
      startDate: "1999-12-01",
      endDate: "1999-12-31",
    });
  });

  it("never throws on any custom start in the early years", () => {
    for (const start of [
      "0000-01-01",
      "0050-06-15",
      "0100-01-01",
      "0199-12-31",
    ]) {
      expect(() =>
        resolveAnalyzeViewState(
          { dateRange: "custom", start, end: "2026-01-01" },
          context,
        ),
      ).not.toThrow();
    }
  });

  it("drops a channel the workspace does not own and keeps the owned ones", () => {
    const state = resolveAnalyzeViewState(
      { "channels[]": ["ig", "someone-elses"] },
      context,
    );
    expect(state.channelIds).toEqual(["ig"]);
  });

  it("falls back to every owned channel when none of the requested ones is owned", () => {
    const state = resolveAnalyzeViewState(
      { "channels[]": ["someone-elses"] },
      context,
    );
    expect(state.channelIds).toEqual(owned);
  });

  it("does not repeat a channel given twice", () => {
    expect(
      resolveAnalyzeViewState({ "channels[]": ["ig", "ig"] }, context)
        .channelIds,
    ).toEqual(["ig"]);
  });

  it("a workspace with no channels has an empty selection", () => {
    expect(
      resolveAnalyzeViewState(
        { "channels[]": ["ig"] },
        { ...context, ownedChannelIds: [] },
      ).channelIds,
    ).toEqual([]);
  });
});

describe("checkCustomDateRange", () => {
  it.each([
    ["2026-11-01", "2026-11-30", null],
    ["2026-11-01", "2026-11-01", null],
    [undefined, "2026-11-30", "malformed"],
    ["2026-11-01", undefined, "malformed"],
    ["2026-02-30", "2026-03-01", "malformed"],
    ["11/01/2026", "2026-11-30", "malformed"],
    ["2026-11-30", "2026-11-01", "reversed"],
    ["1999-12-31", "2000-01-02", "too_early"],
    ["2026-01-01", "2027-01-02", "too_long"],
    ["2026-01-01", "2026-12-31", null],
  ] as const)("%s to %s -> %s", (start, end, problem) => {
    expect(checkCustomDateRange(start, end)).toBe(problem);
  });

  it("agrees with the silent fallback the Analyze page keeps", () => {
    const view = resolveAnalyzeViewState(
      { dateRange: "custom", start: "2026-11-30", end: "2026-11-01" },
      { now: NOW, timeZone: JAKARTA, ownedChannelIds: [] },
    );
    expect(view.preset).toBe("30d");
  });
});
