import { ExternalServiceError } from "@/lib/utils/errors";

/** Session token Facebook duduk di path `/social-accounts/pending/{token}`. */
const PENDING_SESSION_TOKEN = /\/social-accounts\/pending\/[^/?#\s]+/g;

/** Hapus bearer session Facebook dari path atau pesan error sebelum di-log/dikembalikan ke UI. */
export function redactSensitiveOutstandText(text: string): string {
  return text.replace(
    PENDING_SESSION_TOKEN,
    "/social-accounts/pending/[redacted]",
  );
}

/**
 * `IntegrationError` (T-025.1, ACL error translation) — implementasi
 * konkret dari klasifikasi error yang didefinisikan
 * `integration-layer.md` § "Error Handling Strategy" / "IntegrationError":
 *
 * ```
 * IntegrationError
 *   ├── type: 'transient' | 'client_error' | 'auth_error' | 'account_error' | 'not_found'
 *   ├── outstandErrorCode: string?
 *   ├── message: string
 *   └── retryable: boolean
 * ```
 *
 * Kelas ini EXTENDS `ExternalServiceError` (`@/lib/utils/errors`) — bukan
 * `Error` polos — supaya tetap kompatibel dengan seluruh catch-block
 * existing yang sudah menangani error adapter secara generik lewat
 * `instanceof ApplicationError`/`error.message` (mis.
 * `SchedulePostsUseCase`, `PublishNowUseCase`, `job-runner.ts` — lihat
 * inspeksi kode sebelum menulis file ini: TIDAK ADA caller produksi yang
 * saat ini membaca `type`/`retryable` untuk mengubah keputusan retry;
 * job-runner generik retry SEMUA error dengan backoff tetap 5m/15m/60m,
 * bukan bercabang per klasifikasi). Field `type`/`outstandErrorCode`/
 * `retryable` tetap disertakan sebagai properti tambahan pada instance ini
 * (bukan cuma di `message`) supaya IL-D08 (integration-layer.md) terpenuhi
 * SECARA STRUKTURAL — bukan hanya string — dan caller yang lebih spesifik
 * (mis. use-case yang nanti ingin membedakan retry manual vs otomatis
 * berdasarkan `retryable`) bisa mulai membacanya tanpa perlu mengubah
 * kontrak error lagi.
 *
 * Domain internal (Publishing/Analytics/Engagement/Workspace) tidak pernah
 * melihat HTTP status code atau bentuk response Outstand secara langsung —
 * hanya instance `OutstandIntegrationError` ini (AGENTS.md #6, IL-D08).
 */
export type OutstandErrorType =
  "transient" | "client_error" | "auth_error" | "account_error" | "not_found";

export interface OutstandIntegrationErrorParams {
  type: OutstandErrorType;
  /**
   * Shown to users and MCP clients (CC-D02): no env variable names, ADR
   * numbers, endpoint paths or internal method/field names.
   */
  message: string;
  /** Internal detail, written to the server log only (T-364). */
  detail?: string;
  outstandErrorCode?: string;
  retryable: boolean;
  /** HTTP status asli (kalau ada) — murni untuk observability/log, bukan dibaca domain. */
  httpStatus?: number;
}

export class OutstandIntegrationError extends ExternalServiceError {
  readonly type: OutstandErrorType;
  readonly outstandErrorCode?: string;
  readonly retryable: boolean;
  readonly httpStatus?: number;

  constructor(params: OutstandIntegrationErrorParams) {
    super(params.message);
    this.name = "OutstandIntegrationError";
    this.type = params.type;
    this.outstandErrorCode = params.outstandErrorCode;
    this.retryable = params.retryable;
    this.httpStatus = params.httpStatus;
    if (params.detail !== undefined) {
      console.error(
        `[outstand] ${params.type}: ${redactSensitiveOutstandText(params.detail)}`,
      );
    }
  }
}

/** Batas panjang ringkasan body galat yang ikut ke pesan (T-195.1). */
const MAX_ERROR_DETAIL_LENGTH = 500;

/** Ambil teks dari satu butir galat: string, atau objek dengan `message`/`msg`/`detail`. */
function textOfErrorItem(item: unknown): string | undefined {
  if (typeof item === "string" && item.length > 0) return item;
  if (item && typeof item === "object") {
    const rec = item as Record<string, unknown>;
    const text = rec.message ?? rec.msg ?? rec.detail;
    if (typeof text !== "string" || text.length === 0) return undefined;
    const path = rec.path ?? rec.field;
    return typeof path === "string" && path.length > 0
      ? `${path}: ${text}`
      : text;
  }
  return undefined;
}

/**
 * Cari pesan galat dalam body respons Outstand. Mengenali string datar
 * (`message`/`error`/`detail`/`error_description`), bentuk bersarang
 * (`error.message`), dan daftar (`errors[]`/`message[]`). Kalau body objek
 * tetapi tidak ada yang cocok, ringkasan JSON-nya (dipotong) dipakai supaya
 * penyebab 4xx tidak hilang (T-195.1); `fallback` hanya untuk body kosong.
 */
function extractErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const rec = body as Record<string, unknown>;
    // Gabungkan semua butir (mis. `message` umum + `errors[]` per kolom) supaya
    // detail per kolom tidak hilang di balik pesan generik.
    const texts: string[] = [];
    for (const candidate of [
      rec.message,
      rec.error,
      rec.detail,
      rec.error_description,
      rec.errors,
    ]) {
      const items = Array.isArray(candidate) ? candidate : [candidate];
      for (const item of items) {
        const text = textOfErrorItem(item);
        if (text !== undefined && !texts.includes(text)) texts.push(text);
      }
    }
    if (texts.length > 0) return texts.join("; ");
    if (Object.keys(rec).length > 0) {
      // URL (mis. media bertanda tangan) dibuang sebelum body tak dikenal
      // diringkas; pemotongan per code point agar surrogate pair tidak terbelah.
      const json = JSON.stringify(body).replace(
        /https?:\/\/[^\s"\\]+/g,
        "[url]",
      );
      const chars = Array.from(json);
      return chars.length > MAX_ERROR_DETAIL_LENGTH
        ? `${chars.slice(0, MAX_ERROR_DETAIL_LENGTH).join("")}…`
        : json;
    }
  }
  if (typeof body === "string" && body.length > 0) {
    return body;
  }
  return fallback;
}

/** Upstream text that names our request shape or infrastructure. */
const INTERNAL_WORDING = [
  /\b[a-z]+[A-Z]\w*/, // camelCase
  /\w_\w/, // snake_case, ENV_VARS
  /[A-Za-z]{2}\.[A-Za-z_]{2}/, // dotted.paths, host names
  /(^|[\s("'])\/[\w{]/, // endpoint paths
  /[{}[\]<>=`]/,
  /\b(ADR-\d+|GET|POST|PUT|PATCH|DELETE)\b/,
  /\b(api[ -]?key|token)\b/i,
];
const MAX_USER_REASON_LENGTH = 200;

/**
 * The part of an upstream error body that a user can act on: plain sentences
 * from the message fields only. Field-level validation items (`path`/`field`),
 * raw string bodies and unknown JSON stay in the server log.
 */
function userReasonOf(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const rec = body as Record<string, unknown>;
  const texts = [
    rec.message,
    rec.error,
    rec.detail,
    rec.error_description,
    rec.errors,
  ]
    .flat()
    .filter((item) => {
      const fields = item as { path?: unknown; field?: unknown } | null;
      return !fields?.path && !fields?.field;
    })
    .map(textOfErrorItem)
    .filter(
      (text): text is string =>
        text !== undefined &&
        text.length <= MAX_USER_REASON_LENGTH &&
        !INTERNAL_WORDING.some((pattern) => pattern.test(text)),
    );
  if (texts.length === 0) return undefined;
  return Array.from(new Set(texts.map((t) => t.replace(/\.+$/, "")))).join(
    "; ",
  );
}

/** Cari field kode error vendor lazim (`code`/`error_code`/`errorCode`), juga di dalam `error`. */
function extractErrorCode(body: unknown): string | undefined {
  if (body && typeof body === "object") {
    const rec = body as Record<string, unknown>;
    const nested =
      rec.error && typeof rec.error === "object"
        ? (rec.error as Record<string, unknown>)
        : undefined;
    const code =
      rec.code ??
      rec.error_code ??
      rec.errorCode ??
      nested?.code ??
      nested?.error_code ??
      nested?.errorCode;
    if (typeof code === "string") return code;
  }
  return undefined;
}

/**
 * Klasifikasi status HTTP → `IntegrationError` mengikuti tabel
 * "Klasifikasi Error" di `integration-layer.md`:
 *
 * | Tipe | Contoh | Penanganan |
 * | Transient | Timeout, 5xx, network error | Retry exponential backoff |
 * | Client Error | 400 Bad Request | Log + gagalkan, jangan retry |
 * | Auth Error | 401 | Alert monitoring, jangan retry |
 * | Account Error | 403 | `ConnectedAccount.status = error` |
 * | Not Found | 404 | Log + skip (idempotent) |
 *
 * **ASUMSI (dicatat untuk laporan T-025):** dokumentasi ADR-040/
 * `integration-layer.md` mendefinisikan KLASIFIKASI error di atas, tapi
 * TIDAK mendokumentasikan bentuk JSON body error Outstand yang sesungguhnya
 * (field nama pesan/kode). `extractErrorMessage`/`extractErrorCode` di atas
 * mencoba beberapa nama field REST API yang lazim (`message`/`error`/
 * `code`/dst.) sebagai best-effort — perlu diverifikasi ulang begitu
 * response error Outstand asli pernah teramati (mis. lewat Railway log
 * staging setelah kredensial dipakai).
 */
export function mapHttpErrorToIntegrationError(
  status: number,
  body: unknown,
  context: { path: string },
): OutstandIntegrationError {
  const safePath = redactSensitiveOutstandText(context.path);
  const outstandErrorCode = extractErrorCode(body);
  const baseMessage = redactSensitiveOutstandText(
    extractErrorMessage(
      body,
      `Outstand API returned HTTP ${status} on ${safePath}`,
    ),
  );

  const reason = userReasonOf(body);
  const withReason = (summary: string, nextStep: string) =>
    reason ? `${summary}: ${reason}. ${nextStep}` : `${summary}. ${nextStep}`;
  const build = (
    type: OutstandErrorType,
    message: string,
    retryable: boolean,
  ) =>
    new OutstandIntegrationError({
      type,
      message,
      detail: `HTTP ${status} on ${safePath}: ${baseMessage}`,
      outstandErrorCode,
      retryable,
      httpStatus: status,
    });

  if (status === 401) {
    return build(
      "auth_error",
      "The social provider did not accept Postific's sign-in. Please contact support.",
      false,
    );
  }
  if (status === 403) {
    return build(
      "account_error",
      withReason(
        "The social provider denied access",
        "Reconnect the account in Settings > Connected Accounts, then try again.",
      ),
      false,
    );
  }
  if (status === 404) {
    return build(
      "not_found",
      withReason(
        "The social provider could not find this item",
        "Refresh and try again.",
      ),
      false,
    );
  }
  // 429 Too Many Requests — transient (rate limit), retryable seperti 5xx.
  if (status === 429) {
    return build(
      "transient",
      "The social provider is limiting requests. Wait a few minutes, then try again.",
      true,
    );
  }
  if (status >= 500) {
    return build(
      "transient",
      "The social provider is having a problem. Try again in a few minutes.",
      true,
    );
  }
  // Sisa 4xx (400, 409, 422, dst.) — client error, tidak retryable.
  return build(
    "client_error",
    withReason(
      "The social provider rejected the request",
      "Check the content and accounts, then try again.",
    ),
    false,
  );
}

/** Network failure (DNS/connection refused/dsb) atau timeout (`AbortError`) → transient, retryable. */
export function mapNetworkErrorToIntegrationError(
  rawError: unknown,
  context: { path: string },
): OutstandIntegrationError {
  const isAbort = rawError instanceof Error && rawError.name === "AbortError";
  const safePath = redactSensitiveOutstandText(context.path);
  const detail = redactSensitiveOutstandText(
    rawError instanceof Error ? rawError.message : String(rawError),
  );

  return new OutstandIntegrationError({
    type: "transient",
    message: isAbort
      ? "The social provider took too long to respond. Try again in a few minutes."
      : "Could not reach the social provider. Try again in a few minutes.",
    detail: isAbort
      ? `Request timeout on ${safePath}`
      : `Network error on ${safePath}: ${detail}`,
    retryable: true,
  });
}
