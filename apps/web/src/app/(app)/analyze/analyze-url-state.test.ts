import { describe, expect, it } from "vitest";

import {
  buildAnalyzeSearch,
  selectionFromAnswer,
  selectionFromSearchParams,
  toActionParams,
  toggleChannel,
  type AnalyzeSelection,
} from "./analyze-url-state";

const ALL = ["ig", "fb", "tt"];

function selection(patch: Partial<AnalyzeSelection> = {}): AnalyzeSelection {
  return { preset: "30d", custom: null, channelIds: [], ...patch };
}

describe("buildAnalyzeSearch", () => {
  it("keeps the default view out of the URL", () => {
    expect(buildAnalyzeSearch(selection())).toBe("");
  });

  it("writes a preset and the selected channels with the keys the server reads", () => {
    const search = new URLSearchParams(
      buildAnalyzeSearch(selection({ preset: "7d", channelIds: ["ig", "fb"] })),
    );
    expect(search.get("dateRange")).toBe("7d");
    expect(search.getAll("channels[]")).toEqual(["ig", "fb"]);
    expect(search.has("start")).toBe(false);
  });

  it("writes start and end only for a custom range", () => {
    const search = new URLSearchParams(
      buildAnalyzeSearch(
        selection({
          preset: "custom",
          custom: { startDate: "2026-11-02", endDate: "2026-11-16" },
        }),
      ),
    );
    expect(search.get("dateRange")).toBe("custom");
    expect(search.get("start")).toBe("2026-11-02");
    expect(search.get("end")).toBe("2026-11-16");
  });

  it("round-trips through the lenient URL reader", () => {
    const original = selection({
      preset: "custom",
      custom: { startDate: "2026-11-02", endDate: "2026-11-16" },
      channelIds: ["fb"],
    });
    const search = new URLSearchParams(buildAnalyzeSearch(original));
    const asNextParams: Record<string, string | string[]> = {};
    for (const key of new Set(search.keys())) {
      const values = search.getAll(key);
      asNextParams[key] = values.length > 1 ? values : values[0];
    }
    expect(selectionFromSearchParams(asNextParams)).toEqual(original);
  });
});

describe("toActionParams", () => {
  it("sends channels as channels[] and nothing for 'all'", () => {
    expect(toActionParams(selection({ channelIds: ["fb"] }))).toEqual({
      "channels[]": ["fb"],
    });
    expect(toActionParams(selection({ preset: "mtd" }))).toEqual({
      dateRange: "mtd",
    });
  });
});

describe("selectionFromSearchParams", () => {
  it("falls back to 30 days for an unknown preset or a custom range without days", () => {
    expect(selectionFromSearchParams({ dateRange: "yearly" }).preset).toBe(
      "30d",
    );
    expect(selectionFromSearchParams({ dateRange: "custom" })).toEqual(
      selection(),
    );
  });

  it("reads the unbracketed channels key and drops duplicates", () => {
    expect(
      selectionFromSearchParams({ channels: ["ig", "ig", "fb"] }).channelIds,
    ).toEqual(["ig", "fb"]);
  });
});

describe("selectionFromAnswer", () => {
  const options = ALL.map((id) => ({
    connectedAccountId: id,
    platform: "instagram",
    accountHandle: id,
  }));
  const answerOf = (channelIds: string[], preset = "30d") =>
    ({
      selection: {
        preset,
        current: { startDate: "2026-11-02", endDate: "2026-12-01" },
        previous: { startDate: "2026-10-03", endDate: "2026-11-01" },
        channelIds,
      },
      channelOptions: options,
    }) as unknown as Parameters<typeof selectionFromAnswer>[0];

  it("stores every active channel as 'all'", () => {
    expect(
      selectionFromAnswer(answerOf(["tt", "ig", "fb"])).channelIds,
    ).toEqual([]);
  });

  it("keeps a real subset, and the used range for custom", () => {
    expect(selectionFromAnswer(answerOf(["fb"])).channelIds).toEqual(["fb"]);
    expect(selectionFromAnswer(answerOf(ALL, "custom")).custom).toEqual({
      startDate: "2026-11-02",
      endDate: "2026-12-01",
    });
  });
});

describe("toggleChannel", () => {
  it("removes one channel from 'all' and goes back to 'all' when every channel is on again", () => {
    const withoutFb = toggleChannel(selection(), "fb", ALL);
    expect(withoutFb.channelIds).toEqual(["ig", "tt"]);
    expect(toggleChannel(withoutFb, "fb", ALL).channelIds).toEqual([]);
  });

  it("never lets the last channel go, which would mean 'all' on the server", () => {
    const one = selection({ channelIds: ["ig"] });
    expect(toggleChannel(one, "ig", ALL)).toBe(one);
  });
});
