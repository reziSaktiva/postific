import { ContentStatus } from "@postific/shared";

import type { Prisma } from "@/generated/prisma/client";

/**
 * Post statuses the Analyze range read model counts and sums (T-321, S-010):
 * the same `published`/`imported` rule as the metric SQL in
 * `analytics.repository.ts`, so a post is never in Posts without being in
 * the metric sums. A `failed` post is not a post sent.
 */
export const RANGE_COUNTED_POST_STATUSES: readonly ContentStatus[] = [
  ContentStatus.Published,
  ContentStatus.Imported,
];

/**
 * `where` for `IPublishingRepository.countPublishedTargetsByAccount`
 * (T-321, S-010): published post targets of one workspace in the half-open
 * range `[since, until)`, limited to `channelIds`. One target is one post on
 * one channel (ADR-136). Posts are not soft-deleted and `published`/`imported`
 * (`RANGE_COUNTED_POST_STATUSES`, not `failed`, unlike
 * `countTerminalPostsWhere`), and the target itself must be `published`: a
 * failed target is not a post sent.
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
      status: { in: [...RANGE_COUNTED_POST_STATUSES] },
      publishedAt: { gte: since, lt: until },
    },
  };
}
