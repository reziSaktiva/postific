import {
  countRangeDays,
  MAX_CUSTOM_RANGE_DAYS,
  MIN_CUSTOM_START_DATE,
  type DateKeyRange,
  type MetricChange,
} from "@/domains/publishing";

/** Badge text for a change: "+33%", "-8%", "+0.6pt" (T-322, same as T-045). */
export function formatChangeLabel(change: MetricChange): string {
  const sign = change.value > 0 ? "+" : "";
  return change.unit === "points"
    ? `${sign}${change.value.toFixed(1)}pt`
    : `${sign}${change.value}%`;
}

/** Whole number with thousands separators: "9,860" (English copy, ADR-169). */
export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

/** Engagement rate from the stored decimal: `0.065` becomes "6.5%". */
export function formatRate(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

const MONTHS = [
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

/** "Nov 2" or, with the year, "Nov 2, 2026". Input is a "YYYY-MM-DD" day key. */
export function formatDateKey(key: string, withYear: boolean): string {
  const [year, month, day] = key.split("-").map(Number);
  const text = `${MONTHS[month - 1]} ${day}`;
  return withYear ? `${text}, ${year}` : text;
}

/**
 * A range as dates: "Nov 2 - Dec 1, 2026". The first date also carries its
 * year when the range crosses a year, and a one-day range is a single date.
 */
export function formatRangeText(range: DateKeyRange): string {
  if (range.startDate === range.endDate) {
    return formatDateKey(range.endDate, true);
  }
  const crossesYear = range.startDate.slice(0, 4) !== range.endDate.slice(0, 4);
  return `${formatDateKey(range.startDate, crossesYear)} – ${formatDateKey(range.endDate, true)}`;
}

/** Channel filter button text: "All channels", one handle, or "3 channels". */
export function channelFilterLabel(
  selectedIds: string[],
  options: { id: string; handle: string }[],
): string {
  if (options.length > 0 && selectedIds.length === options.length) {
    return "All channels";
  }
  if (selectedIds.length === 1) {
    return options.find((o) => o.id === selectedIds[0])?.handle ?? "1 channel";
  }
  return `${selectedIds.length} channels`;
}

/**
 * Why a custom range cannot be applied, or `null` when it can. Mirrors what
 * the server accepts (T-321: real days, start not after end, not before
 * 2000-01-01, at most 366 days) plus "not after today".
 */
export function customRangeProblem(
  range: { startDate: string; endDate: string },
  today: string,
): string | null {
  if (range.startDate > range.endDate) {
    return "The end day must not be before the start day.";
  }
  if (range.endDate > today) {
    return "The end day cannot be in the future.";
  }
  if (range.startDate < MIN_CUSTOM_START_DATE) {
    return "The start day is too far back.";
  }
  if (countRangeDays(range) > MAX_CUSTOM_RANGE_DAYS) {
    return `A custom range can be at most ${MAX_CUSTOM_RANGE_DAYS} days.`;
  }
  return null;
}

/** Day key of a local calendar date (the picker works with local dates). */
export function dateToKey(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Local calendar date of a day key, at local midnight (for the picker). */
export function keyToDate(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}
