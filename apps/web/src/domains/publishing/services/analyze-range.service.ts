import {
  SocialPlatform,
  type ConnectedAccountId,
  type PostId,
  type UserId,
  type WorkspaceId,
} from "@postific/shared";

import {
  RANGE_POST_ROWS_LIMIT,
  type AnalyticsDayRange,
  type AnalyticsInstantRange,
  type InstagramRangeExtras,
  type RangeFollowersResult,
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
  getRangeFollowers(
    workspaceId: WorkspaceId,
    input: {
      current: AnalyticsDayRange;
      previous: AnalyticsDayRange;
      channelIds: ConnectedAccountId[];
      growthChannelIds: ConnectedAccountId[];
      context?: { timeZone: string; now: Date };
    },
    actingUserId: UserId,
  ): Promise<RangeFollowersResult>;
  getInstagramRangeExtras(input: {
    outstandAccountIds: string[];
    current: AnalyticsInstantRange;
    previous: AnalyticsInstantRange;
    now: Date;
  }): Promise<InstagramRangeExtras>;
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
      /** Outstand's id of the account, for the live Instagram read (T-332). */
      outstandAccountId: string;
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

/**
 * Instagram-only Summary extras (T-332), shown when exactly one channel is
 * selected and it is Instagram. Read live from Outstand for the range, so
 * nothing is stored. `unavailable` means the read failed: the tiles say so
 * instead of showing a number.
 */
export interface AnalyzeInstagramExtras {
  status: "ok" | "unavailable";
  shares: AnalyzeMetric;
  saves: AnalyzeMetric;
  /** Story views only. */
  stories: AnalyzeMetric;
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
  /**
   * Label of the `impressions` tile: "Views" when only Instagram is
   * selected (Meta reports views there), otherwise "Impressions" (ADR-169
   * addendum, point 5).
   */
  impressionsLabel: "Views" | "Impressions";
  /** `null` unless exactly one channel is selected and it is Instagram. */
  instagram: AnalyzeInstagramExtras | null;
  /** Our stored likes. */
  reactions: AnalyzeMetric;
  comments: AnalyzeMetric;
  /** Decimal mean of the stored per-post rates (`0.065` = 6.5%). */
  engagementRate: AnalyzeMetric;
  /**
   * Followers at the end of the range against the end of the previous range
   * (T-331), summed over the channels with two days of data. `current` is
   * `null` = "No data yet".
   */
  followers: AnalyzeMetric;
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
  /**
   * "Reel", "Story" or "Post" for Instagram and Facebook, the platforms
   * that publish more than one format; `null` for the others (T-332).
   */
  postType: "Reel" | "Story" | "Post" | null;
  caption: string;
  publishedAt: Date;
  /** Metric fields are `null` until the post's metrics are ingested. */
  reach: number | null;
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  engagementRate: number | null;
}

/** One channel of the Followers table (T-331). Numbers are `null` = "No data yet". */
export interface AnalyzeFollowerChannelRow {
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  accountHandle: string;
  atStart: number | null;
  now: number | null;
  /** `now - atStart`, signed. */
  change: number | null;
  /** Percent change from the start, one decimal (`1.5` = +1.5%); `null` when the start is 0. */
  changePercent: number | null;
}

/** The Followers section (T-331, S-010 Phase B). */
export interface AnalyzeFollowers {
  /** One row per selected channel, highest current count first, rows without data last. */
  channels: AnalyzeFollowerChannelRow[];
  /** Stored daily counts of the current range, oldest first (the Bar and Line charts bucket these). */
  series: {
    connectedAccountId: ConnectedAccountId;
    day: string;
    followers: number;
  }[];
  /**
   * The Growth view. `null` unless Instagram is among the selected channels.
   * `days` is the net change per day of the Instagram channels only (stored
   * count today minus yesterday); `otherChannelsSelected` drives the "other
   * channels are not included" note.
   */
  growth: {
    days: { day: string; net: number }[];
    otherChannelsSelected: boolean;
  } | null;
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
  followers: AnalyzeFollowers;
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

/**
 * Post type shown on a Top 5 row (T-332). Only Instagram and Facebook publish
 * more than one format, so for them the stored format is known; every other
 * platform stores the default "post", which is not a real answer, so it is
 * left out.
 */
export function postTypeOf(
  platform: SocialPlatform,
  contentFormat: string | null,
): "Reel" | "Story" | "Post" | null {
  if (
    platform !== SocialPlatform.Instagram &&
    platform !== SocialPlatform.Facebook
  ) {
    return null;
  }
  if (contentFormat === "reel") return "Reel";
  if (contentFormat === "story") return "Story";
  if (contentFormat === "post") return "Post";
  return null;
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
    context: {
      now: Date;
      timeZone: string;
      /**
       * `false` skips the live Instagram read (T-332) for callers that do not
       * show those tiles (Weekly Takeaways). Defaults to `true`.
       */
      withInstagramExtras?: boolean;
      /**
       * `false` skips the follower read (T-331) for callers that never use
       * followers (Weekly Takeaways). Defaults to `true`.
       */
      withFollowers?: boolean;
    },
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

    const accountById = new Map(activeAccounts.map((a) => [a.id, a]));
    const selectedAccounts = channelIds
      .map((id) => accountById.get(id))
      .filter((account) => account !== undefined);
    const instagramIds = selectedAccounts
      .filter((account) => account.platform === SocialPlatform.Instagram)
      .map((account) => account.id);

    const instagramOnly =
      context.withInstagramExtras !== false &&
      selectedAccounts.length === 1 &&
      selectedAccounts[0].platform === SocialPlatform.Instagram
        ? selectedAccounts[0]
        : null;

    const [
      metrics,
      postRows,
      currentCounts,
      previousCounts,
      followerData,
      extras,
    ] = await Promise.all([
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
      context.withFollowers === false
        ? Promise.resolve<RangeFollowersResult>({
            channels: channelIds.map((id) => ({
              connectedAccountId: id,
              days: 0,
              atStart: null,
              now: null,
            })),
            total: null,
            series: [],
            growth: [],
            growthChannelIds: [],
          })
        : this.metrics.getRangeFollowers(
            workspaceId,
            {
              current: view.current,
              previous: view.previous,
              channelIds,
              growthChannelIds: instagramIds,
              context: { timeZone: context.timeZone, now: context.now },
            },
            userId,
          ),
      instagramOnly
        ? this.metrics.getInstagramRangeExtras({
            outstandAccountIds: [instagramOnly.outstandAccountId],
            current: currentRange,
            previous: previousRange,
            now: context.now,
          })
        : Promise.resolve(null),
    ]);

    // Instagram's stored number is views, not impressions (T-366). They are
    // never added together (ADR-169 addendum, point 5): only-Instagram shows
    // Views, a mixed selection leaves Instagram out of Impressions.
    const isOnlyInstagramSelected =
      instagramIds.length > 0 &&
      instagramIds.length === selectedAccounts.length;
    const impressionsOf = (result: RangeMetricsAnswer["current"]) => {
      if (instagramIds.length === 0 || isOnlyInstagramSelected) {
        return result.totals.impressions;
      }
      const reported = result.channels.flatMap((channel) =>
        instagramIds.includes(channel.connectedAccountId) ||
        channel.impressions === null
          ? []
          : [channel.impressions],
      );
      return reported.length === 0
        ? null
        : reported.reduce((sum, n) => sum + n, 0);
    };

    const sumCounts = (counts: Map<ConnectedAccountId, number>) =>
      [...counts.values()].reduce((sum, n) => sum + n, 0);

    const summary: AnalyzeRangeSummary = {
      posts: postsMetric(sumCounts(currentCounts), sumCounts(previousCounts)),
      reach: relativeMetric(
        metrics.current.totals.reach,
        metrics.previous.totals.reach,
      ),
      impressions: relativeMetric(
        impressionsOf(metrics.current),
        impressionsOf(metrics.previous),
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
      impressionsLabel: isOnlyInstagramSelected ? "Views" : "Impressions",
      instagram: extras
        ? {
            status: extras.status,
            shares: relativeMetric(
              extras.current.shares,
              extras.previous.shares,
            ),
            saves: relativeMetric(extras.current.saves, extras.previous.saves),
            stories: relativeMetric(
              extras.current.storyViews,
              extras.previous.storyViews,
            ),
          }
        : null,
      followers: relativeMetric(
        followerData.total?.now ?? null,
        followerData.total?.previousNow ?? null,
      ),
      accounts: activeAccounts.length,
    };

    const followerRows: AnalyzeFollowerChannelRow[] = followerData.channels
      .flatMap((channel) => {
        const account = accountById.get(channel.connectedAccountId);
        if (!account) return [];
        const { atStart, now } = channel;
        const change = atStart === null || now === null ? null : now - atStart;
        return [
          {
            connectedAccountId: channel.connectedAccountId,
            platform: account.platform,
            accountHandle: account.handle,
            atStart,
            now,
            change,
            changePercent:
              change === null || atStart === null || atStart === 0
                ? null
                : Math.round((change / atStart) * 1000) / 10,
          },
        ];
      })
      .sort((a, b) => {
        if (a.now === null && b.now === null) return 0;
        if (a.now === null) return 1;
        if (b.now === null) return -1;
        return b.now - a.now;
      });
    const followers: AnalyzeFollowers = {
      channels: followerRows,
      series: followerData.series,
      growth:
        instagramIds.length === 0
          ? null
          : {
              days: followerData.growth,
              otherChannelsSelected:
                selectedAccounts.length > instagramIds.length,
            },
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
      postType: postTypeOf(row.platform, row.contentFormat),
      caption: row.caption,
      publishedAt: row.publishedAt,
      reach: row.reach,
      // An Instagram row stores 0 when no views were reported (T-366).
      impressions:
        row.platform === SocialPlatform.Instagram && row.impressions === 0
          ? null
          : row.impressions,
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
      followers,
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
