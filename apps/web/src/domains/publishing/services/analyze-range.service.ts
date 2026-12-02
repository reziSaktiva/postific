import type {
  ConnectedAccountId,
  PostId,
  SocialPlatform,
  UserId,
  WorkspaceId,
} from "@postific/shared";

import {
  RANGE_POST_ROWS_LIMIT,
  type AnalyticsInstantRange,
  type RangeMetricsAnswer,
  type RangeMetricTotals,
  type RangePostRows,
} from "@/domains/analytics";
import { resolveConnectionDisplayStatus } from "@/domains/workspace";

import type { IPublishingRepository } from "../repositories/publishing.repository";
import { toDateKey } from "../wib-time";
import {
  computeEngagementRateChange,
  computeRelativeChange,
  resolveAnalyzeViewState,
  toInstantRange,
  type AnalyzePreset,
  type AnalyzeSearchParams,
  type DateKeyRange,
  type MetricChange,
} from "./analyze-range";

/**
 * Local port `publishing` -> `analytics` for the range read model (T-321,
 * AGENTS.md rule 5). Same direction as `PostMetricsPort`; `AnalyticsService`
 * matches it structurally and is supplied by the composition root.
 */
interface AnalyzeRangeMetricsPort {
  getRangeMetrics(
    workspaceId: WorkspaceId,
    input: {
      current: AnalyticsInstantRange;
      previous: AnalyticsInstantRange;
      channelIds: ConnectedAccountId[];
    },
    actingUserId: UserId,
  ): Promise<RangeMetricsAnswer>;
  getRangePostRows(
    workspaceId: WorkspaceId,
    input: { range: AnalyticsInstantRange; channelIds: ConnectedAccountId[] },
    actingUserId: UserId,
  ): Promise<RangePostRows>;
}

/** Local port `publishing` -> `workspace` (same shape as `ConnectedAccountsPort`). */
interface AnalyzeAccountsPort {
  listConnectedAccounts(
    workspaceId: WorkspaceId,
    userId: UserId,
  ): Promise<
    {
      id: ConnectedAccountId;
      platform: SocialPlatform;
      handle: string;
      status: string;
      reconnectRequired: boolean;
    }[]
  >;
}

/** A value of the current range against the previous one, with its badge. */
export interface AnalyzeMetric {
  /** `null` = no stored metric in the range ("No data yet"), never 0. */
  current: number | null;
  previous: number | null;
  /** `null` = show no badge (no data on a side, previous 0, or rounds to 0). */
  change: MetricChange | null;
}

export interface AnalyzePostsMetric {
  /** One per post and channel (ADR-136, ADR-169 addendum 2). */
  current: number;
  previous: number;
  change: MetricChange | null;
}

export interface AnalyzeRangeSummary {
  posts: AnalyzePostsMetric;
  reach: AnalyzeMetric;
  impressions: AnalyzeMetric;
  /** Our stored likes. */
  reactions: AnalyzeMetric;
  comments: AnalyzeMetric;
  /** Decimal mean of the stored per-post rates (`0.065` = 6.5%). */
  engagementRate: AnalyzeMetric;
  /** Active connected channels now; a count, so no previous value or badge. */
  accounts: number;
}

export interface AnalyzeChannelRow {
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  accountHandle: string;
  posts: AnalyzePostsMetric;
  reach: AnalyzeMetric;
  reactions: AnalyzeMetric;
  comments: AnalyzeMetric;
  engagementRate: AnalyzeMetric;
}

export interface AnalyzePostRow {
  postId: PostId;
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  accountHandle: string;
  caption: string;
  publishedAt: Date;
  /** Metric fields are `null` until the post's metrics are ingested. */
  reach: number | null;
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  engagementRate: number | null;
}

/** An active connected channel the filter can offer (T-322). */
export interface AnalyzeChannelOption {
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  accountHandle: string;
}

/**
 * Shown beside every part that reads `AnalyzeRangeAnswer.posts` when
 * `postsTruncated` is true: those parts then miss the older posts, while the
 * Posts tile and the channel table still count every post.
 */
export const ANALYZE_POSTS_TRUNCATED_NOTICE = `Showing the newest ${RANGE_POST_ROWS_LIMIT} posts only. Pick a shorter range or fewer channels for exact numbers.`;

/** The whole Analyze answer for one validated selection (T-321). */
export interface AnalyzeRangeAnswer {
  /** The validated URL state, after fallbacks. */
  selection: {
    preset: AnalyzePreset;
    current: DateKeyRange;
    previous: DateKeyRange;
    channelIds: ConnectedAccountId[];
  };
  /**
   * Today as a day key in the user's time zone (ADR-146), so the custom range
   * picker can stop at today without guessing the zone in the browser.
   */
  today: string;
  /**
   * Every active channel of the workspace, selected or not: the channel
   * filter lists these (T-322). Same set the Accounts tile counts.
   */
  channelOptions: AnalyzeChannelOption[];
  summary: AnalyzeRangeSummary;
  /** One row per selected channel, highest current reach first. */
  channels: AnalyzeChannelRow[];
  /** The post and channel rows of the current range, newest first. */
  posts: AnalyzePostRow[];
  /**
   * `true` when the range holds more rows than `posts` carries (only the
   * newest are kept). The tiles and the channel table are not affected.
   */
  postsTruncated: boolean;
}

function metricOf(
  current: number | null,
  previous: number | null,
  change: (c: number | null, p: number | null) => MetricChange | null,
): AnalyzeMetric {
  return { current, previous, change: change(current, previous) };
}

function relativeMetric(
  current: number | null,
  previous: number | null,
): AnalyzeMetric {
  return metricOf(current, previous, computeRelativeChange);
}

function postsMetric(current: number, previous: number): AnalyzePostsMetric {
  return {
    current,
    previous,
    change: computeRelativeChange(current, previous),
  };
}

const NO_DATA: RangeMetricTotals = {
  metricRows: 0,
  reach: null,
  impressions: null,
  likes: null,
  comments: null,
  engagementRate: null,
};

/**
 * Analyze range read model (T-321, S-010): for a `{ start, end, channelIds }`
 * selection, the current and the previous range of equal length in one
 * answer. Post counts come from this domain's own repository, metric sums and
 * per-post rows from `analytics` through a port, accounts from `workspace`
 * through a port. Days follow the user's time zone (ADR-146). Entry points
 * only hand over the raw URL state and the user's time zone.
 */
export class AnalyzeRangeService {
  constructor(
    private readonly repository: Pick<
      IPublishingRepository,
      "countPublishedTargetsByAccount"
    >,
    private readonly metrics: AnalyzeRangeMetricsPort,
    private readonly accounts: AnalyzeAccountsPort,
  ) {}

  async getAnalyzeRange(
    workspaceId: WorkspaceId,
    userId: UserId,
    searchParams: AnalyzeSearchParams,
    context: { now: Date; timeZone: string },
  ): Promise<AnalyzeRangeAnswer> {
    // Only active channels can be selected: they are what the channel table
    // and the Accounts tile show, so the table adds up to the Posts tile.
    const activeAccounts = (
      await this.accounts.listConnectedAccounts(workspaceId, userId)
    ).filter((account) => resolveConnectionDisplayStatus(account) === "active");

    const view = resolveAnalyzeViewState(searchParams, {
      now: context.now,
      timeZone: context.timeZone,
      ownedChannelIds: activeAccounts.map((account) => account.id),
    });
    const currentRange = toInstantRange(view.current, context.timeZone);
    const previousRange = toInstantRange(view.previous, context.timeZone);
    const channelIds = view.channelIds;

    const [metrics, postRows, currentCounts, previousCounts] =
      await Promise.all([
        this.metrics.getRangeMetrics(
          workspaceId,
          { current: currentRange, previous: previousRange, channelIds },
          userId,
        ),
        this.metrics.getRangePostRows(
          workspaceId,
          { range: currentRange, channelIds },
          userId,
        ),
        this.countPosts(workspaceId, currentRange, channelIds, userId),
        this.countPosts(workspaceId, previousRange, channelIds, userId),
      ]);

    const accountById = new Map(activeAccounts.map((a) => [a.id, a]));
    const selectedAccounts = channelIds
      .map((id) => accountById.get(id))
      .filter((account) => account !== undefined);

    const sumCounts = (counts: Map<ConnectedAccountId, number>) =>
      [...counts.values()].reduce((sum, n) => sum + n, 0);

    const summary: AnalyzeRangeSummary = {
      posts: postsMetric(sumCounts(currentCounts), sumCounts(previousCounts)),
      reach: relativeMetric(
        metrics.current.totals.reach,
        metrics.previous.totals.reach,
      ),
      impressions: relativeMetric(
        metrics.current.totals.impressions,
        metrics.previous.totals.impressions,
      ),
      reactions: relativeMetric(
        metrics.current.totals.likes,
        metrics.previous.totals.likes,
      ),
      comments: relativeMetric(
        metrics.current.totals.comments,
        metrics.previous.totals.comments,
      ),
      engagementRate: metricOf(
        metrics.current.totals.engagementRate,
        metrics.previous.totals.engagementRate,
        computeEngagementRateChange,
      ),
      accounts: activeAccounts.length,
    };

    const channelTotals = (
      result: RangeMetricsAnswer["current"],
      id: ConnectedAccountId,
    ): RangeMetricTotals =>
      result.channels.find((c) => c.connectedAccountId === id) ?? NO_DATA;

    const channels: AnalyzeChannelRow[] = selectedAccounts.map((account) => {
      const current = channelTotals(metrics.current, account.id);
      const previous = channelTotals(metrics.previous, account.id);
      return {
        connectedAccountId: account.id,
        platform: account.platform,
        accountHandle: account.handle,
        posts: postsMetric(
          currentCounts.get(account.id) ?? 0,
          previousCounts.get(account.id) ?? 0,
        ),
        reach: relativeMetric(current.reach, previous.reach),
        reactions: relativeMetric(current.likes, previous.likes),
        comments: relativeMetric(current.comments, previous.comments),
        engagementRate: metricOf(
          current.engagementRate,
          previous.engagementRate,
          computeEngagementRateChange,
        ),
      };
    });
    channels.sort((a, b) => {
      if (a.reach.current === null && b.reach.current === null) return 0;
      if (a.reach.current === null) return 1;
      if (b.reach.current === null) return -1;
      return b.reach.current - a.reach.current;
    });

    const posts: AnalyzePostRow[] = postRows.rows.map((row) => ({
      postId: row.postId,
      connectedAccountId: row.connectedAccountId,
      platform: row.platform,
      accountHandle: accountById.get(row.connectedAccountId)?.handle ?? "",
      caption: row.caption,
      publishedAt: row.publishedAt,
      reach: row.reach,
      impressions: row.impressions,
      reactions: row.likes,
      comments: row.comments,
      engagementRate: row.engagementRate,
    }));

    return {
      selection: {
        preset: view.preset,
        current: view.current,
        previous: view.previous,
        channelIds,
      },
      today: toDateKey(context.now, context.timeZone),
      channelOptions: activeAccounts.map((account) => ({
        connectedAccountId: account.id,
        platform: account.platform,
        accountHandle: account.handle,
      })),
      summary,
      channels,
      posts,
      postsTruncated: postRows.truncated,
    };
  }

  private async countPosts(
    workspaceId: WorkspaceId,
    range: AnalyticsInstantRange,
    channelIds: ConnectedAccountId[],
    userId: UserId,
  ): Promise<Map<ConnectedAccountId, number>> {
    if (channelIds.length === 0) {
      return new Map();
    }
    const rows = await this.repository.countPublishedTargetsByAccount(
      { workspaceId, since: range.start, until: range.end, channelIds },
      userId,
    );
    return new Map(rows.map((row) => [row.connectedAccountId, row.count]));
  }
}
