// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import { DEFAULT_SELECTION } from "../analyze-url-state";
import { AnalyzePostPerformance } from "./AnalyzePostPerformance";

afterEach(cleanup);

const post = {
  postId: "p1",
  connectedAccountId: "ig1",
  platform: "instagram",
  accountHandle: "@brand",
  caption: "Launch day",
  publishedAt: new Date("2026-11-03T03:00:00Z"),
  reach: 120,
  impressions: null,
  reactions: null,
  comments: null,
  engagementRate: 0.05,
};

function renderTable(postsTruncated: boolean) {
  const answer = {
    posts: [post],
    postsTruncated,
  } as unknown as AnalyzeRangeAnswer;
  return render(
    <AnalyzePostPerformance
      answer={answer}
      selection={DEFAULT_SELECTION}
      status="ready"
      hasChannels
      onRetry={vi.fn()}
      onApply={vi.fn()}
    />,
  );
}

describe("AnalyzePostPerformance", () => {
  it("says the newest posts only are listed when the range holds more than were loaded", () => {
    renderTable(true);

    expect(screen.getByText("Launch day")).toBeTruthy();
    expect(screen.getByRole("note").textContent).toBe(
      "Showing the newest 500 posts only. Pick a shorter range or fewer channels for exact numbers.",
    );
  });

  it("shows no notice when every post of the range was loaded", () => {
    renderTable(false);

    expect(screen.getByText("Launch day")).toBeTruthy();
    expect(screen.queryByRole("note")).toBeNull();
  });
});
