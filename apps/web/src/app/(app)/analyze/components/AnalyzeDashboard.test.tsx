// @vitest-environment jsdom
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import { DEFAULT_SELECTION } from "../analyze-url-state";
import { AnalyzeDashboard } from "./AnalyzeDashboard";

const { getAnalyzeRangeAction, getAnalyzeTakeawaysAction, openNewPost } =
  vi.hoisted(() => ({
    getAnalyzeRangeAction: vi.fn(),
    // Weekly Takeaways load on their own; here they stay loading.
    getAnalyzeTakeawaysAction: vi.fn(() => new Promise(() => {})),
    openNewPost: vi.fn(),
  }));

vi.mock("../analyze-actions", () => ({
  getAnalyzeRangeAction,
  getAnalyzeTakeawaysAction,
}));
vi.mock("../../components/draft-editor/Context", () => ({
  useDraftEditor: () => ({ openNewPost }),
}));

beforeAll(() => {
  // jsdom has neither matchMedia (useIsMobile) nor ResizeObserver (Radix).
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/analyze");
});

const metric = (current: number | null, previous: number | null = null) => ({
  current,
  previous,
  change: null,
});

function answer(
  patch: {
    preset?: string;
    channels?: number;
    marker?: string;
    selected?: string[];
  } = {},
): AnalyzeRangeAnswer {
  const channels = patch.channels ?? 2;
  const options = Array.from({ length: channels }, (_, index) => ({
    connectedAccountId: `ch${index}`,
    platform: "instagram",
    accountHandle: `@${patch.marker ?? "ig"}${index}`,
  }));
  return {
    selection: {
      preset: patch.preset ?? "30d",
      current: { startDate: "2026-11-02", endDate: "2026-12-01" },
      previous: { startDate: "2026-10-03", endDate: "2026-11-01" },
      channelIds: patch.selected ?? options.map((o) => o.connectedAccountId),
    },
    today: "2026-12-01",
    channelOptions: options,
    summary: {
      posts: { current: 3, previous: 2, change: null },
      reach: metric(null),
      impressions: metric(null),
      reactions: metric(10, 20),
      comments: metric(4),
      engagementRate: metric(0.05),
      followers: metric(null),
      accounts: channels,
    },
    followers: { channels: [], series: [], growth: null },
    channels: [],
    posts: [],
    postsTruncated: false,
  } as unknown as AnalyzeRangeAnswer;
}

describe("AnalyzeDashboard", () => {
  it("shows the range, 'No data yet' tiles and no tabs", () => {
    render(
      <AnalyzeDashboard
        initialAnswer={answer()}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    expect(
      screen.getByText("Nov 2 – Dec 1, 2026 · Compared to Oct 3 – Nov 1, 2026"),
    ).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    // Reach and Impressions have nothing stored: text, not 0.
    expect(screen.getAllByText("No data yet").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("button", { name: "About Reach" })).toBeTruthy();
    expect(screen.getByText("Accounts")).toBeTruthy();
  });

  it("changing the preset updates the URL and reloads the parts without navigating", async () => {
    getAnalyzeRangeAction.mockResolvedValue(answer({ preset: "7d" }));
    const user = userEvent.setup();
    render(
      <AnalyzeDashboard
        initialAnswer={answer()}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    await user.click(screen.getByRole("radio", { name: "7 days" }));

    expect(window.location.search).toBe("?dateRange=7d");
    expect(getAnalyzeRangeAction).toHaveBeenCalledWith({ dateRange: "7d" });
    await waitFor(() =>
      expect(
        screen
          .getByRole("radio", { name: "7 days" })
          .getAttribute("data-state"),
      ).toBe("on"),
    );
  });

  it("shows skeletons only while reloading and an inline alert with Retry on failure", async () => {
    getAnalyzeRangeAction
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(answer({ preset: "mtd" }));
    const user = userEvent.setup();
    render(
      <AnalyzeDashboard
        initialAnswer={answer()}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    await user.click(screen.getByRole("radio", { name: "Month to date" }));
    await screen.findByText("Couldn't load the summary");
    expect(screen.getByText("Couldn't load posts")).toBeTruthy();

    await user.click(
      within(screen.getByLabelText("Summary")).getByRole("button", {
        name: "Retry",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Couldn't load the summary")).toBeNull(),
    );
    expect(getAnalyzeRangeAction).toHaveBeenLastCalledWith({
      dateRange: "mtd",
    });
  });

  it("filters by channel: the URL carries channels[] and the last channel cannot be removed", async () => {
    getAnalyzeRangeAction.mockResolvedValue(answer({ selected: ["ch0"] }));
    const user = userEvent.setup();
    render(
      <AnalyzeDashboard
        initialAnswer={answer()}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: /Channels: All channels/ }),
    );
    await user.click(screen.getByRole("checkbox", { name: /@ig1/ }));

    expect(getAnalyzeRangeAction).toHaveBeenCalledWith({
      "channels[]": ["ch0"],
    });
    expect(decodeURIComponent(window.location.search)).toBe("?channels[]=ch0");
    await waitFor(() =>
      expect(
        (screen.getByRole("checkbox", { name: /@ig0/ }) as HTMLButtonElement)
          .disabled,
      ).toBe(true),
    );
  });

  it("with no connected channel, offers Connect a channel and Create your first post, in the channel block", () => {
    render(
      <AnalyzeDashboard
        initialAnswer={answer({ channels: 0 })}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    const link = screen.getByRole("link", { name: "Connect a channel" });
    expect(link.getAttribute("href")).toBe("/settings/connected-accounts");
    expect(
      screen.getAllByRole("button", { name: "Create your first post" }),
    ).toHaveLength(1);
  });

  it("with channels but no posts in the range, offers one Create a post button that opens the Draft Editor", async () => {
    const user = userEvent.setup();
    render(
      <AnalyzeDashboard
        initialAnswer={answer()}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    const buttons = screen.getAllByRole("button", {
      name: "Create a post",
    });
    expect(buttons).toHaveLength(1);
    await user.click(buttons[0]);
    expect(openNewPost).toHaveBeenCalledTimes(1);
  });

  it("Custom can be reopened after it is applied, starting from the range in use", async () => {
    getAnalyzeRangeAction.mockResolvedValue(answer({ preset: "custom" }));
    const user = userEvent.setup();
    render(
      <AnalyzeDashboard
        initialAnswer={answer()}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    await user.click(screen.getByRole("radio", { name: "Custom" }));
    const dialog = await screen.findByRole("region", { name: "Custom range" });
    // First open starts from the range on screen.
    expect(
      (within(dialog).getByLabelText("Start date") as HTMLInputElement).value,
    ).toBe("Nov 2, 2026");
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));

    expect(getAnalyzeRangeAction).toHaveBeenCalledWith({
      dateRange: "custom",
      start: "2026-11-02",
      end: "2026-12-01",
    });
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Custom range" })).toBeNull(),
    );

    // Clicking the active Custom item again reopens the calendar.
    await user.click(screen.getByRole("radio", { name: "Custom" }));
    const reopened = await screen.findByRole("region", {
      name: "Custom range",
    });
    expect(
      (within(reopened).getByLabelText("End date") as HTMLInputElement).value,
    ).toBe("Dec 1, 2026");

    // Cancel keeps the applied range.
    await user.click(within(reopened).getByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("radio", { name: "Custom" }).getAttribute("data-state"),
    ).toBe("on");
  });

  it("first load failed, the channel filter is neutral and disabled instead of saying there are no channels", () => {
    render(
      <AnalyzeDashboard
        initialAnswer={null}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    const filter = screen.getByRole("button", { name: "Channels: 0 channels" });
    expect(filter.textContent).toBe("Channels");
    expect((filter as HTMLButtonElement).disabled).toBe(true);
  });

  it("first load failed: every part has an alert and Retry loads the view from the URL", async () => {
    getAnalyzeRangeAction.mockResolvedValue(answer());
    const user = userEvent.setup();
    render(
      <AnalyzeDashboard
        initialAnswer={null}
        initialSelection={DEFAULT_SELECTION}
      />,
    );

    // Summary, Top 5, Performance by channel, Followers, Posts per channel, Post Performance.
    expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(6);
    await user.click(screen.getAllByRole("button", { name: "Retry" })[0]);
    await screen.findByText(/Compared to/);
  });
});
