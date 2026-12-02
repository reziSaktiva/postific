import {
  asConnectedAccountId,
  asPostId,
  asPostMetricsId,
  asUserId,
  asWorkspaceId,
  asWorkspaceSnapshotId,
  type PostId,
  SocialPlatform,
} from "@postific/shared";
import { describe, expect, it } from "vitest";
import type {
  IAnalyticsRepository,
  PostMetricsRecord,
  WorkspaceSnapshotRecord,
} from "../repositories/analytics.repository";
import { AnalyticsService } from "./analytics.service";

const WORKSPACE_ID = asWorkspaceId("workspace-1");
const POST_ID = asPostId("post-1");
const USER_ID = asUserId("user-1");

function createFakeRepository(
  overrides: Partial<IAnalyticsRepository> = {},
): IAnalyticsRepository {
  return {
    findMetricsByPosts: async () => [],
    findBestTimeSamples: async () => [],
    findRangeChannelAggregates: async () => [],
    findRangePostRows: async () => ({ rows: [], truncated: false }),
    findLatestWorkspaceSnapshot: async () => null,
    upsertDailyFollowerCount: async (input) => input,
    findDailyFollowerCounts: async () => [],
    upsertPostMetrics: async (input) => ({
      id: asPostMetricsId("metric-stub"),
      ...input,
    }),
    upsertWorkspaceSnapshot: async (input) => ({
      id: asWorkspaceSnapshotId("snapshot-stub"),
      createdAt: new Date(0),
      ...input,
    }),
    ...overrides,
  };
}

describe("AnalyticsService.getPostMetricsByPosts", () => {
  it("returns an empty Map without calling the repository when input is empty", async () => {
    let calls = 0;
    const service = new AnalyticsService(
      createFakeRepository({
        findMetricsByPosts: async () => {
          calls += 1;
          return [];
        },
      }),
    );

    const result = await service.getPostMetricsByPosts([]);

    expect(result).toEqual(new Map());
    expect(calls).toBe(0);
  });

  it("groups metrics rows by postId", async () => {
    const postA = asPostId("post-a");
    const postB = asPostId("post-b");
    const metricA1: PostMetricsRecord = {
      id: asPostMetricsId("metric-a1"),
      postId: postA,
      connectedAccountId: asConnectedAccountId("conn-1"),
      platform: SocialPlatform.Instagram,
      impressions: 100,
      reach: 80,
      likes: 10,
      comments: 2,
      shares: 1,
      clicks: null,
      engagementRate: 0.1625,
      fetchedAt: new Date(0),
    };
    const metricA2: PostMetricsRecord = {
      ...metricA1,
      id: asPostMetricsId("metric-a2"),
      connectedAccountId: asConnectedAccountId("conn-2"),
    };
    const metricB1: PostMetricsRecord = {
      ...metricA1,
      id: asPostMetricsId("metric-b1"),
      postId: postB,
    };
    let received: PostId[] | null = null;
    const service = new AnalyticsService(
      createFakeRepository({
        findMetricsByPosts: async (postIds) => {
          received = postIds;
          return [metricA1, metricA2, metricB1];
        },
      }),
    );

    const result = await service.getPostMetricsByPosts([postA, postB]);

    expect(result).toEqual(
      new Map([
        [postA, [metricA1, metricA2]],
        [postB, [metricB1]],
      ]),
    );
    expect(received).toEqual([postA, postB]);
  });
});

describe("AnalyticsService.getWorkspaceSnapshot", () => {
  it("returns null when no snapshot exists yet (empty state, T-042.4)", async () => {
    const service = new AnalyticsService(createFakeRepository());

    await expect(
      service.getWorkspaceSnapshot(WORKSPACE_ID, "weekly"),
    ).resolves.toBeNull();
  });

  it("delegates workspaceId and period to the repository", async () => {
    const snapshot: WorkspaceSnapshotRecord = {
      id: asWorkspaceSnapshotId("snapshot-1"),
      workspaceId: WORKSPACE_ID,
      period: "monthly",
      periodStart: new Date(0),
      periodEnd: new Date(1),
      totalPosts: 5,
      totalReach: 1000,
      totalEngagements: 120,
      avgEngagementRate: 0.12,
      topPostId: POST_ID,
      createdAt: new Date(0),
    };
    let received: { workspaceId: typeof WORKSPACE_ID; period: string } | null =
      null;
    const service = new AnalyticsService(
      createFakeRepository({
        findLatestWorkspaceSnapshot: async (workspaceId, period) => {
          received = { workspaceId, period };
          return snapshot;
        },
      }),
    );

    await expect(
      service.getWorkspaceSnapshot(WORKSPACE_ID, "monthly"),
    ).resolves.toBe(snapshot);
    expect(received).toEqual({ workspaceId: WORKSPACE_ID, period: "monthly" });
  });
});

describe("AnalyticsService.getDashboardSummary", () => {
  const snapshot: WorkspaceSnapshotRecord = {
    id: asWorkspaceSnapshotId("snapshot-1"),
    workspaceId: WORKSPACE_ID,
    period: "weekly",
    periodStart: new Date(0),
    periodEnd: new Date(1),
    totalPosts: 5,
    totalReach: 1000,
    totalEngagements: 120,
    avgEngagementRate: 0.12,
    topPostId: POST_ID,
    createdAt: new Date(0),
  };

  it("returns null when no snapshot exists yet (empty state, T-042.4) without calling the active accounts port", async () => {
    let called = false;
    const service = new AnalyticsService(createFakeRepository(), {
      countActiveConnectedAccounts: async () => {
        called = true;
        return 3;
      },
    });

    await expect(
      service.getDashboardSummary(WORKSPACE_ID, "weekly", USER_ID),
    ).resolves.toBeNull();
    expect(called).toBe(false);
  });

  it("combines snapshot totals with activeAccounts from the port", async () => {
    const service = new AnalyticsService(
      createFakeRepository({
        findLatestWorkspaceSnapshot: async () => snapshot,
      }),
      { countActiveConnectedAccounts: async () => 4 },
    );

    await expect(
      service.getDashboardSummary(WORKSPACE_ID, "weekly", USER_ID),
    ).resolves.toEqual({
      totalPosts: 5,
      totalEngagements: 120,
      avgEngagementRate: 0.12,
      activeAccounts: 4,
    });
  });

  it("throws when no ActiveAccountsPort is supplied, instead of silently reporting 0", async () => {
    const service = new AnalyticsService(
      createFakeRepository({
        findLatestWorkspaceSnapshot: async () => snapshot,
      }),
    );

    await expect(
      service.getDashboardSummary(WORKSPACE_ID, "weekly", USER_ID),
    ).rejects.toThrow(/ActiveAccountsPort/);
  });
});

describe("AnalyticsService.getRangeMetrics", () => {
  const range = (day: number) => ({
    start: new Date(Date.UTC(2026, 10, day)),
    end: new Date(Date.UTC(2026, 10, day + 1)),
  });
  const IG = asConnectedAccountId("ig");

  it("answers the current and the previous range together, each totalled from its own channel rows", async () => {
    const service = new AnalyticsService(
      createFakeRepository({
        findRangeChannelAggregates: async (_ws, r) =>
          r.start.getTime() === range(2).start.getTime()
            ? [
                {
                  connectedAccountId: IG,
                  metricRows: 2,
                  reach: 200,
                  impressions: 300,
                  likes: 20,
                  comments: 4,
                  engagementRateSum: 0.1,
                },
              ]
            : [],
      }),
    );

    const answer = await service.getRangeMetrics(
      asWorkspaceId("ws-1"),
      { current: range(2), previous: range(1), channelIds: [IG] },
      USER_ID,
    );

    expect(answer.current.totals).toMatchObject({
      reach: 200,
      likes: 20,
      engagementRate: 0.05,
    });
    expect(answer.current.channels.map((c) => c.connectedAccountId)).toEqual([
      IG,
    ]);
    // Nothing in the previous range: no data, not zero.
    expect(answer.previous.totals.reach).toBeNull();
  });

  it("reads nothing when no channel is selected", async () => {
    let calls = 0;
    const service = new AnalyticsService(
      createFakeRepository({
        findRangeChannelAggregates: async () => {
          calls += 1;
          return [];
        },
      }),
    );

    const answer = await service.getRangeMetrics(
      asWorkspaceId("ws-1"),
      { current: range(2), previous: range(1), channelIds: [] },
      USER_ID,
    );

    expect(calls).toBe(0);
    expect(answer.current.totals.reach).toBeNull();
  });

  describe("getInstagramRangeExtras (T-332)", () => {
    const current = {
      start: new Date("2026-11-02T00:00:00Z"),
      end: new Date("2026-12-02T00:00:00Z"),
    };
    const previous = {
      start: new Date("2026-10-02T00:00:00Z"),
      end: new Date("2026-11-02T00:00:00Z"),
    };
    const now = new Date("2026-12-01T12:00:00Z");

    it("reads both ranges live with Unix seconds, cutting an end in the future at now", async () => {
      const asked: { id: string; since: number; until: number }[] = [];
      const service = new AnalyticsService(createFakeRepository(), undefined, {
        fetchInstagramRangeMetrics: async (id, range) => {
          asked.push({ id, ...range });
          return range.since === 1793577600
            ? { shares: 64, saves: 118, storyViews: 3240 }
            : { shares: 51, saves: null, storyViews: null };
        },
      });

      const result = await service.getInstagramRangeExtras({
        outstandAccountIds: ["out-ig"],
        current,
        previous,
        now,
      });

      expect(asked).toContainEqual({
        id: "out-ig",
        since: 1793577600,
        until: 1796126400,
      });
      expect(asked).toContainEqual({
        id: "out-ig",
        since: 1790899200,
        until: 1793577600,
      });
      expect(result).toEqual({
        status: "ok",
        current: { shares: 64, saves: 118, storyViews: 3240 },
        // Not reported stays null: never 0.
        previous: { shares: 51, saves: null, storyViews: null },
      });
    });

    it("sums what several accounts report and keeps a real 0", async () => {
      const service = new AnalyticsService(createFakeRepository(), undefined, {
        fetchInstagramRangeMetrics: async (id) =>
          id === "a"
            ? { shares: 0, saves: 5, storyViews: null }
            : { shares: 0, saves: null, storyViews: null },
      });

      const result = await service.getInstagramRangeExtras({
        outstandAccountIds: ["a", "b"],
        current,
        previous,
        now,
      });

      expect(result.current).toEqual({
        shares: 0,
        saves: 5,
        storyViews: null,
      });
    });

    it("returns No data yet, not unavailable, and reads only the past range when the current one starts after now", async () => {
      let calls = 0;
      const service = new AnalyticsService(createFakeRepository(), undefined, {
        fetchInstagramRangeMetrics: async () => {
          calls += 1;
          return { shares: 1, saves: 1, storyViews: 1 };
        },
      });

      const result = await service.getInstagramRangeExtras({
        outstandAccountIds: ["a"],
        current: {
          start: new Date("2026-12-10T00:00:00Z"),
          end: new Date("2026-12-17T00:00:00Z"),
        },
        previous,
        now,
      });

      expect(result.status).toBe("ok");
      expect(result.current).toEqual({
        shares: null,
        saves: null,
        storyViews: null,
      });
      // Only the previous range holds a past day.
      expect(calls).toBe(1);
    });

    it("gives unavailable with no numbers when one read fails, not a partial sum", async () => {
      const service = new AnalyticsService(createFakeRepository(), undefined, {
        fetchInstagramRangeMetrics: async (id) => {
          if (id === "b") throw new Error("outstand down");
          return { shares: 5, saves: 5, storyViews: 5 };
        },
      });

      const result = await service.getInstagramRangeExtras({
        outstandAccountIds: ["a", "b"],
        current,
        previous,
        now,
      });

      expect(result).toEqual({
        status: "unavailable",
        current: { shares: null, saves: null, storyViews: null },
        previous: { shares: null, saves: null, storyViews: null },
      });
    });
  });

  describe("getRangeFollowers (T-331)", () => {
    const ws = asWorkspaceId("ws-1");
    const user = asUserId("user-1");
    const ig = asConnectedAccountId("ig");

    it("reads one window covering the previous range and the day before the current one", async () => {
      const asked: { sinceDay: Date; untilDay: Date }[] = [];
      const service = new AnalyticsService(
        createFakeRepository({
          findDailyFollowerCounts: async (_ws, _ids, range) => {
            asked.push(range);
            return [
              {
                workspaceId: ws,
                connectedAccountId: ig,
                day: new Date("2026-12-01T00:00:00.000Z"),
                followersCount: 10,
                capturedAt: new Date("2026-12-01T05:00:00.000Z"),
              },
              {
                workspaceId: ws,
                connectedAccountId: ig,
                day: new Date("2026-12-02T00:00:00.000Z"),
                followersCount: 12,
                capturedAt: new Date("2026-12-02T05:00:00.000Z"),
              },
            ];
          },
        }),
      );

      const result = await service.getRangeFollowers(
        ws,
        {
          current: { startDate: "2026-12-01", endDate: "2026-12-07" },
          previous: { startDate: "2026-11-24", endDate: "2026-11-30" },
          channelIds: [ig],
          growthChannelIds: [ig],
        },
        user,
      );

      expect(asked[0].sinceDay.toISOString()).toBe("2026-11-24T00:00:00.000Z");
      expect(asked[0].untilDay.toISOString()).toBe("2026-12-07T00:00:00.000Z");
      expect(result.total?.now).toBe(12);
      expect(result.growth).toEqual([{ day: "2026-12-02", net: 2 }]);
    });

    it("with the user's time zone, widens the window by one UTC day and puts a New York evening row on the user's last day", async () => {
      const asked: { sinceDay: Date; untilDay: Date }[] = [];
      const row = (iso: string, followersCount: number) => ({
        workspaceId: ws,
        connectedAccountId: ig,
        day: new Date(`${iso.slice(0, 10)}T00:00:00.000Z`),
        followersCount,
        capturedAt: new Date(iso),
      });
      const service = new AnalyticsService(
        createFakeRepository({
          findDailyFollowerCounts: async (_ws, _ids, range) => {
            asked.push(range);
            return [
              row("2026-12-06T15:00:00.000Z", 100),
              row("2026-12-08T02:00:00.000Z", 110),
            ];
          },
        }),
      );

      const result = await service.getRangeFollowers(
        ws,
        {
          current: { startDate: "2026-12-01", endDate: "2026-12-07" },
          previous: { startDate: "2026-11-24", endDate: "2026-11-30" },
          channelIds: [ig],
          growthChannelIds: [],
          context: {
            timeZone: "America/New_York",
            now: new Date("2026-12-08T02:30:00.000Z"),
          },
        },
        user,
      );

      expect(asked[0].sinceDay.toISOString()).toBe("2026-11-23T00:00:00.000Z");
      expect(asked[0].untilDay.toISOString()).toBe("2026-12-08T00:00:00.000Z");
      expect(result.total?.now).toBe(110);
    });

    it("runs no query when no channel is selected", async () => {
      let called = false;
      const service = new AnalyticsService(
        createFakeRepository({
          findDailyFollowerCounts: async () => {
            called = true;
            return [];
          },
        }),
      );

      const result = await service.getRangeFollowers(
        ws,
        {
          current: { startDate: "2026-12-01", endDate: "2026-12-07" },
          previous: { startDate: "2026-11-24", endDate: "2026-11-30" },
          channelIds: [],
          growthChannelIds: [],
        },
        user,
      );

      expect(called).toBe(false);
      expect(result.total).toBeNull();
    });
  });
});
