"use client";

import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toDateKey, type AnalyzePostRow } from "@/domains/publishing";
import { useUserTimeZone } from "@/lib/time/user-time-zone-context";

import { formatCount, formatDateKey, formatRangeText } from "../analyze-format";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import {
  rankTopPosts,
  topPostsCreateButton,
  type RankedPost,
  type TopPostMetric,
} from "../analyze-top-posts";
import { AnalyzeChannelName } from "./AnalyzeChannelName";
import { CreateFirstPostButton } from "./AnalyzeEmptyActions";
import { AnalyzePartAlert } from "./AnalyzePartAlert";
import { AnalyzePostsTruncatedNotice } from "./AnalyzePostsTruncatedNotice";
import {
  DuplicatePostButton,
  ViewCommentsButton,
} from "./AnalyzeTopPostActions";

const NO_POSTS: AnalyzePostRow[] = [];

const METRIC_LABEL: Record<TopPostMetric, { title: string; unit: string }> = {
  reactions: { title: "Reactions", unit: "reactions" },
  comments: { title: "Comments", unit: "comments" },
};

function TopPostRow({
  entry,
  metric,
  today,
}: {
  entry: RankedPost;
  metric: TopPostMetric;
  today: string | null;
}) {
  const timeZone = useUserTimeZone();
  const { row } = entry;
  const dayKey = toDateKey(row.publishedAt, timeZone);
  const showYear = today !== null && dayKey.slice(0, 4) !== today.slice(0, 4);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border py-3 first:border-t-0 first:pt-0">
      <span
        className="w-6 text-lg font-semibold text-muted-foreground tabular-nums sm:w-7"
        aria-label={`Rank ${entry.rank}`}
      >
        {entry.rank}
      </span>
      <span className="flex items-baseline gap-1.5 sm:block sm:w-21">
        <b className="block text-xl leading-tight font-semibold tabular-nums">
          {formatCount(entry.count)}
        </b>
        <span className="text-xs text-muted-foreground">
          {METRIC_LABEL[metric].unit}
        </span>
      </span>
      <span className="flex w-full min-w-0 flex-col gap-1 sm:w-auto sm:flex-1">
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {row.postType ? (
            <Badge variant="outline">{row.postType}</Badge>
          ) : null}
          <span>{formatDateKey(dayKey, showYear)}</span>
          <span
            aria-hidden
            className="size-1 rounded-full bg-muted-foreground"
          />
          <AnalyzeChannelName
            platform={row.platform}
            handle={row.accountHandle}
            iconSize={14}
          />
        </span>
        <span className="line-clamp-2 text-sm" title={row.caption}>
          {row.caption}
        </span>
      </span>
      <span className="flex w-full flex-wrap gap-2 sm:w-auto">
        <ViewCommentsButton postId={row.postId} />
        <DuplicatePostButton
          connectedAccountId={row.connectedAccountId}
          caption={row.caption}
        />
      </span>
    </li>
  );
}

/**
 * Top 5 posts of the selected range and channels (T-323, S-010, ADR-169
 * decision 5): ranked by Reactions or Comments, each with "Open Engage" (T-334 makes it "View comments") and
 * "Duplicate post". It also carries the one "Create your first post" button of
 * the page, shown here when the channels are connected and nothing is ranked.
 */
export function AnalyzeTopPosts({
  answer,
  hasChannels,
  status,
  onRetry,
}: AnalyzeSectionProps) {
  const [metric, setMetric] = useState<TopPostMetric>("reactions");
  const posts = answer?.posts ?? NO_POSTS;
  const ranked = useMemo(() => rankTopPosts(posts, metric), [posts, metric]);
  const createButton = topPostsCreateButton(
    answer?.summary ?? null,
    hasChannels,
  );

  let body;
  if (status === "loading") {
    body = (
      <ul
        className="flex flex-col gap-4"
        role="status"
        aria-label="Loading top posts"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <li key={index} className="flex items-center gap-3">
            <Skeleton className="size-6 rounded-md" />
            <Skeleton className="h-6 w-16" />
            <span className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-4 w-11/12" />
            </span>
          </li>
        ))}
      </ul>
    );
  } else if (status === "error") {
    body = (
      <AnalyzePartAlert title="Couldn't load top posts" onRetry={onRetry} />
    );
  } else if (ranked.length === 0) {
    body = (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No data yet</EmptyTitle>
          <EmptyDescription>
            No posts with metrics for this range yet. Data appears after the
            next metrics sync.
          </EmptyDescription>
        </EmptyHeader>
        {createButton ? (
          <EmptyContent>
            <CreateFirstPostButton
              label={
                createButton === "first"
                  ? "Create your first post"
                  : "Create a post"
              }
            />
          </EmptyContent>
        ) : null}
      </Empty>
    );
  } else {
    body = (
      <ol className="flex flex-col">
        {ranked.map((entry) => (
          <TopPostRow
            key={`${entry.row.postId}-${entry.row.connectedAccountId}`}
            entry={entry}
            metric={metric}
            today={answer?.today ?? null}
          />
        ))}
      </ol>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top 5 posts</CardTitle>
        <CardDescription>
          Ranked by {METRIC_LABEL[metric].title}
          {answer ? `, ${formatRangeText(answer.selection.current)}` : ""}
        </CardDescription>
        <CardAction>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={metric}
            aria-label="Rank by"
            onValueChange={(value) => {
              if (value) setMetric(value as TopPostMetric);
            }}
          >
            <ToggleGroupItem value="reactions">Reactions</ToggleGroupItem>
            <ToggleGroupItem value="comments">Comments</ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {status === "ready" && answer?.postsTruncated ? (
          <AnalyzePostsTruncatedNotice />
        ) : null}
        {body}
      </CardContent>
    </Card>
  );
}
