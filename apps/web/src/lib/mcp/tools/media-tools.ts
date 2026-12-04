import { ValidationError } from "@/lib/utils/errors";
import { ALLOWED_MEDIA_MIME_TYPES, detectMediaMimeType } from "@/domains/media";
import { SafeFetchError, type SafeFetchErrorCode } from "@/lib/net/safe-fetch";

import { toZonedIso } from "../format";
import {
  McpToolInputError,
  McpToolTemporaryError,
  assertKnownArgs,
  readOptionalString,
  readRequiredText,
} from "../tool-input";
import type { McpToolDefinition } from "../tool-types";

/**
 * Tool tulis scope `draft` `upload_media` (T-155, ADR-138 § 3-5): satu URL per
 * panggilan. Handler tipis: validasi argumen, unduh lewat `remoteMedia`
 * (proteksi SSRF di `lib/net/safe-fetch`), deteksi tipe dari isi, lalu
 * `UploadMediaUseCase`. Kuota `write_actions` sudah dihitung gerbang
 * (`authorizeCall`) untuk setiap tool bercakup `draft`. Identitas dari grant.
 */

/**
 * `network_error` SENGAJA tidak di sini: pesannya sama dengan
 * `blocked_destination`, dan memetakannya ke kode berbeda akan menjadi oracle
 * enumerasi nama DNS internal (resolve privat vs. tidak ada).
 */
const TEMPORARY_FETCH_CODES: ReadonlySet<SafeFetchErrorCode> = new Set([
  "busy",
  "timeout",
]);

const MAX_URL_LENGTH = 2048;
const MAX_FILENAME_LENGTH = 120;

/** Buang path, karakter kontrol, dan pemisah; batasi panjang. Kosong -> null. */
export function sanitizeFilename(raw: string): string | null {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f\p{Cf}\p{Zl}\p{Zp}]/gu, "");
  const base = cleaned.split(/[\\/]/).pop() ?? "";
  const trimmed = base.replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  return trimmed === "" ? null : trimmed.slice(0, MAX_FILENAME_LENGTH);
}

function filenameFromUrl(url: URL): string | null {
  try {
    return sanitizeFilename(
      decodeURIComponent(url.pathname.split("/").pop() ?? ""),
    );
  } catch {
    return null;
  }
}

const uploadMedia: McpToolDefinition = {
  name: "upload_media",
  description:
    "Downloads one image or video from a public https URL into the workspace Media Library. Use it when the media you need is not in list_media yet. Needs the draft scope. One URL per call, at most 50 MB. Only JPEG, PNG, WebP, GIF, MP4 and MOV are accepted; the type is detected from the file content, not from the server's headers. At most 3 redirects are followed; internal or private addresses are rejected. Returns the media item: id (use it in mediaIds of create_draft, update_draft and schedule_posts), filename, type, mimeType, sizeBytes, createdAt. Slow or busy sources return a temporarily_unavailable error that is safe to retry later.",
  scope: "draft",
  inputSchema: {
    type: "object",
    properties: {
      url: {
        type: "string",
        maxLength: MAX_URL_LENGTH,
        description:
          "Public https URL of the media file (no credentials, no custom port).",
        examples: ["https://example.com/images/menu.jpg"],
      },
      filename: {
        type: "string",
        maxLength: MAX_FILENAME_LENGTH,
        description:
          "Optional file name for the Media Library. Default: taken from the URL.",
        examples: ["autumn-menu.jpg"],
      },
    },
    required: ["url"],
    additionalProperties: false,
    examples: [
      { url: "https://example.com/images/menu.jpg" },
      {
        url: "https://example.com/video/teaser.mp4",
        filename: "teaser.mp4",
      },
    ],
  },
  async handler(context, args) {
    assertKnownArgs(args, ["url", "filename"]);
    const url = readRequiredText(args, "url").trim();
    if (url === "" || url.length > MAX_URL_LENGTH) {
      throw new McpToolInputError(
        `Argument "url" is required and may be at most ${MAX_URL_LENGTH} characters. Send the full public https URL of the file.`,
      );
    }
    const filenameArg = readOptionalString(args, "filename");
    if (filenameArg !== undefined && filenameArg.length > MAX_FILENAME_LENGTH) {
      throw new McpToolInputError(
        `Argument "filename" may be at most ${MAX_FILENAME_LENGTH} characters (got ${filenameArg.length}). Shorten it or omit it to use the name from the URL.`,
      );
    }

    let downloaded;
    try {
      downloaded = await context.services.remoteMedia.download(url);
    } catch (error) {
      if (error instanceof SafeFetchError) {
        // Sementara (bisa dicoba lagi) vs. salah input; pesan tetap generik.
        // Catatan kuota: `write_actions` sudah dihitung `authorizeCall` sebelum
        // handler jalan, jadi panggilan yang ditolak `busy` tetap terhitung;
        // mengembalikannya butuh mengubah gerbang dan tidak dilakukan di sini.
        if (TEMPORARY_FETCH_CODES.has(error.code)) {
          throw new McpToolTemporaryError(error.message);
        }
        throw new ValidationError(error.message);
      }
      throw error;
    }

    const mimeType = detectMediaMimeType(downloaded.bytes);
    const meta = mimeType ? ALLOWED_MEDIA_MIME_TYPES[mimeType] : undefined;
    if (!mimeType || !meta) {
      throw new ValidationError(
        "The file content is not a supported type. Only JPEG, PNG, WebP, GIF, MP4 and MOV are accepted; check that the URL points to the media file itself, not to a web page.",
      );
    }

    const filename =
      (filenameArg !== undefined ? sanitizeFilename(filenameArg) : null) ??
      filenameFromUrl(downloaded.finalUrl) ??
      `media.${meta.extension}`;

    const item = await context.services.mediaUpload.execute({
      workspaceId: context.workspaceId,
      uploaderId: context.userId,
      actingUserId: context.userId,
      filename,
      mimeType,
      fileBuffer: downloaded.bytes,
    });

    return {
      targetId: item.id,
      data: {
        id: item.id,
        filename: item.filename,
        type: item.type,
        mimeType: item.mimeType,
        sizeBytes: Number(item.size),
        ...(item.url ? { url: item.url } : {}),
        createdAt: toZonedIso(item.createdAt, context.timeZone),
      },
    };
  },
};

export const MCP_MEDIA_TOOLS: readonly McpToolDefinition[] = [uploadMedia];
