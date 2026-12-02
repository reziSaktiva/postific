import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asConnectedAccountId,
  asUserId,
  asWorkspaceId,
  MemberRole,
  MemberStatus,
  SocialPlatform,
  type ConnectedAccountId,
  type UserId,
  type WorkspaceId,
} from "@postific/shared";

import type { prisma as prismaClient } from "@/lib/prisma/client";

/**
 * T-330 on a real Postgres: `analyticsRepository.upsertDailyFollowerCount`
 * and `findDailyFollowerCounts`. One row per (account, UTC day); the same day
 * again overwrites it; other days and other accounts keep their own rows;
 * rows stay readable after the account is disconnected; a non-member reads
 * nothing (RLS through `withCurrentUser`).
 *
 * Opt-in like the other DB integration tests: needs a real `DATABASE_URL`
 * AND `ANALYTICS_DB_TEST=1`; otherwise the suite is skipped. Fixtures use a
 * random suffix, are removed in `afterAll` through the workspace cascade, and
 * the test FAILS when anything is left. No real workspace, no Outstand call.
 * Needs the T-330 migration applied to the target database.
 */
const enabled =
  Boolean(process.env.DATABASE_URL) &&
  process.env.SKIP_ENV_VALIDATION !== "1" &&
  process.env.ANALYTICS_DB_TEST === "1";

describe.skipIf(!enabled)("daily follower counts (Postgres, T-330)", () => {
  const suffix = randomUUID().slice(0, 8);
  const prefix = `t-followers-${suffix}`;
  const owner: UserId = asUserId(`${prefix}-owner`);
  const outsider: UserId = asUserId(`${prefix}-outsider`);

  let prisma: typeof prismaClient;
  let withCurrentUser: typeof import("@/lib/prisma/with-current-user").withCurrentUser;
  let analyticsRepository: typeof import("@/lib/repositories/analytics").analyticsRepository;
  let ws: WorkspaceId;
  let instagram: ConnectedAccountId;
  let facebook: ConnectedAccountId;

  const day = (n: number) => new Date(Date.UTC(2026, 11, n));
  const range = { sinceDay: day(1), untilDay: day(31) };

  const write = (
    account: ConnectedAccountId,
    when: Date,
    followersCount: number,
  ) =>
    analyticsRepository.upsertDailyFollowerCount(
      {
        workspaceId: ws,
        connectedAccountId: account,
        day: when,
        followersCount,
        capturedAt: new Date(),
      },
      owner,
    );

  const read = (accounts: ConnectedAccountId[], actor: UserId = owner) =>
    analyticsRepository.findDailyFollowerCounts(ws, accounts, range, actor);

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma/client"));
    ({ withCurrentUser } = await import("@/lib/prisma/with-current-user"));
    ({ analyticsRepository } = await import("@/lib/repositories/analytics"));

    const workspace = await prisma.workspace.create({
      data: {
        name: `T-FOLLOWERS-DB-TEST ${suffix}`,
        slug: prefix,
        ownerId: owner,
      },
    });
    ws = asWorkspaceId(workspace.id);
    // `createMany`, not `create`: `create` RETURNs the row, which the members'
    // SELECT policy hides from a connection with no current user.
    await prisma.workspaceMember.createMany({
      data: [
        {
          workspaceId: workspace.id,
          userId: owner,
          role: MemberRole.Owner,
          status: MemberStatus.Active,
          joinedAt: new Date(),
        },
      ],
    });

    const account = (platform: SocialPlatform, key: string) =>
      withCurrentUser(owner, (tx) =>
        tx.workspaceConnectedAccount.create({
          data: {
            workspaceId: workspace.id,
            platform,
            outstandAccountId: `${prefix}-${key}`,
            handle: `${prefix}-${key}`,
          },
        }),
      ).then((row) => asConnectedAccountId(row.id));
    instagram = await account(SocialPlatform.Instagram, "ig");
    facebook = await account(SocialPlatform.Facebook, "fb");
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }
    if (ws) {
      // FK cascade: members, accounts, follower rows.
      await prisma.workspace.deleteMany({ where: { id: ws } });
    }
    const [workspaces, members, accounts, rows] = await Promise.all([
      prisma.workspace.count({
        where: { name: { startsWith: `T-FOLLOWERS-DB-TEST ${suffix}` } },
      }),
      prisma.workspaceMember.count({
        where: { userId: { startsWith: prefix } },
      }),
      prisma.workspaceConnectedAccount.count({
        where: { outstandAccountId: { startsWith: prefix } },
      }),
      prisma.analyticsDailyFollowerCount.count({
        where: { workspaceId: ws ?? "" },
      }),
    ]);
    const leftover = { workspaces, members, accounts, rows };
    console.info(`[followers-db-test ${suffix}] leftover test data:`, leftover);
    expect(Object.values(leftover).every((count) => count === 0)).toBe(true);
  });

  it("rewrites the same account and day instead of adding a row, and keeps other days and accounts apart", async () => {
    await write(instagram, day(2), 3750);
    await write(instagram, day(2), 3760);
    await write(instagram, day(3), 3790);
    await write(facebook, day(2), 3920);

    const rows = await read([instagram, facebook]);

    // Same-day rows come back ordered by the random account uuid, so compare
    // them in a fixed order of our own.
    const flat = rows
      .map((r) => [
        r.connectedAccountId,
        r.day.toISOString().slice(0, 10),
        r.followersCount,
      ])
      .sort(
        (a, b) =>
          String(a[1]).localeCompare(String(b[1])) ||
          (a[2] as number) - (b[2] as number),
      );
    expect(flat).toEqual([
      [instagram, "2026-12-02", 3760],
      [facebook, "2026-12-02", 3920],
      [instagram, "2026-12-03", 3790],
    ]);
  });

  it("keeps the first capturedAt of the day on a re-sync, so the row does not move to the next user day", async () => {
    const first = new Date(Date.UTC(2026, 11, 9, 2, 0, 0));
    const later = new Date(Date.UTC(2026, 11, 9, 5, 30, 0));
    const input = {
      workspaceId: ws,
      connectedAccountId: instagram,
      day: day(9),
    };
    await analyticsRepository.upsertDailyFollowerCount(
      { ...input, followersCount: 10, capturedAt: first },
      owner,
    );
    await analyticsRepository.upsertDailyFollowerCount(
      { ...input, followersCount: 12, capturedAt: later },
      owner,
    );

    const [row] = (await read([instagram])).filter(
      (r) => r.day.getTime() === day(9).getTime(),
    );
    expect(row.followersCount).toBe(12);
    expect(row.capturedAt.toISOString()).toBe(first.toISOString());
  });

  it("filters by account and by day range", async () => {
    const onlyFacebook = await read([facebook]);
    expect(onlyFacebook.map((r) => r.connectedAccountId)).toEqual([facebook]);

    const none = await analyticsRepository.findDailyFollowerCounts(
      ws,
      [instagram],
      { sinceDay: day(10), untilDay: day(20) },
      owner,
    );
    expect(none).toEqual([]);
    expect(await read([])).toEqual([]);
  });

  it("keeps the rows after the account is marked disconnected", async () => {
    await withCurrentUser(owner, (tx) =>
      tx.workspaceConnectedAccount.update({
        where: { id: facebook },
        data: { status: "disconnected" },
      }),
    );

    const rows = await read([facebook]);

    expect(rows.map((r) => r.followersCount)).toEqual([3920]);
  });

  it("returns nothing to a user who is not a member of the workspace (RLS)", async () => {
    expect(await read([instagram, facebook], outsider)).toEqual([]);
  });
});
