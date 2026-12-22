import {
  MemberRole,
  SocialPlatform,
  asConnectedAccountId,
  asPostId,
  asUserId,
  asWorkspaceId,
  type ConnectedAccountId,
} from "@postific/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildRangeMetricsResult,
  type InstagramRangeExtras,
  type RangeFollowersResult,
  type RangePostMetricRow,
} from "@/domains/analytics";
import {
  AnalyzeRangeService,
  rankTopPosts,
  resolvePresetRange,
  type AnalyzePreset,
} from "@/domains/publishing";

import { McpToolInputError } from "../tool-input";
import type { McpToolContext, McpToolServices } from "../tool-types";
import { MCP_READ_TOOLS } from "./read-tools";

/**
 * `get_analytics` over a range (T-337, S-011). The tool is run against the
 * REAL `AnalyzeRangeService` (the one the Analyze page calls) fed by local
 * fakes of its three ports, so the parity test compares the tool with what
 * `/analyze` would answer for the same URL state (AGENTS.md rule 11: the
 * doubles live here, not in production code).
 */

const WORKSPACE = asWorkspaceId("ws-1");
const USER = asUserId("user-1");
const IG = asConnectedAccountId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
const FB = asConnectedAccountId("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
const OLD = asConnectedAccountId("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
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

function row(
  n: number,
  overrides: Partial<RangePostMetricRow> = {},
): RangePostMetricRow {
  return {
    postId: asPostId(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`),
    connectedAccountId: IG,
    platform: SocialPlatform.Instagram,
    caption: `caption ${n}`,
    publishedAt: new Date(Date.UTC(2026, 10, 20, 3, n)),
    reach: 100 * n,
    impressions: 150 * n,
    likes: n,
    comments: 10 - n,
    engagementRate: 0.05,
    contentFormat: "post",
    ...overrides,
  };
}

interface Setup {
  postRows?: RangePostMetricRow[];
  truncated?: boolean;
  current?: Parameters<typeof buildRangeMetricsResult>[0];
  previous?: Parameters<typeof buildRangeMetricsResult>[0];
  counts?: { current: Map<string, number>; previous: Map<string, number> };
  followers?: RangeFollowersResult;
  extras?: InstagramRangeExtras | null;
}

function aggregate(
  id: ConnectedAccountId,
  likes: number,
  comments: number,
  reach = 1000,
) {
  return {
    connectedAccountId: id,
    metricRows: 2,
    reach,
    impressions: reach * 2,
    likes,
    comments,
    engagementRateSum: 0.1,
  };
}

const NO_FOLLOWERS: RangeFollowersResult = {
  channels: [],
  total: null,
  series: [],
  growth: [],
  growthChannelIds: [],
};

function harness(setup: Setup = {}) {
  const asked = {
    metricChannelIds: [] as ConnectedAccountId[][],
    searchParams: [] as unknown[],
  };
  const service = new AnalyzeRangeService(
    {
      countPublishedTargetsByAccount: async (input) => {
        const bag =
          input.since.getTime() >= Date.parse("2026-11-01T00:00:00Z")
            ? setup.counts?.current
            : setup.counts?.previous;
        return input.channelIds.flatMap((id) => {
          const count = bag?.get(id);
          return count === undefined ? [] : [{ connectedAccountId: id, count }];
        });
      },
    },
    {
      getRangeMetrics: async (_ws, input) => {
        asked.metricChannelIds.push(input.channelIds);
        return {
          current: buildRangeMetricsResult(setup.current ?? []),
          previous: buildRangeMetricsResult(setup.previous ?? []),
        };
      },
      getRangePostRows: async () => ({
        rows: setup.postRows ?? [],
        truncated: setup.truncated ?? false,
      }),
      getRangeFollowers: async () => setup.followers ?? NO_FOLLOWERS,
      getInstagramRangeExtras: async () =>
        setup.extras ?? {
          status: "ok",
          current: { shares: null, saves: null, storyViews: null },
          previous: { shares: null, saves: null, storyViews: null },
        },
    },
    { listConnectedAccounts: async () => ACCOUNTS },
  );
  const services = { analyzeRange: service } as unknown as McpToolServices;
  const context: McpToolContext = {
    workspaceId: WORKSPACE,
    userId: USER,
    actorRole: MemberRole.Creator,
    clientId: "client-1",
    clientName: "Claude",
    grantScopes: ["read"],
    timeZone: JAKARTA,
    consumeQuota: async () => undefined,
    services,
  };
  return { service, context, asked };
}

const tool = MCP_READ_TOOLS.find((t) => t.name === "get_analytics")!;

async function call(setup: Setup, args: Record<string, unknown> = {}) {
  const h = harness(setup);
  const output = await tool.handler(h.context, args);
  // Round-trip JSON: the shape a client receives.
  return {
    ...h,
    data: JSON.parse(JSON.stringify(output.data)),
  };
}

beforeEach(() => {
  // The handler reads the clock itself; pin Date only.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("get_analytics ranges", () => {
  it("defaults to the last 30 days with both ranges as dates in the user's time zone", async () => {
    const { data } = await call({});
    expect(data.scope).toBe("workspace");
    expect(data.range).toEqual({
      preset: "30d",
      timeZone: JAKARTA,
      // Jakarta is already Dec 2.
      current: { from: "2026-11-03", to: "2026-12-02" },
      previous: { from: "2026-10-04", to: "2026-11-02" },
    });
    expect(data).not.toHaveProperty("period");
  });

  it.each([
    ["7d", "7d"],
    ["30d", "30d"],
    ["mtd", "mtd"],
    ["last_month", "last-month"],
  ] as const)(
    "range %s resolves to the same days as the Analyze preset %s",
    async (range, preset) => {
      const { data } = await call({}, { range });
      const expected = resolvePresetRange({
        preset: preset as AnalyzePreset,
        now: NOW,
        timeZone: JAKARTA,
      });
      expect(data.range.preset).toBe(range);
      expect(data.range.current).toEqual({
        from: expected.startDate,
        to: expected.endDate,
      });
    },
  );

  it("takes a custom range with from and to", async () => {
    const { data } = await call(
      {},
      { range: "custom", from: "2026-11-01", to: "2026-11-10" },
    );
    expect(data.range).toMatchObject({
      preset: "custom",
      current: { from: "2026-11-01", to: "2026-11-10" },
      previous: { from: "2026-10-22", to: "2026-10-31" },
    });
  });

  it.each([
    [{ range: "custom" }, /missing/],
    [
      { range: "custom", from: "2026-11-10", to: "2026-11-01" },
      /must not be after/,
    ],
    [{ range: "custom", from: "2026-02-30", to: "2026-03-01" }, /YYYY-MM-DD/],
    [{ range: "custom", from: "1999-01-01", to: "1999-01-05" }, /2000-01-01/],
    [{ range: "custom", from: "2025-01-01", to: "2026-06-01" }, /366 days/],
  ])(
    "explains an unusable custom range %j and runs nothing",
    async (args, message) => {
      const h = harness();
      await expect(tool.handler(h.context, args)).rejects.toThrow(message);
      expect(h.asked.metricChannelIds).toEqual([]);
    },
  );

  it("rejects from or to without range custom, and range together with period", async () => {
    const h = harness();
    await expect(
      tool.handler(h.context, { range: "7d", from: "2026-11-01" }),
    ).rejects.toThrow(/only used with range "custom"/);
    await expect(
      tool.handler(h.context, { range: "7d", period: "weekly" }),
    ).rejects.toThrow(/not both/);
    await expect(tool.handler(h.context, { range: "yearly" })).rejects.toThrow(
      McpToolInputError,
    );
  });

  it("keeps period as an alias: weekly = 7d, monthly = 30d, and echoes it", async () => {
    const weekly = await call({}, { period: "weekly" });
    expect(weekly.data.range.preset).toBe("7d");
    expect(weekly.data.period).toBe("weekly");
    const monthly = await call({}, { period: "monthly" });
    expect(monthly.data.range.preset).toBe("30d");
    await expect(
      tool.handler(harness().context, { period: "daily" }),
    ).rejects.toThrow(McpToolInputError);
  });
});

describe("get_analytics channels filter", () => {
  it("passes accountIds to the range read model and reports the selection", async () => {
    const { data, asked } = await call({}, { accountIds: [FB] });
    expect(asked.metricChannelIds).toEqual([[FB]]);
    expect(data.accountIds).toEqual([FB]);
  });

  it("covers every active channel for no filter or []", async () => {
    for (const args of [{}, { accountIds: [] }]) {
      const { data } = await call({}, args);
      expect(data.accountIds).toEqual([IG, FB]);
    }
  });

  it("rejects an id that is not an active account of the workspace, instead of silently showing every channel", async () => {
    const unknown = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    await expect(
      tool.handler(harness().context, { accountIds: [FB, unknown] }),
    ).rejects.toThrow(
      new RegExp(`not an active connected account.*${unknown}`),
    );
    // A disconnected account is not offered by Analyze either.
    await expect(
      tool.handler(harness().context, { accountIds: [OLD] }),
    ).rejects.toThrow(/list_accounts/);
    await expect(
      tool.handler(harness().context, { accountIds: ["nope"] }),
    ).rejects.toThrow(/UUID/);
  });
});

describe("get_analytics numbers", () => {
  const counts = {
    current: new Map<string, number>([
      [IG, 4],
      [FB, 2],
    ]),
    previous: new Map<string, number>([
      [IG, 2],
      [FB, 2],
    ]),
  };

  it("returns the summary with change against the previous range, and null when Analyze shows no badge", async () => {
    const { data } = await call({
      counts,
      current: [aggregate(IG, 30, 6, 2000), aggregate(FB, 10, 2, 1000)],
      previous: [aggregate(IG, 20, 6, 1500), aggregate(FB, 10, 2, 1500)],
    });
    expect(data.summary.posts).toEqual({
      current: 6,
      previous: 4,
      change: { direction: "up", value: 50, unit: "percent" },
    });
    expect(data.summary.reach).toEqual({
      current: 3000,
      previous: 3000,
      change: null, // rounds to 0
    });
    expect(data.summary.reactions.change).toEqual({
      direction: "up",
      value: 33,
      unit: "percent",
    });
    expect(data.summary.comments.change).toBeNull();
    expect(data.summary.accounts).toBe(2);
    expect(data.summary.impressionsLabel).toBe("Impressions");
  });

  it("keeps no data as null, never 0, and gives no change when a side has no data or the previous value is 0", async () => {
    const empty = await call({});
    expect(empty.data.summary.reach).toEqual({
      current: null,
      previous: null,
      change: null,
    });
    expect(empty.data.summary.engagementRate.current).toBeNull();
    expect(empty.data).not.toHaveProperty("followers");
    expect(empty.data).not.toHaveProperty("instagram");
    expect(empty.data.topPosts).toEqual({ byReactions: [], byComments: [] });

    const oneSided = await call({ current: [aggregate(IG, 5, 1)] });
    expect(oneSided.data.summary.reach.previous).toBeNull();
    expect(oneSided.data.summary.reach.change).toBeNull();

    const zeroPrevious = await call({
      current: [aggregate(IG, 5, 1)],
      previous: [aggregate(IG, 0, 0, 0)],
    });
    expect(zeroPrevious.data.summary.reactions.change).toBeNull();
  });

  it("returns one row per channel, highest reach first", async () => {
    const { data } = await call({
      counts,
      current: [aggregate(IG, 30, 6, 500), aggregate(FB, 10, 2, 2500)],
      previous: [aggregate(IG, 15, 3, 500)],
    });
    expect(
      data.channels.map((c: { accountId: string }) => c.accountId),
    ).toEqual([FB, IG]);
    expect(data.channels[1]).toMatchObject({
      accountId: IG,
      platform: "instagram",
      accountHandle: "@ig",
      posts: { current: 4, previous: 2 },
      reactions: {
        current: 30,
        previous: 15,
        change: { direction: "up", value: 100, unit: "percent" },
      },
    });
    // FB has no previous metrics: current stays, change is null.
    expect(data.channels[0].reach).toMatchObject({
      current: 2500,
      previous: null,
      change: null,
    });
  });

  it("ranks the top 5 posts by reactions and by comments, in the user's time zone", async () => {
    const rows = Array.from({ length: 7 }, (_, i) => row(i + 1));
    const { data } = await call({ postRows: rows });
    expect(data.topPosts.byReactions).toHaveLength(5);
    expect(
      data.topPosts.byReactions.map((p: { caption: string }) => p.caption),
    ).toEqual([
      "caption 7",
      "caption 6",
      "caption 5",
      "caption 4",
      "caption 3",
    ]);
    expect(
      data.topPosts.byComments.map((p: { caption: string }) => p.caption),
    ).toEqual([
      "caption 1",
      "caption 2",
      "caption 3",
      "caption 4",
      "caption 5",
    ]);
    expect(data.topPosts.byReactions[0]).toMatchObject({
      rank: 1,
      accountId: IG,
      platform: "instagram",
      accountHandle: "@ig",
      postType: "Post",
      reactions: 7,
      publishedAt: "2026-11-20T10:07:00+07:00",
    });
  });

  it("adds followers only when there is data, and Instagram extras only for one Instagram channel", async () => {
    const followers: RangeFollowersResult = {
      channels: [
        { connectedAccountId: IG, days: 5, atStart: 1000, now: 1100 },
        { connectedAccountId: FB, days: 1, atStart: null, now: null },
      ],
      total: { now: 1100, previousNow: 1000, includedChannelIds: [IG] },
      series: [],
      growth: [],
      growthChannelIds: [IG],
    };
    const extras: InstagramRangeExtras = {
      status: "ok",
      current: { shares: 12, saves: null, storyViews: 40 },
      previous: { shares: 10, saves: null, storyViews: 0 },
    };
    const { data } = await call({ followers, extras }, { accountIds: [IG] });
    expect(data.followers).toEqual({
      total: {
        current: 1100,
        previous: 1000,
        change: { direction: "up", value: 10, unit: "percent" },
      },
      // The channel without data is left out, not listed with 0.
      channels: [
        {
          accountId: IG,
          platform: "instagram",
          accountHandle: "@ig",
          atStart: 1000,
          now: 1100,
          change: 100,
          changePercent: 10,
        },
      ],
    });
    expect(data.instagram.status).toBe("ok");
    expect(data.instagram.shares).toMatchObject({ current: 12, previous: 10 });
    expect(data.instagram.storyViews.current).toBe(40);
    expect(data.instagram).not.toHaveProperty("saves");
    expect(data.summary.impressionsLabel).toBe("Views");

    const several = await call({ followers, extras });
    expect(several.data).not.toHaveProperty("instagram");
  });

  it("says when the Instagram read was unavailable, without numbers", async () => {
    const { data } = await call(
      {
        extras: {
          status: "unavailable",
          current: { shares: null, saves: null, storyViews: null },
          previous: { shares: null, saves: null, storyViews: null },
        },
      },
      { accountIds: [IG] },
    );
    expect(data.instagram).toEqual({ status: "unavailable" });
  });

  it("flags capped post rows", async () => {
    const { data } = await call({ truncated: true, postRows: [row(1)] });
    expect(data.postsTruncated).toBe(true);
    expect(data.notice).toMatch(/newest 500 posts/);
    const normal = await call({});
    expect(normal.data.postsTruncated).toBe(false);
    expect(normal.data).not.toHaveProperty("notice");
  });
});

describe("get_analytics parity with the Analyze page", () => {
  it("gives the same numbers as AnalyzeRangeService does for the page's URL state of the same range and channels", async () => {
    const setup: Setup = {
      counts: {
        current: new Map([
          [IG, 4],
          [FB, 3],
        ]),
        previous: new Map([
          [IG, 2],
          [FB, 5],
        ]),
      },
      current: [aggregate(IG, 30, 6, 2000), aggregate(FB, 10, 2, 1000)],
      previous: [aggregate(IG, 20, 7, 1500), aggregate(FB, 12, 2, 900)],
      postRows: [
        row(1),
        row(2, { connectedAccountId: FB, platform: SocialPlatform.Facebook }),
        row(3, { likes: null, comments: null }),
        row(4),
      ],
      followers: {
        channels: [
          { connectedAccountId: IG, days: 4, atStart: 900, now: 950 },
          { connectedAccountId: FB, days: 4, atStart: 400, now: 380 },
        ],
        total: { now: 1330, previousNow: 1300, includedChannelIds: [IG, FB] },
        series: [],
        growth: [],
        growthChannelIds: [IG],
      },
    };
    const h = harness(setup);

    // What `/analyze?dateRange=custom&start=..&end=..&channels[]=..` asks for.
    const page = await h.service.getAnalyzeRange(
      WORKSPACE,
      USER,
      {
        dateRange: "custom",
        start: "2026-11-03",
        end: "2026-12-02",
        "channels[]": [IG, FB],
      },
      { now: NOW, timeZone: JAKARTA },
    );
    const { data } = {
      data: JSON.parse(
        JSON.stringify(
          (
            await tool.handler(h.context, {
              range: "custom",
              from: "2026-11-03",
              to: "2026-12-02",
              accountIds: [IG, FB],
            })
          ).data,
        ),
      ),
    };

    const pick = (m: {
      current: unknown;
      previous: unknown;
      change: unknown;
    }) => ({
      current: m.current,
      previous: m.previous,
      change: m.change,
    });
    expect(data.summary.posts).toEqual(pick(page.summary.posts));
    expect(data.summary.reach).toEqual(pick(page.summary.reach));
    expect(data.summary.impressions).toEqual(pick(page.summary.impressions));
    expect(data.summary.reactions).toEqual(pick(page.summary.reactions));
    expect(data.summary.comments).toEqual(pick(page.summary.comments));
    expect(data.summary.engagementRate).toEqual(
      JSON.parse(JSON.stringify(pick(page.summary.engagementRate))),
    );
    expect(data.followers.total).toEqual(pick(page.summary.followers));
    expect(data.range.current).toEqual({
      from: page.selection.current.startDate,
      to: page.selection.current.endDate,
    });
    expect(data.range.previous).toEqual({
      from: page.selection.previous.startDate,
      to: page.selection.previous.endDate,
    });
    expect(
      data.channels.map((c: { accountId: string; reach: unknown }) => [
        c.accountId,
        pick(c.reach as never),
      ]),
    ).toEqual(page.channels.map((c) => [c.connectedAccountId, pick(c.reach)]));
    // Same ranking function and the same rows the page's Top 5 reads.
    expect(
      data.topPosts.byReactions.map((p: { postId: string }) => p.postId),
    ).toEqual(rankTopPosts(page.posts, "reactions").map((r) => r.row.postId));
    expect(
      data.topPosts.byComments.map((p: { postId: string }) => p.postId),
    ).toEqual(rankTopPosts(page.posts, "comments").map((r) => r.row.postId));
    // A post without ingested metrics is not ranked (and not listed as 0).
    expect(
      data.topPosts.byReactions.map((p: { caption: string }) => p.caption),
    ).not.toContain("caption 3");
  });
});
