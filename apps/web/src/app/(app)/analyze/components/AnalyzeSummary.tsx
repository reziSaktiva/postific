"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import type {
  AnalyzeMetric,
  AnalyzeRangeSummary,
  MetricChange,
} from "@/domains/publishing";

import { formatCount, formatRate } from "../analyze-format";
import type { AnalyzeStatus } from "../hooks/useAnalyzeRange";
import { AnalyzeChangeBadge } from "./AnalyzeChangeBadge";
import { AnalyzePartAlert } from "./AnalyzePartAlert";

export interface SummaryTileData {
  key: string;
  label: string;
  /** `null` = "No data yet", never 0. */
  value: string | null;
  change: MetricChange | null;
  definition: string;
  /** The live Instagram read failed: the tile says so instead of "No data yet". */
  unavailable?: boolean;
}

const DEFINITIONS = {
  posts:
    "Posts published in the selected range. One post sent to three channels counts 3.",
  reach:
    "Reach added up across your posts in the range. The same person can be counted once for each post they saw.",
  impressions: "Total times your posts were shown, including repeat views.",
  views:
    "Total times your Instagram posts, Reels and Stories were viewed, including repeat views.",
  shares: "Times your Instagram posts and Reels were shared.",
  saves: "Times your Instagram posts and Reels were saved.",
  stories: "Views of your Instagram Stories in the range.",
  reactions: "Likes on your posts.",
  comments: "Comments on your posts.",
  engagementRate: "Average engagement rate across the posts in the range.",
  followers:
    "Followers across the selected channels at the end of the range. Counted once a day; the change is against the end of the previous range. A channel with fewer than two days of data in the range, or whose daily count stopped before the last day, shows No data yet and is left out.",
  accounts:
    "Active connected channels right now. Not affected by the date range or the channel filter: it always counts every active channel in the workspace.",
};

function metricTile(
  key: keyof typeof DEFINITIONS,
  label: string,
  metric: AnalyzeMetric,
  format: (value: number) => string,
): SummaryTileData {
  return {
    key,
    label,
    value: metric.current === null ? null : format(metric.current),
    change: metric.change,
    definition: DEFINITIONS[key],
  };
}

/**
 * Shares, Saves and Stories, only when exactly Instagram is selected (T-332).
 * They come live from Outstand; a failed read says so on the tile.
 */
function instagramTiles(summary: AnalyzeRangeSummary): SummaryTileData[] {
  const extras = summary.instagram;
  if (!extras) return [];
  const unavailable = extras.status === "unavailable";
  const tile = (
    key: "shares" | "saves" | "stories",
    label: string,
    metric: AnalyzeMetric,
  ): SummaryTileData => ({
    ...metricTile(key, label, metric, formatCount),
    unavailable,
  });
  return [
    tile("shares", "Shares", extras.shares),
    tile("saves", "Saves", extras.saves),
    tile("stories", "Stories", extras.stories),
  ];
}

/** The tiles in the order of the confirmed design (T-322, T-331, T-332). */
export function buildSummaryTiles(
  summary: AnalyzeRangeSummary,
  selectedChannels = 0,
): SummaryTileData[] {
  const { posts } = summary;
  // A range and its previous range with no post at all has nothing to show;
  // a real 0 (posts last time, none now) keeps its number and its badge.
  const noPosts = posts.current === 0 && posts.previous === 0;
  return [
    {
      key: "posts",
      label: "Posts",
      value: noPosts ? null : formatCount(posts.current),
      change: posts.change,
      definition: DEFINITIONS.posts,
    },
    metricTile("reach", "Reach", summary.reach, formatCount),
    summary.impressionsLabel === "Views"
      ? {
          ...metricTile(
            "impressions",
            "Views",
            summary.impressions,
            formatCount,
          ),
          definition: DEFINITIONS.views,
        }
      : metricTile(
          "impressions",
          "Impressions",
          summary.impressions,
          formatCount,
        ),
    metricTile("reactions", "Reactions", summary.reactions, formatCount),
    metricTile("comments", "Comments", summary.comments, formatCount),
    metricTile(
      "engagementRate",
      "Eng. Rate",
      summary.engagementRate,
      formatRate,
    ),
    ...instagramTiles(summary),
    metricTile(
      "followers",
      selectedChannels === 1 ? "Followers" : "Total Followers",
      summary.followers,
      formatCount,
    ),
    {
      key: "accounts",
      label: "Accounts",
      value: formatCount(summary.accounts),
      change: null,
      definition: DEFINITIONS.accounts,
    },
  ];
}

function SummaryTile({ tile }: { tile: SummaryTileData }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <span className="flex min-h-6 items-center gap-1.5">
          <Text variant="muted" as="span">
            {tile.label}
          </Text>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="ml-auto"
                aria-label={`About ${tile.label}`}
              >
                <HugeiconsIcon
                  icon={InformationCircleIcon}
                  size={14}
                  aria-hidden
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64">
              <PopoverHeader>
                <PopoverTitle>{tile.label}</PopoverTitle>
                <PopoverDescription>{tile.definition}</PopoverDescription>
              </PopoverHeader>
            </PopoverContent>
          </Popover>
        </span>
        <span className="flex min-h-8 flex-wrap items-center gap-2">
          {tile.value === null ? (
            <Text variant="muted" as="span">
              {tile.unavailable ? "Couldn't load" : "No data yet"}
            </Text>
          ) : (
            <>
              <Text
                variant="h3"
                as="span"
                className="mt-0 scroll-m-0 tabular-nums"
              >
                {tile.value}
              </Text>
              <AnalyzeChangeBadge change={tile.change} />
            </>
          )}
        </span>
      </CardContent>
    </Card>
  );
}

const TILES_GRID = "mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3";

/**
 * Summary tiles for the selected range and channels (T-322, ADR-169
 * decision 4 and addendum 2): Posts, Reach, Impressions, Reactions,
 * Comments, Eng. Rate with a change badge and a definition button each, and
 * Followers (T-331) and an Accounts tile (active channels now, no badge). Today's Engagement
 * Summary numbers (comments, likes) live in the Comments and Reactions
 * tiles. Skeletons while loading, an inline alert with Retry when the
 * request failed.
 */
export function AnalyzeSummary({
  summary,
  selectedChannels = 0,
  status,
  description,
  onRetry,
}: {
  summary: AnalyzeRangeSummary | null;
  /** Channels in the filter: one channel says "Followers", more say "Total Followers". */
  selectedChannels?: number;
  status: AnalyzeStatus;
  /** "Nov 2 - Dec 1, 2026 · Compared to ..." for the answer on screen. */
  description: string | null;
  onRetry: () => void;
}) {
  let body;
  if (status === "loading") {
    body = (
      <ul className={TILES_GRID} role="status" aria-label="Loading summary">
        {Array.from({ length: 8 }, (_, index) => (
          <li key={index} className={index === 7 ? "col-span-full" : undefined}>
            <Card>
              <CardContent className="flex flex-col gap-2">
                <Skeleton className="h-4 w-18" />
                <Skeleton className="h-7 w-28" />
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    );
  } else if (status === "error" || !summary) {
    body = (
      <AnalyzePartAlert
        title="Couldn't load the summary"
        onRetry={onRetry}
        className="mt-2.5"
      />
    );
  } else {
    body = (
      <ul className={TILES_GRID} aria-label="Summary tiles">
        {buildSummaryTiles(summary, selectedChannels).map((tile) => (
          <li
            key={tile.key}
            className={tile.key === "accounts" ? "col-span-full" : undefined}
          >
            <SummaryTile tile={tile} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section aria-label="Summary">
      <header className="flex flex-col gap-0.5">
        <h2 className="font-heading text-base font-semibold sm:text-lg">
          Summary
        </h2>
        {status === "loading" ? (
          <Skeleton className="h-4 w-64 max-w-full" />
        ) : description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </header>
      {body}
    </section>
  );
}
