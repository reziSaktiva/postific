// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AnalyzeRangeAnswer } from "@/domains/publishing";
import { UserTimeZoneProvider } from "@/lib/time/user-time-zone-context";

import { DEFAULT_SELECTION } from "../analyze-url-state";
import { AnalyzePostsChart } from "./AnalyzePostsChart";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(cleanup);

const metric = { current: null, previous: null, change: null };

function answer(
  posts: AnalyzeRangeAnswer["posts"],
  postsTruncated = false,
): AnalyzeRangeAnswer {
  return {
    selection: {
      preset: "7d",
      current: { startDate: "2026-11-02", endDate: "2026-11-08" },
      previous: { startDate: "2026-10-26", endDate: "2026-11-01" },
      channelIds: ["ig1", "tt1"],
    },
    today: "2026-11-08",
    channelOptions: [
      {
        connectedAccountId: "ig1",
        platform: "instagram",
        accountHandle: "@brand",
      },
      {
        connectedAccountId: "tt1",
        platform: "tiktok",
        accountHandle: "@brand_tt",
      },
    ],
    summary: {
      posts: { current: posts.length, previous: 0, change: null },
      reach: metric,
      impressions: metric,
      reactions: metric,
      comments: metric,
      engagementRate: metric,
      accounts: 2,
    },
    channels: [],
    posts,
    postsTruncated,
  } as unknown as AnalyzeRangeAnswer;
}

const post = (connectedAccountId: string, publishedAt: string) =>
  ({
    postId: `${connectedAccountId}-${publishedAt}`,
    connectedAccountId,
    platform: connectedAccountId === "ig1" ? "instagram" : "tiktok",
    accountHandle: "",
    caption: "",
    publishedAt: new Date(publishedAt),
    reach: null,
    impressions: null,
    reactions: null,
    comments: null,
    engagementRate: null,
  }) as unknown as AnalyzeRangeAnswer["posts"][number];

function renderChart(
  props: Partial<React.ComponentProps<typeof AnalyzePostsChart>>,
) {
  return render(
    <UserTimeZoneProvider timeZone="Asia/Jakarta">
      <AnalyzePostsChart
        answer={null}
        selection={DEFAULT_SELECTION}
        status="ready"
        hasChannels
        onRetry={() => {}}
        onApply={() => {}}
        {...props}
      />
    </UserTimeZoneProvider>,
  );
}

describe("AnalyzePostsChart", () => {
  it("says so when the range has no published post", () => {
    renderChart({ answer: answer([]) });

    expect(screen.getByText("Posts per channel")).toBeTruthy();
    expect(screen.getByText("No data yet")).toBeTruthy();
    expect(
      screen.getByText("No published posts in this range yet."),
    ).toBeTruthy();
  });

  it("offers Retry when the data could not load", async () => {
    const onRetry = vi.fn();
    renderChart({ answer: null, status: "error", onRetry });

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("shows a loading state while the answer loads", () => {
    renderChart({ answer: answer([]), status: "loading" });

    expect(screen.getByRole("status", { name: "Loading chart" })).toBeTruthy();
  });

  it("describes the chart in text and lists every selected channel with its total", () => {
    renderChart({
      answer: answer([
        post("ig1", "2026-11-03T03:00:00Z"),
        post("ig1", "2026-11-04T03:00:00Z"),
        post("tt1", "2026-11-04T05:00:00Z"),
      ]),
    });

    const chart = screen.getByRole("img");
    expect(chart.getAttribute("aria-label")).toBe(
      "Stacked bars of posts sent per day from Nov 2 to Nov 8, 2026, 3 posts in total. @brand on Instagram 2, @brand_tt on TikTok 1.",
    );
    expect(chart.textContent).toContain("@brand");
    expect(chart.textContent).toContain("@brand_tt");
  });

  it("says the newest posts only are charted when the range holds more than were loaded", () => {
    renderChart({
      answer: answer([post("ig1", "2026-11-03T03:00:00Z")], true),
    });

    expect(screen.getByRole("note").textContent).toBe(
      "Showing the newest 500 posts only. Pick a shorter range or fewer channels for exact numbers.",
    );
  });

  it("shows no notice when every post of the range was loaded", () => {
    renderChart({
      answer: answer([post("ig1", "2026-11-03T03:00:00Z")]),
    });

    expect(screen.queryByRole("note")).toBeNull();
  });
});
