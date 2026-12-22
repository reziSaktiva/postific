import { PublishingDomainError } from "./errors";
import {
  getDateParts,
  getHour,
  getTimeZoneOffsetMs,
  isValidTimeZone,
  MS_PER_DAY,
  toDateKey,
} from "./wib-time";

/**
 * T-108 (KI-044): tidak ada validasi yang mencegah user men-Schedule post ke
 * waktu yang sudah lewat — baik tanggal hari ini dengan jam yang sudah lewat
 * (mis. jadwalkan jam 08:00 padahal sekarang jam 11:48) maupun tanggal di
 * masa lalu sama sekali (date picker Draft Editor, `ScheduleSection.tsx`, tidak punya batas `min`).
 * Post lolos ke Queue tanpa penolakan/warning apa pun.
 *
 * Perbandingan dilakukan terhadap detik penuh (bukan `<=` murni ke
 * millisecond `now`) supaya submit yang terjadi persis di detik yang sama
 * dengan waktu terjadwal tidak ditolak karena selisih milidetik semata —
 * mirror pola `pinterestBoardConstraintMessage`/`minMediaCountConstraintMessage`
 * (`xxxConstraintMessage` untuk client, `assertXxx` untuk server, satu
 * sumber pesan yang sama untuk keduanya).
 */
export const SCHEDULE_TIME_IN_PAST_MESSAGE =
  "The selected time has already passed. Choose a future date or time.";

/**
 * ADR-154 (KI-105): Outstand menolak `scheduledAt` lebih dari 30 hari ke
 * depan dengan HTTP 400 dan tidak membuat post (`outstand.so/docs/create-a-post`).
 * Ditolak di Postific sebelum memanggil Outstand.
 */
export const SCHEDULE_MAX_DAYS_AHEAD = 30;

/** Waktu terjauh yang boleh dijadwalkan relatif terhadap `now`. */
export function scheduleLatestAllowed(now: Date = new Date()): Date {
  return new Date(now.getTime() + SCHEDULE_MAX_DAYS_AHEAD * MS_PER_DAY);
}

/**
 * Tanggal terjauh ("YYYY-MM-DD" di `timeZone`) untuk atribut `max` input
 * tanggal, supaya hari di luar batas tidak bisa dipilih di kalender.
 */
export function scheduleMaxDateKey(
  now: Date = new Date(),
  timeZone: string = "UTC",
): string {
  return toDateKey(scheduleLatestAllowed(now), timeZone);
}

const LIMIT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * "28 Oct 2026 18:48 (Asia/Jakarta)". Dirakit dari helper zona `wib-time`,
 * bukan pola locale ICU (versi baru menyisipkan "at").
 */
function formatLimit(limit: Date, timeZone: string): string {
  const { year, month, day } = getDateParts(limit, timeZone);
  const minute = new Date(
    limit.getTime() + getTimeZoneOffsetMs(limit, timeZone),
  ).getUTCMinutes();
  const hh = String(getHour(limit, timeZone)).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return `${day} ${LIMIT_MONTHS[month]} ${year} ${hh}:${mm} (${timeZone})`;
}

/**
 * `null` kalau jadwal valid; selain itu pesan untuk Alert (client) dan galat
 * (server). Pesan batas atas menyebut batas tepat (tanggal + jam).
 */
export function scheduleTimeConstraintMessage(
  scheduledAt: Date,
  now: Date = new Date(),
  timeZone: string = "UTC",
): string | null {
  if (Number.isNaN(scheduledAt.getTime())) {
    return null;
  }
  const scheduledAtSeconds = Math.floor(scheduledAt.getTime() / 1000);
  const nowSeconds = Math.floor(now.getTime() / 1000);
  if (scheduledAtSeconds <= nowSeconds) {
    return SCHEDULE_TIME_IN_PAST_MESSAGE;
  }
  const limit = scheduleLatestAllowed(now);
  if (scheduledAtSeconds > Math.floor(limit.getTime() / 1000)) {
    return `Schedules can be at most ${SCHEDULE_MAX_DAYS_AHEAD} days from now. Choose a time no later than ${formatLimit(limit, timeZone)}.`;
  }
  return null;
}

/**
 * Defense-in-depth (T-108.2, T-198) — dipanggil di
 * `SchedulePostsUseCase.execute`, bukan hanya diandalkan dari validasi client
 * di `useDraftEditorForm.ts`. Menolak jadwal yang sudah lewat DAN yang lebih dari
 * `SCHEDULE_MAX_DAYS_AHEAD` hari ke depan.
 */
export function assertScheduledAtAllowed(
  scheduledAt: Date,
  now: Date = new Date(),
  timeZone: string = "UTC",
): void {
  const zone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const message = scheduleTimeConstraintMessage(scheduledAt, now, zone);
  if (message) {
    throw new PublishingDomainError(message);
  }
}
