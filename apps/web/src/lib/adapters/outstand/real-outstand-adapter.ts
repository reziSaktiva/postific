import {
  ContentFormat,
  SocialPlatform,
  type ConnectAccountInput,
  type ConnectAccountResult,
  type ConnectCallbackInput,
  type ConnectedAccountData,
  type ConfirmFacebookPagesInput,
  type ConfirmFacebookPagesResult,
  type FacebookPendingPage,
  type FetchCommentsResult,
  type ListPendingFacebookPagesInput,
  type ListPendingFacebookPagesResult,
  type InboxCommentData,
  type FetchPostMetricsResult,
  type FetchInstagramRangeMetricsResult,
  type FetchWorkspaceMetricsResult,
  type ImportedPostData,
  type ImportJobOutcome,
  type ImportPostsInput,
  type ImportJobHandle,
  type IOutstandAdapter,
  type OutstandMetricsPeriod,
  type FetchAllPostIdMappingsResult,
  type OutstandPostIdMapping,
  type OutstandPostMediaInput,
  type OutstandPostTargetInput,
  type OutstandPostTargetStatus,
  type PinterestBoard,
  type PostTargetOutcome,
  type PublishNowOutstandPostInput,
  type PublishNowOutstandPostResult,
  type ReplyToCommentResult,
  type ScheduleOutstandPostInput,
  type ScheduleOutstandPostResult,
  type UploadMediaWorkingCopyInput,
  type UploadMediaWorkingCopyResult,
} from "@postific/shared";
import {
  OutstandHttpClient,
  type OutstandHttpClientOptions,
} from "./outstand-http-client";
import { OutstandIntegrationError } from "./outstand-integration-error";
import { parseBase64UrlJson } from "./connect-state";

/**
 * Real `OutstandAdapter` — implementasi HTTP client sungguhan dari
 * `IOutstandAdapter` (T-025), dipasang oleh factory `getOutstandAdapter()`
 * (`./index.ts`) — `OUTSTAND_API_KEY` wajib (ADR-119; tanpa key factory
 * throw, tidak ada fallback Fake di jalur produksi).
 *
 * **CATATAN PENTING (update 2026-09-23):** Sesi sebelumnya menulis file ini
 * berdasarkan TEBAKAN best-effort (base URL/endpoint/shape belum pernah
 * dibaca dari dokumentasi Outstand asli). Sesi ini mengoreksi seluruh
 * path/shape di bawah terhadap OpenAPI spec RESMI Outstand
 * (`https://api.outstand.so/v1/{posts,social-accounts,media}/openapi.json`,
 * diambil 2026-09-23) — setiap method yang sudah diverifikasi menandainya
 * eksplisit di docstring masing-masing ("diverifikasi terhadap OpenAPI spec
 * resmi Outstand").
 *
 * **GAP YANG MASIH TERBUKA (belum bisa diperbaiki tanpa keputusan
 * arsitektur/ADR baru dari King Rezi — lihat laporan sesi 2026-09-23):**
 *
 * 1. ~~`connectAccount`/`exchangeConnectCode` (ADR-105)~~ — **DISELESAIKAN
 *    ADR-112 (2026-09-23, amandemen ADR-105) untuk single-page account.**
 *    Outstand redirect balik dengan `account_id`/`network_unique_id`/
 *    `username` langsung (bukan `code`) — `resolveConnectCallback` di
 *    bawah sekarang mengimplementasikan ini (murni validasi/normalisasi,
 *    TANPA network call). Platform multi-halaman (Facebook, KI-070) TETAP
 *    di luar scope method ini — `resolveConnectCallback` throw eksplisit
 *    kalau dipanggil untuk `SocialPlatform.Facebook`. **DISELESAIKAN
 *    TERPISAH ADR-115/ADR-116 (2026-09-24)** lewat 2 method baru
 *    `listPendingFacebookPages`/`confirmFacebookPagesConnection` (flow
 *    session-token + page-picker, `GET/POST
 *    /v1/social-accounts/pending/{sessionToken}[/finalize]`) — lihat
 *    implementasi keduanya di bawah.
 * 2. ~~`fetchComments`/`replyToComment` (JOB-03/T-054)~~ — **DISELESAIKAN
 *    ADR-113 (2026-09-24, redesain KI-068).** Kontrak `IOutstandAdapter`
 *    sekarang men-scope kedua method per POST (`outstandPostId` wajib),
 *    cocok dengan API resmi Outstand (`GET/POST /v1/posts/{id}/replies`) —
 *    lihat implementasi kedua method di bawah.
 * 3. ~~Platform-specific overrides (Story/Reel/Pin, ADR-039)~~ —
 *    **DISELESAIKAN (ADR-114, 2026-09-24, resolusi KI-069; Pinterest
 *    `board_id` menyusul menutup KI-072, ADR baru dicatat Gibran Project
 *    Manager).** `OutstandPostTargetInput` sekarang membawa `platform` per
 *    target, jadi `buildPostRequestBody` di bawah bisa membentuk top-level
 *    key BERNAMA NETWORK (`instagram`/`facebook`/`pinterest`/dst) untuk
 *    override format. Instagram Story dan Facebook Story/Reel sudah
 *    dikirim (field-nya sudah ada di domain kita). Pinterest `board_id`
 *    (wajib di API Outstand) sekarang dikirim KALAU
 *    `platformOptions.boardId` non-kosong (diisi UI board-picker Draft
 *    Editor). Satu create-post hanya boleh memuat SATU akun Pinterest:
 *    body hanya punya satu key `pinterest.board_id`, dan board itu milik
 *    satu akun. Tanpa `boardId`, atau kalau ada lebih dari satu akun
 *    Pinterest, call ditolak sebelum request dikirim — akun tidak masuk
 *    ke `accounts` tanpa `board_id`.
 */
export interface RealOutstandAdapterOptions extends OutstandHttpClientOptions {
  /**
   * Origin absolut aplikasi kita sendiri (`BETTER_AUTH_URL`) — dibutuhkan
   * `connectAccount` untuk membentuk `redirectUri` callback
   * (`/api/integrations/outstand/callback`) yang dikirim ke Outstand
   * sebagai bagian request OAuth authorize URL. Diinjeksi dari luar (bukan
   * baca `process.env` langsung di file ini) supaya adapter ini tetap
   * murni/testable (T-025.7) — factory (`./index.ts`) yang bertanggung
   * jawab menyuplai nilai dari `getServerEnv()`.
   */
  appOrigin: string;
  /**
   * Outstand Organization ID — dibutuhkan `connectAccount()` untuk membentuk
   * redirect URL OAuth resmi
   * (`https://www.outstand.so/app/api/socials/{network}/{orgId}`).
   * `undefined`/kosong → `connectAccount()` throw `OutstandIntegrationError`
   * (bukan silent fallback ke URL yang salah). Sejak ADR-112,
   * `resolveConnectCallback()` (langkah 2) sudah tidak butuh env tambahan
   * — mengisi `orgId` di sini SUDAH cukup untuk alur connect account
   * single-page selesai (tidak berlaku untuk Facebook Pages, KI-070).
   */
  orgId?: string;
}

const CONNECT_CALLBACK_PATH = "/api/integrations/outstand/callback";

/**
 * Mapping `SocialPlatform` (vocabulary internal) → nama network Outstand
 * (dipakai path `connectAccount` dan — begitu kontrak punya field
 * `platform` per target — top-level key request `POST /v1/posts`).
 * Diverifikasi terhadap OpenAPI spec resmi: hanya `x` (Twitter) yang beda
 * dari nilai enum kita (`twitter`); sisanya sama persis.
 */
function toOutstandNetwork(platform: SocialPlatform): string {
  return platform === SocialPlatform.Twitter ? "x" : platform;
}

/** Base64url JSON encode — pasangan `parseBase64UrlJson` (`connect-state.ts`), dipakai untuk membentuk `state` OAuth. */
function encodeState(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/** Normalisasi status per-akun dari response Outstand (`get-post-details`) ke enum domain `pending|published|failed`. */
function normalizeTargetStatus(raw: unknown): OutstandPostTargetStatus {
  const value = typeof raw === "string" ? raw.toLowerCase() : "";
  if (
    ["published", "success", "succeeded", "complete", "completed"].includes(
      value,
    )
  ) {
    return "published";
  }
  if (["failed", "error", "rejected"].includes(value)) {
    return "failed";
  }
  return "pending";
}

function toDateOrNull(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function toNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** A reported count as an integer, or `null` when absent (never 0 by default). */
function toNullableCount(
  value: unknown,
  field = "followers_count",
): number | null {
  // A numeric string ("1234") is coerced; a float is rounded; anything else is
  // "not reported" and logged when a value was present, so it is not silent.
  const parsed =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof parsed === "number" && Number.isFinite(parsed) && parsed >= 0) {
    return Math.round(parsed);
  }
  if (value !== undefined && value !== null) {
    console.warn(`outstand: ${field} present but not a count`, value);
  }
  return null;
}

/**
 * Satu-satunya aturan total engagement per akun (T-333, ADR-169 addendum 7).
 * Facebook (Meta) mengembalikan `post_engagements` dan TIDAK mengembalikan
 * likes/comments/shares, jadi untuk Facebook hanya `post_engagements` yang
 * dipakai — menjumlahkan field lain akan dobel-hitung. Network lain memakai
 * penjumlahan likes/comments/shares/reposts/quotes seperti sebelumnya.
 * Jika `network` tidak ada di response, bentuk `post_engagements` dianggap
 * Facebook (shape-based fallback).
 */
function sumAccountEngagements(
  engagement: Record<string, unknown>,
  network: string | null,
): number {
  const isFacebookShape =
    network === "facebook" ||
    (network === null && typeof engagement.post_engagements === "number");
  if (isFacebookShape) {
    return toNumber(engagement.post_engagements);
  }
  return (
    toNumber(engagement.likes) +
    toNumber(engagement.comments) +
    toNumber(engagement.shares) +
    toNumber(engagement.reposts) +
    toNumber(engagement.quotes)
  );
}

/**
 * Kolom `AnalyticsPostMetric.engagementRate` adalah `Decimal(5,4)` — baseline
 * (`database-strategy.md` baris 421) mendefinisikannya sebagai **dihitung**
 * `(likes + comments + shares) / reach`, bukan dibaca mentah dari field API
 * eksternal mana pun. `aggregated_metrics.average_engagement_rate` Outstand
 * sengaja TIDAK dipakai langsung di sini: skalanya tidak terkonfirmasi
 * (dugaan kuat persen 0–100 untuk sebagian post/platform, bukan pecahan
 * 0–1) dan tidak konsisten — lihat bug QA (akun Instagram nyata
 * `eH82r`, PR #152): nilai mentah ≥10 menyebabkan
 * `PrismaClientKnownRequestError: numeric field overflow` di
 * `analyticsPostMetric.upsert()`. Menghitung sendiri dari total mentah
 * (sama seperti `AnalyticsWorkspaceSnapshot.avgEngagementRate`, yang tidak
 * pernah overflow) membuat field API itu tidak relevan lagi untuk path ini.
 * `clamp` di bawah tetap dipasang sebagai defense-in-depth kalau rasio hasil
 * perhitungan sendiri tetap anomali (mis. reach yang dilaporkan API jauh
 * lebih kecil dari total engagement).
 */
function computeEngagementRate(
  likes: number,
  comments: number,
  shares: number,
  reach: number,
): number {
  if (reach <= 0) return 0;
  const raw = (likes + comments + shares) / reach;
  return clampEngagementRate(raw);
}

/** Clamp ke batas aman kolom `Decimal(5,4)` (maks `9.9999`), dibulatkan 4 desimal. */
function clampEngagementRate(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  const MAX_ENGAGEMENT_RATE = 9.9999;
  return Number(Math.min(value, MAX_ENGAGEMENT_RATE).toFixed(4));
}

/**
 * Hasil ekstraksi 3 field klasifikasi (ADR-135, T-132) dari entri PERTAMA
 * `metrics_by_account[]` — lihat `extractClassificationSignals` di bawah.
 */
interface ClassificationSignals {
  mediaProductType?: "FEED" | "REELS" | "STORY";
  isReel?: boolean;
  storyExpired?: boolean;
}

/**
 * T-366 (ADR-169 addendum, point 5): Instagram reports views instead of
 * impressions (its `total_impressions` is always 0). Its own views are read
 * per account, so the number of another network in a cross-network post never
 * stands in for them. `undefined` when no Instagram account reports views.
 */
function extractInstagramViews(
  response: Record<string, unknown>,
): number | undefined {
  const accounts = Array.isArray(response.metrics_by_account)
    ? (response.metrics_by_account as {
        social_account?: { network?: unknown };
        metrics?: { views?: unknown } | null;
      }[])
    : [];
  const views = accounts.flatMap((account) =>
    account.social_account?.network === "instagram" &&
    typeof account.metrics?.views === "number"
      ? [account.metrics.views]
      : [],
  );
  return views.length > 0 ? views.reduce((sum, n) => sum + n, 0) : undefined;
}

/**
 * ADR-135 (T-132) — baca sinyal klasifikasi jenis konten dari entri PERTAMA
 * `metrics_by_account[]` response `get-post-analytics`. Bentuk response
 * DIVERIFIKASI LANGSUNG lewat MCP resmi `mcp.outstand.so`
 * (`get_post_analytics`, 2026-10-20) terhadap 3 post nyata:
 *
 * - Instagram FEED (`MAnO3`): `metrics_by_account[0].metrics.media_product_type === "FEED"`.
 * - Facebook Reel (`LGyF6`): `metrics_by_account[0].metrics.platform_specific.video.is_reel === true`.
 * - Instagram Story expired (`l21bW`, >24 jam): `metrics_by_account[0]` punya
 *   `metrics: null` DAN `metrics_error: { code: "metrics_expired", message: "..." }`
 *   — response TETAP `{ success: true }`, BUKAN HTTP error.
 *
 * Hanya entri PERTAMA yang dibaca (lihat ADR-135 poin 1 untuk batas scope
 * multi-akun). Entri array kosong, atau bentuk yang tidak dikenali, selalu
 * menghasilkan ketiga field `undefined` (fallback aman, BUKAN throw —
 * caller `ClassifyImportedPostTargetsUseCase` memperlakukan `undefined`
 * sebagai "tidak ada sinyal", bukan error).
 */
function extractClassificationSignals(
  response: Record<string, unknown>,
): ClassificationSignals {
  const accounts = Array.isArray(response.metrics_by_account)
    ? (response.metrics_by_account as Record<string, unknown>[])
    : [];
  const firstAccount = accounts[0];
  if (!firstAccount) return {};

  const metrics =
    typeof firstAccount.metrics === "object" && firstAccount.metrics !== null
      ? (firstAccount.metrics as Record<string, unknown>)
      : null;

  const metricsError =
    typeof firstAccount.metrics_error === "object" &&
    firstAccount.metrics_error !== null
      ? (firstAccount.metrics_error as Record<string, unknown>)
      : null;

  // Story expired — `metrics` null DISERTAI `metrics_error.code` spesifik
  // (bukan null generik: timeout/field hilang lain tidak boleh disalahartikan
  // sebagai story expired).
  if (metrics === null && metricsError?.code === "metrics_expired") {
    return { storyExpired: true };
  }
  if (metrics === null) return {};

  const rawMediaProductType = metrics.media_product_type;
  const mediaProductType =
    rawMediaProductType === "FEED" ||
    rawMediaProductType === "REELS" ||
    rawMediaProductType === "STORY"
      ? rawMediaProductType
      : undefined;

  const platformSpecific =
    typeof metrics.platform_specific === "object" &&
    metrics.platform_specific !== null
      ? (metrics.platform_specific as Record<string, unknown>)
      : undefined;
  const video =
    typeof platformSpecific?.video === "object" &&
    platformSpecific.video !== null
      ? (platformSpecific.video as Record<string, unknown>)
      : undefined;
  const isReel =
    typeof video?.is_reel === "boolean" ? video.is_reel : undefined;

  return { mediaProductType, isReel };
}

/**
 * Konversi `OutstandMetricsPeriod` (vocabulary domain internal) ke rentang
 * Unix timestamp (`since`/`until`, detik) yang dibutuhkan
 * `GET /v1/social-accounts/{id}/metrics` (diverifikasi terhadap OpenAPI spec
 * resmi Outstand — parameter query itu numerik, BUKAN string `period` seperti
 * tebakan sebelumnya). `until` selalu "sekarang".
 */
function periodToUnixRange(period: OutstandMetricsPeriod): {
  since: number;
  until: number;
} {
  const days = period === "last_7_days" ? 7 : 30;
  const untilMs = Date.now();
  const sinceMs = untilMs - days * 24 * 60 * 60 * 1000;
  return {
    since: Math.floor(sinceMs / 1000),
    until: Math.floor(untilMs / 1000),
  };
}

/**
 * Bentuk baris `post.socialAccounts[]` pada response `GET /v1/posts/{id}`
 * — **diverifikasi terhadap OpenAPI spec resmi Outstand:** field id akun
 * adalah `id` (nama field wire resmi). `accountId`/`outstandAccountId`
 * dipertahankan sebagai fallback opsional (kompatibilitas mundur, bukan
 * field resmi).
 */
interface RawPostAccountOutcome {
  id?: unknown;
  accountId?: unknown;
  outstandAccountId?: unknown;
  status?: unknown;
  error?: unknown;
  platformPostId?: unknown;
  platformPostUrl?: unknown;
  publishedAt?: unknown;
}

/**
 * Bentuk `NormalizedReply` pada response `GET /v1/posts/{id}/replies`
 * (field `data`) — **diverifikasi terhadap OpenAPI spec resmi Outstand**
 * (`components.schemas.NormalizedReply`, `/v1/posts/openapi.json`).
 * `created_at` nullable persis sesuai spec (`type: ["string", "null"]`).
 * `replies` (nested, hanya muncul kalau `include_replies=true`) tidak
 * dipetakan — method ini sengaja tidak mengirim `include_replies`
 * (comments-only MVP, ADR-040, tanpa nested thread).
 */
interface RawNormalizedReply {
  id?: unknown;
  author?: unknown;
  text?: unknown;
  created_at?: unknown;
}

/**
 * Sintesis nama file valid dari MIME type untuk `POST /v1/media/upload`
 * (field `filename` wajib, spec resmi Outstand) — `UploadMediaWorkingCopyInput`
 * tidak membawa nama file asli, hanya `mimeType`. Ekstensi umum dipetakan
 * eksplisit; fallback `bin` untuk MIME type yang tidak dikenali (tetap
 * lolos validasi Outstand: string 1-255 karakter, tidak perlu ekstensi yang
 * "benar" secara semantik untuk lolos endpoint ini).
 */
function mimeTypeToFilename(mimeType: string): string {
  const extensionByMimeType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
  };
  const extension = extensionByMimeType[mimeType.toLowerCase()] ?? "bin";
  return `upload-${crypto.randomUUID()}.${extension}`;
}

/**
 * Foto profil satu social account (menutup KI-076, ADR-120) —
 * `GET /v1/social-accounts/{id}`, dipakai `resolveConnectCallback` sebagai
 * network call TAMBAHAN (lihat docstring method itu untuk alasan lengkap
 * kenapa ini mengubah invariant "tanpa network call" ADR-112). Path exact
 * DIINFERENSI dari konvensi REST (list resmi `GET /v1/social-accounts`,
 * `docs.outstand.so`) — OpenAPI JSON tetap tidak bisa diakses (limitasi
 * sama seperti ADR-116). Field `profile_picture_url` DIVERIFIKASI LANGSUNG
 * lewat MCP resmi `mcp.outstand.so` (tool `get_social_account`) terhadap
 * data akun nyata (2026-09-26) — response `{ success, data: {
 * profile_picture_url: string | null, ... } }`.
 *
 * **Best-effort — SELALU mengembalikan `null` alih-alih melempar error**
 * kalau path ternyata salah, network gagal, atau field tidak ada/bukan
 * string. Foto profil bukan data kritikal untuk connect account berhasil
 * (lihat AGENTS.md-style reasoning yang sama seperti retry/cancel
 * best-effort di kontrak ini) — gagal diam-diam ke `null` DISENGAJA di
 * sini, bukan silent bug: dicatat eksplisit di docstring
 * `resolveConnectCallback` + laporan kerja sesi ini.
 *
 * **Timeout lokal jauh lebih pendek dari timeout default client
 * (`OutstandHttpClient.DEFAULT_TIMEOUT_MS` 15s)** — panggilan ini duduk di
 * jalur redirect callback OAuth yang langsung dilihat user, untuk nilai
 * yang cuma kosmetik. Kegagalan/lambat pada endpoint ini tidak boleh
 * membuat user menunggu sampai 15 detik demi foto profil; lebih baik cepat
 * menyerah ke `null` (avatar tetap bisa terisi lain kali lewat reconnect).
 */
const AVATAR_FETCH_TIMEOUT_MS = 3_000;

async function fetchSocialAccountAvatarUrl(
  client: OutstandHttpClient,
  outstandAccountId: string,
): Promise<string | null> {
  try {
    const response = await Promise.race([
      client.request<Record<string, unknown>>(
        `/v1/social-accounts/${encodeURIComponent(outstandAccountId)}`,
        { method: "GET" },
      ),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("fetchSocialAccountAvatarUrl timed out")),
          AVATAR_FETCH_TIMEOUT_MS,
        ),
      ),
    ]);
    const data =
      typeof response.data === "object" && response.data !== null
        ? (response.data as Record<string, unknown>)
        : null;
    const picture = data?.profile_picture_url;
    return typeof picture === "string" && picture.length > 0 ? picture : null;
  } catch {
    return null;
  }
}

function buildPendingOutcome(outstandAccountId: string): PostTargetOutcome {
  return {
    outstandAccountId,
    status: "pending",
    error: null,
    platformPostId: null,
    platformPostUrl: null,
    publishedAt: null,
  };
}

/**
 * `connectedAccounts[].id` di response finalize adalah id akun Outstand
 * (contoh `9dyJS`), bukan Facebook page id yang dikirim di `selectedPageIds`
 * (contoh `abc123`). Kalau ada irisan, buang akun di luar pilihan. Kalau
 * tidak ada irisan, simpan akun ber-handle selama jumlahnya tidak melebihi
 * pilihan — memotong berdasarkan id yang beda namespace akan mengosongkan
 * hasil connect yang sah.
 */
function selectConfirmedFacebookAccounts(
  accounts: ConnectedAccountData[],
  selectedPageIds: string[],
): ConnectedAccountData[] {
  if (accounts.length === 0) {
    throw new OutstandIntegrationError({
      type: "client_error",
      message:
        "The Facebook Pages could not be connected. Please start connecting them again.",
      detail:
        "OutstandAdapter: Facebook finalize returned no account with a valid handle.",
      retryable: false,
    });
  }

  const selected = new Set(selectedPageIds);
  const matched = accounts.filter((account) =>
    selected.has(account.outstandAccountId),
  );
  const chosen = matched.length > 0 ? matched : accounts;
  if (chosen.length > selectedPageIds.length) {
    throw new OutstandIntegrationError({
      type: "client_error",
      message:
        "The Facebook Pages could not be connected. Please start connecting them again.",
      detail:
        "OutstandAdapter: Facebook finalize returned more accounts than the selected Pages.",
      retryable: false,
    });
  }
  return chosen;
}

/**
 * `POST /v1/posts` hanya punya satu key `pinterest`. Dua akun Pinterest
 * dalam satu call akan menempelkan `board_id` akun pertama ke akun lain.
 * Tanpa `board_id`, akun tetap masuk `accounts` dan Outstand menolak pin.
 * Keduanya ditolak di sini, sebelum request dikirim.
 */
function assertSinglePinterestTargetWithBoard(
  targets: OutstandPostTargetInput[],
): void {
  const pinterestTargets = targets.filter(
    (target) => target.platform === SocialPlatform.Pinterest,
  );
  if (pinterestTargets.length > 1) {
    throw new OutstandIntegrationError({
      type: "client_error",
      message:
        "One schedule or publish can include only one Pinterest account. Send other Pinterest accounts separately.",
      detail:
        "OutstandAdapter: one create-post can include only one Pinterest account. The POST /v1/posts body has a single board_id, so send other Pinterest accounts as separate posts.",
      retryable: false,
    });
  }
  const pinterestTarget = pinterestTargets[0];
  if (!pinterestTarget) return;

  const boardId = pinterestTarget.platformOptions?.boardId;
  const hasBoard = typeof boardId === "string" && boardId.trim().length > 0;
  if (!hasBoard) {
    throw new OutstandIntegrationError({
      type: "client_error",
      message:
        "Choose a Pinterest board before scheduling or publishing. A pin cannot be sent without one.",
      detail:
        "OutstandAdapter: a Pinterest account requires a board_id. Without a board, the request is not sent.",
      retryable: false,
    });
  }
}

/**
 * `GET /v1/posts` membatasi `limit` maksimum 100 per halaman (HTTP 400 kalau
 * lebih) dan memakai pagination `limit`/`offset` murni. Dipakai bersama oleh
 * `fetchImportJobStatus` dan `fetchAllPostIdMappings`.
 *
 * Berhenti saat halaman kosong, `pagination.total` tercapai, atau (tanpa
 * `total` yang valid) halaman tidak penuh. Offset dimajukan dari baris yang
 * BENAR-BENAR diterima, bukan `pagination.count`. `MAX_PAGES` murni safety
 * net (500 halaman = 50.000 post): kalau tercapai, `complete=false` dan
 * di-log — pemanggil WAJIB memperlakukan hasil sebagai terpotong.
 */
const POSTS_PAGE_LIMIT = 100;
const POSTS_MAX_PAGES = 500;

async function fetchAllPostsPages(
  client: OutstandHttpClient,
  outstandAccountId: string,
  range: Record<string, string>,
  label: string,
): Promise<{ rows: Record<string, unknown>[]; complete: boolean }> {
  const rows: Record<string, unknown>[] = [];
  let complete = true;

  for (let page = 0; page < POSTS_MAX_PAGES; page++) {
    const response = await client.request<Record<string, unknown>>(
      "/v1/posts",
      {
        method: "GET",
        query: {
          social_account_id: outstandAccountId,
          limit: String(POSTS_PAGE_LIMIT),
          offset: String(rows.length),
          ...range,
        },
      },
    );

    const pageRows = Array.isArray(response.data)
      ? (response.data as Record<string, unknown>[])
      : [];
    if (pageRows.length === 0) break;
    rows.push(...pageRows);

    const pagination =
      typeof response.pagination === "object" && response.pagination !== null
        ? (response.pagination as Record<string, unknown>)
        : null;
    const total = pagination ? toNumber(pagination.total, -1) : -1;

    // Tanpa `pagination`/`total` yang valid (drift shape API), fallback ke
    // heuristik "halaman penuh = mungkin masih ada lagi".
    const hasMore =
      total >= 0 ? rows.length < total : pageRows.length === POSTS_PAGE_LIMIT;
    if (!hasMore) break;

    if (page === POSTS_MAX_PAGES - 1) {
      complete = false;
      console.warn(
        `[RealOutstandAdapter] ${label} melebihi batas ${POSTS_MAX_PAGES} halaman (${POSTS_MAX_PAGES * POSTS_PAGE_LIMIT} post) — berhenti paksa, kemungkinan field "pagination" tidak sesuai ekspektasi.`,
      );
    }
  }

  return { rows, complete };
}

export function createRealOutstandAdapter(
  apiKey: string,
  options: RealOutstandAdapterOptions,
): IOutstandAdapter {
  const client = new OutstandHttpClient(apiKey, options);

  /**
   * Override per-platform (Story/Reel, ADR-039/ADR-107) untuk SATU target,
   * dipetakan ke bentuk asli Outstand — diverifikasi langsung lewat MCP
   * resmi `create_post` + cross-check OpenAPI spec
   * (`https://api.outstand.so/v1/posts/openapi.json`), ADR-114:
   *
   * - Instagram: TIDAK ADA flag eksplisit untuk Reel (auto-detect dari
   *   video di sisi Outstand) — hanya `Story` yang butuh override
   *   (`publishAsStory: true`). `Post`/`Reel` tidak mengirim key
   *   `instagram` sama sekali (tidak ada yang perlu diisi).
   * - Facebook: `Story` → `publishAsStory: true`, `Reel` →
   *   `publishAsReel: true`. `Post` tidak mengirim key `facebook`.
   * - Pinterest (menutup KI-072, sisa scope ADR-114): `board_id` WAJIB di
   *   API Outstand. Guard di `buildPostRequestBody` menolak target
   *   Pinterest tanpa `boardId`, dan menolak lebih dari satu akun
   *   Pinterest dalam satu call (satu key `pinterest` tidak boleh
   *   mewakili dua board). Kalau lolos, kirim `{ board_id, title?, link? }`
   *   — `title`/
   *   `link` diteruskan dari `platformOptions.pinTitle`/`pinLink` (field
   *   yang SUDAH ada di UI Draft Editor sejak sebelum KI-072, sebelumnya
   *   selalu diabaikan adapter). `alt_text`/`cover_image_url` (field valid
   *   lain di skema `pinterest` Outstand, diverifikasi lewat MCP resmi
   *   `create_post` + OpenAPI spec `api.outstand.so/v1/posts/openapi.json`)
   *   TIDAK diteruskan — domain/UI kita tidak mengumpulkan keduanya untuk
   *   Pinterest sama sekali (YAGNI, konsisten pola `reelCoverUrl` Instagram
   *   yang juga hanya dikirim kalau datanya ada).
   * - Platform lain: belum ada override yang didesain ADR-039/ADR-107,
   *   `null`.
   *
   * `null` berarti "tidak ada override untuk dikirim" — BEDA dari objek
   * kosong `{}` (yang tetap akan membentuk key top-level tanpa isi
   * berguna).
   */
  function computePlatformOverride(
    platform: SocialPlatform,
    contentFormat: ContentFormat,
    platformOptions?: Record<string, unknown>,
  ): Record<string, unknown> | null {
    if (platform === SocialPlatform.Instagram) {
      if (contentFormat === ContentFormat.Story) {
        return { publishAsStory: true };
      }
      // Reel: Outstand auto-detect video → Reel; kirim key `instagram`
      // HANYA kalau ada cover (`coverImageUrl` domain → `reelCoverUrl`).
      if (contentFormat === ContentFormat.Reel) {
        const cover =
          typeof platformOptions?.coverImageUrl === "string"
            ? platformOptions.coverImageUrl
            : undefined;
        return cover ? { reelCoverUrl: cover } : null;
      }
      return null;
    }
    if (platform === SocialPlatform.Facebook) {
      if (contentFormat === ContentFormat.Story) {
        return { publishAsStory: true };
      }
      if (contentFormat === ContentFormat.Reel) {
        return { publishAsReel: true };
      }
      return null;
    }
    if (platform === SocialPlatform.Pinterest) {
      const boardId =
        typeof platformOptions?.boardId === "string" &&
        platformOptions.boardId.trim().length > 0
          ? platformOptions.boardId.trim()
          : undefined;
      if (!boardId) {
        return null;
      }

      const override: Record<string, unknown> = { board_id: boardId };
      const title =
        typeof platformOptions?.pinTitle === "string"
          ? platformOptions.pinTitle.trim()
          : "";
      if (title.length > 0) {
        override.title = title;
      }
      const link =
        typeof platformOptions?.pinLink === "string"
          ? platformOptions.pinLink.trim()
          : "";
      if (link.length > 0) {
        override.link = link;
      }
      return override;
    }
    // Platform lain: belum ada override yang didesain.
    return null;
  }

  /**
   * `POST /v1/posts` body — diverifikasi terhadap OpenAPI spec resmi
   * Outstand: `accounts: string[]`, `content` ATAU `containers` (media),
   * `scheduledAt?: ISO8601`. Override per-platform (Story/Reel, ADR-039/
   * ADR-107, ADR-114) dikirim sebagai key top-level BERNAMA NETWORK.
   *
   * **Media:** kalau `media` non-kosong → `containers: [{ content, media }]`
   * (bukan top-level `content` saja). Tanpa media → `content` string seperti
   * sebelumnya (text-only).
   *
   * **Story caption:** Facebook/IG Story menolak caption — kalau SEMUA
   * target Story, `content` dikosongkan. Kalau ADA target Story campur
   * feed/Reel ber-caption → throw `client_error` (Outstand menolak
   * cross-post Story + captioned content dalam satu call).
   *
   * **Edge case multi-target network sama, contentFormat beda:** first-
   * match-wins + `console.warn` (lihat ADR-114).
   */
  function buildPostRequestBody(input: {
    targets: OutstandPostTargetInput[];
    caption: string;
    scheduledAt?: Date;
    media?: OutstandPostMediaInput[];
  }) {
    const hasStoryTarget = input.targets.some(
      (target) => target.contentFormat === ContentFormat.Story,
    );
    const hasNonStoryTarget = input.targets.some(
      (target) => target.contentFormat !== ContentFormat.Story,
    );
    const captionTrimmed = input.caption.trim();

    if (hasStoryTarget && hasNonStoryTarget && captionTrimmed.length > 0) {
      throw new OutstandIntegrationError({
        type: "client_error",
        message:
          "A Story cannot be sent together with a captioned feed post or Reel. Send the Story with an empty caption, separately from the others.",
        detail:
          "OutstandAdapter: cannot send a Story together with a captioned feed or Reel target in one create-post, because Outstand rejects captions on Stories. Publish the Story (empty caption) separately from the captioned feed.",
        retryable: false,
      });
    }

    // Story-only (atau Story + target lain tanpa caption) → content kosong.
    const contentForBody = hasStoryTarget ? "" : input.caption;

    assertSinglePinterestTargetWithBoard(input.targets);

    const overridesByNetwork: Record<string, Record<string, unknown>> = {};

    for (const target of input.targets) {
      const override = computePlatformOverride(
        target.platform,
        target.contentFormat,
        target.platformOptions,
      );
      if (!override) {
        continue;
      }

      const network = toOutstandNetwork(target.platform);
      const existing = overridesByNetwork[network];
      if (existing) {
        if (JSON.stringify(existing) !== JSON.stringify(override)) {
          console.warn(
            `[RealOutstandAdapter] Konflik contentFormat untuk network "${network}" dalam satu post — override pertama ${JSON.stringify(existing)} dipertahankan, override target berikutnya (outstandAccountId=${target.outstandAccountId}) ${JSON.stringify(override)} DIABAIKAN. Body Outstand POST /v1/posts hanya punya satu key per-network (bukan per-account).`,
          );
        }
        continue;
      }
      overridesByNetwork[network] = override;
    }

    const media = input.media?.filter(
      (item) => item.url.length > 0 && item.filename.length > 0,
    );
    const base = {
      accounts: input.targets.map((target) => target.outstandAccountId),
      scheduledAt: input.scheduledAt
        ? input.scheduledAt.toISOString()
        : undefined,
      ...overridesByNetwork,
    };

    if (media && media.length > 0) {
      return {
        ...base,
        containers: [
          {
            content: contentForBody,
            media: media.map((item) => ({
              url: item.url,
              filename: item.filename,
            })),
          },
        ],
      };
    }

    return {
      ...base,
      content: contentForBody,
    };
  }

  /** Response `POST /v1/posts` (diverifikasi): `{ success, post: { id, ... } }`. */
  function extractOutstandPostId(response: unknown): string {
    if (response && typeof response === "object") {
      const rec = response as Record<string, unknown>;
      const candidate =
        (typeof rec.post === "object" && rec.post !== null
          ? (rec.post as Record<string, unknown>).id
          : undefined) ??
        rec.id ??
        rec.postId;
      if (typeof candidate === "string" && candidate.length > 0) {
        return candidate;
      }
    }
    throw new OutstandIntegrationError({
      type: "client_error",
      message:
        "The social provider sent an unexpected reply. Check Publish > History before trying again.",
      detail:
        "OutstandAdapter: the create-a-post response has no valid post id.",
      retryable: false,
    });
  }

  async function createPost(input: {
    targets: OutstandPostTargetInput[];
    caption: string;
    scheduledAt?: Date;
    media?: OutstandPostMediaInput[];
  }): Promise<{ outstandPostId: string }> {
    const response = await client.request<unknown>("/v1/posts", {
      method: "POST",
      body: buildPostRequestBody(input),
    });
    return { outstandPostId: extractOutstandPostId(response) };
  }

  return {
    /**
     * Connect Account (T-025.4, ADR-105) — langkah 1: bentuk URL redirect
     * OAuth. **Diverifikasi 2026-09-23** (bukan lewat OpenAPI spec — itu
     * hanya mendokumentasikan API server-to-server; format redirect ini
     * dikonfirmasi terpisah): Outstand TIDAK punya endpoint HTTP untuk
     * "minta authorize URL" — URL-nya dibentuk LANGSUNG (tanpa call API)
     * dengan format
     * `https://www.outstand.so/app/api/socials/{network}/{orgId}?redirect_uri=...`.
     * `state` KITA sisipkan sebagai query param pada `redirect_uri` itu
     * sendiri (Outstand tidak punya konsep `state` OAuth2 standar — ia
     * murni redirect balik ke `redirect_uri` apa adanya dengan
     * `account_id`/`network_unique_id`/`username` ditambahkan, lihat
     * `resolveConnectCallback` di bawah, ADR-112).
     *
     * Butuh `options.orgId` (env `OUTSTAND_ORG_ID`) — throw loud kalau
     * kosong, bukan membentuk URL yang pasti salah.
     */
    async connectAccount(
      input: ConnectAccountInput,
    ): Promise<ConnectAccountResult> {
      if (!options.orgId) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "Connecting accounts is not set up on this server. Please contact support.",
          detail:
            "OutstandAdapter: OUTSTAND_ORG_ID is not configured. It is needed to build the Outstand OAuth redirect URL (https://www.outstand.so/app/api/socials/{network}/{orgId}).",
          retryable: false,
        });
      }

      const state = encodeState({
        workspaceId: input.workspaceId,
        platform: input.platform,
        redirectAccountId: input.redirectAccountId,
        nonce: crypto.randomUUID(),
      });
      const redirectUri = `${options.appOrigin}${CONNECT_CALLBACK_PATH}?state=${encodeURIComponent(state)}`;
      const network = toOutstandNetwork(input.platform);

      const redirectUrl = `https://www.outstand.so/app/api/socials/${encodeURIComponent(network)}/${encodeURIComponent(options.orgId)}?redirect_uri=${encodeURIComponent(redirectUri)}`;

      return { redirectUrl };
    },

    /**
     * Resolve Connect Callback (T-025.4, ADR-105, redesain ADR-112) —
     * langkah 2, **SCOPE: single-page account saja** (Instagram, X,
     * LinkedIn, Threads, TikTok, YouTube, Pinterest, dst — bukan Facebook
     * Pages multi-halaman, lihat KI-070). Outstand TIDAK punya endpoint
     * "exchange" untuk kasus ini — setelah user selesai OAuth, Outstand
     * redirect balik ke `redirect_uri` KITA dengan `account_id`/
     * `network_unique_id`/`username` LANGSUNG sebagai query param, data
     * akun sudah lengkap di sana. Method ini karena itu MURNI
     * validasi/normalisasi jadi `ConnectedAccountData` — **TIDAK ada
     * network call ke Outstand di sini sama sekali**.
     *
     * `platform` diambil dari `state` (di-decode ulang di sini, BUKAN dari
     * Outstand — Outstand tidak pernah mengirim `platform`/`network` lewat
     * query callback-nya). Kalau `state` ternyata membawa
     * `platform === Facebook`, throw eksplisit — Facebook Pages seharusnya
     * TIDAK PERNAH mendarat di callback ini lewat `account_id`/`username`
     * langsung (Outstand mengarahkannya ke flow session-token yang
     * berbeda sama sekali); kalaupun terjadi, itu bug di tempat lain yang
     * harus gagal keras, bukan diam-diam diterima sebagai data yang
     * mungkin salah bentuk.
     *
     * **`avatarUrl` (menutup KI-076, ADR-120, amandemen ADR-112) — SATU
     * network call tambahan `GET /v1/social-accounts/{outstandAccountId}`
     * dilakukan DI SINI, setelah seluruh validasi di atas lolos.** Ini
     * mengubah invariant asli ADR-112 ("TIDAK ada network call ke Outstand
     * di sini sama sekali") — perubahan disengaja, dicatat ADR-120, BUKAN
     * regresi diam-diam: ADR-112 benar bahwa Outstand tidak punya endpoint
     * "exchange code", tapi ada endpoint TERPISAH untuk detail akun
     * (dipakai di sini murni untuk foto profil, bukan untuk data yang
     * sudah didapat dari query param).
     *
     * Field foto profil (`profile_picture_url`) DIVERIFIKASI LANGSUNG lewat
     * MCP resmi `mcp.outstand.so` (tool `get_social_account`/
     * `list_social_accounts`, sesi 2026-09-26, ADR-120) terhadap data akun
     * NYATA di org Outstand — bukan tebakan. Shape response:
     * `{ success, data: { ..., profile_picture_url: string | null, ... } }`
     * (wrapper `data` sama seperti `listPendingFacebookPages`). Path exact
     * `GET /v1/social-accounts/{id}` DIINFERENSI dari konvensi REST endpoint
     * list yang sudah dikonfirmasi resmi (`GET /v1/social-accounts`,
     * `docs.outstand.so`) + shape MCP tool yang menerima `account_id`
     * tunggal — OpenAPI JSON `api.outstand.so/openapi.json` TETAP tidak
     * bisa diakses (limitasi yang sama seperti sesi-sesi sebelumnya,
     * ADR-116). Kalau path ini ternyata salah, kegagalan panggilan
     * DITELAN (lihat try/catch di bawah) — connect account tetap berhasil
     * TANPA foto, bukan gagal total.
     *
     * **Best-effort, bukan wajib** — kegagalan panggilan foto profil (404,
     * timeout, network error, field tidak ada) TIDAK BOLEH menggagalkan
     * connect account itu sendiri (fungsi inti). `avatarUrl` fallback ke
     * `null`, error tidak dilempar ke atas. Keputusan ini murni teknis
     * (ketahanan alur connect), bukan keputusan arsitektur/ADR — dicatat di
     * sini + laporan kerja.
     */
    async resolveConnectCallback({
      state,
      outstandAccountId,
      username,
    }: ConnectCallbackInput): Promise<ConnectedAccountData> {
      let decoded: { platform?: unknown };
      try {
        decoded = parseBase64UrlJson(state) as { platform?: unknown };
      } catch {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The account connection link is not valid. Please start connecting the account again.",
          detail:
            "OutstandAdapter: resolveConnectCallback received an invalid or corrupt state.",
          retryable: false,
        });
      }

      const platform = decoded.platform as SocialPlatform | undefined;
      if (!platform || !Object.values(SocialPlatform).includes(platform)) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The account connection link is not valid. Please start connecting the account again.",
          detail:
            "OutstandAdapter: resolveConnectCallback found no valid platform in the state.",
          retryable: false,
        });
      }

      if (platform === SocialPlatform.Facebook) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The account could not be connected. Please start connecting it again.",
          detail:
            "OutstandAdapter: resolveConnectCallback does not support Facebook Pages (multi-page). Outstand uses a separate session-token and page-selection flow (/v1/social-accounts/pending/{sessionToken}), see KI-070.",
          retryable: false,
        });
      }

      if (!outstandAccountId || !username) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The account could not be connected. Please start connecting it again.",
          detail:
            "OutstandAdapter: resolveConnectCallback needs account_id and username from the Outstand callback query; one of them is empty.",
          retryable: false,
        });
      }

      const avatarUrl = await fetchSocialAccountAvatarUrl(
        client,
        outstandAccountId,
      );

      return {
        outstandAccountId,
        platform,
        handle: username,
        status: "active",
        avatarUrl,
      };
    },

    /**
     * Facebook Pages — list pending Pages (T-025.4, ADR-115, wire-format
     * dikoreksi ADR-116) — `GET /v1/social-accounts/pending/{sessionToken}`.
     * **Diverifikasi 2026-09-24** langsung dari dokumentasi resmi Outstand
     * (`docs/get-pending-connection-details`, `docs/configurations/facebook`
     * — OpenAPI JSON `api.outstand.so/openapi.json` tetap tidak bisa
     * diakses, tapi docs page HTML resmi berhasil dibaca via WebFetch,
     * lihat ADR-116 untuk detail lengkap). Response asli DIBUNGKUS di
     * `data.availablePages[]` (ADR-115 menebak flat `{ pages: [...] }`,
     * salah) — field per-page dipetakan `id`→`pageId`, `name`→`name`,
     * `profilePictureUrl`→`pictureUrl`, `category`→`category` (field lain
     * seperti `type`/`username`/`urn`/`accountId`/`address` tidak dipetakan,
     * kontrak `FacebookPendingPage` tidak membutuhkannya).
     */
    async listPendingFacebookPages({
      sessionToken,
    }: ListPendingFacebookPagesInput): Promise<ListPendingFacebookPagesResult> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/social-accounts/pending/${encodeURIComponent(sessionToken)}`,
        { method: "GET" },
      );

      const data =
        typeof response.data === "object" && response.data !== null
          ? (response.data as Record<string, unknown>)
          : {};
      const rawPages = Array.isArray(data.availablePages)
        ? (data.availablePages as Record<string, unknown>[])
        : [];

      const pages: FacebookPendingPage[] = [];
      for (const raw of rawPages) {
        if (typeof raw.id !== "string" || raw.id.length === 0) continue;
        if (typeof raw.name !== "string" || raw.name.length === 0) continue;
        pages.push({
          pageId: raw.id,
          name: raw.name,
          pictureUrl:
            typeof raw.profilePictureUrl === "string"
              ? raw.profilePictureUrl
              : undefined,
          category: typeof raw.category === "string" ? raw.category : undefined,
        });
      }

      return { pages };
    },

    /**
     * Facebook Pages — confirm selected Pages (T-025.4, ADR-115,
     * wire-format dikoreksi ADR-116) — `POST
     * /v1/social-accounts/pending/{sessionToken}/finalize` (**path punya
     * suffix `/finalize`** — ADR-115 menebak `POST` langsung ke path yang
     * sama dengan `GET`, salah, lihat ADR-116). Body `{ selectedPageIds }`
     * (nama field ini TERKONFIRMASI BENAR sesuai tebakan ADR-115, tidak
     * berubah). Response asli `{ success, connectedAccounts: [{ id,
     * nickname, username, network, accountType }] }` (ADR-115 menebak
     * `{ accounts: [...] }`, salah) — dipetakan `id`→`outstandAccountId`,
     * `username` (fallback `nickname`)→`handle`, `platform` di-hardcode
     * `SocialPlatform.Facebook` (method ini SELALU dipanggil dalam konteks
     * Facebook Pages, kontrak `ConfirmFacebookPagesResult` ADR-115
     * menyatakan ini eksplisit). Validasi `selectedPageIds` tidak kosong
     * diulang di sini (defense-in-depth, ADR-115 — jangan cuma percaya
     * `WorkspaceService`/UI).
     *
     * **`avatarUrl` SELALU `null` di sini (menutup KI-076, ADR-120)** —
     * response finalize tidak membawa foto profil. `WorkspaceService`
     * (bukan method ini) yang bertanggung jawab join balik dari hasil
     * `listPendingFacebookPages`, lihat docstring `ConfirmFacebookPagesResult`.
     */
    async confirmFacebookPagesConnection({
      sessionToken,
      selectedPageIds,
    }: ConfirmFacebookPagesInput): Promise<ConfirmFacebookPagesResult> {
      if (selectedPageIds.length === 0) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message: "Choose at least one Facebook Page to connect.",
          detail:
            "OutstandAdapter: confirmFacebookPagesConnection needs at least one value in selectedPageIds.",
          retryable: false,
        });
      }

      const response = await client.request<Record<string, unknown>>(
        `/v1/social-accounts/pending/${encodeURIComponent(sessionToken)}/finalize`,
        { method: "POST", body: { selectedPageIds } },
      );

      const rawAccounts = Array.isArray(response.connectedAccounts)
        ? (response.connectedAccounts as Record<string, unknown>[])
        : [];

      const accounts: ConnectedAccountData[] = [];
      for (const raw of rawAccounts) {
        if (typeof raw.id !== "string" || raw.id.length === 0) continue;
        const handle =
          (typeof raw.username === "string" && raw.username) ||
          (typeof raw.nickname === "string" && raw.nickname) ||
          "";
        if (handle.trim().length === 0) continue;
        accounts.push({
          outstandAccountId: raw.id,
          platform: SocialPlatform.Facebook,
          handle,
          status: "active",
          // KI-076/ADR-120 — response finalize TIDAK membawa foto profil
          // sama sekali (beda dari response pending/list yang membawa
          // `profilePictureUrl`). SELALU `null` di sini secara sengaja —
          // `WorkspaceService.confirmFacebookPagesConnection` yang
          // menggabungkan balik dari hasil `listPendingFacebookPages`,
          // BUKAN adapter (adapter tidak boleh menyimpan state lintas
          // panggilan, ACL boundary).
          avatarUrl: null,
        });
      }

      return {
        accounts: selectConfirmedFacebookAccounts(accounts, selectedPageIds),
      };
    },

    /**
     * Media upload working copy (T-025.5, ADR-106) — membungkus 3 langkah
     * narasi Outstand Media API menjadi 1 method (kontrak sudah final,
     * ADR-106). **Diverifikasi terhadap OpenAPI spec resmi Outstand
     * (2026-09-23):**
     * (1) `POST /v1/media/upload` body `{ filename, content_type }` →
     *     `{ success, data: { id, upload_url, expires_in } }` — `filename`
     *     WAJIB (1-255 char). `UploadMediaWorkingCopyInput` tidak membawa
     *     nama file asli (hanya `fileBuffer`+`mimeType`), jadi filename
     *     disintesis dari mimeType (`mimeTypeToFilename`, di bawah) — bukan
     *     tebakan salah, murni kebutuhan wire yang tidak ada di kontrak
     *     domain (Outstand hanya butuh string valid, bukan nama asli).
     * (2) `PUT` bytes ke `upload_url` (lewat `client.putBytes`, TANPA auth
     *     header Outstand — lihat docstring `putBytes`).
     * (3) `POST /v1/media/{id}/confirm` body `{ size }` (bytes, opsional) →
     *     `{ success, data: { id, filename, url, content_type, size,
     *     status, created_at, expires_at } }`.
     */
    async uploadMediaWorkingCopy(
      input: UploadMediaWorkingCopyInput,
    ): Promise<UploadMediaWorkingCopyResult> {
      const requestUploadResponse = await client.request<
        Record<string, unknown>
      >("/v1/media/upload", {
        method: "POST",
        body: {
          filename: mimeTypeToFilename(input.mimeType),
          content_type: input.mimeType,
        },
      });

      const data =
        typeof requestUploadResponse.data === "object" &&
        requestUploadResponse.data !== null
          ? (requestUploadResponse.data as Record<string, unknown>)
          : {};
      const uploadUrl =
        typeof data.upload_url === "string" ? data.upload_url : undefined;
      const mediaId = typeof data.id === "string" ? data.id : undefined;

      if (!uploadUrl || !mediaId) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message: "The media upload did not finish. Please try again.",
          detail:
            "OutstandAdapter: the media/upload response has no valid upload_url/id.",
          retryable: false,
        });
      }

      await client.putBytes(uploadUrl, input.fileBuffer, input.mimeType);

      const confirmResponse = await client.request<Record<string, unknown>>(
        `/v1/media/${encodeURIComponent(mediaId)}/confirm`,
        { method: "POST", body: { size: input.fileBuffer.length } },
      );

      const confirmData =
        typeof confirmResponse.data === "object" &&
        confirmResponse.data !== null
          ? (confirmResponse.data as Record<string, unknown>)
          : {};
      const outstandMediaUrl =
        typeof confirmData.url === "string" ? confirmData.url : undefined;
      const expiresAt = toDateOrNull(confirmData.expires_at);

      if (!outstandMediaUrl || !expiresAt) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message: "The media upload did not finish. Please try again.",
          detail:
            "OutstandAdapter: the media confirm response has no valid url/expires_at.",
          retryable: false,
        });
      }

      return { outstandMediaId: mediaId, outstandMediaUrl, expiresAt };
    },

    /**
     * Publishing (T-025.2) — SATU call `POST /posts` untuk semua target
     * (kontrak final ADR-092, `create-a-post` Outstand asli). `scheduledAt`
     * disertakan → Outstand menjadwalkan; response HANYA berisi
     * `outstandPostId`, outcome per akun diresolve belakangan lewat
     * `fetchPostOutcome` (T-027/webhook T-026), TIDAK diasumsikan sinkron
     * (ADR-092 poin 2).
     */
    async schedulePost(
      input: ScheduleOutstandPostInput,
    ): Promise<ScheduleOutstandPostResult> {
      return createPost({
        targets: input.targets,
        caption: input.caption,
        scheduledAt: input.scheduledAt,
        media: input.media,
      });
    },

    /**
     * Publishing (T-025.3, ADR-047) — sama dengan `schedulePost` tanpa
     * `scheduledAt` (publish langsung tanpa jadwal, ADR-092 poin 3: endpoint
     * HTTP Outstand yang sama, dibedakan `scheduledAt` kosong — beda niat
     * domain saja yang disembunyikan di sini, bukan di kontrak).
     */
    async publishNow(
      input: PublishNowOutstandPostInput,
    ): Promise<PublishNowOutstandPostResult> {
      return createPost({
        targets: input.targets,
        caption: input.caption,
        media: input.media,
      });
    },

    /**
     * Resolve outcome per akun (T-025.2/.3, ADR-092/ADR-108) — **diverifikasi
     * terhadap OpenAPI spec resmi Outstand:** `GET /v1/posts/{outstandPostId}`
     * ("Get post details"), field `post.socialAccounts[]` berisi
     * `{ id, nickname, network, username, status, error, platformPostId,
     * platformPostUrl, publishedAt }` — field id akun adalah `id` (BUKAN
     * `accountId` seperti tebakan sebelumnya; `accountId` tetap dicek
     * sebagai fallback untuk kompatibilitas). `expectedOutstandAccountIds`
     * (ADR-108) dipakai untuk memastikan SETIAP akun yang caller harapkan
     * tetap punya baris outcome di hasil — default `pending` kalau Outstand
     * belum/tidak mengembalikan baris untuk akun tsb (real API TIDAK butuh
     * parameter ini secara fungsional untuk "mengingat" target — caller
     * yang menyuplai daftar lewat ADR-108; lihat docstring parameter di
     * `packages/shared/src/contracts/outstand-adapter.ts`).
     */
    async fetchPostOutcome(
      outstandPostId: string,
      expectedOutstandAccountIds: string[],
    ): Promise<PostTargetOutcome[]> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/posts/${encodeURIComponent(outstandPostId)}`,
        { method: "GET" },
      );

      const post =
        typeof response.post === "object" && response.post !== null
          ? (response.post as Record<string, unknown>)
          : response;

      const rawAccounts = Array.isArray(post.socialAccounts)
        ? (post.socialAccounts as RawPostAccountOutcome[])
        : [];

      const byAccountId = new Map<string, PostTargetOutcome>();
      for (const raw of rawAccounts) {
        const accountId =
          (typeof raw.id === "string" && raw.id) ||
          (typeof raw.accountId === "string" && raw.accountId) ||
          (typeof raw.outstandAccountId === "string" && raw.outstandAccountId);
        if (!accountId) continue;

        byAccountId.set(accountId, {
          outstandAccountId: accountId,
          status: normalizeTargetStatus(raw.status),
          error: toStringOrNull(raw.error),
          platformPostId: toStringOrNull(raw.platformPostId),
          platformPostUrl: toStringOrNull(raw.platformPostUrl),
          publishedAt: toDateOrNull(raw.publishedAt),
        });
      }

      return expectedOutstandAccountIds.map(
        (outstandAccountId) =>
          byAccountId.get(outstandAccountId) ??
          buildPendingOutcome(outstandAccountId),
      );
    },

    /**
     * Cancel Schedule (T-030, ADR-049/ADR-092) — **diverifikasi:** `DELETE
     * /v1/posts/{outstandPostId}` ("Delete & cancel a post") tanpa filter
     * akun. Kalau post masih scheduled, job publishing dibatalkan lalu
     * record dihapus dari database Outstand; kalau sudah published, HANYA
     * dihapus dari database Outstand (konten yang sudah tayang di social
     * network TIDAK ikut terhapus) — beda dari `deletePost` di bawah.
     */
    async cancelScheduledPost(outstandPostId: string): Promise<void> {
      await client.request<void>(
        `/v1/posts/${encodeURIComponent(outstandPostId)}`,
        { method: "DELETE" },
      );
    },

    /**
     * Retry manual (T-034.4, ADR-092/ADR-103) — **diverifikasi:** `DELETE
     * /v1/posts/{outstandPostId}/remote` ("Delete a post from social
     * networks") — BEDA endpoint dari `cancelScheduledPost`.
     *
     * **Scoped delete tidak didukung API Outstand:** endpoint `/remote`
     * selalu menghapus dari SEMUA akun. Kalau caller menyuplai `accountIds`
     * non-kosong (niat single-account, mis. retry satu target gagal),
     * JANGAN panggil DELETE — throw `client_error` supaya caller
     * (`RetryFailedTargetUseCase`) skip wipe sibling yang sudah
     * published/scheduled. Tanpa `accountIds` (atau array kosong) =
     * hapus seluruh remote seperti semula.
     */
    async deletePost(
      outstandPostId: string,
      accountIds?: string[],
    ): Promise<void> {
      if (accountIds && accountIds.length > 0) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The post cannot be removed from the social provider for only one account.",
          detail:
            "OutstandAdapter.deletePost: the Outstand API has no per-account delete (DELETE /remote always removes ALL accounts). Do not call it with accountIds.",
          retryable: false,
        });
      }
      await client.request<void>(
        `/v1/posts/${encodeURIComponent(outstandPostId)}/remote`,
        { method: "DELETE" },
      );
    },

    /**
     * Analytics (T-041, dipakai lewat T-025) — **diverifikasi:** `GET
     * /v1/posts/{outstandPostId}/analytics` ("Get post analytics"). Gap
     * bentuk kontrak SUDAH didokumentasikan di `outstand-adapter.ts`
     * (komentar `FetchPostMetricsResult`): response asli berbentuk
     * `{ post, metrics_by_account: [...], aggregated_metrics: {
     * total_likes, total_comments, total_shares, total_views,
     * total_impressions, total_reach, average_engagement_rate } }` — jauh
     * lebih kaya dari satu `FetchPostMetricsResult` flat. Method ini
     * membaca `aggregated_metrics.total_*` (nama field dikonfirmasi persis
     * dari OpenAPI spec, BUKAN lagi tebakan `reach`/`likes`/dst generik)
     * sebagai sumber angka flat. Catatan: Outstand tidak mengekspos metrik
     * "clicks" agregat sama sekali → selalu `null`. Revisi penuh kontrak
     * (array per-akun + aggregate) tetap follow-up T-041, di luar scope
     * T-025 sesuai catatan ADR-092.
     *
     * **ADR-135 (T-132)** — `mediaProductType`/`isReel`/`storyExpired`
     * ditambahkan di sini, dibaca dari entri PERTAMA `metrics_by_account[]`
     * (lihat `extractClassificationSignals`) — sebelumnya field ini DIBUANG
     * begitu saja saat mapping ke shape flat.
     */
    async fetchPostMetrics(
      outstandPostId: string,
    ): Promise<FetchPostMetricsResult> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/posts/${encodeURIComponent(outstandPostId)}/analytics`,
        { method: "GET" },
      );

      const aggregated =
        typeof response.aggregated_metrics === "object" &&
        response.aggregated_metrics !== null
          ? (response.aggregated_metrics as Record<string, unknown>)
          : {};

      const reach = toNumber(aggregated.total_reach);
      const likes = toNumber(aggregated.total_likes);
      const comments = toNumber(aggregated.total_comments);
      const shares = toNumber(aggregated.total_shares);
      // Lihat JSDoc computeEngagementRate: dihitung sendiri (bukan dibaca
      // mentah dari `aggregated.average_engagement_rate`) supaya konsisten
      // dengan skala Decimal(5,4) di `database-strategy.md` dan tidak
      // overflow saat API mengembalikan skala persen (bug QA, akun `eH82r`).
      const engagementRate = computeEngagementRate(
        likes,
        comments,
        shares,
        reach,
      );
      const classification = extractClassificationSignals(response);

      return {
        impressions: toNumber(aggregated.total_impressions),
        instagramViews: extractInstagramViews(response),
        reach,
        likes,
        comments,
        shares,
        // Outstand tidak mengekspos metrik "clicks" agregat di endpoint ini.
        clicks: null,
        engagementRate,
        ...classification,
      };
    },

    /**
     * Analytics (T-041, dipakai lewat T-025) — **diverifikasi:** `GET
     * /v1/social-accounts/{outstandAccountId}/metrics?since=&until=`
     * (Unix timestamp, BUKAN `period` string seperti tebakan sebelumnya).
     * `OutstandMetricsPeriod` (`last_7_days`/`last_30_days`) dikonversi ke
     * `since`/`until` di sini (`periodToUnixRange`, di bawah).
     *
     * **GAP (dicatat, bukan diperbaiki diam-diam):** response asli
     * (`{ data: { followers_count, posts_count, engagement: {...} } }`)
     * TIDAK punya field `avgEngagementRate` sama sekali — selalu `0` di
     * sini. `totalEngagements` dijumlahkan best-effort dari
     * `engagement.{likes,comments,shares,reposts,quotes}` yang tersedia
     * (field lain seperti `saves`/`replies` sengaja tidak diikutkan supaya
     * tidak dobel-hitung across platform yang beda semantik) — revisi
     * bentuk kontrak yang lebih akurat tetap follow-up T-041.
     */
    async fetchWorkspaceMetrics(
      outstandAccountId: string,
      period: OutstandMetricsPeriod,
    ): Promise<FetchWorkspaceMetricsResult> {
      const { since, until } = periodToUnixRange(period);
      const response = await client.request<Record<string, unknown>>(
        `/v1/social-accounts/${encodeURIComponent(outstandAccountId)}/metrics`,
        {
          method: "GET",
          query: { since: String(since), until: String(until) },
        },
      );

      // The OpenAPI spec nests the numbers under `data`; the Outstand
      // connector showed `metrics` in the T-320 live check. Read both until
      // the app's own call is confirmed on staging (T-329).
      const rawData = response.data ?? response.metrics;
      const data =
        typeof rawData === "object" && rawData !== null
          ? (rawData as Record<string, unknown>)
          : {};
      const engagement =
        typeof data.engagement === "object" && data.engagement !== null
          ? (data.engagement as Record<string, unknown>)
          : {};

      const network = toStringOrNull(data.network);
      const totalEngagements = sumAccountEngagements(engagement, network);

      return {
        totalPosts: toNumber(data.posts_count),
        totalReach: toNumber(engagement.reach),
        totalEngagements,
        avgEngagementRate: 0,
        followersCount: toNullableCount(data.followers_count),
      };
    },

    /**
     * Analyze Instagram extras (T-332): shares, saves and story views for a
     * given range, read live. Same endpoint and `data`/`metrics` fallback as
     * `fetchWorkspaceMetrics`; a field the account does not report is `null`.
     */
    async fetchInstagramRangeMetrics(
      outstandAccountId: string,
      range: { since: number; until: number },
    ): Promise<FetchInstagramRangeMetricsResult> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/social-accounts/${encodeURIComponent(outstandAccountId)}/metrics`,
        {
          method: "GET",
          query: { since: String(range.since), until: String(range.until) },
        },
      );
      const rawData = response.data ?? response.metrics;
      const asRecord = (value: unknown): Record<string, unknown> =>
        typeof value === "object" && value !== null
          ? (value as Record<string, unknown>)
          : {};
      const data = asRecord(rawData);
      const engagement = asRecord(data.engagement);
      const stories = asRecord(data.stories);
      const result = {
        shares: toNullableCount(engagement.shares, "engagement.shares"),
        saves: toNullableCount(engagement.saves, "engagement.saves"),
        storyViews: toNullableCount(stories.views, "stories.views"),
      };
      // All three absent: the account may report them under other keys, or the
      // network capped the window. Log it so a silent "No data yet" is
      // traceable (confirm the keys on staging, T-329).
      if (
        result.shares === null &&
        result.saves === null &&
        result.storyViews === null
      ) {
        console.warn(
          "outstand: Instagram range metrics returned no shares, saves or story views",
          outstandAccountId,
          Object.keys(data),
        );
      }
      return result;
    },

    /**
     * Pinterest boards (menutup KI-072, sisa scope ADR-114) — **diverifikasi
     * terhadap OpenAPI spec resmi Outstand**
     * (`GET https://api.outstand.so/v1/pinterest/accounts/{id}/boards`,
     * diambil 2026-09-25 lewat WebFetch `api.outstand.so/v1/pinterest/openapi.json`
     * + cross-check MCP resmi `list_pinterest_boards`): response
     * `{ success, data: [{ id, name, description?, pin_count, privacy,
     * owner: { username }, created_at }], count }`. Dipetakan minimal
     * (`id`/`name`) — field lain (`description`/`pin_count`/`privacy`/
     * `owner`/`created_at`) tidak dibutuhkan kontrak `PinterestBoard`
     * (YAGNI, dropdown board hanya perlu label+value).
     */
    async listPinterestBoards(
      outstandAccountId: string,
    ): Promise<PinterestBoard[]> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/pinterest/accounts/${encodeURIComponent(outstandAccountId)}/boards`,
        { method: "GET" },
      );

      const rawBoards = Array.isArray(response.data)
        ? (response.data as Record<string, unknown>[])
        : [];

      const boards: PinterestBoard[] = [];
      for (const raw of rawBoards) {
        if (typeof raw.id !== "string" || raw.id.length === 0) continue;
        if (typeof raw.name !== "string" || raw.name.length === 0) continue;
        boards.push({ id: raw.id, name: raw.name });
      }

      return boards;
    },

    /**
     * Engagement Sync (T-025.6, JOB-03, redesain KI-068/ADR-113) —
     * **diverifikasi terhadap OpenAPI spec resmi Outstand:**
     * `GET /v1/posts/{postId}/replies` (query `network` WAJIB, `username`
     * opsional — kita selalu mengirim `username` supaya tidak pernah kena
     * 400 disambiguasi saat satu post publish ke >1 akun di network yang
     * sama). Response: `{ success, data: NormalizedReply[] }` — dibaca dari
     * `data` (bentuk cross-network konsisten), BUKAN `replies` (field itu
     * deprecated, bentuknya beda per network). `NormalizedReply` tidak
     * membawa post id ATAU account id — keduanya di-echo balik dari input
     * (`outstandPostId`, `platform`), bukan dari wire response (lihat
     * catatan `InboxCommentData` di `packages/shared/src/contracts/outstand-adapter.ts`
     * untuk kenapa `outstandAccountId` dihapus dari kontrak ini).
     * `include_replies` sengaja TIDAK dikirim (default top-level only) —
     * comments-only MVP (ADR-040) tidak butuh nested thread.
     *
     * `created_at` bisa `null` (spec: `type: ["string", "null"]`) — fallback
     * `new Date()` (waktu fetch) kalau Outstand tidak mengembalikannya,
     * supaya `InboxCommentData.receivedAt` (non-nullable) tetap terisi
     * masuk akal alih-alih melempar error untuk kasus tepi ini.
     */
    async fetchComments({
      outstandPostId,
      platform,
      accountUsername,
    }): Promise<FetchCommentsResult> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/posts/${encodeURIComponent(outstandPostId)}/replies`,
        {
          method: "GET",
          query: {
            network: toOutstandNetwork(platform),
            username: accountUsername,
          },
        },
      );

      const rawReplies = Array.isArray(response.data)
        ? (response.data as RawNormalizedReply[])
        : [];

      const comments: InboxCommentData[] = [];
      for (const raw of rawReplies) {
        if (typeof raw.id !== "string" || raw.id.length === 0) continue;

        comments.push({
          outstandCommentId: raw.id,
          platform,
          authorHandle: typeof raw.author === "string" ? raw.author : "",
          content: typeof raw.text === "string" ? raw.text : "",
          outstandPostId,
          receivedAt: toDateOrNull(raw.created_at) ?? new Date(),
        });
      }

      return { comments };
    },

    /**
     * Reply (T-025.6, T-054, redesain KI-068/ADR-113, KI-071) —
     * **diverifikasi terhadap OpenAPI spec resmi Outstand:**
     * `POST /v1/posts/{postId}/replies` body
     * `{ content, account_username, parent_comment_id? }`. Response
     * `{ success, reply_id }`.
     *
     * `account_username` di-spec Outstand opsional, tapi kita SELALU
     * mengirimnya (pola sama `fetchComments` / query `username`) supaya
     * reply ke post multi-akun di network yang sama tidak 400 (KI-071).
     */
    async replyToComment({
      outstandPostId,
      content,
      accountUsername,
      parentOutstandCommentId,
    }): Promise<ReplyToCommentResult> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/posts/${encodeURIComponent(outstandPostId)}/replies`,
        {
          method: "POST",
          body: {
            content,
            account_username: accountUsername,
            ...(parentOutstandCommentId
              ? { parent_comment_id: parentOutstandCommentId }
              : {}),
          },
        },
      );

      const replyId = response.reply_id;
      if (typeof replyId !== "string" || replyId.length === 0) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The social provider sent an unexpected reply. Check the comments before replying again.",
          detail:
            "OutstandAdapter: the publish-a-comment response (POST /v1/posts/{id}/replies) has no valid reply_id.",
          retryable: false,
        });
      }

      return { outstandReplyId: replyId };
    },

    /**
     * Import Posts dari Social Account (T-090/T-112, ADR-093 poin 5) —
     * **diverifikasi terhadap OpenAPI spec resmi Outstand**
     * (`POST https://api.outstand.so/v1/social-accounts/{id}/imports`,
     * diambil 2026-10-08 lewat WebFetch
     * `api.outstand.so/v1/social-accounts/openapi.json`): body
     * `{ since?, until?, limit? }` (semua ISO 8601 / integer, opsional —
     * kita selalu mengirim ketiganya karena `ImportPostsTriggerUseCase`
     * selalu menyuplainya). Response **202 Accepted**
     * `{ success, data: { id, orgId, socialAccountId, status, since, until,
     * limit, imported, skipped, failed, error, createdAt, updatedAt,
     * completedAt } }` — job langsung di-enqueue async di sisi Outstand,
     * `data.id` dipetakan ke `ImportJobHandle.importJobId`.
     *
     * Status endpoint ini TIDAK membawa data post sesungguhnya (hanya
     * angka ringkasan `imported`/`skipped`/`failed`) — detail mapping
     * lengkap (dua panggilan HTTP, pemetaan status enum, join ke
     * `GET /v1/posts`) ada di docstring `fetchImportJobStatus` di bawah
     * (ADR-123, keputusan King Rezi 2026-10-08, menutup gap kontrak yang
     * dilaporkan T-112.3).
     */
    async importPosts(
      outstandAccountId: string,
      input: ImportPostsInput,
    ): Promise<ImportJobHandle> {
      const response = await client.request<Record<string, unknown>>(
        `/v1/social-accounts/${encodeURIComponent(outstandAccountId)}/imports`,
        {
          method: "POST",
          body: {
            ...(input.since ? { since: input.since.toISOString() } : {}),
            ...(input.until ? { until: input.until.toISOString() } : {}),
            ...(typeof input.limit === "number" ? { limit: input.limit } : {}),
          },
        },
      );

      const data =
        typeof response.data === "object" && response.data !== null
          ? (response.data as Record<string, unknown>)
          : {};

      const importJobId = data.id;
      if (typeof importJobId !== "string" || importJobId.length === 0) {
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The social provider did not start the import. Please try again later.",
          detail:
            "OutstandAdapter: the POST /v1/social-accounts/{id}/imports response has no valid job id.",
          retryable: false,
        });
      }

      return { importJobId };
    },

    /**
     * Pasangan `importPosts` (T-112, ADR-123) — **diverifikasi terhadap
     * OpenAPI spec resmi Outstand**, dua panggilan HTTP berurutan:
     *
     * 1. `GET /v1/social-accounts/{outstandAccountId}/imports/{importJobId}`
     *    — status job: `{ success, data: { status, since, until, imported,
     *    skipped, failed, error, ... } }`. `outstandAccountId` WAJIB di
     *    path (gap kontrak T-112 yang menyebabkan signature method ini
     *    diamandemen dari `(importJobId)` jadi
     *    `(outstandAccountId, importJobId)`, ADR-123).
     * 2. Kalau status real API `completed`/`partial` → `GET /v1/posts?
     *    social_account_id={outstandAccountId}&created_after=...&
     *    created_before=...` untuk data post sesungguhnya (endpoint status
     *    TIDAK membawanya, hanya angka ringkasan). `created_after`/
     *    `created_before` diisi dari `since`/`until` JOB ini (bukan
     *    `since`/`until` request terakhir ke `importPosts` — job bisa jadi
     *    lebih lama, lihat `pollImportJobStatus`) — diverifikasi ADA di
     *    OpenAPI spec resmi (`api.outstand.so/v1/posts/openapi.json`,
     *    param `created_after`/`created_before`, bukan `since`/`until`).
     *    **Catatan jujur:** ini filter berdasar WAKTU DIBUAT di Outstand,
     *    bukan `publishedAt` platform — tidak dijamin 100% berkorelasi
     *    dengan post yang SPESIFIK ditarik job ini (tidak ada `importJobId`
     *    sebagai filter query di endpoint ini), tapi jauh mempersempit
     *    risiko dibanding tanpa filter waktu sama sekali (lihat code
     *    review PR #149: sebelumnya HANYA `social_account_id` + `limit`,
     *    beresiko match post lain di akun yang sama kalau ada aktivitas di
     *    luar rentang job ini). Hasil dipaginasi (T-141/T-143.2, limit 100
     *    per halaman) sampai `pagination.total` tercapai — BUKAN lagi
     *    dibatasi `imported + skipped` job (angka itu bisa 0/0 dan dulu
     *    jatuh ke 100, memotong hasil). Angka `imported`/`skipped`/`failed`
     *    dikembalikan di `counts` (T-143.3).
     *
     * **Pemetaan status (ADR-123, keputusan King Rezi 2026-10-08):**
     * `queued|running` → `"pending"` (posts kosong, tidak fetch /posts
     * sama sekali — hemat 1 network call untuk job yang belum selesai).
     * `completed` → `"completed"`. `partial` → **JUGA `"completed"`**
     * (post yang berhasil tetap diambil, bukan di-drop) dengan `error`
     * diisi ringkasan `"{failed} dari {imported+skipped+failed} post
     * gagal diimport"` supaya caller tahu ini sukses sebagian, bukan
     * penuh. `failed` → `"failed"` (posts kosong, `error` dari job).
     *
     * **Mapping `GET /v1/posts` → `ImportedPostData[]` — diverifikasi
     * terhadap OpenAPI spec resmi Outstand** (`api.outstand.so/v1/posts/
     * openapi.json`, diambil 2026-10-08, dicek LANGSUNG untuk endpoint LIST
     * `GET /v1/posts`, bukan diekstrapolasi dari endpoint singular
     * `GET /v1/posts/{id}` yang dipakai `fetchPostOutcome`): item schema
     * endpoint list mereferensikan definisi yang SAMA dengan endpoint
     * singular, jadi `containers[]` dan `socialAccounts[]` dikonfirmasi
     * ADA sekaligus di tiap item array `data`. response per post punya
     * `containers[]` (content + media di level post, BUKAN per-account)
     * dan `socialAccounts[]` (platformPostId/platformPostUrl/
     * publishedAt/status PER akun tujuan — satu post bisa multi-akun).
     * Untuk setiap post: cari entri `socialAccounts[]` yang `id` cocok
     * `outstandAccountId` DAN `status === "published"` DAN
     * `platformPostId` tidak null (post belum publish/gagal di akun ini
     * tidak relevan untuk Import — ADR-093 hanya menyasar post yang sudah
     * live) — post tanpa entri cocok di-skip. `caption` = seluruh
     * `containers[].content` digabung `"\n\n"` (bisa lebih dari satu
     * container untuk post multi-bagian; join adalah keputusan pragmatis,
     * belum ada data real untuk memverifikasi apakah Outstand pernah
     * mengirim >1 container untuk kasus Import). `mediaUrls` = seluruh
     * `containers[].media[].url` digabung satu array datar.
     * `publishedAt` diambil dari field PER-akun (`socialAccounts[].
     * publishedAt`), fallback ke `since`/`until` job (lalu `new Date()`)
     * kalau null — konsisten pola `toDateOrNull` fallback di
     * `fetchComments`. `outstandPostId` = `rawPost.id` (id internal
     * Outstand di LEVEL POST, bukan per-akun — field yang sama dipakai
     * path param `GET /v1/posts/{id}` di `fetchPostOutcome`/
     * `fetchComments`) — T-113/KI-090, dibutuhkan supaya
     * `SyncCommentsUseCase` bisa menarik comment post Imported ini.
     */
    async fetchImportJobStatus(
      outstandAccountId: string,
      importJobId: string,
    ): Promise<ImportJobOutcome> {
      const statusResponse = await client.request<Record<string, unknown>>(
        `/v1/social-accounts/${encodeURIComponent(outstandAccountId)}/imports/${encodeURIComponent(importJobId)}`,
        { method: "GET" },
      );

      const job =
        typeof statusResponse.data === "object" && statusResponse.data !== null
          ? (statusResponse.data as Record<string, unknown>)
          : {};

      const rawStatus = typeof job.status === "string" ? job.status : "";
      const imported = toNumber(job.imported);
      const skipped = toNumber(job.skipped);
      const failed = toNumber(job.failed);
      const jobError = toStringOrNull(job.error);

      const counts = { imported, skipped, failed };

      // T-143.3 — angka job ikut dilaporkan walau masih `queued`/`running`,
      // supaya job lokal yang timeout polling tetap menyimpan angka Outstand
      // terakhir yang terlihat.
      if (rawStatus === "queued" || rawStatus === "running") {
        return { status: "pending", posts: [], error: null, counts };
      }

      if (rawStatus === "failed") {
        return {
          status: "failed",
          posts: [],
          error: jobError ?? "The import job failed on the Outstand side.",
          counts,
        };
      }

      if (rawStatus !== "completed" && rawStatus !== "partial") {
        // Status tidak dikenali (API berubah di luar spec yang
        // diverifikasi) — throw loud alih-alih diam-diam menganggap
        // sukses/gagal (ADR-059).
        throw new OutstandIntegrationError({
          type: "client_error",
          message:
            "The social provider sent an unexpected import status. Please try syncing again later.",
          detail: `OutstandAdapter.fetchImportJobStatus: unrecognized job status ("${rawStatus}").`,
          retryable: false,
        });
      }

      const since = toDateOrNull(job.since);
      const until = toDateOrNull(job.until);
      const fallbackPublishedAt = until ?? since ?? new Date();

      // T-141/KI-101 — paginasi lewat `fetchAllPostsPages` (limit maks 100
      // per halaman). Batas berhenti adalah `pagination.total` (post di
      // rentang job ini), BUKAN `imported + skipped` dari job.
      const { rows: rawPosts, complete } = await fetchAllPostsPages(
        client,
        outstandAccountId,
        // Code review PR #149 — persempit hasil ke rentang waktu job
        // ini (lihat catatan "jujur" di docstring method ini), bukan
        // hanya mengandalkan `social_account_id`.
        {
          ...(since ? { created_after: since.toISOString() } : {}),
          ...(until ? { created_before: until.toISOString() } : {}),
        },
        `fetchImportJobStatus: job "${importJobId}" (account ${outstandAccountId})`,
      );

      // Hasil terpotong (MAX_PAGES tercapai) TIDAK boleh dilaporkan
      // "completed" — pemanggil akan memajukan watermark dan sisa post tidak
      // pernah diimpor ulang. Lapor "failed" supaya job di-retry.
      if (!complete) {
        return {
          status: "failed",
          posts: [],
          error: `GET /v1/posts exceeded ${POSTS_MAX_PAGES} pages, so the import result is truncated.`,
          counts,
          fetchedPosts: rawPosts.length,
        };
      }

      const posts: ImportedPostData[] = [];
      for (const rawPost of rawPosts) {
        const socialAccounts = Array.isArray(rawPost.socialAccounts)
          ? (rawPost.socialAccounts as Record<string, unknown>[])
          : [];
        const matchedAccount = socialAccounts.find(
          (account) =>
            account.id === outstandAccountId &&
            account.status === "published" &&
            typeof account.platformPostId === "string" &&
            account.platformPostId.length > 0,
        );
        if (!matchedAccount) continue;

        const containers = Array.isArray(rawPost.containers)
          ? (rawPost.containers as Record<string, unknown>[])
          : [];
        const caption = containers
          .map((container) =>
            typeof container.content === "string" ? container.content : "",
          )
          .filter((content) => content.length > 0)
          .join("\n\n");
        const mediaUrls: string[] = [];
        for (const container of containers) {
          const media = Array.isArray(container.media)
            ? (container.media as Record<string, unknown>[])
            : [];
          for (const item of media) {
            if (typeof item.url === "string" && item.url.length > 0) {
              mediaUrls.push(item.url);
            }
          }
        }

        posts.push({
          platformPostId: matchedAccount.platformPostId as string,
          // T-113/KI-090 — `rawPost.id` (id internal Outstand, field yang
          // sama dipakai path param `GET /v1/posts/{id}` di
          // `fetchPostOutcome`/`fetchComments`) sudah ada di tiap item
          // `GET /v1/posts`, cuma belum pernah dibaca sebelum ini.
          outstandPostId: toStringOrNull(rawPost.id),
          caption,
          publishedAt:
            toDateOrNull(matchedAccount.publishedAt) ??
            toDateOrNull(rawPost.publishedAt) ??
            fallbackPublishedAt,
          platformPostUrl: toStringOrNull(matchedAccount.platformPostUrl),
          mediaUrls,
        });
      }

      // Code review Ridwan Architecture Reviewer (T-112) — Outstand bilang
      // `imported` post berhasil, tapi mapping di atas tidak menemukan
      // SATUPUN entri `socialAccounts[]` yang cocok (id + status
      // "published" + platformPostId) untuk `outstandAccountId` ini. Ini
      // kemungkinan drift shape API (asumsi field berubah) — bukan error
      // fatal (job tetap valid, caller lain sudah menangani 0 post dengan
      // baik), tapi TIDAK boleh didiamkan tanpa jejak (semangat "throw
      // loud" ADR-059, versi non-fatal: visibility, bukan exception).
      if (imported > 0 && posts.length === 0) {
        console.warn(
          `[RealOutstandAdapter] fetchImportJobStatus: job "${importJobId}" (akun ${outstandAccountId}) melaporkan imported=${imported} tapi tidak ada post yang berhasil dipetakan dari GET /v1/posts — kemungkinan shape response Outstand berubah (socialAccounts[]/containers[] tidak sesuai ekspektasi) atau race (post belum muncul di endpoint list). Diperlakukan sebagai 0 post, BUKAN error, tapi perlu investigasi kalau berulang.`,
        );
      }

      if (rawStatus === "partial") {
        const total = imported + skipped + failed;
        return {
          status: "completed",
          posts,
          error: `${failed} of ${total} posts failed to import.`,
          counts,
        };
      }

      return { status: "completed", posts, error: null, counts };
    },

    /**
     * Backfill `outstandPostId` post Imported lama (T-114) — **diverifikasi
     * terhadap OpenAPI spec resmi Outstand, 2026-10-15** (WebFetch
     * `api.outstand.so/v1/posts/openapi.json`, dicek ULANG khusus untuk
     * method ini, bukan diasumsikan dari `fetchImportJobStatus` di atas):
     * `GET /v1/posts` TIDAK mewajibkan `created_after`/`created_before` —
     * tanpa keduanya, endpoint mengembalikan seluruh riwayat post organisasi
     * (disaring `social_account_id`). Pagination `limit`/`offset` murni
     * (tidak ada cursor); response membawa `pagination: { limit, offset,
     * total, count }` di level yang sama dengan `data`. Docstring lengkap +
     * keputusan desain ada di `IOutstandAdapter.fetchAllPostIdMappings`
     * (`packages/shared`).
     *
     * `PAGE_LIMIT=100` (maksimum yang didukung spec). `MAX_PAGES` murni
     * safety net (bukan batas bisnis) — kalau benar-benar tercapai, akun
     * itu punya >50.000 post, yang hampir pasti berarti `pagination` tidak
     * sesuai ekspektasi (field hilang/berubah bentuk) sehingga loop tidak
     * pernah berhenti wajar; di-log sebagai warning (pola sama baris
     * `imported > 0 && posts.length === 0` di `fetchImportJobStatus` di
     * atas — visibility, bukan exception) alih-alih menggantung selamanya.
     */
    async fetchAllPostIdMappings(
      outstandAccountId: string,
    ): Promise<FetchAllPostIdMappingsResult> {
      const mappings: OutstandPostIdMapping[] = [];
      let shapeDrift = false;

      const { rows: rawPosts, complete } = await fetchAllPostsPages(
        client,
        outstandAccountId,
        {},
        `fetchAllPostIdMappings: akun ${outstandAccountId}`,
      );

      for (const rawPost of rawPosts) {
        if (!Array.isArray(rawPost.socialAccounts)) {
          shapeDrift = true;
          continue;
        }
        const socialAccounts = rawPost.socialAccounts as Record<
          string,
          unknown
        >[];
        const matchedAccount = socialAccounts.find(
          (account) =>
            account.id === outstandAccountId &&
            normalizeTargetStatus(account.status) === "published" &&
            typeof account.platformPostId === "string" &&
            account.platformPostId.length > 0,
        );
        if (!matchedAccount) continue;

        const outstandPostId = toStringOrNull(rawPost.id);
        if (!outstandPostId) continue;

        mappings.push({
          platformPostId: matchedAccount.platformPostId as string,
          outstandPostId,
        });
      }

      return { mappings, complete, shapeDrift };
    },
  };
}
