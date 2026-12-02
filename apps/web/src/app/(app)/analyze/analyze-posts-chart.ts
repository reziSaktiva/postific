import type { ConnectedAccountId } from "@postific/shared";

import {
  bucketPostsByDay,
  countRangeDays,
  type DateKeyRange,
} from "@/domains/publishing";

import { formatCount, formatDateKey } from "./analyze-format";

/** Ranges longer than this many days are drawn one bar per week (ADR-169). */
export const POSTS_CHART_WEEKLY_AFTER_DAYS = 31;

export type PostsChartGranularity = "day" | "week";

/** One bar: a day, or a 7-day block counted from the range start (the last block may be shorter). */
export interface PostsChartBucket {
  /** First day, "YYYY-MM-DD" in the user's time zone. */
  startDate: string;
  /** Last day; the same as `startDate` for a day bucket. */
  endDate: string;
  total: number;
  byChannel: Record<string, number>;
}

interface PostForChart {
  connectedAccountId: ConnectedAccountId;
  publishedAt: Date;
}

/** Posts per calendar day of `range` in `timeZone`; days without a post are zero. */
export function bucketPostsPerDay(
  posts: PostForChart[],
  range: DateKeyRange,
  timeZone: string,
): PostsChartBucket[] {
  return bucketPostsByDay(posts, range, timeZone).map((day) => ({
    startDate: day.date,
    endDate: day.date,
    total: day.total,
    byChannel: day.byChannel,
  }));
}

/**
 * Posts per week of `range` in `timeZone`: 7-day blocks counted from the first
 * day of the range, so every bar but the last spans the same seven days. The
 * last block ends on the last day of the range.
 */
export function bucketPostsPerWeek(
  posts: PostForChart[],
  range: DateKeyRange,
  timeZone: string,
): PostsChartBucket[] {
  const days = bucketPostsPerDay(posts, range, timeZone);
  const weeks: PostsChartBucket[] = [];
  for (let index = 0; index < days.length; index += 7) {
    const block = days.slice(index, index + 7);
    const byChannel: Record<string, number> = {};
    for (const day of block) {
      for (const [channel, count] of Object.entries(day.byChannel)) {
        byChannel[channel] = (byChannel[channel] ?? 0) + count;
      }
    }
    weeks.push({
      startDate: block[0].startDate,
      endDate: block[block.length - 1].endDate,
      total: block.reduce((sum, day) => sum + day.total, 0),
      byChannel,
    });
  }
  return weeks;
}

export function postsChartGranularity(
  range: DateKeyRange,
): PostsChartGranularity {
  return countRangeDays(range) > POSTS_CHART_WEEKLY_AFTER_DAYS ? "week" : "day";
}

/** Buckets for the chart: by day up to 31 days, by week above that. */
export function bucketPostsForChart(
  posts: PostForChart[],
  range: DateKeyRange,
  timeZone: string,
): { granularity: PostsChartGranularity; buckets: PostsChartBucket[] } {
  const granularity = postsChartGranularity(range);
  return {
    granularity,
    buckets:
      granularity === "week"
        ? bucketPostsPerWeek(posts, range, timeZone)
        : bucketPostsPerDay(posts, range, timeZone),
  };
}

/** Axis text of a bar: the day ("Nov 2") or the first day of the week. */
export function bucketAxisLabel(bucket: PostsChartBucket): string {
  return formatDateKey(bucket.startDate, false);
}

/** Tooltip title of a bar: "Nov 2, 2026" or, for a week, "Nov 2 - Nov 8, 2026". */
export function bucketTitle(bucket: PostsChartBucket): string {
  if (bucket.startDate === bucket.endDate) {
    return formatDateKey(bucket.startDate, true);
  }
  return `${formatDateKey(bucket.startDate, false)} – ${formatDateKey(bucket.endDate, true)}`;
}

/**
 * Colour of a series whose platform already has `sameBefore` series before it:
 * the brand colour itself for the first, then the same hue mixed toward the
 * card colour (lighter in light mode, darker in dark mode), never below 35%.
 */
export function shadeSeriesColor(color: string, sameBefore: number): string {
  if (sameBefore <= 0) return color;
  const share = Math.max(35, 100 - sameBefore * 30);
  return `color-mix(in srgb, ${color} ${share}%, var(--card))`;
}

/** One chart series: a selected channel and the key its numbers use in the rows. */
export interface PostsChartSeries {
  /** Row key: "ch0", "ch1", ... (a safe CSS and data key). */
  key: string;
  connectedAccountId: string;
}

export type PostsChartRow = {
  label: string;
  title: string;
} & Record<string, number | string>;

/** Rows for Recharts: one per bucket, one number per series. */
export function toChartRows(
  buckets: PostsChartBucket[],
  series: PostsChartSeries[],
): PostsChartRow[] {
  return buckets.map((bucket) => {
    const row: PostsChartRow = {
      label: bucketAxisLabel(bucket),
      title: bucketTitle(bucket),
    };
    for (const item of series) {
      row[item.key] = bucket.byChannel[item.connectedAccountId] ?? 0;
    }
    return row;
  });
}

/** Posts of every bucket for one channel. */
export function channelTotal(
  buckets: PostsChartBucket[],
  connectedAccountId: string,
): number {
  return buckets.reduce(
    (sum, bucket) => sum + (bucket.byChannel[connectedAccountId] ?? 0),
    0,
  );
}

/** The text a screen reader gets for the chart. */
export function postsChartSummary(input: {
  granularity: PostsChartGranularity;
  buckets: PostsChartBucket[];
  channels: { label: string; total: number }[];
}): string {
  const { granularity, buckets, channels } = input;
  const total = buckets.reduce((sum, bucket) => sum + bucket.total, 0);
  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  const span = `${formatDateKey(first.startDate, false)} to ${formatDateKey(last.endDate, true)}`;
  const unit = granularity === "week" ? "week" : "day";
  const split = channels
    .map((channel) => `${channel.label} ${formatCount(channel.total)}`)
    .join(", ");
  return `Stacked bars of posts sent per ${unit} from ${span}, ${formatCount(total)} ${total === 1 ? "post" : "posts"} in total. ${split}.`;
}
