"use client";

import { useMemo, useState } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  ArrowUpDownIcon,
} from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import {
  Card,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AnalyzeChannelRow, AnalyzeMetric } from "@/domains/publishing";
import { cn } from "@/lib/utils";

import { formatCount, formatRate } from "../analyze-format";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import { AnalyzeChangeBadge } from "./AnalyzeChangeBadge";
import { AnalyzeChannelName } from "./AnalyzeChannelName";
import { NoChannelActions } from "./AnalyzeEmptyActions";
import { AnalyzePartAlert } from "./AnalyzePartAlert";

export type ChannelSortColumn =
  | "accountHandle"
  | "posts"
  | "reach"
  | "reactions"
  | "comments"
  | "engagementRate";
export type ChannelSortDirection = "asc" | "desc";
export interface ChannelSortState {
  column: ChannelSortColumn;
  direction: ChannelSortDirection;
}

/** Numbers start high to low, the channel name starts A to Z. */
const DEFAULT_DIRECTION: Record<ChannelSortColumn, ChannelSortDirection> = {
  accountHandle: "asc",
  posts: "desc",
  reach: "desc",
  reactions: "desc",
  comments: "desc",
  engagementRate: "desc",
};

/**
 * Sort the channel rows by one column. A channel with no stored metric
 * (`null`) always goes last, in either direction, so "No data yet" never
 * ranks above a real number.
 */
export function sortChannelRows(
  rows: AnalyzeChannelRow[],
  sort: ChannelSortState,
): AnalyzeChannelRow[] {
  const sorted = [...rows];
  sorted.sort((a, b) => {
    if (sort.column === "accountHandle") {
      const comparison = a.accountHandle.localeCompare(b.accountHandle);
      return sort.direction === "asc" ? comparison : -comparison;
    }
    const left = a[sort.column].current;
    const right = b[sort.column].current;
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return sort.direction === "asc" ? left - right : right - left;
  });
  return sorted;
}

function SortableHead({
  column,
  label,
  right,
  sort,
  onSort,
}: {
  column: ChannelSortColumn;
  label: string;
  right?: boolean;
  sort: ChannelSortState;
  onSort: (column: ChannelSortColumn) => void;
}) {
  const active = sort.column === column;
  return (
    <TableHead
      aria-sort={
        active
          ? sort.direction === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
      className={right ? "text-right" : undefined}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onSort(column)}
        className={cn("h-8 px-2", right ? "-mr-2 ml-auto flex" : "-ml-2")}
      >
        {label}
        <HugeiconsIcon
          icon={
            active
              ? sort.direction === "asc"
                ? ArrowUp01Icon
                : ArrowDown01Icon
              : ArrowUpDownIcon
          }
          size={14}
          className={active ? "text-foreground" : "text-muted-foreground"}
          aria-hidden
        />
      </Button>
    </TableHead>
  );
}

/** One metric cell: the value and its change, or "No data yet" (never 0). */
function MetricCell({
  metric,
  format,
}: {
  metric: Pick<AnalyzeMetric, "current" | "change">;
  format: (value: number) => string;
}) {
  return (
    <TableCell className="text-right tabular-nums">
      {metric.current === null ? (
        <span className="text-muted-foreground">No data yet</span>
      ) : (
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          <span>{format(metric.current)}</span>
          <AnalyzeChangeBadge change={metric.change} />
        </span>
      )}
    </TableCell>
  );
}

/** Stable empty list, so the sorted-rows memo does not rerun every render. */
const NO_CHANNELS: AnalyzeChannelRow[] = [];

/**
 * "Performance by channel" (T-324): one row per selected channel with Posts,
 * Reach, Reactions, Comments and Eng. Rate, each with its change against the
 * previous range. Columns sort; "View More" applies that channel as the
 * filter, keeping the preset and range. With a single channel in the filter
 * there is nothing to narrow to, so "View More" is disabled (the filter keeps
 * at least one channel). It replaces Account Overview and the account
 * comparison.
 */
export function AnalyzeChannelOverview({
  answer,
  selection,
  hasChannels,
  status,
  onRetry,
  onApply,
}: AnalyzeSectionProps) {
  const channels = answer?.channels ?? NO_CHANNELS;
  const [sort, setSort] = useState<ChannelSortState>({
    column: "reach",
    direction: "desc",
  });
  const rows = useMemo(() => sortChannelRows(channels, sort), [channels, sort]);

  function handleSort(column: ChannelSortColumn) {
    setSort((current) =>
      current.column === column
        ? { column, direction: current.direction === "asc" ? "desc" : "asc" }
        : { column, direction: DEFAULT_DIRECTION[column] },
    );
  }

  let body;
  if (status === "loading") {
    body = (
      <ul
        className="flex flex-col gap-3.5"
        role="status"
        aria-label="Loading channels"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="flex items-center gap-4">
            <Skeleton className="h-5 w-36" />
            <span className="flex flex-1 justify-end gap-6">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-14" />
            </span>
          </li>
        ))}
      </ul>
    );
  } else if (status === "error") {
    body = (
      <AnalyzePartAlert
        title="Couldn't load the channel table"
        onRetry={onRetry}
      />
    );
  } else if (!hasChannels || rows.length === 0) {
    body = (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No data yet</EmptyTitle>
          <EmptyDescription>
            No channels connected to show for this range.
          </EmptyDescription>
        </EmptyHeader>
        {hasChannels ? null : (
          <EmptyContent className="flex-row flex-wrap justify-center">
            <NoChannelActions />
          </EmptyContent>
        )}
      </Empty>
    );
  } else {
    const canNarrow = rows.length > 1;
    body = (
      <Table>
        <TableHeader>
          <TableRow>
            <SortableHead
              column="accountHandle"
              label="Channel"
              sort={sort}
              onSort={handleSort}
            />
            <SortableHead
              column="posts"
              label="Posts"
              right
              sort={sort}
              onSort={handleSort}
            />
            <SortableHead
              column="reach"
              label="Reach"
              right
              sort={sort}
              onSort={handleSort}
            />
            <SortableHead
              column="reactions"
              label="Reactions"
              right
              sort={sort}
              onSort={handleSort}
            />
            <SortableHead
              column="comments"
              label="Comments"
              right
              sort={sort}
              onSort={handleSort}
            />
            <SortableHead
              column="engagementRate"
              label="Eng. Rate"
              right
              sort={sort}
              onSort={handleSort}
            />
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.connectedAccountId}>
              <TableCell>
                <AnalyzeChannelName
                  platform={row.platform}
                  handle={row.accountHandle}
                  showPlatform
                />
              </TableCell>
              <MetricCell metric={row.posts} format={formatCount} />
              <MetricCell metric={row.reach} format={formatCount} />
              <MetricCell metric={row.reactions} format={formatCount} />
              <MetricCell metric={row.comments} format={formatCount} />
              <MetricCell metric={row.engagementRate} format={formatRate} />
              <TableCell className="text-right">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  disabled={!canNarrow}
                  aria-label={`View More for ${row.accountHandle}`}
                  onClick={() =>
                    onApply({
                      ...selection,
                      channelIds: [row.connectedAccountId],
                    })
                  }
                >
                  View More
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={14}
                    aria-hidden
                  />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Performance by channel</CardTitle>
        <CardDescription>
          Each number shows its change against the previous range. View More
          applies that channel as the filter.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
