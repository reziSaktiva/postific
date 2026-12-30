import {
  asPostId,
  asPostTargetId,
  asUserId,
  asWorkspaceId,
  ContentStatus,
} from "@postific/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateTarget = vi.fn();
const updatePosts = vi.fn();
const findPosts = vi.fn();

vi.mock("@/lib/prisma/with-current-user", () => ({
  withCurrentUser: async (
    _userId: string,
    fn: (tx: unknown) => Promise<unknown>,
  ) =>
    fn({
      publishingPostTarget: { update: updateTarget },
      publishingPost: { updateMany: updatePosts, findMany: findPosts },
    }),
}));
vi.mock("@/lib/prisma/client", () => ({ prisma: {} }));

import { publishingRepository } from "./publishing.repository";

const userId = asUserId("u1");
const postTargetId = asPostTargetId("t1");
const publishedAt = new Date("2026-11-03T01:10:00Z");

beforeEach(() => {
  updateTarget.mockReset().mockResolvedValue({ postId: "p1" });
  updatePosts.mockReset();
  findPosts.mockReset().mockResolvedValue([]);
});

describe("publish date of a post (#423)", () => {
  it("stores the platform's time, keeping the earliest across accounts", async () => {
    await publishingRepository.updateTargetOutcome(
      { postTargetId, status: "published", publishedAt },
      userId,
    );

    expect(updatePosts).toHaveBeenCalledWith({
      where: {
        id: "p1",
        OR: [{ publishedAt: null }, { publishedAt: { gt: publishedAt } }],
      },
      data: { publishedAt },
    });
  });

  it.each([
    { status: "published" as const, publishedAt: undefined },
    { status: "failed" as const, publishedAt },
  ])(
    "stores no date for a $status outcome without a usable time",
    async (o) => {
      await publishingRepository.updateTargetOutcome(
        { postTargetId, ...o },
        userId,
      );

      expect(updatePosts).not.toHaveBeenCalled();
    },
  );

  it("markPostPublished changes the status without inventing a date", async () => {
    await publishingRepository.markPostPublished(
      { workspaceId: asWorkspaceId("w1"), postId: asPostId("p1") },
      userId,
    );

    expect(updatePosts.mock.calls[0][0].data).toEqual({
      status: ContentStatus.Published,
    });
  });
});

describe("Calendar without a publish date (#423)", () => {
  it("also lists published posts with no date, by their last update", async () => {
    const from = new Date("2026-11-01T00:00:00Z");
    const to = new Date("2026-11-30T23:59:59Z");

    await publishingRepository.listCalendarPosts(
      { workspaceId: asWorkspaceId("w1"), from, to },
      userId,
    );

    expect(findPosts.mock.calls[0][0].where.OR).toContainEqual({
      scheduledAt: null,
      publishedAt: null,
      status: { in: [ContentStatus.Published, ContentStatus.Imported] },
      updatedAt: { gte: from, lte: to },
    });
  });
});
