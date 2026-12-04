import type { ConnectedAccountId } from "@postific/shared";
import {
  ANALYZE_POSTS_TRUNCATED_NOTICE,
  rankTopPosts,
  type AnalyzeMetric,
  type AnalyzePostRow,
  type AnalyzePostsMetric,
  type AnalyzePreset,
  type AnalyzeRangeAnswer,
} from "@/domains/publishing";

import { toZonedIso } from "../format";

/**
 * Presentation of the Analyze range answer for the MCP `get_analytics` tool
 * (T-337, S-011). Pure mapping only: every number, change badge and ranking
 * comes from `AnalyzeRangeService` and `rankTopPosts`, so the tool and
 * `/analyze` agree. A value without data stays `null` ("No data yet") and the
 * followers and Instagram parts are left out when there is nothing to show,
 * never a 0.
 */

/** MCP spelling of the Analyze presets (`last-month` -> `last_month`). */
export const MCP_ANALYTICS_RANGES = [
  "7d",
  "30d",
  "mtd",
  "last_month",
  "custom",
] as const;
export type McpAnalyticsRange = (typeof MCP_ANALYTICS_RANGES)[number];

export function toAnalyzePreset(range: McpAnalyticsRange): AnalyzePreset {
  return range === "last_month" ? "last-month" : range;
}

function fromAnalyzePreset(preset: AnalyzePreset): McpAnalyticsRange {
  return preset === "last-month" ? "last_month" : preset;
}

function metric(value: AnalyzeMetric | AnalyzePostsMetric) {
  return {
    current: value.current,
    previous: value.previous,
    change: value.change,
  };
}

function topPostRows(
  rows: readonly AnalyzePostRow[],
  by: "reactions" | "comments",
  timeZone: string,
) {
  return rankTopPosts(rows, by).map(({ rank, row }) => ({
    rank,
    postId: row.postId,
    accountId: row.connectedAccountId,
    platform: row.platform,
    accountHandle: row.accountHandle,
    postType: row.postType,
    caption: row.caption,
    publishedAt: toZonedIso(row.publishedAt, timeZone),
    reach: row.reach,
    impressions: row.impressions,
    reactions: row.reactions,
    comments: row.comments,
    engagementRate: row.engagementRate,
  }));
}

export function formatAnalyzeAnswer(
  answer: AnalyzeRangeAnswer,
  timeZone: string,
  alias?: "weekly" | "monthly",
) {
  const { summary, selection } = answer;

  const instagram = summary.instagram;
  const instagramPart =
    instagram === null
      ? undefined
      : instagram.status === "unavailable"
        ? { status: "unavailable" as const }
        : {
            status: "ok" as const,
            ...(instagram.shares.current !== null
              ? { shares: metric(instagram.shares) }
              : {}),
            ...(instagram.saves.current !== null
              ? { saves: metric(instagram.saves) }
              : {}),
            ...(instagram.stories.current !== null
              ? { storyViews: metric(instagram.stories) }
              : {}),
          };

  const followerRows = answer.followers.channels.filter(
    (channel) => channel.now !== null,
  );
  const followersPart =
    summary.followers.current === null && followerRows.length === 0
      ? undefined
      : {
          total: metric(summary.followers),
          channels: followerRows.map((channel) => ({
            accountId: channel.connectedAccountId as ConnectedAccountId,
            platform: channel.platform,
            accountHandle: channel.accountHandle,
            atStart: channel.atStart,
            now: channel.now,
            change: channel.change,
            changePercent: channel.changePercent,
          })),
        };

  return {
    scope: "workspace" as const,
    ...(alias ? { period: alias } : {}),
    range: {
      preset: fromAnalyzePreset(selection.preset),
      timeZone,
      current: {
        from: selection.current.startDate,
        to: selection.current.endDate,
      },
      previous: {
        from: selection.previous.startDate,
        to: selection.previous.endDate,
      },
    },
    accountIds: selection.channelIds,
    summary: {
      posts: metric(summary.posts),
      reach: metric(summary.reach),
      impressions: metric(summary.impressions),
      impressionsLabel: summary.impressionsLabel,
      reactions: metric(summary.reactions),
      comments: metric(summary.comments),
      engagementRate: metric(summary.engagementRate),
      accounts: summary.accounts,
    },
    channels: answer.channels.map((channel) => ({
      accountId: channel.connectedAccountId,
      platform: channel.platform,
      accountHandle: channel.accountHandle,
      posts: metric(channel.posts),
      reach: metric(channel.reach),
      reactions: metric(channel.reactions),
      comments: metric(channel.comments),
      engagementRate: metric(channel.engagementRate),
    })),
    topPosts: {
      byReactions: topPostRows(answer.posts, "reactions", timeZone),
      byComments: topPostRows(answer.posts, "comments", timeZone),
    },
    ...(followersPart ? { followers: followersPart } : {}),
    ...(instagramPart ? { instagram: instagramPart } : {}),
    postsTruncated: answer.postsTruncated,
    ...(answer.postsTruncated
      ? { notice: ANALYZE_POSTS_TRUNCATED_NOTICE }
      : {}),
  };
}
