import {
  asConnectedAccountId,
  asPostId,
  asPostMetricsId,
  asWorkspaceId,
  asWorkspaceSnapshotId,
  type SocialPlatform,
  type UserId,
} from "@postific/shared";
import type {
  IAnalyticsRepository,
  PostMetricsRecord,
  WorkspaceSnapshotRecord,
} from "@/domains/analytics";
import type {
  AnalyticsPostMetric,
  AnalyticsWorkspaceSnapshot,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma/client";
import {
  type PrismaTransactionClient,
  withCurrentUser,
} from "@/lib/prisma/with-current-user";

function mapPostMetric(row: AnalyticsPostMetric): PostMetricsRecord {
  return {
    id: asPostMetricsId(row.id),
    postId: asPostId(row.postId),
    connectedAccountId: asConnectedAccountId(row.connectedAccountId),
    platform: row.platform as SocialPlatform,
    impressions: row.impressions,
    reach: row.reach,
    likes: row.likes,
    comments: row.comments,
    shares: row.shares,
    clicks: row.clicks,
    engagementRate: Number(row.engagementRate),
    fetchedAt: row.fetchedAt,
  };
}

function mapWorkspaceSnapshot(
  row: AnalyticsWorkspaceSnapshot,
): WorkspaceSnapshotRecord {
  return {
    id: asWorkspaceSnapshotId(row.id),
    workspaceId: asWorkspaceId(row.workspaceId),
    // Kolom DB adalah `String` bebas (lihat schema.prisma) — cast ke union
    // `SnapshotPeriod` domain aman karena satu-satunya writer (JOB-04,
    // T-041) wajib menulis salah satu dari dua nilai ini.
    period: row.period as WorkspaceSnapshotRecord["period"],
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    totalPosts: row.totalPosts,
    totalReach: Number(row.totalReach),
    totalEngagements: Number(row.totalEngagements),
    avgEngagementRate: Number(row.avgEngagementRate),
    topPostId: row.topPostId ? asPostId(row.topPostId) : null,
    createdAt: row.createdAt,
  };
}

/**
 * Most post rows `findRangePostRows` returns (newest first). The range can be
 * a year, and the answer goes to the browser with full captions, so it is
 * capped; the Posts tile counts every post, not only these rows.
 */
export const RANGE_POST_ROWS_LIMIT = 500;

export const analyticsRepository: IAnalyticsRepository = {
  async findMetricsByPosts(postIds, actingUserId) {
    if (postIds.length === 0) {
      return [];
    }

    const load = (tx: PrismaTransactionClient) =>
      tx.analyticsPostMetric.findMany({
        where: { postId: { in: postIds } },
        orderBy: { fetchedAt: "desc" },
      });
    const rows = actingUserId
      ? await withCurrentUser(actingUserId, load)
      : await load(prisma);

    return rows.map(mapPostMetric);
  },

  async findBestTimeSamples(workspaceId, window, actingUserId) {
    // One row per (post, account). The join to `publishing_posts` supplies
    // the publish time and the workspace scope; soft-deleted posts are
    // excluded. Both `published` and `imported` posts count (King Rezi,
    // 2026-11-24): imported posts are real published posts with metrics.
    const load = (tx: PrismaTransactionClient) =>
      tx.$queryRaw<
        {
          connected_account_id: string;
          platform: string;
          published_at: Date;
          engagement_rate: unknown;
          reach: number;
        }[]
      >`
        SELECT m.connected_account_id, m.platform, p.published_at,
               m.engagement_rate, m.reach
        FROM analytics_post_metrics m
        JOIN publishing_posts p ON p.id = m.post_id
        WHERE p.workspace_id = ${workspaceId}::uuid
          AND p.status IN ('published', 'imported')
          AND p.deleted_at IS NULL
          AND p.published_at >= ${window.since}
          AND p.published_at <= ${window.until}
        ORDER BY p.published_at ASC
      `;
    const rows = actingUserId
      ? await withCurrentUser(actingUserId, load)
      : await load(prisma);

    return rows.map((row) => ({
      connectedAccountId: asConnectedAccountId(row.connected_account_id),
      platform: row.platform as SocialPlatform,
      publishedAt: row.published_at,
      engagementRate: Number(row.engagement_rate),
      reach: row.reach,
    }));
  },

  async findRangeChannelAggregates(
    workspaceId,
    range,
    channelIds,
    actingUserId,
  ) {
    if (channelIds.length === 0) {
      return [];
    }
    // Metric rows joined to the workspace's published targets (T-321). The
    // range is half-open `[start, end)`; sums of ints come back as bigint.
    const load = (tx: PrismaTransactionClient) =>
      tx.$queryRaw<
        {
          connected_account_id: string;
          metric_rows: bigint;
          reach: bigint;
          impressions: bigint | null;
          likes: bigint;
          comments: bigint;
          engagement_rate_sum: unknown;
          engagement_rate_rows: bigint;
        }[]
      >`
        SELECT m.connected_account_id,
               COUNT(*) AS metric_rows,
               SUM(m.reach) AS reach,
               SUM(m.impressions) FILTER (WHERE m.impressions > 0) AS impressions,
               SUM(m.likes) AS likes,
               SUM(m.comments) AS comments,
               SUM(m.engagement_rate) FILTER (WHERE m.engagement_rate > 0)
                 AS engagement_rate_sum,
               COUNT(*) FILTER (WHERE m.engagement_rate > 0)
                 AS engagement_rate_rows
        FROM analytics_post_metrics m
        JOIN publishing_posts p ON p.id = m.post_id
        WHERE p.workspace_id = ${workspaceId}::uuid
          AND p.status IN ('published', 'imported')
          AND p.deleted_at IS NULL
          AND p.published_at >= ${range.start}
          AND p.published_at < ${range.end}
          AND m.connected_account_id = ANY(${channelIds}::uuid[])
          AND EXISTS (
            SELECT 1 FROM publishing_post_targets t
            WHERE t.post_id = m.post_id
              AND t.connected_account_id = m.connected_account_id
              AND t.status = 'published'
          )
        GROUP BY m.connected_account_id
      `;
    const rows = await withCurrentUser(actingUserId, load);

    return rows.map((row) => ({
      connectedAccountId: asConnectedAccountId(row.connected_account_id),
      metricRows: Number(row.metric_rows),
      reach: Number(row.reach),
      impressions: row.impressions === null ? null : Number(row.impressions),
      likes: Number(row.likes),
      comments: Number(row.comments),
      engagementRateSum: Number(row.engagement_rate_sum ?? 0),
      engagementRateRows: Number(row.engagement_rate_rows),
    }));
  },

  async findRangePostRows(workspaceId, range, channelIds, actingUserId) {
    if (channelIds.length === 0) {
      return [];
    }
    const load = (tx: PrismaTransactionClient) =>
      tx.$queryRaw<
        {
          post_id: string;
          connected_account_id: string;
          platform: string;
          caption: string;
          published_at: Date;
          reach: number | null;
          impressions: number | null;
          likes: number | null;
          comments: number | null;
          engagement_rate: unknown;
        }[]
      >`
        SELECT p.id AS post_id, t.connected_account_id, t.platform, p.caption,
               p.published_at, m.reach, m.impressions, m.likes, m.comments,
               m.engagement_rate
        FROM publishing_post_targets t
        JOIN publishing_posts p ON p.id = t.post_id
        LEFT JOIN analytics_post_metrics m
          ON m.post_id = t.post_id
         AND m.connected_account_id = t.connected_account_id
        WHERE p.workspace_id = ${workspaceId}::uuid
          AND p.status IN ('published', 'imported')
          AND p.deleted_at IS NULL
          AND t.status = 'published'
          AND p.published_at >= ${range.start}
          AND p.published_at < ${range.end}
          AND t.connected_account_id = ANY(${channelIds}::uuid[])
        ORDER BY p.published_at DESC, p.id ASC, t.connected_account_id ASC
        LIMIT ${RANGE_POST_ROWS_LIMIT}
      `;
    const rows = await withCurrentUser(actingUserId, load);

    return rows.map((row) => ({
      postId: asPostId(row.post_id),
      connectedAccountId: asConnectedAccountId(row.connected_account_id),
      platform: row.platform as SocialPlatform,
      caption: row.caption,
      publishedAt: row.published_at,
      reach: row.reach,
      impressions: row.impressions,
      likes: row.likes,
      comments: row.comments,
      // The metric row is absent (all metric columns null) when the post has
      // not been ingested yet; the rate then stays null, not 0.
      engagementRate:
        row.engagement_rate === null ? null : Number(row.engagement_rate),
    }));
  },

  async findLatestWorkspaceSnapshot(workspaceId, period, actingUserId) {
    const load = (tx: PrismaTransactionClient) =>
      tx.analyticsWorkspaceSnapshot.findFirst({
        where: { workspaceId, period },
        orderBy: { periodStart: "desc" },
      });
    const row = actingUserId
      ? await withCurrentUser(actingUserId, load)
      : await load(prisma);

    return row ? mapWorkspaceSnapshot(row) : null;
  },

  async upsertPostMetrics(input, actingUserId: UserId) {
    // Upsert lewat unique constraint `[postId, connectedAccountId]`
    // (migration 20260813023329, T-041) — ingestion ulang untuk post +
    // akun yang sama MENIMPA baris yang ada, bukan menyisipkan baris baru
    // (idempotensi, T-041.5).
    const row = await withCurrentUser(actingUserId, (tx) =>
      tx.analyticsPostMetric.upsert({
        where: {
          postId_connectedAccountId: {
            postId: input.postId,
            connectedAccountId: input.connectedAccountId,
          },
        },
        create: {
          postId: input.postId,
          connectedAccountId: input.connectedAccountId,
          platform: input.platform,
          impressions: input.impressions,
          reach: input.reach,
          likes: input.likes,
          comments: input.comments,
          shares: input.shares,
          clicks: input.clicks,
          engagementRate: input.engagementRate,
          fetchedAt: input.fetchedAt,
        },
        update: {
          platform: input.platform,
          impressions: input.impressions,
          reach: input.reach,
          likes: input.likes,
          comments: input.comments,
          shares: input.shares,
          clicks: input.clicks,
          engagementRate: input.engagementRate,
          fetchedAt: input.fetchedAt,
        },
      }),
    );

    return mapPostMetric(row);
  },

  async upsertWorkspaceSnapshot(input, actingUserId: UserId) {
    // Upsert lewat unique constraint `[workspaceId, period, periodStart]`
    // (sudah ada sejak T-040) — ingestion ulang periode yang sama MENIMPA
    // snapshot yang ada, bukan menambah baris baru (idempotensi, T-041.5).
    const row = await withCurrentUser(actingUserId, (tx) =>
      tx.analyticsWorkspaceSnapshot.upsert({
        where: {
          workspaceId_period_periodStart: {
            workspaceId: input.workspaceId,
            period: input.period,
            periodStart: input.periodStart,
          },
        },
        create: {
          workspaceId: input.workspaceId,
          period: input.period,
          periodStart: input.periodStart,
          periodEnd: input.periodEnd,
          totalPosts: input.totalPosts,
          totalReach: input.totalReach,
          totalEngagements: input.totalEngagements,
          avgEngagementRate: input.avgEngagementRate,
          topPostId: input.topPostId,
        },
        update: {
          periodEnd: input.periodEnd,
          totalPosts: input.totalPosts,
          totalReach: input.totalReach,
          totalEngagements: input.totalEngagements,
          avgEngagementRate: input.avgEngagementRate,
          topPostId: input.topPostId,
        },
      }),
    );

    return mapWorkspaceSnapshot(row);
  },
};
