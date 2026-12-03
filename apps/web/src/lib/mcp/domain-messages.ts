import {
  CAPTION_REQUIRED_MESSAGE,
  MIXED_STORY_CAPTION_MESSAGE,
  MIXED_STORY_CAPTION_SCHEDULE_MESSAGE,
  NOT_SCHEDULABLE_CONFLICT_MESSAGE,
  PINTEREST_VIA_MCP_MESSAGE,
  READONLY_TERMINAL_CONFLICT_MESSAGE,
  REEL_REQUIRES_VIDEO_MESSAGE,
} from "@/domains/publishing";

/**
 * English, actionable text for the errors other domains raise in Bahasa
 * Indonesia (S-011, T-336.2, King Rezi 2026-12-03). Applied ONLY at the MCP
 * boundary (`run-tool.ts` and the per-content failures of `schedule_posts`):
 * domain messages and UI text are not touched.
 *
 * The domains only expose a message (no code), so entries match the message.
 * Messages a domain exports as a constant are matched through that constant,
 * so a reworded constant cannot silently stop matching without the import
 * changing. A message with no entry is returned UNCHANGED: showing the
 * original is better than hiding the facts. `domain-messages.test.ts` scans
 * the domain files these errors come from, so a new unmapped message fails a
 * test instead of reaching clients unnoticed.
 */

type Rewrite = string | ((match: RegExpMatchArray) => string);

const EXACT: ReadonlyMap<string, string> = new Map([
  [
    REEL_REQUIRES_VIDEO_MESSAGE,
    "A Reel needs exactly one video. Replace the media with a video, or choose the Post or Story format.",
  ],
  [
    PINTEREST_VIA_MCP_MESSAGE,
    "Pinterest accounts cannot be scheduled through MCP because no board can be chosen here. Ask the user to schedule Pinterest accounts in the Postific app.",
  ],
  [
    CAPTION_REQUIRED_MESSAGE,
    "A caption is required unless every content uses the Story format (a Story is shown without a caption). Add a caption.",
  ],
  [
    MIXED_STORY_CAPTION_MESSAGE,
    "A Story cannot be combined with other targets while the caption is set. Empty the caption, or send the Story separately from the other targets.",
  ],
  [
    MIXED_STORY_CAPTION_SCHEDULE_MESSAGE,
    "A Story cannot be combined with other targets while the caption is set. Empty the caption, or schedule the Story separately from the other targets.",
  ],
  [
    READONLY_TERMINAL_CONFLICT_MESSAGE,
    "A post with status Published, Failed or Imported is read-only: it cannot be changed, deleted, scheduled or cancelled.",
  ],
  [
    NOT_SCHEDULABLE_CONFLICT_MESSAGE,
    "This post is already scheduled. Only a person can cancel the schedule, in the Postific app, before it can be scheduled again.",
  ],
]);

const PATTERNS: readonly (readonly [RegExp, Rewrite])[] = [
  // Safety Check and content rules (publishing)
  [
    /^Waktu jadwal tidak valid\.$/,
    "The scheduled time is not valid. Send a real ISO 8601 time, e.g. 2026-11-10T09:00:00+07:00.",
  ],
  [
    /^Waktu yang dipilih sudah lewat\./,
    "The scheduled time is in the past. Pick a future date and time.",
  ],
  [
    /^Jadwal maksimal (\d+) hari dari sekarang\. Pilih waktu paling lambat (.+)\.$/,
    (m) =>
      `The schedule may be at most ${m[1]} days from now. Choose a time no later than ${m[2]}.`,
  ],
  [
    /^Content format "(.*)" tidak diizinkan untuk platform "(.*)"\. Format yang diizinkan: (.*)\.$/,
    (m) =>
      `Content format "${m[1]}" is not allowed for platform "${m[2]}". Allowed formats: ${m[3]}. Use one of the account's supportedContentFormats from list_accounts.`,
  ],
  [
    /^Content format "(.*)" tidak dikenal\.$/,
    (m) =>
      `Content format "${m[1]}" is not known. Use a value from supportedContentFormats in list_accounts.`,
  ],
  [
    /^Jumlah media \((\d+)\) melebihi batas maksimum (\d+) untuk format yang sedang dipilih\.$/,
    (m) =>
      `Media count (${m[1]}) exceeds the maximum of ${m[2]} for the selected format. Remove media or choose another format.`,
  ],
  [
    /^(.+) tidak bisa dipublish tanpa media\. Tambahkan minimal (\d+) gambar atau video\.$/,
    (m) =>
      `${m[1].replace(/ dan /g, " and ")} cannot be published without media. Add at least ${m[2]} image or video.`,
  ],
  [
    /^Pilih board Pinterest sebelum menjadwalkan atau mempublish\./,
    "Choose a Pinterest board before scheduling or publishing. A board is required; a pin cannot be sent without one. (Pinterest cannot be scheduled through MCP.)",
  ],
  [
    /^Satu jadwal atau publish hanya bisa memuat satu akun Pinterest\./,
    "One schedule or publish can include only one Pinterest account. Outstand accepts one board per post, so schedule other Pinterest accounts separately.",
  ],
  // Roles (publishing rbac)
  [
    /^Anda tidak memiliki izin untuk menjadwalkan konten \(Schedule\)\.$/,
    "You do not have permission to schedule content (the Schedule action). Your role in this workspace does not allow it; ask the user to use an account with a role that can schedule.",
  ],
  [
    /^Anda tidak memiliki izin untuk mempublikasikan konten secara langsung \(Publish Now\)\.$/,
    "You do not have permission to publish content directly (Publish Now). Your role in this workspace does not allow it.",
  ],
  [
    /^Anda tidak memiliki izin untuk mengubah status konten ini\.$/,
    "You do not have permission to change the status of this content. Your role in this workspace does not allow it.",
  ],
  [
    /^Anda tidak memiliki izin untuk membatalkan jadwal post ini \(Cancel Schedule\)\.$/,
    "You do not have permission to cancel the schedule of this post. Your role in this workspace does not allow it.",
  ],
  [
    /^Anda tidak memiliki izin untuk menghapus post ini \(Delete Post\)\.$/,
    "You do not have permission to delete this post. Your role in this workspace does not allow it.",
  ],
  [
    /^Hanya Owner atau Admin yang bisa menjalankan sinkronisasi impor manual \(Sync Now\)\.$/,
    "Only an Owner or Admin can run a manual import sync (Sync Now).",
  ],
  [
    /^Anda bukan anggota aktif workspace ini\.$/,
    "You are not an active member of this workspace.",
  ],
  // Drafts (compose-draft, resolve-draft-media-ids)
  [
    /^Tidak ada yang diubah: isi minimal satu dari caption, mediaIds, atau targets\.$/,
    "Nothing to change: send at least one of caption, mediaIds or targets.",
  ],
  [
    /^Draft tidak ditemukan\.$/,
    "Draft not found. Use a postId from list_drafts or create_draft that belongs to this workspace.",
  ],
  [
    /^Caption terlalu panjang \((\d+) karakter\)\. Batas maksimum (\d+) karakter\.$/,
    (m) =>
      `The caption is too long (${m[1]} characters). The maximum is ${m[2]} characters. Shorten it.`,
  ],
  [
    /^Post ini sudah dijadwalkan sehingga tidak bisa diubah lewat update_draft\./,
    "This post is already scheduled, so update_draft cannot change it. Only a person can cancel the schedule, in the Postific app.",
  ],
  [
    /^Hanya post berstatus draft, in_review, atau ready_to_schedule yang bisa diubah lewat update_draft \(status saat ini: (.*)\)\.$/,
    (m) =>
      `Only posts with status draft, in_review or ready_to_schedule can be changed with update_draft (current status: ${m[1]}).`,
  ],
  [
    /^Post tidak bisa diperbarui — tidak ditemukan atau statusnya bukan Draft, In Review, atau Ready to Schedule\.$/,
    "The post cannot be updated: it was not found, or its status is not Draft, In Review or Ready to Schedule.",
  ],
  [
    /^Salah satu media yang dipilih tidak ditemukan atau bukan milik workspace ini\.$/,
    "One of the selected media items was not found or does not belong to this workspace. Use media ids from list_media or upload_media.",
  ],
  [
    /^Media yang sama dipilih lebih dari sekali\./,
    "The same media item was selected more than once. List each media id only once.",
  ],
  [
    /^Akun yang sama dipilih lebih dari sekali\./,
    "The same account was selected more than once. Use each account in at most one target.",
  ],
  // Scheduling (schedule-contents, resolve-schedule-targets, schedule-posts)
  [
    /^Isi minimal satu konten untuk dijadwalkan\.$/,
    "Add at least one content to schedule.",
  ],
  [
    /^Pilih minimal satu akun tujuan\./,
    "Choose at least one target account. A content without targets cannot be scheduled.",
  ],
  [
    /^Target \((\d+)\) melebihi jumlah akun terhubung di workspace ini \((\d+)\)\.$/,
    (m) =>
      `The number of targets (${m[1]}) exceeds the connected accounts in this workspace (${m[2]}).`,
  ],
  [
    /^Akun (.+) \((.+)\) tidak aktif( dan perlu dihubungkan ulang)?\. Hubungkan ulang di Settings > Connected Accounts, lalu jadwalkan lagi\.$/,
    (m) =>
      `Account ${m[1]} (${m[2]}) is not active${m[3] ? " and must be reconnected" : ""}. Ask the user to reconnect it in Settings > Connected Accounts, then schedule again.`,
  ],
  [
    /^Salah satu akun yang dipilih tidak ditemukan di daftar akun terhubung workspace ini\.$/,
    "One of the selected accounts was not found among this workspace's connected accounts. Use account ids from list_accounts.",
  ],
  [
    /^Post tidak bisa dijadwalkan — status saat ini bukan Draft, In Review, atau Ready to Schedule, salah satu akun bukan milik workspace ini, atau post tidak ditemukan\.$/,
    "The post cannot be scheduled: its status is not Draft, In Review or Ready to Schedule, an account does not belong to this workspace, or the post was not found.",
  ],
  [
    /^Penyedia sosial menolak jadwal ini\./,
    "The social provider rejected this schedule. The post was marked Failed; ask the user to check Publish > History in the Postific app before scheduling again.",
  ],
  [
    /^Terjadi kesalahan saat menjadwalkan konten ini\./,
    "An error occurred while scheduling this content. Check list_scheduled_posts before retrying, to avoid a duplicate post.",
  ],
  [
    /^Post ini punya media, tetapi penyimpanan media tidak terhubung\./,
    "This post has media, but media storage is not connected. Scheduling was cancelled so the content is not published without its media.",
  ],
  [
    /^Sebagian media pada post ini tidak ditemukan\./,
    "Some media of this post was not found. Scheduling was cancelled so the order and content of the media do not change. Check the media ids with list_media.",
  ],
  // Not found (publishing, media, workspace)
  [
    /^Post tidak ditemukan\.$/,
    "Post not found. Use a postId from the list tools that belongs to this workspace.",
  ],
  [
    /^Riwayat post tidak ditemukan\.$/,
    "Published post not found. Use a postId from list_published_posts (status published or imported) that belongs to this workspace.",
  ],
  [/^Media tidak ditemukan\.$/, "Media not found. Use an id from list_media."],
  [
    /^Workspace tidak ditemukan\.$/,
    "Workspace not found. The connection may point to a deleted workspace; ask the user to reconnect the client.",
  ],
  // Media upload
  [
    /^Tipe file tidak didukung: (.*)\.$/,
    (m) =>
      `Unsupported file type: ${m[1]}. Only JPEG, PNG, WebP, GIF, MP4 and MOV are accepted.`,
  ],
  [
    /^Ukuran file \((\d+) bytes\) melebihi batas maksimum (\d+) bytes \(50 MB\)\.$/,
    (m) =>
      `The file size (${m[1]} bytes) exceeds the maximum of ${m[2]} bytes (50 MB). Use a smaller file.`,
  ],
];

/** English text for a domain error message; unchanged when there is no entry. */
export function translateDomainMessage(message: string): string {
  const exact = EXACT.get(message);
  if (exact !== undefined) {
    return exact;
  }
  for (const [pattern, rewrite] of PATTERNS) {
    const match = pattern.exec(message);
    if (match) {
      return typeof rewrite === "string" ? rewrite : rewrite(match);
    }
  }
  return message;
}
