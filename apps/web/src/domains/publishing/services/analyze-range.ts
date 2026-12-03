import { asConnectedAccountId } from "@postific/shared";
import type { ConnectedAccountId } from "@postific/shared";

import { toDateKey, zonedMidnightUtc } from "../wib-time";

/**
 * Pure rules of the Analyze range read model (T-321, S-010, ADR-169
 * decisions 2 and 3): date presets, the previous range, change badges,
 * bucket-by-day and the URL state. No I/O.
 *
 * A range is a pair of inclusive calendar days ("YYYY-MM-DD") in the user's
 * time zone (ADR-146). Date arithmetic is done on those day keys, so a range
 * that crosses a DST change still counts whole calendar days; only
 * `toInstantRange` touches the time zone, to get the half-open `[start, end)`
 * instants the repositories filter on.
 */

export const ANALYZE_PRESETS = [
  "7d",
  "30d",
  "mtd",
  "last-month",
  "custom",
] as const;
export type AnalyzePreset = (typeof ANALYZE_PRESETS)[number];

/** Default preset (S-010: "Default 30 days"). */
export const DEFAULT_ANALYZE_PRESET: AnalyzePreset = "30d";

/** Inclusive calendar days "YYYY-MM-DD" in the user's time zone. */
export interface DateKeyRange {
  startDate: string;
  endDate: string;
}

/** Half-open instant range `[start, end)`. */
export interface InstantRange {
  start: Date;
  end: Date;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `Date.UTC` ms of a valid day key, else `null` ("2026-02-30" is invalid). */
function dateKeyToUtcMs(key: string): number | null {
  const match = DATE_KEY_PATTERN.exec(key);
  if (!match) return null;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function utcMsToDateKey(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** Day key `days` calendar days after `key` (negative = before). */
export function addDaysToDateKey(key: string, days: number): string {
  const ms = dateKeyToUtcMs(key);
  if (ms === null) {
    throw new RangeError(`Invalid date key: ${key}`);
  }
  return utcMsToDateKey(ms + days * MS_PER_DAY);
}

/** Number of calendar days in an inclusive range (a one-day range is 1). */
export function countRangeDays(range: DateKeyRange): number {
  const start = dateKeyToUtcMs(range.startDate);
  const end = dateKeyToUtcMs(range.endDate);
  if (start === null || end === null) {
    throw new RangeError("Invalid date range");
  }
  return Math.round((end - start) / MS_PER_DAY) + 1;
}

/**
 * Earliest custom start day. Keeps the previous range (which starts one span
 * earlier) a real date: `Date.UTC` maps years 0 to 99 to 1900 to 1999.
 */
export const MIN_CUSTOM_START_DATE = "2000-01-01";

/** Longest custom range in days; also bounds `getRangePostRows` (no row limit). */
export const MAX_CUSTOM_RANGE_DAYS = 366;

/** Why a custom range is not usable; `null` from `checkCustomDateRange` = usable. */
export type CustomDateRangeProblem =
  "malformed" | "reversed" | "too_early" | "too_long";

/**
 * A custom range is usable when both days are real dates, start <= end, the
 * start is not before 2000-01-01 and the span is at most 366 days. Returns
 * the first rule it breaks, so a caller that wants to explain (the MCP
 * `get_analytics` tool, T-337) does not repeat the rules; the Analyze page
 * keeps its silent fallback through `isValidDateKeyRange`.
 */
export function checkCustomDateRange(
  startDate: string | undefined,
  endDate: string | undefined,
): CustomDateRangeProblem | null {
  if (startDate === undefined || endDate === undefined) return "malformed";
  const start = dateKeyToUtcMs(startDate);
  const end = dateKeyToUtcMs(endDate);
  if (start === null || end === null) return "malformed";
  if (start > end) return "reversed";
  if (start < (dateKeyToUtcMs(MIN_CUSTOM_START_DATE) as number)) {
    return "too_early";
  }
  if (Math.round((end - start) / MS_PER_DAY) + 1 > MAX_CUSTOM_RANGE_DAYS) {
    return "too_long";
  }
  return null;
}

function isValidDateKeyRange(
  startDate: string | undefined,
  endDate: string | undefined,
): boolean {
  return checkCustomDateRange(startDate, endDate) === null;
}

/**
 * Preset to range. Ranges end today (in the user's zone) and today counts:
 * "7 days" = today and the 6 days before it, "30 days" = today and the 29
 * before ("Nov 2 - Dec 1" on Dec 1). "Month to date" runs from the 1st to
 * today, "Last month" is the whole previous calendar month. "Custom" returns
 * the given range, or the default preset when it is missing or not valid.
 */
export function resolvePresetRange(input: {
  preset: AnalyzePreset;
  now: Date;
  timeZone: string;
  custom?: DateKeyRange | null;
}): DateKeyRange {
  const today = toDateKey(input.now, input.timeZone);
  const todayMs = dateKeyToUtcMs(today) as number;
  const todayDate = new Date(todayMs);
  const year = todayDate.getUTCFullYear();
  const month = todayDate.getUTCMonth();

  switch (input.preset) {
    case "7d":
      return { startDate: addDaysToDateKey(today, -6), endDate: today };
    case "30d":
      return { startDate: addDaysToDateKey(today, -29), endDate: today };
    case "mtd":
      return {
        startDate: utcMsToDateKey(Date.UTC(year, month, 1)),
        endDate: today,
      };
    case "last-month":
      return {
        startDate: utcMsToDateKey(Date.UTC(year, month - 1, 1)),
        endDate: utcMsToDateKey(Date.UTC(year, month, 0)),
      };
    case "custom":
      if (
        input.custom &&
        isValidDateKeyRange(input.custom.startDate, input.custom.endDate)
      ) {
        return { ...input.custom };
      }
      return resolvePresetRange({ ...input, preset: DEFAULT_ANALYZE_PRESET });
  }
}

/**
 * The range of equal length that ends the day before `range` starts
 * (ADR-169 decision 2).
 */
export function previousRange(range: DateKeyRange): DateKeyRange {
  const days = countRangeDays(range);
  return {
    startDate: addDaysToDateKey(range.startDate, -days),
    endDate: addDaysToDateKey(range.startDate, -1),
  };
}

/**
 * Half-open instants of a day range in `timeZone`: 00:00 of the first day up
 * to (not including) 00:00 of the day after the last day. A post at 23:59:59
 * of the last day is inside; one at 00:00 of the next day is not.
 */
export function toInstantRange(
  range: DateKeyRange,
  timeZone: string,
): InstantRange {
  const start = dateKeyToUtcMs(range.startDate);
  const end = dateKeyToUtcMs(range.endDate);
  if (start === null || end === null) {
    throw new RangeError("Invalid date range");
  }
  const s = new Date(start);
  const e = new Date(end);
  return {
    start: zonedMidnightUtc(
      s.getUTCFullYear(),
      s.getUTCMonth(),
      s.getUTCDate(),
      timeZone,
    ),
    end: zonedMidnightUtc(
      e.getUTCFullYear(),
      e.getUTCMonth(),
      e.getUTCDate() + 1,
      timeZone,
    ),
  };
}

/**
 * Change badge between the previous and the current range. `value` is signed
 * and already rounded: whole percent for counts and sums, percentage points
 * with one decimal for the engagement rate.
 */
export interface MetricChange {
  direction: "up" | "down";
  value: number;
  unit: "percent" | "points";
}

/**
 * Relative change (percent, rounded to a whole number) for Posts, Reach,
 * Impressions, Reactions and Comments. No change (`null`) when either side
 * has no data, when the previous value is 0, or when the change rounds to 0.
 */
export function computeRelativeChange(
  current: number | null,
  previous: number | null,
): MetricChange | null {
  if (current === null || previous === null || previous === 0) {
    return null;
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) {
    return null;
  }
  return {
    direction: percent > 0 ? "up" : "down",
    value: percent,
    unit: "percent",
  };
}

/**
 * Change of the engagement rate in percentage points (stored decimals times
 * 100, one decimal). Same no-change rules as `computeRelativeChange`.
 */
export function computeEngagementRateChange(
  current: number | null,
  previous: number | null,
): MetricChange | null {
  if (current === null || previous === null || previous === 0) {
    return null;
  }
  const points = Math.round((current - previous) * 1000) / 10;
  if (points === 0) {
    return null;
  }
  return {
    direction: points > 0 ? "up" : "down",
    value: points,
    unit: "points",
  };
}

export interface DayBucket {
  /** Calendar day "YYYY-MM-DD" in the user's time zone. */
  date: string;
  total: number;
  byChannel: Record<string, number>;
}

/**
 * Count posts per calendar day (in `timeZone`) and per channel, for the
 * "Posts per channel" chart. Every day of the range is returned, days with no
 * post as zero; posts outside the range are ignored.
 */
export function bucketPostsByDay(
  posts: { connectedAccountId: ConnectedAccountId; publishedAt: Date }[],
  range: DateKeyRange,
  timeZone: string,
): DayBucket[] {
  const days = countRangeDays(range);
  const buckets = new Map<string, DayBucket>();
  const ordered: DayBucket[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = addDaysToDateKey(range.startDate, offset);
    const bucket: DayBucket = { date, total: 0, byChannel: {} };
    buckets.set(date, bucket);
    ordered.push(bucket);
  }
  for (const post of posts) {
    const bucket = buckets.get(toDateKey(post.publishedAt, timeZone));
    if (!bucket) continue;
    bucket.total += 1;
    bucket.byChannel[post.connectedAccountId] =
      (bucket.byChannel[post.connectedAccountId] ?? 0) + 1;
  }
  return ordered;
}

/** Loose shape of Next.js `searchParams` / `URLSearchParams` entries. */
export type AnalyzeSearchParams = Record<string, string | string[] | undefined>;

/**
 * The validated Analyze view. `channelIds` is never empty unless the
 * workspace owns no channel: no (or no valid) selection means every owned
 * channel.
 */
export interface AnalyzeViewState {
  preset: AnalyzePreset;
  current: DateKeyRange;
  previous: DateKeyRange;
  channelIds: ConnectedAccountId[];
}

function readList(searchParams: AnalyzeSearchParams, keys: string[]): string[] {
  const values: string[] = [];
  for (const key of keys) {
    const raw = searchParams[key];
    if (raw === undefined) continue;
    for (const item of Array.isArray(raw) ? raw : [raw]) {
      // Server Action input is not guaranteed to be strings.
      if (typeof item === "string") values.push(item);
    }
  }
  return values;
}

function readFirst(
  searchParams: AnalyzeSearchParams,
  key: string,
): string | undefined {
  const raw = searchParams[key];
  const first = Array.isArray(raw) ? raw[0] : raw;
  return typeof first === "string" ? first : undefined;
}

/**
 * Parse and validate the Analyze URL state in one place (T-321). URL shape:
 * `?dateRange=7d|30d|mtd|last-month|custom&start=YYYY-MM-DD&end=YYYY-MM-DD
 * &channels[]=<id>&channels[]=<id>` (`start`/`end` only with `custom`).
 *
 * Safe fallbacks, never an error: an unknown `dateRange`, or `custom` with a
 * missing, malformed or reversed range, becomes the default preset (30 days);
 * a channel id the workspace does not own (`ownedChannelIds`) is dropped, and
 * when none is left the view covers every owned channel.
 */
export function resolveAnalyzeViewState(
  searchParams: AnalyzeSearchParams,
  context: {
    now: Date;
    timeZone: string;
    ownedChannelIds: ConnectedAccountId[];
  },
): AnalyzeViewState {
  const rawPreset = readFirst(searchParams, "dateRange");
  const preset = (ANALYZE_PRESETS as readonly string[]).includes(
    rawPreset ?? "",
  )
    ? (rawPreset as AnalyzePreset)
    : DEFAULT_ANALYZE_PRESET;

  const customStart = readFirst(searchParams, "start");
  const customEnd = readFirst(searchParams, "end");
  const custom =
    preset === "custom" && isValidDateKeyRange(customStart, customEnd)
      ? { startDate: customStart as string, endDate: customEnd as string }
      : null;
  const effectivePreset =
    preset === "custom" && !custom ? DEFAULT_ANALYZE_PRESET : preset;

  const current = resolvePresetRange({
    preset: effectivePreset,
    now: context.now,
    timeZone: context.timeZone,
    custom,
  });

  const owned = new Set<string>(context.ownedChannelIds);
  const requested = [
    ...new Set(readList(searchParams, ["channels[]", "channels"])),
  ].filter((id) => owned.has(id));

  return {
    preset: effectivePreset,
    current,
    previous: previousRange(current),
    channelIds:
      requested.length > 0
        ? requested.map(asConnectedAccountId)
        : [...context.ownedChannelIds],
  };
}
