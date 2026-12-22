// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  AnalyzeChannelRow,
  AnalyzeRangeAnswer,
} from "@/domains/publishing";

import type { AnalyzeSectionProps } from "../analyze-section-props";
import { DEFAULT_SELECTION } from "../analyze-url-state";
import { AnalyzeChannelOverview } from "./AnalyzeChannelOverview";

vi.mock("../../components/draft-editor/Context", () => ({
  useDraftEditor: () => ({ openNewPost: vi.fn() }),
}));

afterEach(cleanup);

const noMetric = { current: null, previous: null, change: null };

function row(
  id: string,
  handle: string,
  patch: Partial<AnalyzeChannelRow> = {},
): AnalyzeChannelRow {
  return {
    connectedAccountId: id,
    platform: "instagram",
    accountHandle: handle,
    posts: { current: 4, previous: 2, change: null },
    reach: { current: 1000, previous: 800, change: null },
    reactions: { current: 50, previous: 60, change: null },
    comments: { current: 7, previous: 7, change: null },
    engagementRate: { current: 0.065, previous: 0.05, change: null },
    ...patch,
  } as AnalyzeChannelRow;
}

function renderSection(
  channels: AnalyzeChannelRow[],
  props: Partial<AnalyzeSectionProps> = {},
) {
  const onApply = vi.fn();
  render(
    <AnalyzeChannelOverview
      answer={{ channels } as unknown as AnalyzeRangeAnswer}
      selection={{ ...DEFAULT_SELECTION, preset: "7d" }}
      status="ready"
      hasChannels
      onRetry={() => {}}
      onApply={onApply}
      {...props}
    />,
  );
  return { onApply };
}

/** Channel handles in the order the body rows show them. */
function handlesInOrder() {
  const [, ...bodyRows] = screen.getAllByRole("row");
  return bodyRows.map((r) =>
    within(r).getAllByRole("cell")[0].textContent?.replace("Instagram", ""),
  );
}

describe("AnalyzeChannelOverview", () => {
  it("shows each metric with its change, and No data yet instead of 0", () => {
    renderSection([
      row("a", "@alpha", {
        reach: {
          current: 9860,
          previous: 8000,
          change: { direction: "up", value: 23, unit: "percent" },
        },
        engagementRate: {
          current: 0.062,
          previous: 0.068,
          change: { direction: "down", value: -0.6, unit: "points" },
        },
        reactions: noMetric,
      }),
    ]);

    const cells = within(screen.getAllByRole("row")[1]).getAllByRole("cell");
    expect(cells[2].textContent).toContain("9,860");
    expect(cells[2].textContent).toContain("+23%");
    expect(cells[3].textContent).toBe("No data yet");
    expect(cells[5].textContent).toContain("6.2%");
    expect(cells[5].textContent).toContain("-0.6pt");
  });

  it("starts by Reach high to low and re-sorts on a column click, nulls last", async () => {
    renderSection([
      row("a", "@alpha", {
        reach: { current: 100, previous: null, change: null },
      }),
      row("b", "@bravo", { reach: noMetric }),
      row("c", "@charlie", {
        reach: { current: 900, previous: null, change: null },
      }),
    ]);
    expect(handlesInOrder()).toEqual(["@charlie", "@alpha", "@bravo"]);

    await userEvent.click(screen.getByRole("button", { name: "Reach" }));
    expect(handlesInOrder()).toEqual(["@alpha", "@charlie", "@bravo"]);

    await userEvent.click(screen.getByRole("button", { name: "Channel" }));
    expect(handlesInOrder()[0]).toBe("@alpha");
  });

  it("View More applies that channel only and keeps the rest of the selection", async () => {
    const { onApply } = renderSection([row("a", "@alpha"), row("b", "@bravo")]);

    await userEvent.click(
      screen.getByRole("button", { name: "View More for @bravo" }),
    );

    expect(onApply).toHaveBeenCalledWith({
      ...DEFAULT_SELECTION,
      preset: "7d",
      channelIds: ["b"],
    });
  });

  it("disables View More when only one channel is left, so the filter never empties", () => {
    renderSection([row("a", "@alpha")]);
    const button = screen.getByRole("button", { name: "View More for @alpha" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("tells the workspace without channels how to start", () => {
    renderSection([], { hasChannels: false });
    expect(screen.getByText("No data yet")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Connect a channel/ }),
    ).toBeTruthy();
  });

  it("shows Retry when the channels failed to load", async () => {
    const onRetry = vi.fn();
    renderSection([], { status: "error", answer: null, onRetry });
    await userEvent.click(
      screen.getByRole("button", { name: /retry|try again/i }),
    );
    expect(onRetry).toHaveBeenCalled();
  });
});
