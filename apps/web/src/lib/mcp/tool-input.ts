/**
 * Validasi argumen tool secara manual (tanpa zod: bukan dependensi langsung
 * `apps/web`; server memakai JSON Schema mentah). Kegagalan melempar
 * `McpToolInputError`, dipetakan gerbang ke `invalid_input`.
 */

export class McpToolInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpToolInputError";
  }
}

/**
 * Kegagalan sementara di luar kendali pemanggil (server asal lambat atau
 * tidak terjangkau, antrean unduhan penuh). Dipetakan gerbang ke
 * `temporarily_unavailable` (bisa dicoba lagi), bukan `invalid_input`.
 */
export class McpToolTemporaryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpToolTemporaryError";
  }
}

/** Tolak argumen di luar `allowed` (skema memakai `additionalProperties: false`). */
export function assertKnownArgs(
  args: Record<string, unknown>,
  allowed: readonly string[],
): void {
  for (const key of Object.keys(args)) {
    if (!allowed.includes(key)) {
      throw new McpToolInputError(
        `Unknown argument "${key}". Remove it. Allowed arguments: ${
          allowed.length > 0 ? allowed.join(", ") : "none"
        }.`,
      );
    }
  }
}

export function readOptionalString(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = args[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim() === "") {
    throw new McpToolInputError(
      `Argument "${key}" must be a non-empty string. Send a value or omit the argument.`,
    );
  }
  return value;
}

export function readOptionalEnum<T extends string>(
  args: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T | undefined {
  const value = readOptionalString(args, key);
  if (value === undefined) {
    return undefined;
  }
  if (!(allowed as readonly string[]).includes(value)) {
    throw new McpToolInputError(
      `Argument "${key}" must be one of: ${allowed.join(", ")} (got "${value.slice(0, 40)}"). Change it to one of those values.`,
    );
  }
  return value as T;
}

/** Dipakai bersama layar OAuth (`app/(auth)/_mcp-oauth`) supaya aturan UUID satu tempat. */
export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Argumen ID opsional; harus UUID supaya filter kolom `@db.Uuid` tidak melempar error DB. */
export function readOptionalUuid(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = readOptionalString(args, key);
  if (value !== undefined && !UUID_PATTERN.test(value)) {
    throw new McpToolInputError(
      `Argument "${key}" must be a UUID such as 3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b. Copy ids exactly as returned by the list tools (list_accounts, list_media, list_drafts, ...).`,
    );
  }
  return value;
}

/** Argumen ID wajib; harus UUID (lihat `readOptionalUuid`). */
export function readRequiredUuid(
  args: Record<string, unknown>,
  key: string,
): string {
  const value = readOptionalUuid(args, key);
  if (value === undefined) {
    throw new McpToolInputError(
      `Argument "${key}" is required. Add it to the call.`,
    );
  }
  return value;
}

/**
 * Teks yang BOLEH kosong (mis. caption draft; Draft Editor juga mengizinkan
 * caption kosong). Beda dari `readOptionalString` yang menolak teks kosong.
 * Panjang tidak dibatasi di sini; batasnya aturan domain
 * (`DRAFT_CAPTION_MAX_LENGTH`).
 */
export function readOptionalText(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = args[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new McpToolInputError(
      `Argument "${key}" must be a string (it may be empty).`,
    );
  }
  return value;
}

export function readRequiredText(
  args: Record<string, unknown>,
  key: string,
): string {
  const value = readOptionalText(args, key);
  if (value === undefined) {
    throw new McpToolInputError(
      `Argument "${key}" is required. Add it to the call (an empty string is allowed).`,
    );
  }
  return value;
}

/** Batas ukuran array yang ditegakkan runtime sebelum elemen diproses (skema JSON saja tidak cukup). */
export const MAX_UUID_ARRAY_ITEMS = 10;
export const MAX_DRAFT_TARGET_ITEMS = 50;

/** Array UUID opsional (mis. `mediaIds`); `[]` sah dan berarti "kosongkan". Maksimum `maxItems` elemen. */
export function readOptionalUuidArray(
  args: Record<string, unknown>,
  key: string,
  maxItems: number = MAX_UUID_ARRAY_ITEMS,
): string[] | undefined {
  const value = args[key];
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new McpToolInputError(
      `Argument "${key}" must be a list of UUID strings, e.g. ["3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b"]. Use [] for none.`,
    );
  }
  if (value.length > maxItems) {
    throw new McpToolInputError(
      `Argument "${key}" allows at most ${maxItems} items (got ${value.length}). Remove ${value.length - maxItems}.`,
    );
  }
  return value.map((item, index) => {
    if (typeof item !== "string" || !UUID_PATTERN.test(item)) {
      throw new McpToolInputError(
        `Argument "${key}" item ${index + 1} must be a UUID. Copy ids exactly as returned by the list tools.`,
      );
    }
    return item;
  });
}

export interface ParsedDraftTarget {
  connectedAccountId: string;
  contentFormat: string;
}

/**
 * Daftar target draft `[{ accountId, contentFormat }]` opsional; `[]` sah dan
 * berarti "hapus semua target". Hanya bentuk yang divalidasi di sini; nilai
 * `contentFormat` dan kepemilikan akun diperiksa aturan domain (ADR-039).
 */
export function readOptionalDraftTargets(
  args: Record<string, unknown>,
  key: string,
): ParsedDraftTarget[] | undefined {
  const value = args[key];
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new McpToolInputError(
      `Argument "${key}" must be a list of { accountId, contentFormat }, e.g. [{"accountId":"<id from list_accounts>","contentFormat":"post"}]. Use [] for none.`,
    );
  }
  if (value.length > MAX_DRAFT_TARGET_ITEMS) {
    throw new McpToolInputError(
      `Argument "${key}" allows at most ${MAX_DRAFT_TARGET_ITEMS} items (got ${value.length}). Remove ${value.length - MAX_DRAFT_TARGET_ITEMS}.`,
    );
  }
  return value.map((item, index) => {
    const label = `Argument "${key}" item ${index + 1}`;
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new McpToolInputError(
        `${label} must be an object { accountId, contentFormat }.`,
      );
    }
    const record = item as Record<string, unknown>;
    for (const field of Object.keys(record)) {
      if (field !== "accountId" && field !== "contentFormat") {
        throw new McpToolInputError(
          `${label}: unknown field "${field}". Allowed fields: accountId, contentFormat.`,
        );
      }
    }
    const accountId = record.accountId;
    if (typeof accountId !== "string" || !UUID_PATTERN.test(accountId)) {
      throw new McpToolInputError(
        `${label}: accountId must be a UUID from list_accounts.`,
      );
    }
    const contentFormat = record.contentFormat;
    if (typeof contentFormat !== "string" || contentFormat === "") {
      throw new McpToolInputError(
        `${label}: contentFormat is required. Use one of the account's supportedContentFormats from list_accounts.`,
      );
    }
    return { connectedAccountId: accountId, contentFormat };
  });
}
