// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import { DEFAULT_SELECTION } from "../analyze-url-state";
import { AnalyzeFollowers } from "./AnalyzeFollowers";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(cleanup);

function answer(
  followers: Partial<AnalyzeRangeAnswer["followers"]>,
  channelIds = ["ig1"],
): AnalyzeRangeAnswer {
  return {
    selection: {
      preset: "7d",
      current: { startDate: "2026-11-26", endDate: "2026-12-02" },
      previous: { startDate: "2026-11-19", endDate: "2026-11-25" },
      channelIds,
    },
    followers: { channels: [], series: [], growth: null, ...followers },
  } as unknown as AnalyzeRangeAnswer;
}

const IG_ROW = {
  connectedAccountId: "ig1",
  platform: "instagram",
  accountHandle: "@brand",
  atStart: 3840,
  now: 3972,
  change: 132,
  changePercent: 3.4,
};

function renderSection(
  data: AnalyzeRangeAnswer | null,
  status: "ready" | "loading" | "error" = "ready",
) {
  const onRetry = vi.fn();
  render(
    <AnalyzeFollowers
      answer={data}
      selection={DEFAULT_SELECTION}
      status={status}
      hasChannels
      onRetry={onRetry}
      onApply={() => {}}
    />,
  );
  return { onRetry };
}

describe("AnalyzeFollowers", () => {
  it("says No data yet and hides the chart toggle when no channel has two days of data", () => {
    renderSection(
      answer({
        channels: [
          {
            ...IG_ROW,
            atStart: null,
            now: null,
            change: null,
            changePercent: null,
          },
        ] as never,
      }),
    );

    expect(screen.getByText(/at least two days of data/)).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Followers chart" })).toBeNull();
    expect(screen.getAllByText("No data yet").length).toBeGreaterThanOrEqual(2);
  });

  it("shows the per-channel table with start, change, now and percent", () => {
    renderSection(
      answer({
        channels: [IG_ROW] as never,
        series: [
          { connectedAccountId: "ig1", day: "2026-11-27", followers: 3840 },
          { connectedAccountId: "ig1", day: "2026-12-02", followers: 3972 },
        ] as never,
        growth: { days: [], otherChannelsSelected: false },
      }),
    );

    expect(screen.getByText("3,840")).toBeTruthy();
    expect(screen.getByText("+132")).toBeTruthy();
    expect(screen.getByText("3,972")).toBeTruthy();
    expect(screen.getByText("+3.4%")).toBeTruthy();
  });

  it("offers Growth with Instagram, with the other-channels note", async () => {
    const user = userEvent.setup();
    renderSection(
      answer({
        channels: [IG_ROW] as never,
        series: [
          { connectedAccountId: "ig1", day: "2026-11-27", followers: 3840 },
          { connectedAccountId: "ig1", day: "2026-12-02", followers: 3972 },
        ] as never,
        growth: {
          days: [
            { day: "2026-12-01", net: 4 },
            { day: "2026-12-02", net: -2 },
          ],
          otherChannelsSelected: true,
        },
      }),
    );

    await user.click(screen.getByRole("radio", { name: "Growth" }));

    expect(
      screen.getByText(/Other selected channels are not included/),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", { name: /net follower change/ }),
    ).toBeTruthy();
  });

  it("has no Growth toggle without Instagram", () => {
    renderSection(
      answer({
        channels: [{ ...IG_ROW, platform: "facebook" }] as never,
        series: [
          { connectedAccountId: "ig1", day: "2026-11-27", followers: 3840 },
          { connectedAccountId: "ig1", day: "2026-12-02", followers: 3972 },
        ] as never,
        growth: null,
      }),
    );

    expect(screen.queryByRole("radio", { name: "Growth" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Bar" })).toBeTruthy();
  });

  it("shows an inline alert with Retry when the load failed", async () => {
    const user = userEvent.setup();
    const { onRetry } = renderSection(null, "error");

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(onRetry).toHaveBeenCalledOnce();
  });
});
