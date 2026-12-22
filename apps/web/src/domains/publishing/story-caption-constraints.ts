import { ContentFormat } from "@postific/shared";

/**
 * Aturan caption dan Story (KI-073) yang dipakai bersama Draft Editor
 * (`useDraftEditorForm.ts`) dan Safety Check di server (`assertScheduleSafetyCheck`,
 * T-153), supaya tidak ada dua salinan yang bisa menyimpang (T-192.1). Pola
 * sama `pinterestBoardConstraintMessage`: fungsi murni, mengembalikan pesan
 * atau `null`.
 */
export const CAPTION_REQUIRED_MESSAGE =
  "A caption is required, unless all of this content uses the Story format (Stories show without a caption).";

export const MIXED_STORY_CAPTION_MESSAGE =
  "A Story can't be combined with other targets while a caption is filled in — clear the caption or publish the Story separately from the other targets.";

/** Teks untuk jalur jadwal server (Safety Check, `schedule_posts`); tidak diubah dari sebelum T-192.1. */
export const MIXED_STORY_CAPTION_SCHEDULE_MESSAGE =
  "A Story can't be combined with other targets while a caption is filled in. Clear the caption or schedule the Story separately from the other targets.";

/** Caption wajib hanya bila tidak ada target Story sama sekali. */
export function isCaptionRequiredForFormats(
  formats: ReadonlyArray<ContentFormat>,
): boolean {
  return !formats.includes(ContentFormat.Story);
}

/** Pesan bila caption kosong padahal wajib; `null` bila boleh. */
export function captionRequiredConstraintMessage(
  caption: string,
  formats: ReadonlyArray<ContentFormat>,
): string | null {
  return isCaptionRequiredForFormats(formats) && caption.trim().length === 0
    ? CAPTION_REQUIRED_MESSAGE
    : null;
}

/** Pesan bila Story digabung target lain selama caption terisi; `null` bila aman. */
export function mixedStoryCaptionConstraintMessage(
  caption: string,
  formats: ReadonlyArray<ContentFormat>,
  message: string = MIXED_STORY_CAPTION_MESSAGE,
): string | null {
  const hasStory = formats.includes(ContentFormat.Story);
  const hasNonStory = formats.some((format) => format !== ContentFormat.Story);
  return hasStory && hasNonStory && caption.trim().length > 0 ? message : null;
}
