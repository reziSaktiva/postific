/** Domain-specific types for analytics. */
import type {
  ConnectedAccountId,
  PostId,
  SocialPlatform,
} from "@postific/shared";

/**
 * Periode agregasi `WorkspaceSnapshot` (domain-model.md BC-06). Hanya
 * dipakai di dalam domain analytics — belum ada BC lain yang
 * mengonsumsinya, jadi tetap di sini (bukan `packages/shared`) sampai ada
 * kebutuhan cross-domain nyata.
 */
export type SnapshotPeriod = "weekly" | "monthly";

/**
 * Ringkasan dashboard (T-042.2; layar Home dihapus T-315/ADR-168, kini dipakai MCP read tool) —
 * gabungan angka dari `AnalyticsWorkspaceSnapshot` (`totalPosts`,
 * `totalEngagements`, `avgEngagementRate`) dengan `activeAccounts`, yang
 * berasal dari domain `workspace` (cross-domain lewat `ActiveAccountsPort`
 * di `AnalyticsService`, bukan import Prisma/domain lain langsung —
 * AGENTS.md #7). Dikembalikan oleh `AnalyticsService.getDashboardSummary`;
 * `null` berarti belum ada snapshot untuk `period` ini sama sekali, dipakai
 * caller untuk merender empty state (T-042.4).
 */
export interface DashboardSummary {
  totalPosts: number;
  totalEngagements: number;
  avgEngagementRate: number;
  activeAccounts: number;
}

// `PostPerformanceRow` (T-043.1) DIPINDAHKAN ke
// `apps/web/src/domains/publishing/services/publishing.service.ts`
// (2026-09-18, temuan kritis Ridwan Architecture Reviewer — circular
// dependency `analytics` <-> `publishing`). Ikuti pola `CalendarPostItem`:
// tipe cross-domain didefinisikan langsung di service layer domain
// `publishing` yang memanggilnya, bukan di file `types.ts` terpisah.

/** Thresholds of the empty-Queue best-time suggestions (S-008, confirmed 2026-11-24). */
export const BEST_TIME_WINDOW_DAYS = 90;
export const BEST_TIME_MIN_POSTS_PER_BUCKET = 3;
export const BEST_TIME_MIN_POSTS_PER_ACCOUNT = 10;
export const BEST_TIME_SUGGESTIONS_PER_ACCOUNT = 3;
export const BEST_TIME_LOOKAHEAD_DAYS = 7;

/** One published post of one account, with its stored metrics (T-291). */
export interface BestTimeSample {
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  publishedAt: Date;
  engagementRate: number;
  reach: number;
}

/** Weekday 0 = Sunday ... 6 = Saturday, hour 0-23, both in the display timezone. */
export interface BestTimeBucket {
  weekday: number;
  hour: number;
  postCount: number;
  medianEngagementRate: number;
  medianReach: number;
}

export interface BestTimeSlot {
  /** Upcoming instant (start of the local hour) within the lookahead window. */
  slotAt: Date;
  weekday: number;
  hour: number;
  /** 1 = best bucket of the account. */
  rank: number;
  medianEngagementRate: number;
  medianReach: number;
  postCount: number;
}

export interface AccountBestTimeSuggestions {
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  /** Ordered by time ascending; at most the requested limit. */
  slots: BestTimeSlot[];
}

/**
 * Half-open instant range `[start, end)` for the Analyze range read model
 * (T-321, S-010). The caller (publishing) resolves calendar days in the user's
 * time zone (ADR-146) into these two instants; analytics itself knows no
 * time zone. `end` is exclusive: a post published exactly at `end` belongs to
 * the next range, so two adjacent ranges never count the same post twice.
 */
export interface AnalyticsInstantRange {
  start: Date;
  end: Date;
}

/**
 * Metric sums for one connected account over a range, straight from the
 * repository (T-321). `metricRows` is the number of published post targets of
 * the range that have a stored metric row; `0` means "no data", not zero reach.
 * `engagementRateSum` is the sum of the stored per-row rates so totals can be
 * re-averaged across channels.
 */
export interface RangeChannelMetricAggregate {
  connectedAccountId: ConnectedAccountId;
  metricRows: number;
  reach: number;
  /** `null` when no row of the range reports impressions (0 is not data). */
  impressions: number | null;
  likes: number;
  comments: number;
  /** Sum of the stored rates above 0 (a stored 0 is "not reported"). */
  engagementRateSum: number;
  /** Rows counted in `engagementRateSum`; defaults to `metricRows` when absent. */
  engagementRateRows?: number;
}

/**
 * Metric totals of a range. Every metric is `null` when no stored metric row
 * exists in the range ("No data yet", never 0). `engagementRate` is the mean
 * of the stored per-post rates (decimal, `0.065` = 6.5%), as Analyze computes
 * it today. `likes` is shown as "Reactions" (ADR-169).
 */
export interface RangeMetricTotals {
  metricRows: number;
  reach: number | null;
  impressions: number | null;
  likes: number | null;
  comments: number | null;
  engagementRate: number | null;
}

export interface RangeChannelMetricTotals extends RangeMetricTotals {
  connectedAccountId: ConnectedAccountId;
}

export interface RangeMetricsResult {
  totals: RangeMetricTotals;
  /** One entry per channel that has at least one metric row in the range. */
  channels: RangeChannelMetricTotals[];
}

/** Current and previous range metrics in one answer (T-321). */
export interface RangeMetricsAnswer {
  current: RangeMetricsResult;
  previous: RangeMetricsResult;
}

/**
 * One published post target in a range with its stored metrics (T-321): a
 * post sent to three channels gives three rows (ADR-136). Metric fields are
 * `null` when no metric row exists yet for the post and channel.
 */
export interface RangePostMetricRow {
  postId: PostId;
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  caption: string;
  publishedAt: Date;
  reach: number | null;
  impressions: number | null;
  likes: number | null;
  comments: number | null;
  engagementRate: number | null;
  /** Stored format of the post target ("post", "reel", "story", "pin"); `null` when unknown. */
  contentFormat: string | null;
}

/** The capped per post and channel rows of a range (T-321, S-010). */
export interface RangePostRows {
  /** Newest first, at most `RANGE_POST_ROWS_LIMIT`. */
  rows: RangePostMetricRow[];
  /** `true` when the range holds more rows than were returned. */
  truncated: boolean;
}

/** Midnight UTC of the calendar day of `date` (the key of a daily follower row, T-330). */
export function toUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/** Instagram numbers of one range, summed over the accounts that report them (T-332). */
export interface InstagramExtrasTotals {
  /** `null` when no account reports the number (0 is data, absent is not). */
  shares: number | null;
  saves: number | null;
  /** Views of Instagram Stories. */
  storyViews: number | null;
}

/**
 * Shares, saves and story views of the current and the previous range, read
 * live from Outstand (T-332, IL-D06). `unavailable` means a read failed, so no
 * number is shown instead of a partial sum.
 */
export interface InstagramRangeExtras {
  status: "ok" | "unavailable";
  current: InstagramExtrasTotals;
  previous: InstagramExtrasTotals;
}

/**
 * Inclusive range of calendar days, as "YYYY-MM-DD" keys, for the Followers
 * read model (T-331). Daily follower rows are keyed by UTC day (T-330), so the
 * caller passes the day keys it resolved in the user's time zone and analytics
 * compares them as plain calendar days.
 */
export interface AnalyticsDayRange {
  startDate: string;
  endDate: string;
}

/**
 * Followers of one channel over the current range (T-331). `atStart` and `now`
 * are the first and the last stored count of the range, and are `null` while
 * the channel has fewer than two days of data in it ("No data yet", never 0).
 */
export interface RangeFollowerChannel {
  connectedAccountId: ConnectedAccountId;
  /** Distinct days with a stored count in the range. */
  days: number;
  atStart: number | null;
  now: number | null;
}

/** One stored daily count inside the current range. */
export interface RangeFollowerPoint {
  connectedAccountId: ConnectedAccountId;
  /** "YYYY-MM-DD". */
  day: string;
  followers: number;
}

/** Net change of the growth channels' followers on `day` against the day before. */
export interface RangeFollowerGrowthDay {
  day: string;
  net: number;
}

export interface RangeFollowersResult {
  /** One entry per requested channel, in the requested order. */
  channels: RangeFollowerChannel[];
  /**
   * Sum over the channels that have two days of data in the range; `null`
   * when none has ("No data yet"). `previousNow` is the sum of the last count
   * of the previous range for the same channels, `null` unless every one of
   * them has a count there.
   */
  total: {
    now: number;
    previousNow: number | null;
    includedChannelIds: ConnectedAccountId[];
  } | null;
  /** Stored counts of the current range, oldest day first. */
  series: RangeFollowerPoint[];
  /**
   * Net change per day over the growth channels (Instagram), only for days
   * on which every one of them has a count that day and the day before.
   */
  growth: RangeFollowerGrowthDay[];
  /** The growth channels that count (two days of data in the range). */
  growthChannelIds: ConnectedAccountId[];
}
