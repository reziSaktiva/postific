import {
  asConnectedAccountId,
  asPostId,
  SocialPlatform,
} from "@postific/shared";
import { describe, expect, it } from "vitest";

import type {
  AnalyzePostRow,
  AnalyzeTakeawayChannel,
} from "@/domains/publishing";

import {
  buildTakeaways,
  captionSnippet,
  emptyScheduleRule,
  postingBehindRule,
  selectTakeaways,
  takeawaysScopeLabel,
  topPostRule,
  unansweredCommentsRule,
  type TakeawayCard,
} from "./analyze-takeaways";

const IG = asConnectedAccountId("ig");
const FB = asConnectedAccountId("fb");

function post(
  id: string,
  reactions: number | null,
  day = 1,
  caption = id,
): AnalyzePostRow {
  return {
    postId: asPostId(id),
    connectedAccountId: IG,
    platform: SocialPlatform.Instagram,
    accountHandle: "@kopi",
    postType: "Post",
    caption,
    publishedAt: new Date(Date.UTC(2026, 10, day)),
    reach: null,
    impressions: null,
    reactions,
    comments: null,
    engagementRate: null,
  };
}

/** A quiet channel: nothing to flag until a test changes a field. */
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

describe("unansweredCommentsRule", () => {
  it("flags comments without a reply and sends the user to Engage", () => {
    const result = unansweredCommentsRule(channel({ unrepliedComments: 7 }));

    expect(result).toMatchObject({
      kind: "unanswered-comments",
      accountHandle: "@kopi",
      headline: "Your audience is waiting",
      text: "You have 7 comments without a reply. Take a moment to respond to your audience.",
      action: { type: "engage" },
      weight: 7,
    });
  });

  it("says one comment in the singular", () => {
    expect(
      unansweredCommentsRule(channel({ unrepliedComments: 1 }))?.text,
    ).toContain("1 comment without");
  });

  it("says nothing when every comment has a reply", () => {
    expect(unansweredCommentsRule(channel())).toBeNull();
  });
});

describe("topPostRule", () => {
  it("names the post with the most reactions and offers to duplicate it", () => {
    const result = topPostRule(
      channel({
        posts: [
          post("a", 4),
          post("b", 12, 3, "Brown sugar iced latte"),
          post("c", 9),
        ],
      }),
    );

    expect(result).toMatchObject({
      kind: "top-post",
      headline: "Build on your top post",
      text: 'Your post "Brown sugar iced latte" got the most reactions this week. Try posting another one.',
      action: {
        type: "duplicate",
        postId: "b",
        connectedAccountId: IG,
        caption: "Brown sugar iced latte",
      },
      weight: 12,
    });
  });

  it("gives a tie to the newer post", () => {
    const result = topPostRule(
      channel({ posts: [post("old", 5, 1), post("new", 5, 6)] }),
    );
    expect(result?.action).toMatchObject({ postId: "new" });
  });

  it("says nothing when no post has reactions or metrics are not in yet", () => {
    expect(topPostRule(channel())).toBeNull();
    expect(
      topPostRule(channel({ posts: [post("a", 0), post("b", null)] })),
    ).toBeNull();
  });

  it("quotes only the first line of a long caption", () => {
    expect(captionSnippet("Line one\nLine two")).toBe("Line one");
    expect(captionSnippet("x".repeat(80))).toHaveLength(60);
    expect(captionSnippet("x".repeat(80)).endsWith("…")).toBe(true);
  });
});

describe("postingBehindRule", () => {
  it("flags fewer posts than the week before and sends the user to the schedule", () => {
    const result = postingBehindRule(
      channel({ postsCurrent: 2, postsPrevious: 5 }),
    );

    expect(result).toMatchObject({
      kind: "posting-behind",
      headline: "Posting is behind",
      text: "You posted 2 times in the last 7 days, down from 5 the week before. Check your schedule.",
      action: { type: "schedule" },
      weight: 3,
    });
  });

  it("words a week with no posts without '0 times'", () => {
    expect(
      postingBehindRule(channel({ postsCurrent: 0, postsPrevious: 4 }))?.text,
    ).toBe(
      "You did not post in the last 7 days, down from 4 the week before. Check your schedule.",
    );
  });

  it("says nothing when posting held steady, went up, or there was no week before", () => {
    expect(
      postingBehindRule(channel({ postsCurrent: 3, postsPrevious: 3 })),
    ).toBeNull();
    expect(
      postingBehindRule(channel({ postsCurrent: 6, postsPrevious: 3 })),
    ).toBeNull();
    expect(
      postingBehindRule(channel({ postsCurrent: 0, postsPrevious: 0 })),
    ).toBeNull();
  });
});

describe("emptyScheduleRule", () => {
  it("flags a channel that posts but has nothing scheduled for the next 7 days", () => {
    const result = emptyScheduleRule(channel({ scheduledNext7Days: 0 }));

    expect(result).toMatchObject({
      kind: "empty-schedule",
      headline: "Your schedule is empty",
      action: { type: "schedule" },
    });
  });

  it("says nothing when something is scheduled", () => {
    expect(emptyScheduleRule(channel({ scheduledNext7Days: 1 }))).toBeNull();
  });

  it("says nothing for a channel with no posts in the last 14 days", () => {
    expect(
      emptyScheduleRule(
        channel({ scheduledNext7Days: 0, postsCurrent: 0, postsPrevious: 0 }),
      ),
    ).toBeNull();
  });
});

function fake(
  kind: TakeawayCard["kind"],
  weight: number,
  account = IG,
): TakeawayCard {
  return {
    kind,
    connectedAccountId: account,
    platform: SocialPlatform.Instagram,
    accountHandle: account === IG ? "@ig" : "@fb",
    headline: kind,
    text: kind,
    action: { type: "schedule" },
    weight,
  };
}

describe("selectTakeaways", () => {
  it("keeps at most three cards", () => {
    const cards = [
      fake("unanswered-comments", 5),
      fake("top-post", 5),
      fake("posting-behind", 5),
      fake("empty-schedule", 1, FB),
    ];
    expect(selectTakeaways(cards)).toHaveLength(3);
  });

  it("gives each kind one card before a second card of any kind", () => {
    const cards = [
      fake("unanswered-comments", 9, IG),
      fake("unanswered-comments", 8, FB),
      fake("top-post", 1, IG),
    ];

    expect(
      selectTakeaways(cards).map((c) => [c.kind, c.accountHandle]),
    ).toEqual([
      ["unanswered-comments", "@ig"],
      ["unanswered-comments", "@fb"],
      ["top-post", "@ig"],
    ]);
  });

  it("drops the empty-schedule card of a channel that is already behind", () => {
    const cards = [fake("posting-behind", 2), fake("empty-schedule", 1)];
    expect(selectTakeaways(cards).map((c) => c.kind)).toEqual([
      "posting-behind",
    ]);
  });

  it("returns nothing for no cards", () => {
    expect(selectTakeaways([])).toEqual([]);
  });
});

describe("buildTakeaways", () => {
  const window = {
    current: { startDate: "2026-11-25", endDate: "2026-12-01" },
    previous: { startDate: "2026-11-18", endDate: "2026-11-24" },
  };

  it("runs every rule over every channel and keeps the best three", () => {
    const result = buildTakeaways({
      window,
      channels: [
        channel({ unrepliedComments: 7, posts: [post("a", 9)] }),
        channel({
          connectedAccountId: FB,
          platform: SocialPlatform.Facebook,
          accountHandle: "@fb",
          postsCurrent: 2,
          postsPrevious: 5,
        }),
      ],
    });

    expect(result.map((c) => [c.kind, c.accountHandle])).toEqual([
      ["unanswered-comments", "@kopi"],
      ["top-post", "@kopi"],
      ["posting-behind", "@fb"],
    ]);
  });

  it("gives no cards when there is no channel or nothing to flag", () => {
    expect(buildTakeaways({ window, channels: [] })).toEqual([]);
    expect(buildTakeaways({ window, channels: [channel()] })).toEqual([]);
  });
});

describe("takeawaysScopeLabel", () => {
  it("says all channels, the one platform, or a count", () => {
    expect(takeawaysScopeLabel(0, 4, null)).toBe("all channels");
    expect(takeawaysScopeLabel(4, 4, "Instagram")).toBe("all channels");
    expect(takeawaysScopeLabel(1, 4, "Instagram")).toBe("Instagram");
    expect(takeawaysScopeLabel(2, 4, null)).toBe("2 channels");
  });
});
