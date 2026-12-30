import { SocialPlatform, type ConnectedAccountId } from "@postific/shared";

import type {
  AnalyticsDayRange,
  RangeChannelMetricAggregate,
  RangeFollowerChannel,
  RangeFollowerGrowthDay,
  RangeFollowerPoint,
  RangeFollowersResult,
  RangeMetricsResult,
  RangeMetricTotals,
  RangePostMetricRow,
  RangePostRows,
} from "./types";

/**
 * Most post rows `findRangePostRows` returns (newest first). The range can be
 * a year, and the answer goes to the browser with full captions, so it is
 * capped; the Posts tile counts every post, not only these rows. Rows beyond
 * the cap are reported through `RangePostRows.truncated`, never dropped
 * silently.
 */
export const RANGE_POST_ROWS_LIMIT = 500;

/**
 * Turns what the repository fetched with `LIMIT limit + 1` into the capped
 * rows plus the truncation flag: one extra row proves that more exist.
 */
export function capRangePostRows(
  fetched: RangePostMetricRow[],
  limit: number = RANGE_POST_ROWS_LIMIT,
): RangePostRows {
  if (fetched.length <= limit) {
    return { rows: fetched, truncated: false };
  }
  return { rows: fetched.slice(0, limit), truncated: true };
}

/**
 * Pure aggregation for the Analyze range read model (T-321). Turns the
 * per-channel sums returned by the repository into per-channel and workspace
 * totals. A range or channel with no metric row yields `null` metrics, never
 * 0 (the "No data yet" rule). The engagement rate is the mean of the stored
 * per-post rates, so the workspace value is weighted by metric rows, not an
 * average of channel averages.
 */
export function toMetricTotals(
  metricRows: number,
  sums: {
    reach: number;
    impressions: number | null;
    likes: number;
    comments: number;
    engagementRateSum: number;
    engagementRateRows?: number;
  },
): RangeMetricTotals {
  if (metricRows === 0) {
    return {
      metricRows: 0,
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      engagementRate: null,
    };
  }
  const rateRows = sums.engagementRateRows ?? metricRows;
  return {
    metricRows,
    reach: sums.reach,
    impressions: sums.impressions,
    likes: sums.likes,
    comments: sums.comments,
    engagementRate: rateRows === 0 ? null : sums.engagementRateSum / rateRows,
  };
}

export function buildRangeMetricsResult(
  aggregates: RangeChannelMetricAggregate[],
): RangeMetricsResult {
  const channels = aggregates
    .filter((aggregate) => aggregate.metricRows > 0)
    .map((aggregate) => ({
      connectedAccountId: aggregate.connectedAccountId,
      ...toMetricTotals(aggregate.metricRows, aggregate),
    }));

  const sums = aggregates.reduce(
    (acc, aggregate) => ({
      metricRows: acc.metricRows + aggregate.metricRows,
      reach: acc.reach + aggregate.reach,
      impressions:
        acc.impressions === null && aggregate.impressions === null
          ? null
          : (acc.impressions ?? 0) + (aggregate.impressions ?? 0),
      likes: acc.likes + aggregate.likes,
      comments: acc.comments + aggregate.comments,
      engagementRateSum: acc.engagementRateSum + aggregate.engagementRateSum,
      engagementRateRows:
        acc.engagementRateRows +
        (aggregate.engagementRateRows ?? aggregate.metricRows),
    }),
    {
      metricRows: 0,
      reach: 0,
      impressions: null as number | null,
      likes: 0,
      comments: 0,
      engagementRateSum: 0,
      engagementRateRows: 0,
    },
  );

  return { totals: toMetricTotals(sums.metricRows, sums), channels };
}

/**
 * A post's stored number as it may be shown. An Instagram row stores 0 when no
 * views were reported (T-366), so that 0 is "No data yet", not a count.
 */
export function reportedImpressions(
  platform: SocialPlatform,
  impressions: number | null,
): number | null {
  return platform === SocialPlatform.Instagram && impressions === 0
    ? null
    : impressions;
}

/** "YYYY-MM-DD" of the UTC day a stored follower row belongs to. */
export function dayKeyOf(day: Date): string {
  return day.toISOString().slice(0, 10);
}

/** The calendar day before a "YYYY-MM-DD" key. */
export function previousDayKey(key: string): string {
  const date = new Date(`${key}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** The calendar day after a "YYYY-MM-DD" key. */
export function nextDayKey(key: string): string {
  const date = new Date(`${key}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Midnight UTC of a "YYYY-MM-DD" key, the form the repository filters on. */
export function dayKeyToUtcDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

/** "YYYY-MM-DD" of an instant on the calendar of a time zone. */
export function dayKeyInZone(instant: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

export interface FollowerRowInput {
  connectedAccountId: ConnectedAccountId;
  day: Date;
  followersCount: number;
  /** Needed to place the row on the user's calendar when `timeZone` is given. */
  capturedAt?: Date;
}

/**
 * Followers read model of a range (T-331, S-010 Phase B), from our own daily
 * captured counts. A channel needs two days of data in the range to show a
 * start and a change; a range with fewer says "No data yet", never 0. The
 * total adds up only the channels that have it, so a channel that reports no
 * count never drags the total down. Growth is the net day-to-day change of
 * the stored count (today minus yesterday) over `growthChannelIds`: a day is
 * left out, not guessed, when one of those channels lacks a count that day or
 * the day before.
 */
export function buildRangeFollowers(input: {
  rows: FollowerRowInput[];
  current: AnalyticsDayRange;
  previous: AnalyticsDayRange;
  channelIds: ConnectedAccountId[];
  growthChannelIds: ConnectedAccountId[];
  /**
   * The user's time zone. Stored rows are keyed by UTC day, the range by the
   * user's calendar day, so with it each row is placed on the user's day of
   * its `capturedAt` (the latest capture of a user day wins); the stored keys
   * are not changed. Without it the UTC day is used.
   */
  timeZone?: string;
  /** "YYYY-MM-DD" of today in the user's time zone, to judge a stopped capture. */
  todayKey?: string;
}): RangeFollowersResult {
  const { current, previous } = input;
  const byChannel = new Map<ConnectedAccountId, Map<string, number>>();
  const capturedAtOf = new Map<string, number>();
  for (const row of input.rows) {
    const days =
      byChannel.get(row.connectedAccountId) ?? new Map<string, number>();
    const key =
      input.timeZone && row.capturedAt
        ? dayKeyInZone(row.capturedAt, input.timeZone)
        : dayKeyOf(row.day);
    const slot = `${row.connectedAccountId}|${key}`;
    const at = row.capturedAt?.getTime() ?? 0;
    if (at >= (capturedAtOf.get(slot) ?? -1)) {
      capturedAtOf.set(slot, at);
      days.set(key, row.followersCount);
    }
    byChannel.set(row.connectedAccountId, days);
  }
  // A channel whose capture stopped keeps its last stored count; it counts as
  // current only when that day is the range's final day or the day before.
  // The final day of a range that ends in the future is today.
  // Without `todayKey` the check is off.
  const finalDay =
    input.todayKey && input.todayKey < current.endDate
      ? input.todayKey
      : current.endDate;
  const freshFrom = input.todayKey ? previousDayKey(finalDay) : null;
  const inRange = (key: string, range: AnalyticsDayRange) =>
    key >= range.startDate && key <= range.endDate;
  const sortedDays = (id: ConnectedAccountId, range: AnalyticsDayRange) =>
    [...(byChannel.get(id)?.keys() ?? [])]
      .filter((key) => inRange(key, range))
      .sort();

  const channels: RangeFollowerChannel[] = input.channelIds.map((id) => {
    const days = sortedDays(id, current);
    if (
      days.length < 2 ||
      (freshFrom !== null && days[days.length - 1] < freshFrom)
    ) {
      return {
        connectedAccountId: id,
        days: days.length,
        atStart: null,
        now: null,
      };
    }
    const counts = byChannel.get(id)!;
    return {
      connectedAccountId: id,
      days: days.length,
      atStart: counts.get(days[0])!,
      now: counts.get(days[days.length - 1])!,
    };
  });

  const included = channels.filter((channel) => channel.now !== null);
  let total: RangeFollowersResult["total"] = null;
  if (included.length > 0) {
    const previousEnds = included.map((channel) => {
      const days = sortedDays(channel.connectedAccountId, previous);
      return days.length === 0
        ? null
        : byChannel
            .get(channel.connectedAccountId)!
            .get(days[days.length - 1])!;
    });
    total = {
      now: included.reduce((sum, channel) => sum + (channel.now ?? 0), 0),
      previousNow: previousEnds.some((value) => value === null)
        ? null
        : previousEnds.reduce<number>((sum, value) => sum + (value ?? 0), 0),
      includedChannelIds: included.map((channel) => channel.connectedAccountId),
    };
  }

  const series: RangeFollowerPoint[] = [];
  for (const id of input.channelIds) {
    for (const day of sortedDays(id, current)) {
      series.push({
        connectedAccountId: id,
        day,
        followers: byChannel.get(id)!.get(day)!,
      });
    }
  }
  series.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.connectedAccountId.localeCompare(b.connectedAccountId),
  );

  const growthChannelIds = included
    .filter((channel) =>
      input.growthChannelIds.includes(channel.connectedAccountId),
    )
    .map((channel) => channel.connectedAccountId);
  const growth: RangeFollowerGrowthDay[] = [];
  // Growth is the net of ALL the wanted channels or nothing: with one of them
  // lacking data it would pass off a part as the Instagram total.
  if (
    growthChannelIds.length > 0 &&
    growthChannelIds.length === input.growthChannelIds.length
  ) {
    const allDays = new Set<string>();
    for (const id of growthChannelIds) {
      for (const day of sortedDays(id, current)) allDays.add(day);
    }
    for (const day of [...allDays].sort()) {
      const before = previousDayKey(day);
      let net = 0;
      let complete = true;
      for (const id of growthChannelIds) {
        const counts = byChannel.get(id)!;
        const today = counts.get(day);
        const yesterday = counts.get(before);
        if (today === undefined || yesterday === undefined) {
          complete = false;
          break;
        }
        net += today - yesterday;
      }
      if (complete) growth.push({ day, net });
    }
  }

  return { channels, total, series, growth, growthChannelIds };
}
