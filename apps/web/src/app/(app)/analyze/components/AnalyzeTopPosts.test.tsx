// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  asConnectedAccountId,
  asPostId,
  SocialPlatform,
} from "@postific/shared";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AnalyzePostRow, AnalyzeRangeAnswer } from "@/domains/publishing";
import { UserTimeZoneProvider } from "@/lib/time/user-time-zone-context";

import { DEFAULT_SELECTION } from "../analyze-url-state";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import { AnalyzeTopPosts } from "./AnalyzeTopPosts";

const { openNewPost } = vi.hoisted(() => ({ openNewPost: vi.fn() }));
vi.mock("../../components/draft-editor/Context", () => ({
  useDraftEditor: () => ({ openNewPost }),
}));

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const IG = asConnectedAccountId("ig-1");

function row(
  id: string,
  reactions: number | null,
  comments: number | null,
  caption = `Caption ${id}`,
): AnalyzePostRow {
  return {
    postId: asPostId(id),
    connectedAccountId: IG,
    platform: SocialPlatform.Instagram,
    accountHandle: "@kopi",
    postType: "Post",
    caption,
    // 18:00 UTC on Nov 28 is already Nov 29 in Jakarta.
    publishedAt: new Date("2026-11-28T18:00:00Z"),
    reach: null,
    impressions: null,
    reactions,
    comments,
    engagementRate: null,
  };
}

function props(
  posts: AnalyzePostRow[],
  patch: Partial<AnalyzeSectionProps> = {},
  postsCount = { current: posts.length, previous: 2 },
): AnalyzeSectionProps {
  const answer = {
    selection: {
      preset: "30d",
      current: { startDate: "2026-11-02", endDate: "2026-12-01" },
      previous: { startDate: "2026-10-03", endDate: "2026-11-01" },
      channelIds: [IG],
    },
    today: "2026-12-01",
    channelOptions: [],
    summary: { posts: { ...postsCount, change: null } },
    channels: [],
    posts,
    postsTruncated: false,
  } as unknown as AnalyzeRangeAnswer;
  return {
    answer,
    selection: DEFAULT_SELECTION,
    status: "ready",
    hasChannels: true,
    onRetry: vi.fn(),
    onApply: vi.fn(),
    ...patch,
  };
}

function renderTop(p: AnalyzeSectionProps) {
  return render(
    <UserTimeZoneProvider timeZone="Asia/Jakarta">
      <AnalyzeTopPosts {...p} />
    </UserTimeZoneProvider>,
  );
}

const items = () => screen.getAllByRole("listitem");

describe("AnalyzeTopPosts", () => {
  const posts = [
    row("a", 5, 9, "Alpha"),
    row("b", 20, 1, "Beta"),
    row("c", 10, 4, "Gamma"),
  ];

  it("ranks by Reactions first and shows rank, count, date, channel and caption", () => {
    renderTop(props(posts));

    expect(items().map((li) => li.textContent)).toEqual([
      expect.stringContaining("Beta"),
      expect.stringContaining("Gamma"),
      expect.stringContaining("Alpha"),
    ]);
    const first = within(items()[0]);
    expect(first.getByLabelText("Rank 1")).toBeTruthy();
    expect(first.getByText("20")).toBeTruthy();
    expect(first.getByText("reactions")).toBeTruthy();
    // The publish day follows the user's time zone, not UTC.
    expect(first.getByText("Nov 29")).toBeTruthy();
    expect(first.getByText("@kopi")).toBeTruthy();
    expect(screen.getByText(/Ranked by Reactions/)).toBeTruthy();
  });

  it("says the newest posts only are ranked when the range holds more than were loaded", () => {
    const capped = props(posts);
    renderTop({
      ...capped,
      answer: { ...capped.answer!, postsTruncated: true },
    });

    expect(screen.getByRole("note").textContent).toBe(
      "Showing the newest 500 posts only. Pick a shorter range or fewer channels for exact numbers.",
    );
  });

  it("shows the post type (Reel, Story, Post) on a row when it is known, and nothing when it is not", () => {
    renderTop(
      props([
        { ...row("a", 9, 1), postType: "Reel" },
        { ...row("b", 8, 1), postType: "Story" },
        { ...row("c", 7, 1), postType: null },
      ]),
    );

    expect(within(items()[0]).getByText("Reel")).toBeTruthy();
    expect(within(items()[1]).getByText("Story")).toBeTruthy();
    expect(within(items()[2]).queryByText(/^(Reel|Story|Post)$/)).toBeNull();
  });

  it("shows no notice when every post of the range was loaded", () => {
    renderTop(props(posts));

    expect(screen.queryByRole("note")).toBeNull();
  });

  it("re-ranks by Comments when the toggle changes", async () => {
    const user = userEvent.setup();
    renderTop(props(posts));

    await user.click(screen.getByRole("radio", { name: "Comments" }));

    expect(items()[0].textContent).toContain("Alpha");
    expect(within(items()[0]).getByText("comments")).toBeTruthy();
    expect(screen.getByText(/Ranked by Comments/)).toBeTruthy();
  });

  it("'View comments' goes to Engage for that post", () => {
    renderTop(props(posts));

    const link = within(items()[0]).getByRole("link", {
      name: "View comments",
    });
    expect(link.getAttribute("href")).toBe("/engage?postId=b");
  });

  it("'Duplicate post' opens the Draft Editor with that post's caption and channel", async () => {
    const user = userEvent.setup();
    renderTop(props(posts));

    await user.click(
      within(items()[0]).getByRole("button", { name: "Duplicate post" }),
    );

    expect(openNewPost).toHaveBeenCalledWith({
      connectedAccountId: IG,
      caption: "Beta",
    });
  });

  it("shows only five rows and no type tag while rows carry no type", () => {
    renderTop(props(Array.from({ length: 8 }, (_, i) => row(`p${i}`, i, i))));

    expect(items()).toHaveLength(5);
    expect(screen.queryByText("Reel")).toBeNull();
  });

  it("with channels and no post in either range, offers one 'Create your first post'", async () => {
    const user = userEvent.setup();
    renderTop(props([], {}, { current: 0, previous: 0 }));

    expect(screen.getByText("No data yet")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Create your first post" }),
    );
    expect(openNewPost).toHaveBeenCalledTimes(1);
  });

  it("with only older posts, the button says 'Create a post'", () => {
    renderTop(props([], {}, { current: 0, previous: 4 }));
    expect(screen.getByRole("button", { name: "Create a post" })).toBeTruthy();
  });

  it("with no connected channel, shows text only", () => {
    renderTop(props([], { hasChannels: false }, { current: 0, previous: 0 }));

    expect(screen.getByText("No data yet")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows skeletons while loading and an alert with Retry on error", async () => {
    const user = userEvent.setup();
    const { rerender } = renderTop(props(posts, { status: "loading" }));
    expect(
      screen.getByRole("status", { name: "Loading top posts" }),
    ).toBeTruthy();

    const onRetry = vi.fn();
    rerender(
      <UserTimeZoneProvider timeZone="Asia/Jakarta">
        <AnalyzeTopPosts {...props(posts, { status: "error", onRetry })} />
      </UserTimeZoneProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
