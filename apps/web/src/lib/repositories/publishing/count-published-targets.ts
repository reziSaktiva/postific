import { HISTORY_TERMINAL_STATUSES } from "@/domains/publishing";
import type { Prisma } from "@/generated/prisma/client";

/**
 * `where` for `IPublishingRepository.countPublishedTargetsByAccount`
 * (T-321, S-010): published post targets of one workspace in the half-open
 * range `[since, until)`, limited to `channelIds`. One target is one post on
 * one channel (ADR-136). Same post filter as `countTerminalPostsWhere`
 * (not soft-deleted, `published`/`imported`/`failed` posts), plus the target
 * itself must be `published`: a failed target of a partly failed post is
 * not a post sent.
 */
export function countPublishedTargetsWhere(
  workspaceId: string,
  since: Date,
  until: Date,
  channelIds: string[],
): Prisma.PublishingPostTargetWhereInput {
  return {
    status: "published",
    connectedAccountId: { in: channelIds },
    post: {
      workspaceId,
      deletedAt: null,
      status: { in: [...HISTORY_TERMINAL_STATUSES] },
      publishedAt: { gte: since, lt: until },
    },
  };
}
