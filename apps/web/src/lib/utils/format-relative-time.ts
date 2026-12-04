const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Formats a past date as English relative time (e.g. "2 hours ago").
 * `timeZone` (zona IANA pengguna, T-147) dipakai untuk tanggal absolut
 * (≥ 7 hari) dan selalu eksplisit.
 */
export function formatRelativeTime(
  date: Date,
  timeZone: string,
  now: Date = new Date(),
): string {
  const diffMs = now.getTime() - date.getTime();

  if (diffMs < MINUTE) {
    return "just now";
  }
  if (diffMs < HOUR) {
    const minutes = Math.floor(diffMs / MINUTE);
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  }
  if (diffMs < DAY) {
    const hours = Math.floor(diffMs / HOUR);
    return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  }
  const days = Math.floor(diffMs / DAY);
  if (days === 1) {
    return "yesterday";
  }
  if (days < 7) {
    return `${days} days ago`;
  }

  return date.toLocaleDateString("id-ID", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
