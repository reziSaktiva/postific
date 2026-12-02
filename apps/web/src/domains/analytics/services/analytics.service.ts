import type {
  ConnectedAccountId,
  FetchInstagramRangeMetricsResult,
  PostId,
  UserId,
  WorkspaceId,
} from "@postific/shared";
import type {
  IAnalyticsRepository,
  PostMetricsRecord,
  WorkspaceSnapshotRecord,
} from "../repositories/analytics.repository";
import {
  buildRangeFollowers,
  buildRangeMetricsResult,
  dayKeyInZone,
  dayKeyToUtcDate,
  nextDayKey,
  previousDayKey,
} from "../range-metrics";
import type {
  AnalyticsDayRange,
  AnalyticsInstantRange,
  DashboardSummary,
  InstagramExtrasTotals,
  InstagramRangeExtras,
  RangeFollowersResult,
  RangeMetricsAnswer,
  RangePostRows,
  SnapshotPeriod,
} from "../types";

/**
 * Port lokal untuk cross-domain `analytics` → `workspace` (T-042.2,
 * AGENTS.md #7) — implementation detail `AnalyticsService`, bukan kontrak
 * publik domain `analytics`. Sengaja TIDAK `export` supaya tidak ikut
 * ke-export ulang lewat barrel `index.ts` (`export *`) — pola identik dengan
 * `ScheduledCountsPort` di `WorkspaceService` (`domains/workspace/services/
 * workspace.service.ts`). Caller (composition root Server Action, dan fake
 * port di test) cukup passing object/instance yang bentuknya cocok secara
 * struktural — `WorkspaceService` konkret TIDAK boleh diimport ke file ini.
 */
interface ActiveAccountsPort {
  countActiveConnectedAccounts(
    workspaceId: WorkspaceId,
    userId: UserId,
  ): Promise<number>;
}

/**
 * Local port for the live Instagram read (T-332): the Outstand adapter
 * satisfies it structurally and the composition root supplies it. Domain code
 * never imports the HTTP client.
 */
interface InstagramRangeMetricsPort {
  fetchInstagramRangeMetrics(
    outstandAccountId: string,
    range: { since: number; until: number },
  ): Promise<FetchInstagramRangeMetricsResult>;
}

const NO_EXTRAS: InstagramExtrasTotals = {
  shares: null,
  saves: null,
  storyViews: null,
};

function sumReported(values: (number | null)[]): number | null {
  const reported = values.filter((value): value is number => value !== null);
  return reported.length === 0
    ? null
    : reported.reduce((sum, value) => sum + value, 0);
}

function sumExtras(
  results: FetchInstagramRangeMetricsResult[],
): InstagramExtrasTotals {
  return {
    shares: sumReported(results.map((r) => r.shares)),
    saves: sumReported(results.map((r) => r.saves)),
    storyViews: sumReported(results.map((r) => r.storyViews)),
  };
}

export class AnalyticsService {
  constructor(
    private readonly repository: IAnalyticsRepository,
    private readonly activeAccounts?: ActiveAccountsPort,
    private readonly instagram?: InstagramRangeMetricsPort,
  ) {}

  /**
   * Shares, saves and story views of Instagram accounts for the current and
   * the previous range, read live from Outstand (T-332; analytics is pull
   * based, IL-D06, and nothing is stored). Ranges are the instants resolved
   * by the caller; an end in the future is cut at `now`. One failed read gives
   * `unavailable` with no numbers, never a sum over some of the accounts.
   */
  async getInstagramRangeExtras(input: {
    outstandAccountIds: string[];
    current: AnalyticsInstantRange;
    previous: AnalyticsInstantRange;
    now: Date;
  }): Promise<InstagramRangeExtras> {
    if (input.outstandAccountIds.length === 0) {
      return { status: "ok", current: NO_EXTRAS, previous: NO_EXTRAS };
    }
    if (!this.instagram) {
      throw new Error(
        "AnalyticsService.getInstagramRangeExtras requires an InstagramRangeMetricsPort — none was provided to the constructor.",
      );
    }
    const port = this.instagram;
    const toUnix = (range: AnalyticsInstantRange) => ({
      since: Math.floor(range.start.getTime() / 1000),
      until: Math.floor(
        Math.min(range.end.getTime(), input.now.getTime()) / 1000,
      ),
    });
    // A range that starts after now holds no past day: nothing to read, which
    // is "No data yet", not a failed read.
    const read = (range: AnalyticsInstantRange) => {
      const window = toUnix(range);
      if (window.since >= window.until) {
        return Promise.resolve<FetchInstagramRangeMetricsResult[]>([]);
      }
      return Promise.all(
        input.outstandAccountIds.map((id) =>
          port.fetchInstagramRangeMetrics(id, window),
        ),
      );
    };
    try {
      const [current, previous] = await Promise.all([
        read(input.current),
        read(input.previous),
      ]);
      return {
        status: "ok",
        current: sumExtras(current),
        previous: sumExtras(previous),
      };
    } catch (error) {
      // Config, outage and a changed response shape all look the same on the
      // page ("Couldn't load"), so the cause goes to the server log.
      console.error(
        "analytics: live Instagram read failed",
        input.outstandAccountIds,
        error,
      );
      return { status: "unavailable", current: NO_EXTRAS, previous: NO_EXTRAS };
    }
  }

  /**
   * Batch varian `getPostMetrics` (T-033.1, Calendar view — popover metrik
   * post Published, KSP-02-F08). Dikonsumsi lintas domain oleh
   * `PublishingService` lewat port lokal (`PostMetricsPort`, pola sama
   * `ScheduledCountsPort`/`ActiveAccountsPort`) supaya Calendar tidak
   * query metrik satu post per satu (N+1). Skip query kalau tidak ada
   * post yang perlu dicari metriknya.
   */
  async getPostMetricsByPosts(
    postIds: PostId[],
    actingUserId?: UserId,
  ): Promise<Map<PostId, PostMetricsRecord[]>> {
    if (postIds.length === 0) {
      return new Map();
    }

    const rows = await this.repository.findMetricsByPosts(
      postIds,
      actingUserId,
    );
    const grouped = new Map<PostId, PostMetricsRecord[]>();
    for (const row of rows) {
      const existing = grouped.get(row.postId);
      if (existing) {
        existing.push(row);
      } else {
        grouped.set(row.postId, [row]);
      }
    }
    return grouped;
  }

  /**
   * Ringkasan analytics workspace untuk Dashboard (T-042.2). Null berarti
   * belum ada snapshot untuk `period` ini sama sekali — caller (Server
   * Component) merender empty state (T-042.4), bukan angka nol.
   */
  async getWorkspaceSnapshot(
    workspaceId: WorkspaceId,
    period: SnapshotPeriod,
  ): Promise<WorkspaceSnapshotRecord | null> {
    return this.repository.findLatestWorkspaceSnapshot(workspaceId, period);
  }

  /**
   * Ringkasan dashboard (T-042.2; layar Home dihapus T-315/ADR-168, kini dipakai MCP read tool):
   * `totalPosts`, `totalEngagements`, `avgEngagementRate` dari snapshot
   * workspace + `activeAccounts` dari `workspace` (via `ActiveAccountsPort`).
   * Null berarti belum ada snapshot untuk `period` ini sama sekali — caller
   * merender empty state (T-042.4) tanpa memanggil `activeAccounts` sama
   * sekali (menghindari query akun yang tidak akan ditampilkan).
   */
  async getDashboardSummary(
    workspaceId: WorkspaceId,
    period: SnapshotPeriod,
    userId: UserId,
  ): Promise<DashboardSummary | null> {
    const snapshot = await this.repository.findLatestWorkspaceSnapshot(
      workspaceId,
      period,
      userId,
    );
    if (!snapshot) {
      return null;
    }

    if (!this.activeAccounts) {
      throw new Error(
        "AnalyticsService.getDashboardSummary requires an ActiveAccountsPort — none was provided to the constructor.",
      );
    }

    const activeAccounts =
      await this.activeAccounts.countActiveConnectedAccounts(
        workspaceId,
        userId,
      );

    return {
      totalPosts: snapshot.totalPosts,
      totalEngagements: snapshot.totalEngagements,
      avgEngagementRate: snapshot.avgEngagementRate,
      activeAccounts,
    };
  }

  /**
   * Metric totals for the current and the previous range in one answer
   * (T-321, S-010 Analyze range read model): workspace totals plus one entry
   * per channel with data. Both ranges are half-open instant ranges already
   * resolved by the caller in the user's time zone. Empty `channelIds` means
   * no channel is selected, so there is nothing to read and no query runs.
   * A range without metric rows has `null` metrics, never 0.
   */
  async getRangeMetrics(
    workspaceId: WorkspaceId,
    input: {
      current: AnalyticsInstantRange;
      previous: AnalyticsInstantRange;
      channelIds: ConnectedAccountId[];
    },
    actingUserId: UserId,
  ): Promise<RangeMetricsAnswer> {
    if (input.channelIds.length === 0) {
      const empty = buildRangeMetricsResult([]);
      return { current: empty, previous: empty };
    }
    const [current, previous] = await Promise.all([
      this.repository.findRangeChannelAggregates(
        workspaceId,
        input.current,
        input.channelIds,
        actingUserId,
      ),
      this.repository.findRangeChannelAggregates(
        workspaceId,
        input.previous,
        input.channelIds,
        actingUserId,
      ),
    ]);
    return {
      current: buildRangeMetricsResult(current),
      previous: buildRangeMetricsResult(previous),
    };
  }

  /**
   * Followers of the current range with the previous range for the change
   * (T-331, S-010 Phase B), from the stored daily counts. Both ranges are
   * inclusive day keys resolved by the caller in the user's time zone.
   * `growthChannelIds` are the channels whose day-to-day net change is wanted
   * (Instagram). One query covers both ranges plus the day before the current
   * one, which growth needs for its first day.
   */
  async getRangeFollowers(
    workspaceId: WorkspaceId,
    input: {
      current: AnalyticsDayRange;
      previous: AnalyticsDayRange;
      channelIds: ConnectedAccountId[];
      growthChannelIds: ConnectedAccountId[];
      /**
       * The user's time zone and now. Rows are keyed by UTC day and the range
       * by the user's day, so the query is one UTC day wider on each side and
       * each row is placed on the user's day of its capture. Also decides
       * whether a channel's capture has stopped.
       */
      context?: { timeZone: string; now: Date };
    },
    actingUserId: UserId,
  ): Promise<RangeFollowersResult> {
    const { context, ...rest } = input;
    const zone = context
      ? {
          timeZone: context.timeZone,
          todayKey: dayKeyInZone(context.now, context.timeZone),
        }
      : {};
    if (input.channelIds.length === 0) {
      return buildRangeFollowers({ ...rest, ...zone, rows: [] });
    }
    const dayBefore = previousDayKey(input.current.startDate);
    const sinceKey =
      input.previous.startDate < dayBefore
        ? input.previous.startDate
        : dayBefore;
    const rows = await this.repository.findDailyFollowerCounts(
      workspaceId,
      input.channelIds,
      {
        sinceDay: dayKeyToUtcDate(
          context ? previousDayKey(sinceKey) : sinceKey,
        ),
        untilDay: dayKeyToUtcDate(
          context ? nextDayKey(input.current.endDate) : input.current.endDate,
        ),
      },
      actingUserId,
    );
    return buildRangeFollowers({ ...rest, ...zone, rows });
  }

  /**
   * Per post and channel rows of a range with their stored metrics (T-321,
   * S-010), newest first. A post without a metric row yet has `null` metrics.
   * Capped; `truncated` is `true` when older rows were left out.
   */
  async getRangePostRows(
    workspaceId: WorkspaceId,
    input: { range: AnalyticsInstantRange; channelIds: ConnectedAccountId[] },
    actingUserId: UserId,
  ): Promise<RangePostRows> {
    if (input.channelIds.length === 0) {
      return { rows: [], truncated: false };
    }
    return this.repository.findRangePostRows(
      workspaceId,
      input.range,
      input.channelIds,
      actingUserId,
    );
  }

  /**
   * `getPostPerformance` (T-043.1) DIPINDAHKAN ke `PublishingService`
   * (2026-09-18, Ridwan Architecture Reviewer — temuan kritis circular
   * dependency `analytics` <-> `publishing`). Domain `publishing` SUDAH
   * lebih dulu memanggil `analytics` lewat `PostMetricsPort` (T-033.1,
   * `listCalendarPosts`/`getHistoryById`) — port lokal `PublishingHistoryPort`
   * yang tadinya ada di sini membuat dependency dua arah, melanggar
   * `application-layer.md` ("tidak ada circular dependency antar Bounded
   * Context"). Lihat `PublishingService.getPostPerformance` untuk logic
   * (join metrik + caption/akun) yang sekarang hidup di domain `publishing`,
   * satu arah `publishing -> analytics` lewat `PostMetricsPort` yang sudah
   * ada (reuse `getPostMetricsByPosts`, method di bawah).
   */
}
