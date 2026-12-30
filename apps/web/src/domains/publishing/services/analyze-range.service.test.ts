import {
  asConnectedAccountId,
  asPostId,
  asUserId,
  asWorkspaceId,
  SocialPlatform,
  type ConnectedAccountId,
} from "@postific/shared";
import { describe, expect, it } from "vitest";

import type {
  AnalyticsDayRange,
  AnalyticsInstantRange,
  InstagramRangeExtras,
  RangeFollowersResult,
  RangeMetricsAnswer,
  RangePostMetricRow,
} from "@/domains/analytics";
import {
  buildRangeMetricsResult,
  RANGE_POST_ROWS_LIMIT,
} from "@/domains/analytics";

import {
  ANALYZE_POSTS_TRUNCATED_NOTICE,
  AnalyzeRangeService,
  postTypeOf,
} from "./analyze-range.service";

const WORKSPACE = asWorkspaceId("ws-1");
const USER = asUserId("user-1");
const IG = asConnectedAccountId("ig");
const FB = asConnectedAccountId("fb");
const OLD = asConnectedAccountId("disconnected");

const JAKARTA = "Asia/Jakarta";
// Dec 2 01:30 in Jakarta; Dec 1 18:30 UTC.
const NOW = new Date("2026-12-01T18:30:00Z");

const ACCOUNTS = [
  {
    id: IG,
    platform: SocialPlatform.Instagram,
    outstandAccountId: "out-ig",
    handle: "@ig",
    status: "active",
    reconnectRequired: false,
  },
  {
    id: FB,
    platform: SocialPlatform.Facebook,
    outstandAccountId: "out-fb",
    handle: "@fb",
    status: "active",
    reconnectRequired: false,
  },
  {
    id: OLD,
    platform: SocialPlatform.Facebook,
    outstandAccountId: "out-old",
    handle: "@old",
    status: "disconnected",
    reconnectRequired: false,
  },
];

interface Harness {
  service: AnalyzeRangeService;
  asked: {
    metricRanges: {
      current: AnalyticsInstantRange;
      previous: AnalyticsInstantRange;
    }[];
    metricChannelIds: ConnectedAccountId[][];
    countedRanges: AnalyticsInstantRange[];
    extrasAsks: { outstandAccountIds: string[]; now: Date }[];
    followerAsks: {
      current: AnalyticsDayRange;
      previous: AnalyticsDayRange;
      channelIds: ConnectedAccountId[];
      growthChannelIds: ConnectedAccountId[];
    }[];
  };
}

const NO_FOLLOWERS: RangeFollowersResult = {
  channels: [],
  total: null,
  series: [],
  growth: [],
  growthChannelIds: [],
};

function createHarness(options: {
  counts: (
    range: AnalyticsInstantRange,
    channelIds: ConnectedAccountId[],
  ) => { connectedAccountId: ConnectedAccountId; count: number }[];
  metrics: RangeMetricsAnswer;
  postRows?: RangePostMetricRow[];
  postRowsTruncated?: boolean;
  accounts?: typeof ACCOUNTS;
  followers?: RangeFollowersResult;
  extras?: InstagramRangeExtras;
}): Harness {
  const asked: Harness["asked"] = {
    metricRanges: [],
    metricChannelIds: [],
    countedRanges: [],
    followerAsks: [],
    extrasAsks: [],
  };
  const service = new AnalyzeRangeService(
    {
      countPublishedTargetsByAccount: async (input) => {
        asked.countedRanges.push({ start: input.since, end: input.until });
        return options.counts(
          { start: input.since, end: input.until },
          input.channelIds,
        );
      },
    },
    {
      getRangeMetrics: async (_ws, input) => {
        asked.metricRanges.push({
          current: input.current,
          previous: input.previous,
        });
        asked.metricChannelIds.push(input.channelIds);
        return options.metrics;
      },
      getRangePostRows: async () => ({
        rows: options.postRows ?? [],
        truncated: options.postRowsTruncated ?? false,
      }),
      getRangeFollowers: async (_ws, input) => {
        asked.followerAsks.push(input);
        return options.followers ?? NO_FOLLOWERS;
      },
      getInstagramRangeExtras: async (input) => {
        asked.extrasAsks.push({
          outstandAccountIds: input.outstandAccountIds,
          now: input.now,
        });
        return (
          options.extras ?? {
            status: "ok",
            current: { shares: null, saves: null, storyViews: null },
            previous: { shares: null, saves: null, storyViews: null },
          }
        );
      },
    },
    { listConnectedAccounts: async () => options.accounts ?? ACCOUNTS },
  );
  return { service, asked };
}

const run = (h: Harness, params: Record<string, string | string[]> = {}) =>
  h.service.getAnalyzeRange(WORKSPACE, USER, params, {
    now: NOW,
    timeZone: JAKARTA,
  });

describe("AnalyzeRangeService.getAnalyzeRange", () => {
  it("answers the current and the previous range of equal length, with days in the user's zone", async () => {
    const h = createHarness({
      counts: () => [],
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
    });

    const answer = await run(h, { dateRange: "7d" });

    // Jakarta is already Dec 2: 7 days = Nov 26 - Dec 2, previous Nov 19 - Nov 25.
    expect(answer.selection.current).toEqual({
      startDate: "2026-11-26",
      endDate: "2026-12-02",
    });
    expect(answer.selection.previous).toEqual({
      startDate: "2026-11-19",
      endDate: "2026-11-25",
    });
    expect(h.asked.metricRanges[0].current.start.toISOString()).toBe(
      "2026-11-25T17:00:00.000Z",
    );
    expect(h.asked.metricRanges[0].current.end.toISOString()).toBe(
      "2026-12-02T17:00:00.000Z",
    );
    expect(h.asked.metricRanges[0].previous.end.toISOString()).toBe(
      h.asked.metricRanges[0].current.start.toISOString(),
    );
  });

  it("counts posts per post and channel, and the channel rows add up to the Posts tile", async () => {
    const h = createHarness({
      counts: (range) =>
        range.start.toISOString() === "2026-11-02T17:00:00.000Z"
          ? [
              { connectedAccountId: IG, count: 5 },
              { connectedAccountId: FB, count: 3 },
            ]
          : [{ connectedAccountId: IG, count: 4 }],
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
    });

    const answer = await run(h);

    expect(answer.summary.posts).toEqual({
      current: 8,
      previous: 4,
      change: { direction: "up", value: 100, unit: "percent" },
    });
    const tileTotal = answer.channels.reduce(
      (sum, row) => sum + row.posts.current,
      0,
    );
    expect(tileTotal).toBe(answer.summary.posts.current);
  });

  it("returns the metric tiles with badges, and no badge when the range has no data", async () => {
    const h = createHarness({
      counts: () => [],
      metrics: {
        current: buildRangeMetricsResult([
          {
            connectedAccountId: FB,
            metricRows: 2,
            reach: 1500,
            impressions: 3000,
            likes: 90,
            comments: 30,
            engagementRateSum: 0.12,
          },
        ]),
        previous: buildRangeMetricsResult([
          {
            connectedAccountId: FB,
            metricRows: 2,
            reach: 1000,
            impressions: 2000,
            likes: 90,
            comments: 0,
            engagementRateSum: 0.14,
          },
        ]),
      },
    });

    const { summary } = await run(h);

    expect(summary.reach).toEqual({
      current: 1500,
      previous: 1000,
      change: { direction: "up", value: 50, unit: "percent" },
    });
    expect(summary.impressions.change?.value).toBe(50);
    // Same value: rounds to 0, no badge.
    expect(summary.reactions).toEqual({
      current: 90,
      previous: 90,
      change: null,
    });
    // Previous is 0: no badge.
    expect(summary.comments).toEqual({
      current: 30,
      previous: 0,
      change: null,
    });
    // 0.06 vs 0.07 = -1 point.
    expect(summary.engagementRate.change).toEqual({
      direction: "down",
      value: -1,
      unit: "points",
    });
  });

  it("shows no data (null), not 0, and no badge when nothing was ingested", async () => {
    const h = createHarness({
      counts: () => [{ connectedAccountId: IG, count: 2 }],
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
    });

    const { summary } = await run(h);

    expect(summary.reach).toEqual({
      current: null,
      previous: null,
      change: null,
    });
    expect(summary.engagementRate).toEqual({
      current: null,
      previous: null,
      change: null,
    });
    expect(summary.posts.current).toBe(2);
  });

  it("Accounts is the active connected channels now, with no previous value", async () => {
    const h = createHarness({
      counts: () => [],
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
    });

    const { summary } = await run(h);

    // The disconnected account is not counted.
    expect(summary.accounts).toBe(2);
  });

  it("builds one row per selected channel with its own change, highest reach first", async () => {
    const h = createHarness({
      counts: () => [],
      metrics: {
        current: buildRangeMetricsResult([
          {
            connectedAccountId: IG,
            metricRows: 1,
            reach: 100,
            impressions: 0,
            likes: 10,
            comments: 0,
            engagementRateSum: 0.05,
          },
          {
            connectedAccountId: FB,
            metricRows: 1,
            reach: 400,
            impressions: 0,
            likes: 8,
            comments: 2,
            engagementRateSum: 0.02,
          },
        ]),
        previous: buildRangeMetricsResult([
          {
            connectedAccountId: IG,
            metricRows: 1,
            reach: 50,
            impressions: 0,
            likes: 10,
            comments: 0,
            engagementRateSum: 0.05,
          },
        ]),
      },
    });

    const answer = await run(h);

    expect(answer.channels.map((row) => row.accountHandle)).toEqual([
      "@fb",
      "@ig",
    ]);
    const ig = answer.channels.find((row) => row.connectedAccountId === IG);
    expect(ig?.reach).toEqual({
      current: 100,
      previous: 50,
      change: { direction: "up", value: 100, unit: "percent" },
    });
    const fb = answer.channels.find((row) => row.connectedAccountId === FB);
    // No previous data on this channel: no badge.
    expect(fb?.reach.change).toBeNull();
  });

  it("limits the answer to the selected channels and drops one the workspace does not own", async () => {
    const h = createHarness({
      counts: (_range, channelIds) =>
        channelIds.map((id) => ({ connectedAccountId: id, count: 1 })),
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
    });

    const answer = await run(h, {
      "channels[]": [FB, "not-in-this-workspace", OLD],
    });

    expect(answer.selection.channelIds).toEqual([FB]);
    expect(answer.channels.map((row) => row.connectedAccountId)).toEqual([FB]);
    expect(h.asked.metricChannelIds[0]).toEqual([FB]);
    expect(answer.summary.posts.current).toBe(1);
    expect(answer.today).toBe("2026-12-02");
    // The filter lists every active channel, whatever is selected.
    expect(answer.channelOptions.map((o) => o.connectedAccountId)).toEqual([
      IG,
      FB,
    ]);
  });

  it("falls back to 30 days for a bad range instead of failing", async () => {
    const h = createHarness({
      counts: () => [],
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
    });

    const answer = await run(h, {
      dateRange: "custom",
      start: "2026-12-10",
      end: "2026-12-01",
    });

    expect(answer.selection.preset).toBe("30d");
    expect(answer.selection.current.endDate).toBe("2026-12-02");
  });

  it("a workspace with no active channel answers with empty rows and no query for counts", async () => {
    const h = createHarness({
      counts: () => {
        throw new Error("must not count without channels");
      },
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
      accounts: [ACCOUNTS[2]],
    });

    const answer = await run(h);

    expect(answer.summary.accounts).toBe(0);
    expect(answer.summary.posts).toEqual({
      current: 0,
      previous: 0,
      change: null,
    });
    expect(answer.channels).toEqual([]);
    expect(answer.posts).toEqual([]);
  });

  it("returns per-post rows of the current range with the channel handle", async () => {
    const publishedAt = new Date("2026-12-01T05:00:00Z");
    const h = createHarness({
      counts: () => [],
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
      postRows: [
        {
          postId: asPostId("p1"),
          connectedAccountId: IG,
          platform: SocialPlatform.Instagram,
          contentFormat: "reel",
          caption: "hello",
          publishedAt,
          reach: 10,
          impressions: 20,
          likes: 3,
          comments: 1,
          engagementRate: 0.04,
        },
        {
          postId: asPostId("p2"),
          connectedAccountId: FB,
          platform: SocialPlatform.Facebook,
          contentFormat: "story",
          caption: "not ingested",
          publishedAt,
          reach: null,
          impressions: null,
          likes: null,
          comments: null,
          engagementRate: null,
        },
      ],
    });

    const { posts } = await run(h);

    expect(posts[0]).toEqual({
      postId: "p1",
      connectedAccountId: IG,
      platform: SocialPlatform.Instagram,
      accountHandle: "@ig",
      postType: "Reel",
      caption: "hello",
      publishedAt,
      reach: 10,
      impressions: 20,
      reactions: 3,
      comments: 1,
      engagementRate: 0.04,
    });
    expect(posts[1]).toMatchObject({
      accountHandle: "@fb",
      postType: "Story",
      reach: null,
      reactions: null,
    });
  });

  // T-366: the stored column cannot hold "not reported", so it is 0.
  it("has no views, never 0, on an Instagram post row without a reported number", async () => {
    const row = {
      contentFormat: "post",
      caption: "hello",
      publishedAt: new Date("2026-12-01T05:00:00Z"),
      reach: 10,
      impressions: 0,
      likes: 3,
      comments: 1,
      engagementRate: 0.04,
    };
    const h = createHarness({
      counts: () => [],
      metrics: {
        current: buildRangeMetricsResult([]),
        previous: buildRangeMetricsResult([]),
      },
      postRows: [
        {
          ...row,
          postId: asPostId("p1"),
          connectedAccountId: IG,
          platform: SocialPlatform.Instagram,
        },
        {
          ...row,
          postId: asPostId("p2"),
          connectedAccountId: FB,
          platform: SocialPlatform.Facebook,
        },
      ],
    });

    const { posts } = await run(h);

    expect(posts.map((post) => post.impressions)).toEqual([null, 0]);
  });

  it("passes on whether the post rows were capped, and says so when they were", async () => {
    const metrics = {
      current: buildRangeMetricsResult([]),
      previous: buildRangeMetricsResult([]),
    };
    const capped = await run(
      createHarness({ counts: () => [], metrics, postRowsTruncated: true }),
    );
    const whole = await run(createHarness({ counts: () => [], metrics }));

    expect(capped.postsTruncated).toBe(true);
    expect(whole.postsTruncated).toBe(false);
  });

  it("names the row cap in the notice shown with the capped parts", () => {
    expect(ANALYZE_POSTS_TRUNCATED_NOTICE).toBe(
      `Showing the newest ${RANGE_POST_ROWS_LIMIT} posts only. Pick a shorter range or fewer channels for exact numbers.`,
    );
  });

  describe("followers (T-331)", () => {
    const empty = {
      current: buildRangeMetricsResult([]),
      previous: buildRangeMetricsResult([]),
    };

    it("asks for the day keys of both ranges and the Instagram channels as growth channels", async () => {
      const h = createHarness({ counts: () => [], metrics: empty });

      await run(h, { dateRange: "7d" });

      expect(h.asked.followerAsks).toHaveLength(1);
      expect(h.asked.followerAsks[0]).toEqual({
        current: { startDate: "2026-11-26", endDate: "2026-12-02" },
        previous: { startDate: "2026-11-19", endDate: "2026-11-25" },
        channelIds: [IG, FB],
        growthChannelIds: [IG],
        context: { timeZone: JAKARTA, now: NOW },
      });
    });

    it("skips the follower read for callers that never use followers", async () => {
      const h = createHarness({ counts: () => [], metrics: empty });

      const answer = await h.service.getAnalyzeRange(
        WORKSPACE,
        USER,
        { dateRange: "7d" },
        { now: NOW, timeZone: JAKARTA, withFollowers: false },
      );

      expect(h.asked.followerAsks).toEqual([]);
      expect(answer.summary.followers.current).toBeNull();
    });

    it("maps the Followers tile, table rows and Growth for an Instagram selection", async () => {
      const h = createHarness({
        counts: () => [],
        metrics: empty,
        followers: {
          channels: [
            { connectedAccountId: IG, days: 3, atStart: 3840, now: 3972 },
            { connectedAccountId: FB, days: 1, atStart: null, now: null },
          ],
          total: { now: 3972, previousNow: 3800, includedChannelIds: [IG] },
          series: [],
          growth: [{ day: "2026-12-01", net: 5 }],
          growthChannelIds: [IG],
        },
      });

      const answer = await run(h);

      expect(answer.summary.followers).toEqual({
        current: 3972,
        previous: 3800,
        change: { direction: "up", value: 5, unit: "percent" },
      });
      expect(answer.followers.channels[0]).toMatchObject({
        accountHandle: "@ig",
        atStart: 3840,
        now: 3972,
        change: 132,
        changePercent: 3.4,
      });
      // A channel without two days of data stays in the table as No data yet, last.
      expect(answer.followers.channels[1]).toMatchObject({
        accountHandle: "@fb",
        now: null,
        change: null,
        changePercent: null,
      });
      expect(answer.followers.growth).toEqual({
        days: [{ day: "2026-12-01", net: 5 }],
        otherChannelsSelected: true,
      });
    });

    it("has no Growth without Instagram, and says No data yet, never 0, without followers", async () => {
      const h = createHarness({ counts: () => [], metrics: empty });

      const answer = await run(h, { channels: [FB] });

      expect(answer.followers.growth).toBeNull();
      expect(answer.summary.followers).toEqual({
        current: null,
        previous: null,
        change: null,
      });
    });

    it("keeps a real change of 0 as 0 and shows no percent when the start is 0", async () => {
      const h = createHarness({
        counts: () => [],
        metrics: empty,
        followers: {
          channels: [
            { connectedAccountId: IG, days: 2, atStart: 0, now: 4 },
            { connectedAccountId: FB, days: 2, atStart: 10, now: 10 },
          ],
          total: { now: 14, previousNow: null, includedChannelIds: [IG, FB] },
          series: [],
          growth: [],
          growthChannelIds: [IG],
        },
      });

      const answer = await run(h);
      const byHandle = Object.fromEntries(
        answer.followers.channels.map((row) => [row.accountHandle, row]),
      );

      expect(byHandle["@ig"].changePercent).toBeNull();
      expect(byHandle["@fb"].change).toBe(0);
      expect(byHandle["@fb"].changePercent).toBe(0);
      expect(answer.summary.followers.change).toBeNull();
    });
  });

  describe("Instagram extras (T-332)", () => {
    const empty = {
      current: buildRangeMetricsResult([]),
      previous: buildRangeMetricsResult([]),
    };
    const extras: InstagramRangeExtras = {
      status: "ok",
      current: { shares: 64, saves: 118, storyViews: 3240 },
      previous: { shares: 51, saves: 131, storyViews: null },
    };

    it("reads shares, saves and story views live for exactly one selected Instagram channel, and calls the tile Views", async () => {
      const h = createHarness({ counts: () => [], metrics: empty, extras });

      const { summary } = await run(h, { channels: [IG] });

      expect(h.asked.extrasAsks).toEqual([
        { outstandAccountIds: ["out-ig"], now: NOW },
      ]);
      expect(summary.impressionsLabel).toBe("Views");
      expect(summary.instagram).toEqual({
        status: "ok",
        shares: {
          current: 64,
          previous: 51,
          change: { direction: "up", value: 25, unit: "percent" },
        },
        saves: {
          current: 118,
          previous: 131,
          change: { direction: "down", value: -10, unit: "percent" },
        },
        // No story views in the previous range: no badge, not a guess.
        stories: { current: 3240, previous: null, change: null },
      });
    });

    it("makes no live call and keeps Impressions for several channels, or for a single Facebook channel", async () => {
      const both = createHarness({ counts: () => [], metrics: empty, extras });
      const onlyFb = createHarness({
        counts: () => [],
        metrics: empty,
        extras,
      });

      const all = await run(both);
      const fb = await run(onlyFb, { channels: [FB] });

      expect(both.asked.extrasAsks).toEqual([]);
      expect(onlyFb.asked.extrasAsks).toEqual([]);
      expect(all.summary.instagram).toBeNull();
      expect(all.summary.impressionsLabel).toBe("Impressions");
      expect(fb.summary.instagram).toBeNull();
      expect(fb.summary.impressionsLabel).toBe("Impressions");
    });

    const row = (
      connectedAccountId: ConnectedAccountId,
      impressions: number | null,
    ) => ({
      connectedAccountId,
      metricRows: 1,
      reach: 10,
      impressions,
      likes: 0,
      comments: 0,
      engagementRateSum: 0,
    });

    // T-366: Instagram's stored number is views (ADR-169 addendum, point 5).
    it("never adds Instagram views into the Impressions of a mixed selection", async () => {
      const h = createHarness({
        counts: () => [],
        metrics: {
          current: buildRangeMetricsResult([row(IG, 7000), row(FB, 500)]),
          previous: buildRangeMetricsResult([row(IG, 100), row(FB, 400)]),
        },
      });

      const { summary } = await run(h);

      expect(summary.impressionsLabel).toBe("Impressions");
      expect(summary.impressions).toEqual({
        current: 500,
        previous: 400,
        change: { direction: "up", value: 25, unit: "percent" },
      });
    });

    it("says No data yet for a mixed selection where only Instagram reports a number", async () => {
      const h = createHarness({
        counts: () => [],
        metrics: {
          current: buildRangeMetricsResult([row(IG, 7000), row(FB, null)]),
          previous: buildRangeMetricsResult([]),
        },
      });

      const { summary } = await run(h);

      expect(summary.impressions.current).toBeNull();
    });

    it("shows Views when every selected channel is Instagram", async () => {
      const IG2 = asConnectedAccountId("ig2");
      const h = createHarness({
        counts: () => [],
        metrics: {
          current: buildRangeMetricsResult([row(IG, 70), row(IG2, 5)]),
          previous: buildRangeMetricsResult([row(IG, 50)]),
        },
        accounts: [
          ...ACCOUNTS,
          { ...ACCOUNTS[0], id: IG2, outstandAccountId: "out-ig2" },
        ],
      });

      const { summary } = await run(h, { channels: [IG, IG2] });

      expect(summary.impressionsLabel).toBe("Views");
      expect(summary.impressions).toMatchObject({ current: 75, previous: 50 });
    });

    it("skips the live read for callers that do not show the tiles", async () => {
      const h = createHarness({ counts: () => [], metrics: empty, extras });

      const answer = await h.service.getAnalyzeRange(
        WORKSPACE,
        USER,
        { channels: [IG] },
        { now: NOW, timeZone: JAKARTA, withInstagramExtras: false },
      );

      expect(h.asked.extrasAsks).toEqual([]);
      expect(answer.summary.instagram).toBeNull();
    });

    it("passes a failed live read on as unavailable, with no numbers", async () => {
      const h = createHarness({
        counts: () => [],
        metrics: empty,
        extras: {
          status: "unavailable",
          current: { shares: null, saves: null, storyViews: null },
          previous: { shares: null, saves: null, storyViews: null },
        },
      });

      const { summary } = await run(h, { channels: [IG] });

      expect(summary.instagram?.status).toBe("unavailable");
      expect(summary.instagram?.shares.current).toBeNull();
    });

    it("labels the post type only for Instagram and Facebook", () => {
      expect(postTypeOf(SocialPlatform.Instagram, "reel")).toBe("Reel");
      expect(postTypeOf(SocialPlatform.Facebook, "story")).toBe("Story");
      expect(postTypeOf(SocialPlatform.Instagram, "post")).toBe("Post");
      expect(postTypeOf(SocialPlatform.Instagram, null)).toBeNull();
      // Other platforms store the default "post": that is not a real answer.
      expect(postTypeOf(SocialPlatform.TikTok, "post")).toBeNull();
      expect(postTypeOf(SocialPlatform.Pinterest, "pin")).toBeNull();
    });
  });
});
