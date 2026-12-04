import { MAX_AVATAR_BYTES } from "@/domains/identity";
import { ValidationError } from "@/lib/utils/errors";
import { StartPageDomainError } from "./errors";
import {
  START_PAGE_BIO_MAX_LENGTH,
  START_PAGE_LINK_LABEL_MAX_LENGTH,
  START_PAGE_TITLE_MAX_LENGTH,
} from "./value-objects/limits";
import { sanitizeAvatarUrl, sanitizeLinkUrl } from "./value-objects/safe-url";
import { normalizeSlug, parseSlug } from "./value-objects/slug";
import { isStartPageTheme, type StartPageTheme } from "./value-objects/theme";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new ValidationError(`${field} must be text.`);
  }
  return value;
}

/** Slug: normalisasi (trim+lowercase) lalu `parseSlug`; error domain -> `ValidationError`. */
export function validateSlugInput(raw: unknown): string {
  const input = requireString(raw, "Slug");
  try {
    return parseSlug(normalizeSlug(input));
  } catch (error) {
    if (error instanceof StartPageDomainError) {
      throw new ValidationError(error.message);
    }
    throw error;
  }
}

export function validateTitleInput(raw: unknown): string {
  const title = requireString(raw, "Title").trim();
  if (title.length === 0) throw new ValidationError("Title is required.");
  if (title.length > START_PAGE_TITLE_MAX_LENGTH) {
    throw new ValidationError(
      `Title can be at most ${START_PAGE_TITLE_MAX_LENGTH} characters.`,
    );
  }
  return title;
}

/** Bio opsional: kosong/null -> `null`. */
export function validateBioInput(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const bio = requireString(raw, "Bio").trim();
  if (bio.length === 0) return null;
  if (bio.length > START_PAGE_BIO_MAX_LENGTH) {
    throw new ValidationError(
      `Bio can be at most ${START_PAGE_BIO_MAX_LENGTH} characters.`,
    );
  }
  return bio;
}

/**
 * Batas foto profil Start Page = foto profil akun (identity, T-016.2):
 * satu sumber supaya batas tidak berbeda antara Settings dan Start Page.
 */
export {
  MAX_AVATAR_BYTES as START_PAGE_AVATAR_MAX_BYTES,
  ALLOWED_AVATAR_MIME_TYPES as START_PAGE_AVATAR_MIME_TYPES,
  ALLOWED_AVATAR_ACCEPT as START_PAGE_AVATAR_ACCEPT,
} from "@/domains/identity";

/** Satu sumber aturan ukuran foto profil untuk entry point dan service. */
export function assertAvatarSizeWithinLimit(sizeBytes: number): void {
  if (sizeBytes > MAX_AVATAR_BYTES) {
    throw new ValidationError("Avatar must be 2MB or smaller.");
  }
}

const IMAGE_SIGNATURES: Record<string, number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
};

/** `File.type` berasal dari klien; cocokkan dengan byte awal berkas. */
export function matchesImageSignature(
  contentType: string,
  buffer: Uint8Array,
): boolean {
  const signature = IMAGE_SIGNATURES[contentType];
  return (
    signature !== undefined &&
    signature.every((byte, index) => buffer[index] === byte)
  );
}

/** Avatar opsional: kosong/null -> `null`; selain itu wajib URL https valid. */
export function validateAvatarUrlInput(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const value = requireString(raw, "URL avatar").trim();
  if (value.length === 0) return null;
  const url = sanitizeAvatarUrl(value);
  if (!url) {
    throw new ValidationError("Avatar URL must be a valid https link.");
  }
  return url;
}

export function validateThemeInput(raw: unknown): StartPageTheme {
  if (!isStartPageTheme(raw)) {
    throw new ValidationError("Unknown theme.");
  }
  return raw;
}

export function validateLinkLabelInput(raw: unknown): string {
  const label = requireString(raw, "Label").trim();
  if (label.length === 0) throw new ValidationError("Label is required.");
  if (label.length > START_PAGE_LINK_LABEL_MAX_LENGTH) {
    throw new ValidationError(
      `Label can be at most ${START_PAGE_LINK_LABEL_MAX_LENGTH} characters.`,
    );
  }
  return label;
}

/** URL tautan: wajib http/https valid; hasil dikembalikan dalam bentuk kanonik. */
export function validateLinkUrlInput(raw: unknown): string {
  const url = sanitizeLinkUrl(raw);
  if (!url) {
    throw new ValidationError(
      "The link URL must be valid and start with http:// or https://.",
    );
  }
  return url;
}
