import type {
  ConnectedAccountId,
  PostId,
  PostMetricsId,
  SocialPlatform,
  UserId,
  WorkspaceId,
  WorkspaceSnapshotId,
} from "@postific/shared";
import type {
  AnalyticsInstantRange,
  BestTimeSample,
  RangeChannelMetricAggregate,
  RangePostRows,
  SnapshotPeriod,
} from "../types";

export interface PostMetricsRecord {
  id: PostMetricsId;
  postId: PostId;
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number | null;
  engagementRate: number;
  fetchedAt: Date;
}

export interface WorkspaceSnapshotRecord {
  id: WorkspaceSnapshotId;
  workspaceId: WorkspaceId;
  period: SnapshotPeriod;
  periodStart: Date;
  periodEnd: Date;
  totalPosts: number;
  totalReach: number;
  totalEngagements: number;
  avgEngagementRate: number;
  topPostId: PostId | null;
  createdAt: Date;
}

/** Input upsert satu baris metrik post (T-041.2/T-041.5). */
export interface UpsertPostMetricInput {
  postId: PostId;
  connectedAccountId: ConnectedAccountId;
  platform: SocialPlatform;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  clicks: number | null;
  engagementRate: number;
  fetchedAt: Date;
}

/** Input upsert satu snapshot agregat workspace (T-041.4/T-041.5). */
export interface UpsertWorkspaceSnapshotInput {
  workspaceId: WorkspaceId;
  period: SnapshotPeriod;
  periodStart: Date;
  periodEnd: Date;
  totalPosts: number;
  totalReach: number;
  totalEngagements: number;
  avgEngagementRate: number;
  topPostId: PostId | null;
}

/** Input upsert satu hitungan follower harian per akun (T-330). */
export interface UpsertDailyFollowerCountInput {
  workspaceId: WorkspaceId;
  connectedAccountId: ConnectedAccountId;
  /** UTC calendar day (midnight UTC). */
  day: Date;
  followersCount: number;
  capturedAt: Date;
}

export interface DailyFollowerCountRecord {
  workspaceId: WorkspaceId;
  connectedAccountId: ConnectedAccountId;
  day: Date;
  followersCount: number;
  capturedAt: Date;
}

/**
 * Repository interface — implementation (Prisma) lives in
 * src/lib/repositories/analytics.
 *
 * T-040 (skeleton) hanya menyediakan read path yang dipakai kontrak
 * `AnalyticsService` di `application-layer.md` (`getPostMetricsByPosts`,
 * `getWorkspaceSnapshot`). T-041 menambah write path untuk ingestion
 * (`upsertPostMetrics`, `upsertWorkspaceSnapshot`, JOB-04) — keduanya WAJIB
 * upsert (bukan insert biasa) supaya ingestion ulang periode/post yang sama
 * tidak menggandakan angka (idempotensi, T-041.5).
 */
export interface IAnalyticsRepository {
  /**
   * Metrik per post, beberapa sekaligus (T-033.1, Calendar view — popover
   * metrik post Published, KSP-02-F08). Dipakai lewat `getPostMetricsByPosts`
   * supaya caller lintas domain (`PublishingService`, via port lokal) tidak
   * N+1 query satu post per item Calendar. Returns flat array (bukan
   * grouped) — pengelompokan per `postId` jadi tanggung jawab
   * `AnalyticsService.getPostMetricsByPosts`.
   *
   * `actingUserId` opsional (T-017 RLS adoption) — kalau diisi, query
   * dibungkus `withCurrentUser` supaya RLS policy `analytics_post_metrics`
   * (EXISTS-join via `publishing_posts.post_id`) aktif.
   *
   * **Catatan T-017 (2026-10-22):** varian single-post `findMetricsByPost`
   * sempat ada di sini tapi dihapus — review PR #190 menemukan method itu
   * (dan `AnalyticsService.getPostMetrics`) tidak punya caller produksi sama
   * sekali (T-043 sudah dipindah ke jalur ini, varian batch, sejak refactor
   * circular-dependency `publishing`↔`analytics`); mempertahankannya dengan
   * `actingUserId` opsional hanya menambah jalur fail-open yang tidak pernah
   * dites lewat pemakaian nyata. Kalau butuh metrik satu post lagi nanti,
   * panggil varian batch ini dengan array satu elemen.
   */
  findMetricsByPosts(
    postIds: PostId[],
    actingUserId?: UserId,
  ): Promise<PostMetricsRecord[]>;

  /**
   * Snapshot workspace terbaru untuk `period` tertentu (`periodStart`
   * paling akhir). Null kalau belum ada snapshot untuk period tsb —
   * dipakai Application Service untuk membedakan "belum ada data metrik
   * sama sekali" (empty state, T-042.4) dari data kosong secara sah.
   */
  findLatestWorkspaceSnapshot(
    workspaceId: WorkspaceId,
    period: SnapshotPeriod,
    actingUserId?: UserId,
  ): Promise<WorkspaceSnapshotRecord | null>;

  /**
   * Published posts of a workspace with stored metrics, one sample per
   * (post, account), publish time within `[since, until]` (T-291, S-008
   * best-time suggestions). Posts without a metric row are not returned.
   */
  findBestTimeSamples(
    workspaceId: WorkspaceId,
    window: { since: Date; until: Date },
    actingUserId?: UserId,
  ): Promise<BestTimeSample[]>;

  /**
   * Metric sums per connected account for published posts whose publish time
   * is within `[range.start, range.end)` (T-321, S-010 Analyze range read
   * model). Metric rows are joined to published post targets of the workspace
   * (post status `published`/`imported`, not soft-deleted, target `published`),
   * limited to `channelIds`. Only channels with at least one metric row are
   * returned. Computed live in SQL, no rollup table (ADR-169 decision 9).
   * `actingUserId` is required (RLS): the query always runs in `withCurrentUser`.
   */
  findRangeChannelAggregates(
    workspaceId: WorkspaceId,
    range: AnalyticsInstantRange,
    channelIds: ConnectedAccountId[],
    actingUserId: UserId,
  ): Promise<RangeChannelMetricAggregate[]>;

  /**
   * One row per published post target in `[range.start, range.end)` (post and
   * channel, ADR-136), newest first, left-joined to stored metrics so a post
   * not yet ingested still appears with `null` metrics (T-321, S-010). At
   * most `RANGE_POST_ROWS_LIMIT` rows; `truncated` says when the range holds
   * more (the caller must tell the user, never drop rows silently).
   */
  findRangePostRows(
    workspaceId: WorkspaceId,
    range: AnalyticsInstantRange,
    channelIds: ConnectedAccountId[],
    actingUserId: UserId,
  ): Promise<RangePostRows>;

  /**
   * Upsert satu baris metrik post per (postId, connectedAccountId) —
   * dipanggil `AnalyticsIngestionUseCase` (T-041.2) per target post yang
   * di-fetch dari `IOutstandAdapter.fetchPostMetrics`. Idempoten: panggilan
   * berulang dengan input yang sama menghasilkan baris yang identik (bukan
   * baris baru).
   *
   * `actingUserId` (RLS) — job JOB-04 tidak punya sesi Better Auth.
   * Caller (handler) me-resolve Owner workspace lalu meneruskannya supaya
   * tulis melewati `withCurrentUser`.
   */
  upsertPostMetrics(
    input: UpsertPostMetricInput,
    actingUserId: UserId,
  ): Promise<PostMetricsRecord>;

  /**
   * Upsert satu snapshot agregat workspace per (workspaceId, period,
   * periodStart) — dipanggil `AnalyticsIngestionUseCase` (T-041.4).
   * Idempoten lewat unique constraint `[workspaceId, period, periodStart]`
   * yang sudah ada sejak T-040 (schema.prisma).
   */
  upsertWorkspaceSnapshot(
    input: UpsertWorkspaceSnapshotInput,
    actingUserId: UserId,
  ): Promise<WorkspaceSnapshotRecord>;

  /**
   * T-330 (S-010) — write the follower count of one account for one UTC day.
   * Unique on (account, day): the same day again overwrites the count (the
   * latest count of the day wins) and keeps the first `capturedAt`, it never
   * adds a row. Rows are never
   * deleted here: a disconnected account just stops being written.
   */
  upsertDailyFollowerCount(
    input: UpsertDailyFollowerCountInput,
    actingUserId: UserId,
  ): Promise<DailyFollowerCountRecord>;

  /**
   * T-330 (S-010) — stored counts of the given accounts with `day` in
   * `[sinceDay, untilDay]` (inclusive), oldest first. Read path for T-331.
   */
  findDailyFollowerCounts(
    workspaceId: WorkspaceId,
    connectedAccountIds: ConnectedAccountId[],
    range: { sinceDay: Date; untilDay: Date },
    actingUserId: UserId,
  ): Promise<DailyFollowerCountRecord[]>;
}
