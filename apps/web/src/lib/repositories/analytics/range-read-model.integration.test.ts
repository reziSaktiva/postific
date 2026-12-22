import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  asUserId,
  asWorkspaceId,
  ContentStatus,
  MemberRole,
  MemberStatus,
  SocialPlatform,
  type ConnectedAccountId,
  type UserId,
  type WorkspaceId,
} from "@postific/shared";

import type { prisma as prismaClient } from "@/lib/prisma/client";

/**
 * T-321 (S-010) on a real Postgres: the Analyze range read model. Per-channel
 * metric sums (`findRangeChannelAggregates`), per post and channel rows
 * (`findRangePostRows`) and the post count (`countPublishedTargetsByAccount`)
 * must agree on which posts a day range contains, with day boundaries in the
 * user's time zone (ADR-146): a range is half-open `[00:00 first day,
 * 00:00 day after the last)` in that zone, so the edges are tested in
 * Asia/Jakarta (UTC+7) and across a DST change in America/New_York.
 *
 * Also: soft-deleted posts, a failed target, another workspace, posts without
 * stored metrics (counted, no metric sums), the channel filter, and a
 * non-member (RLS through `withCurrentUser`).
 *
 * Opt-in like the other DB integration tests: needs a real `DATABASE_URL` AND
 * `ANALYTICS_DB_TEST=1`; otherwise the suite is skipped. Fixtures use a random
 * suffix, are removed in `afterAll` through the workspace cascade, and the
 * test FAILS when anything is left. No real workspace, no Outstand call.
 */
const enabled =
  Boolean(process.env.DATABASE_URL) &&
  process.env.SKIP_ENV_VALIDATION !== "1" &&
  process.env.ANALYTICS_DB_TEST === "1";

describe.skipIf(!enabled)("Analyze range read model (Postgres, T-321)", () => {
  const suffix = randomUUID().slice(0, 8);
  const prefix = `t-range-${suffix}`;
  const owner: UserId = asUserId(`${prefix}-owner`);
  const otherOwner: UserId = asUserId(`${prefix}-other-owner`);
  const outsider: UserId = asUserId(`${prefix}-outsider`);

  let prisma: typeof prismaClient;
  let withCurrentUser: typeof import("@/lib/prisma/with-current-user").withCurrentUser;
  let analyticsRepository: typeof import("@/lib/repositories/analytics").analyticsRepository;
  let publishingRepository: typeof import("@/lib/repositories/publishing").publishingRepository;
  let toInstantRange: typeof import("@/domains/publishing").toInstantRange;
  let wsA: WorkspaceId;
  let wsB: WorkspaceId;
  let instagram: ConnectedAccountId;
  let facebook: ConnectedAccountId;
  let foreign: ConnectedAccountId;

  interface TargetFixture {
    accountId: ConnectedAccountId;
    platform: SocialPlatform;
    status?: string;
    metric?: {
      reach: number;
      impressions?: number;
      likes?: number;
      comments?: number;
      engagementRate?: string;
    };
  }

  async function createPost(options: {
    workspace: WorkspaceId;
    actor: UserId;
    publishedAt: string;
    status?: string;
    deletedAt?: Date;
    caption?: string;
    targets: TargetFixture[];
  }) {
    return withCurrentUser(options.actor, async (tx) => {
      const post = await tx.publishingPost.create({
        data: {
          workspaceId: options.workspace,
          authorId: options.actor,
          status: options.status ?? ContentStatus.Published,
          caption: options.caption ?? "",
          publishedAt: new Date(options.publishedAt),
          deletedAt: options.deletedAt ?? null,
          targets: {
            create: options.targets.map((target) => ({
              connectedAccountId: target.accountId,
              platform: target.platform,
              status: target.status ?? "published",
            })),
          },
        },
      });
      for (const target of options.targets) {
        if (!target.metric) continue;
        await tx.analyticsPostMetric.create({
          data: {
            postId: post.id,
            connectedAccountId: target.accountId,
            platform: target.platform,
            reach: target.metric.reach,
            impressions: target.metric.impressions ?? 0,
            likes: target.metric.likes ?? 0,
            comments: target.metric.comments ?? 0,
            engagementRate: target.metric.engagementRate ?? "0.0000",
            fetchedAt: new Date(),
          },
        });
      }
      return post.id;
    });
  }

  const ig = (
    reach: number,
    extra: Partial<NonNullable<TargetFixture["metric"]>> = {},
  ): TargetFixture => ({
    accountId: instagram,
    platform: SocialPlatform.Instagram,
    metric: { reach, ...extra },
  });

  const jakarta = () =>
    toInstantRange(
      { startDate: "2026-11-02", endDate: "2026-11-04" },
      "Asia/Jakarta",
    );

  const read = async (
    workspace: WorkspaceId,
    actor: UserId,
    range: { start: Date; end: Date },
    channelIds: ConnectedAccountId[],
  ) => {
    const [aggregates, postRows, counts] = await Promise.all([
      analyticsRepository.findRangeChannelAggregates(
        workspace,
        range,
        channelIds,
        actor,
      ),
      analyticsRepository.findRangePostRows(
        workspace,
        range,
        channelIds,
        actor,
      ),
      publishingRepository.countPublishedTargetsByAccount(
        {
          workspaceId: workspace,
          since: range.start,
          until: range.end,
          channelIds,
        },
        actor,
      ),
    ]);
    // A handful of fixture posts never reaches the row cap.
    expect(postRows.truncated).toBe(false);
    return { aggregates, rows: postRows.rows, counts };
  };

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma/client"));
    ({ withCurrentUser } = await import("@/lib/prisma/with-current-user"));
    ({ analyticsRepository } = await import("@/lib/repositories/analytics"));
    ({ publishingRepository } = await import("@/lib/repositories/publishing"));
    ({ toInstantRange } = await import("@/domains/publishing"));

    const a = await prisma.workspace.create({
      data: {
        name: `T-RANGE-DB-TEST ${suffix} A`,
        slug: `${prefix}-a`,
        ownerId: owner,
      },
    });
    const b = await prisma.workspace.create({
      data: {
        name: `T-RANGE-DB-TEST ${suffix} B`,
        slug: `${prefix}-b`,
        ownerId: otherOwner,
      },
    });
    wsA = asWorkspaceId(a.id);
    wsB = asWorkspaceId(b.id);

    const joinedAt = new Date();
    await prisma.workspaceMember.createMany({
      data: [
        {
          workspaceId: a.id,
          userId: owner,
          role: MemberRole.Owner,
          status: MemberStatus.Active,
          joinedAt,
        },
        {
          workspaceId: b.id,
          userId: otherOwner,
          role: MemberRole.Owner,
          status: MemberStatus.Active,
          joinedAt,
        },
      ],
    });

    const account = (
      workspaceId: string,
      actor: UserId,
      platform: SocialPlatform,
      key: string,
    ) =>
      withCurrentUser(actor, (tx) =>
        tx.workspaceConnectedAccount.create({
          data: {
            workspaceId,
            platform,
            outstandAccountId: `${prefix}-${key}`,
            handle: `${prefix}-${key}`,
          },
        }),
      ).then((row) => row.id as ConnectedAccountId);
    instagram = await account(a.id, owner, SocialPlatform.Instagram, "ig");
    facebook = await account(a.id, owner, SocialPlatform.Facebook, "fb");
    foreign = await account(b.id, otherOwner, SocialPlatform.Instagram, "x");
  });

  // Each test seeds its own posts. Deleted as each workspace's owner: posts
  // sit behind RLS.
  beforeEach(async () => {
    for (const [workspaceId, actor] of [
      [wsA, owner],
      [wsB, otherOwner],
    ] as const) {
      await withCurrentUser(actor, (tx) =>
        tx.publishingPost.deleteMany({ where: { workspaceId } }),
      );
    }
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }
    const ids = [wsA, wsB].filter(Boolean);
    if (ids.length > 0) {
      // FK cascade: members, accounts, posts, targets, metrics.
      await prisma.workspace.deleteMany({ where: { id: { in: ids } } });
    }
    const [workspaces, members, accounts, posts] = await Promise.all([
      prisma.workspace.count({
        where: { name: { startsWith: `T-RANGE-DB-TEST ${suffix}` } },
      }),
      prisma.workspaceMember.count({
        where: { userId: { startsWith: prefix } },
      }),
      prisma.workspaceConnectedAccount.count({
        where: { outstandAccountId: { startsWith: prefix } },
      }),
      prisma.publishingPost.count({ where: { workspaceId: { in: ids } } }),
    ]);
    const leftover = { workspaces, members, accounts, posts };
    console.info(`[range-db-test ${suffix}] leftover test data:`, leftover);
    expect(Object.values(leftover).every((count) => count === 0)).toBe(true);
  });

  it("uses the user's day boundaries in Asia/Jakarta: 00:00 of the first day is in, 00:00 after the last day is out", async () => {
    // Range Nov 2 - Nov 4 in Jakarta (UTC+7) = [Nov 1 17:00Z, Nov 4 17:00Z).
    // A UTC-day implementation would flip the two middle cases below.
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-01T16:59:59Z",
      targets: [ig(10)],
    }); // Nov 1 23:59:59 local: out
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-01T17:00:00Z",
      targets: [ig(20, { likes: 2 })],
    }); // Nov 2 00:00 local: in
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-04T16:59:59Z",
      targets: [ig(30, { likes: 3 })],
    }); // Nov 4 23:59:59 local: in
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-04T17:00:00Z",
      targets: [ig(40)],
    }); // Nov 5 00:00 local: out

    const { aggregates, rows, counts } = await read(wsA, owner, jakarta(), [
      instagram,
      facebook,
    ]);

    expect(aggregates).toEqual([
      {
        connectedAccountId: instagram,
        metricRows: 2,
        reach: 50,
        impressions: null,
        likes: 5,
        comments: 0,
        engagementRateSum: 0,
        engagementRateRows: 0,
      },
    ]);
    expect(rows.map((row) => row.publishedAt.toISOString())).toEqual([
      "2026-11-04T16:59:59.000Z",
      "2026-11-01T17:00:00.000Z",
    ]);
    expect(counts).toEqual([{ connectedAccountId: instagram, count: 2 }]);
  });

  it("keeps whole calendar days across a DST change in America/New_York", async () => {
    // Mar 7 - Mar 9 2026; DST starts Mar 8, so the range is 71 hours:
    // [Mar 7 00:00 EST = 05:00Z, Mar 10 00:00 EDT = 04:00Z).
    const range = toInstantRange(
      { startDate: "2026-03-07", endDate: "2026-03-09" },
      "America/New_York",
    );
    expect(range.start.toISOString()).toBe("2026-03-07T05:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-03-10T04:00:00.000Z");

    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-03-07T04:59:59Z",
      targets: [ig(1)],
    }); // out
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-03-07T05:00:00Z",
      targets: [ig(2)],
    }); // in
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-03-10T03:59:59Z",
      targets: [ig(4)],
    }); // in
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-03-10T04:00:00Z",
      targets: [ig(8)],
    }); // out

    const { aggregates, counts } = await read(wsA, owner, range, [instagram]);

    expect(aggregates.map((row) => row.reach)).toEqual([6]);
    expect(counts).toEqual([{ connectedAccountId: instagram, count: 2 }]);
  });

  it("counts one per post and channel, and a post without stored metrics is a row and a count but not a metric sum", async () => {
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-03T05:00:00Z",
      caption: "sent to both",
      targets: [
        ig(100, {
          impressions: 150,
          likes: 10,
          comments: 4,
          engagementRate: "0.0500",
        }),
        {
          accountId: facebook,
          platform: SocialPlatform.Facebook,
          metric: { reach: 40, engagementRate: "0.0100" },
        },
      ],
    });
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-03T06:00:00Z",
      caption: "not ingested yet",
      targets: [{ accountId: instagram, platform: SocialPlatform.Instagram }],
    });

    const { aggregates, rows, counts } = await read(wsA, owner, jakarta(), [
      instagram,
      facebook,
    ]);

    expect(counts).toHaveLength(2);
    expect(counts).toContainEqual({ connectedAccountId: instagram, count: 2 });
    expect(counts).toContainEqual({ connectedAccountId: facebook, count: 1 });
    expect(aggregates).toContainEqual({
      connectedAccountId: instagram,
      metricRows: 1,
      reach: 100,
      impressions: 150,
      likes: 10,
      comments: 4,
      engagementRateSum: 0.05,
      engagementRateRows: 1,
    });
    const notIngested = rows.find((row) => row.caption === "not ingested yet");
    expect(notIngested).toMatchObject({
      connectedAccountId: instagram,
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      engagementRate: null,
    });
    expect(rows).toHaveLength(3);
  });

  it("leaves out soft-deleted posts, non-published posts, failed posts, failed targets and other workspaces", async () => {
    const at = "2026-11-03T05:00:00Z";
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: at,
      deletedAt: new Date(),
      targets: [ig(1)],
    });
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: at,
      status: ContentStatus.Scheduled,
      targets: [ig(2)],
    });
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: at,
      targets: [
        {
          accountId: instagram,
          platform: SocialPlatform.Instagram,
          status: "failed",
          metric: { reach: 4 },
        },
      ],
    });
    // A failed post that still has a published target and a metric row: it
    // must be out of Posts as well as out of the metric sums.
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: at,
      status: ContentStatus.Failed,
      targets: [ig(32)],
    });
    await createPost({
      workspace: wsB,
      actor: otherOwner,
      publishedAt: at,
      targets: [
        {
          accountId: foreign,
          platform: SocialPlatform.Instagram,
          metric: { reach: 8 },
        },
      ],
    });
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: at,
      status: ContentStatus.Imported,
      targets: [ig(16)],
    });

    const { aggregates, rows, counts } = await read(wsA, owner, jakarta(), [
      instagram,
      foreign,
    ]);

    expect(aggregates.map((row) => row.reach)).toEqual([16]);
    expect(rows).toHaveLength(1);
    expect(counts).toEqual([{ connectedAccountId: instagram, count: 1 }]);
  });

  it("limits every answer to the selected channels", async () => {
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-03T05:00:00Z",
      targets: [
        ig(100),
        {
          accountId: facebook,
          platform: SocialPlatform.Facebook,
          metric: { reach: 40 },
        },
      ],
    });

    const { aggregates, rows, counts } = await read(wsA, owner, jakarta(), [
      facebook,
    ]);

    expect(aggregates.map((row) => row.connectedAccountId)).toEqual([facebook]);
    expect(rows.map((row) => row.connectedAccountId)).toEqual([facebook]);
    expect(counts).toEqual([{ connectedAccountId: facebook, count: 1 }]);
  });

  it("returns nothing to a user who is not a member of the workspace", async () => {
    await createPost({
      workspace: wsA,
      actor: owner,
      publishedAt: "2026-11-03T05:00:00Z",
      targets: [ig(100)],
    });

    const { aggregates, rows, counts } = await read(wsA, outsider, jakarta(), [
      instagram,
    ]);

    expect(aggregates).toEqual([]);
    expect(rows).toEqual([]);
    expect(counts).toEqual([]);
  });
});
