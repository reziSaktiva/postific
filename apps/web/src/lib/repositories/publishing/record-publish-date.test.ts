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

vi.mock("@/lib/prisma/with-current-user", () => ({
  withCurrentUser: async (
    _userId: string,
    fn: (tx: unknown) => Promise<unknown>,
  ) =>
    fn({
      publishingPostTarget: { update: updateTarget },
      publishingPost: { updateMany: updatePosts },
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
