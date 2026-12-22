import {
  addDaysToDateKey,
  countRangeDays,
  type AnalyzeFollowers,
  type DateKeyRange,
} from "@/domains/publishing";

import { formatCount, formatDateKey } from "./analyze-format";
import {
  POSTS_CHART_WEEKLY_AFTER_DAYS,
  type PostsChartGranularity,
} from "./analyze-posts-chart";

/** What the Followers section draws (T-331, ADR-169 addendum). */
export type FollowersView = "bar" | "line" | "growth";

/**
 * One point of the Bar and Line charts: the followers at the END of a day, or
 * of a 7-day block counted from the range start (the last block may be
 * shorter), per channel and in total.
 */
export interface FollowerBucket {
  startDate: string;
  endDate: string;
  byChannel: Record<string, number>;
  total: number;
}

/** Ranges longer than the Posts chart's limit are drawn one point per week. */
export function followersGranularity(
  range: DateKeyRange,
): PostsChartGranularity {
  return countRangeDays(range) > POSTS_CHART_WEEKLY_AFTER_DAYS ? "week" : "day";
}

/**
 * Buckets the stored daily counts of `channelIds` (the channels that have a
 * start and a change). A bucket's value for a channel is its last stored count
 * on or before the bucket's last day, taken from inside the range. A bucket is
 * only drawn once every channel has such a count, so a channel that starts
 * later never makes the total jump from a missing value, and a day without a
 * stored count is not drawn as a drop to 0.
 */
export function bucketFollowers(
  series: AnalyzeFollowers["series"],
  channelIds: string[],
  range: DateKeyRange,
): { granularity: PostsChartGranularity; buckets: FollowerBucket[] } {
  const granularity = followersGranularity(range);
  const step = granularity === "week" ? 7 : 1;
  const days = countRangeDays(range);
  const wanted = new Set(channelIds);
  const countsByChannel = new Map<string, Map<string, number>>();
  for (const point of series) {
    if (!wanted.has(point.connectedAccountId)) continue;
    const counts = countsByChannel.get(point.connectedAccountId) ?? new Map();
    counts.set(point.day, point.followers);
    countsByChannel.set(point.connectedAccountId, counts);
  }

  const lastKnown = new Map<string, number>();
  const buckets: FollowerBucket[] = [];
  for (let offset = 0; offset < days; offset += step) {
    const startDate = addDaysToDateKey(range.startDate, offset);
    const endDate = addDaysToDateKey(
      range.startDate,
      Math.min(offset + step, days) - 1,
    );
    for (
      let inner = offset;
      inner < Math.min(offset + step, days);
      inner += 1
    ) {
      const key = addDaysToDateKey(range.startDate, inner);
      for (const [id, counts] of countsByChannel) {
        const value = counts.get(key);
        if (value !== undefined) lastKnown.set(id, value);
      }
    }
    if (channelIds.some((id) => !lastKnown.has(id))) continue;
    // Skip a bucket with no new count at all in its span: nothing was
    // captured, so nothing is drawn (the line simply spans the gap).
    const hasNew = channelIds.some((id) => {
      const counts = countsByChannel.get(id);
      if (!counts) return false;
      for (
        let inner = offset;
        inner < Math.min(offset + step, days);
        inner += 1
      ) {
        if (counts.has(addDaysToDateKey(range.startDate, inner))) return true;
      }
      return false;
    });
    if (!hasNew) continue;
    const byChannel: Record<string, number> = {};
    let total = 0;
    for (const id of channelIds) {
      const value = lastKnown.get(id) ?? 0;
      byChannel[id] = value;
      total += value;
    }
    buckets.push({ startDate, endDate, byChannel, total });
  }
  return { granularity, buckets };
}

/** Axis text of a point: the day, or the first day of the week. */
export function followerAxisLabel(bucket: FollowerBucket): string {
  return formatDateKey(bucket.endDate, false);
}

/** Tooltip title: the day, or "Nov 2 - Nov 8, 2026" for a week (value is the week's last stored day). */
export function followerTitle(bucket: FollowerBucket): string {
  if (bucket.startDate === bucket.endDate) {
    return formatDateKey(bucket.startDate, true);
  }
  return `${formatDateKey(bucket.startDate, false)} – ${formatDateKey(bucket.endDate, true)}`;
}

/** "+132", "−5" (real minus sign) or "0". */
export function formatSigned(value: number): string {
  if (value === 0) return "0";
  return `${value > 0 ? "+" : "−"}${formatCount(Math.abs(value))}`;
}

export interface GrowthSummary {
  net: number;
  bestDay: { day: string; net: number };
  worstDay: { day: string; net: number };
}

/** Net change over the days drawn, and the best and the worst day. `null` for no days. */
export function summarizeGrowth(
  days: { day: string; net: number }[],
): GrowthSummary | null {
  if (days.length === 0) return null;
  let best = days[0];
  let worst = days[0];
  let net = 0;
  for (const entry of days) {
    net += entry.net;
    if (entry.net > best.net) best = entry;
    if (entry.net < worst.net) worst = entry;
  }
  return { net, bestDay: best, worstDay: worst };
}

/** The text a screen reader gets for a chart of the Followers section. */
export function followersChartSummary(input: {
  view: FollowersView;
  buckets: FollowerBucket[];
  growth: GrowthSummary | null;
}): string {
  const { view, buckets, growth } = input;
  if (view === "growth") {
    if (!growth) return "No net follower change to show yet.";
    return `Instagram net follower change per day, ${formatSigned(growth.net)} in total, best day ${formatSigned(growth.bestDay.net)}, worst day ${formatSigned(growth.worstDay.net)}.`;
  }
  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  if (!first || !last) return "No follower counts to show yet.";
  return view === "bar"
    ? `Stacked bars of followers per channel, ${formatCount(first.total)} to ${formatCount(last.total)} in total.`
    : `Line of total followers from ${formatCount(first.total)} to ${formatCount(last.total)}.`;
}
