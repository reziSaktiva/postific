// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  asConnectedAccountId,
  asPostId,
  SocialPlatform,
} from "@postific/shared";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type {
  AnalyzeRangeAnswer,
  AnalyzeTakeawayChannel,
  AnalyzeTakeawaysInput,
} from "@/domains/publishing";

import type { AnalyzeSectionProps } from "../analyze-section-props";
import { DEFAULT_SELECTION, type AnalyzeSelection } from "../analyze-url-state";
import { AnalyzeTakeaways } from "./AnalyzeTakeaways";

const { getAnalyzeTakeawaysAction, openNewPost } = vi.hoisted(() => ({
  getAnalyzeTakeawaysAction: vi.fn(),
  openNewPost: vi.fn(),
}));
vi.mock("../analyze-actions", () => ({ getAnalyzeTakeawaysAction }));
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
const FB = asConnectedAccountId("fb-1");

function channel(
  patch: Partial<AnalyzeTakeawayChannel> = {},
): AnalyzeTakeawayChannel {
  return {
    connectedAccountId: IG,
    platform: SocialPlatform.Instagram,
    accountHandle: "@kopi",
    postsCurrent: 3,
    postsPrevious: 3,
    posts: [],
    unrepliedComments: 0,
    scheduledNext7Days: 2,
    ...patch,
  };
}

const input = (channels: AnalyzeTakeawayChannel[]): AnalyzeTakeawaysInput => ({
  window: {
    current: { startDate: "2026-11-25", endDate: "2026-12-01" },
    previous: { startDate: "2026-11-18", endDate: "2026-11-24" },
  },
  channels,
});

function props(
  patch: { selection?: AnalyzeSelection; hasChannels?: boolean } = {},
): AnalyzeSectionProps {
  return {
    answer: {
      channelOptions: [
        {
          connectedAccountId: IG,
          platform: SocialPlatform.Instagram,
          accountHandle: "@kopi",
        },
        {
          connectedAccountId: FB,
          platform: SocialPlatform.Facebook,
          accountHandle: "@fb",
        },
      ],
    } as unknown as AnalyzeRangeAnswer,
    selection: patch.selection ?? DEFAULT_SELECTION,
    status: "ready",
    hasChannels: patch.hasChannels ?? true,
    onRetry: vi.fn(),
    onApply: vi.fn(),
  };
}

describe("AnalyzeTakeaways", () => {
  it("shows a card with channel, headline, sentence and a button to the place to act", async () => {
    getAnalyzeTakeawaysAction.mockResolvedValue(
      input([channel({ unrepliedComments: 7 })]),
    );
    render(<AnalyzeTakeaways {...props()} />);

    expect(await screen.findByText("Your audience is waiting")).toBeTruthy();
    expect(screen.getByText("@kopi")).toBeTruthy();
    expect(
      screen.getByText(/You have 7 comments without a reply/),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Engage" }).getAttribute("href"),
    ).toBe("/engage");
    // It says which days and channels it covers, and that the range is ignored.
    expect(
      screen.getByText(
        /Always the last 7 days \(Nov 25 – Dec 1, 2026\), for all channels\. Follows the channel filter, ignores the date range\./,
      ),
    ).toBeTruthy();
  });

  it("Duplicate post on a top-post card opens the Draft Editor with that post", async () => {
    const user = userEvent.setup();
    getAnalyzeTakeawaysAction.mockResolvedValue(
      input([
        channel({
          posts: [
            {
              postId: asPostId("p1"),
              connectedAccountId: IG,
              platform: SocialPlatform.Instagram,
              accountHandle: "@kopi",
              postType: "Post",
              caption: "Brown sugar iced latte",
              publishedAt: new Date("2026-11-30T00:00:00Z"),
              reach: null,
              impressions: null,
              reactions: 12,
              comments: null,
              engagementRate: null,
            },
          ],
        }),
      ]),
    );
    render(<AnalyzeTakeaways {...props()} />);

    await user.click(
      await screen.findByRole("button", { name: "Duplicate post" }),
    );

    expect(openNewPost).toHaveBeenCalledWith({
      connectedAccountId: IG,
      caption: "Brown sugar iced latte",
    });
  });

  it("sends a posting-behind card to the Publish schedule", async () => {
    getAnalyzeTakeawaysAction.mockResolvedValue(
      input([channel({ postsCurrent: 2, postsPrevious: 5 })]),
    );
    render(<AnalyzeTakeaways {...props()} />);

    expect(
      (
        await screen.findByRole("link", { name: "Publish schedule" })
      ).getAttribute("href"),
    ).toBe("/publish");
  });

  it("asks for the selected channels, and says so when nothing needs flagging", async () => {
    getAnalyzeTakeawaysAction.mockResolvedValue(input([channel()]));
    render(
      <AnalyzeTakeaways
        {...props({
          selection: { ...DEFAULT_SELECTION, channelIds: [FB] },
        })}
      />,
    );

    expect(
      await screen.findByText(
        "Nothing to flag for Facebook in the last 7 days.",
      ),
    ).toBeTruthy();
    expect(getAnalyzeTakeawaysAction).toHaveBeenCalledWith([FB]);
  });

  it("does not reload when only the date range changes", async () => {
    getAnalyzeTakeawaysAction.mockResolvedValue(input([channel()]));
    const { rerender } = render(<AnalyzeTakeaways {...props()} />);
    await screen.findByText(/Nothing to flag/);

    rerender(
      <AnalyzeTakeaways
        {...props({ selection: { ...DEFAULT_SELECTION, preset: "7d" } })}
      />,
    );

    expect(getAnalyzeTakeawaysAction).toHaveBeenCalledTimes(1);
  });

  it("collapses with the Accordion and then names how many takeaways it holds", async () => {
    const user = userEvent.setup();
    getAnalyzeTakeawaysAction.mockResolvedValue(
      input([
        channel({ unrepliedComments: 2, postsCurrent: 1, postsPrevious: 4 }),
      ]),
    );
    render(<AnalyzeTakeaways {...props()} />);
    await screen.findByText("Your audience is waiting");

    await user.click(screen.getByRole("button", { name: /Weekly Takeaways/ }));

    expect(screen.getByText("2 takeaways")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: /Weekly Takeaways/ })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("does not fix the height of the cards' wrapper, so loaded cards are never clipped", async () => {
    getAnalyzeTakeawaysAction.mockResolvedValue(
      input([channel({ unrepliedComments: 2 })]),
    );
    const { container } = render(<AnalyzeTakeaways {...props()} />);
    await screen.findByText("Your audience is waiting");

    const wrapper = container.querySelector(
      '[data-slot="accordion-content"]',
    )?.firstElementChild;
    expect(wrapper).toBeTruthy();
    // A height measured on the skeletons would clip the taller loaded cards.
    expect(wrapper?.className).not.toMatch(/(^|\s)h-/);
    // Equal-height cards: the list item and the card fill their grid cell.
    const card = container.querySelector('[data-slot="card"]');
    expect(card?.className).toContain("h-full");
    expect(card?.parentElement?.className).toContain("h-full");
  });

  it("shows an alert with Retry when the data fails, and loads again on Retry", async () => {
    const user = userEvent.setup();
    getAnalyzeTakeawaysAction.mockRejectedValueOnce(new Error("down"));
    getAnalyzeTakeawaysAction.mockResolvedValue(
      input([channel({ unrepliedComments: 1 })]),
    );
    render(<AnalyzeTakeaways {...props()} />);

    await user.click(await screen.findByRole("button", { name: "Retry" }));

    await waitFor(() =>
      expect(screen.getByText("Your audience is waiting")).toBeTruthy(),
    );
    expect(getAnalyzeTakeawaysAction).toHaveBeenCalledTimes(2);
  });

  it("renders nothing and asks nothing without a connected channel", () => {
    const { container } = render(
      <AnalyzeTakeaways {...props({ hasChannels: false })} />,
    );

    expect(container.textContent).toBe("");
    expect(getAnalyzeTakeawaysAction).not.toHaveBeenCalled();
  });
});
