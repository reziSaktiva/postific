"use client";

import { useMemo, useState } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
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
import type { AnalyzePostRow } from "@/domains/publishing";
import { cn } from "@/lib/utils";

import { PLATFORM_ICON } from "../../components/platform-icons";
import { formatCount, formatRate } from "../analyze-format";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import { AnalyzeChannelName } from "./AnalyzeChannelName";
import { CreateFirstPostButton } from "./AnalyzeEmptyActions";
import { AnalyzePartAlert } from "./AnalyzePartAlert";

type SortColumn = "caption" | "accountHandle" | "reach" | "engagementRate";
type SortDirection = "asc" | "desc";
interface SortState {
  column: SortColumn;
  direction: SortDirection;
}

/** Numbers start high to low, text starts A to Z. */
const DEFAULT_DIRECTION: Record<SortColumn, SortDirection> = {
  caption: "asc",
  accountHandle: "asc",
  reach: "desc",
  engagementRate: "desc",
};

/** Sort the rows; a row with no metric (`null`) always goes last, either direction. */
export function sortPostRows(
  rows: AnalyzePostRow[],
  sort: SortState,
): AnalyzePostRow[] {
  const sorted = [...rows];
  sorted.sort((a, b) => {
    if (sort.column === "reach" || sort.column === "engagementRate") {
      const left = a[sort.column];
      const right = b[sort.column];
      if (left === null && right === null) return 0;
      if (left === null) return 1;
      if (right === null) return -1;
      return sort.direction === "asc" ? left - right : right - left;
    }
    const comparison = a[sort.column].localeCompare(b[sort.column]);
    return sort.direction === "asc" ? comparison : -comparison;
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
  column: SortColumn;
  label: string;
  right?: boolean;
  sort: SortState;
  onSort: (column: SortColumn) => void;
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

/** Stable empty list, so the sorted-rows memo does not rerun every render. */
const NO_POSTS: AnalyzePostRow[] = [];

/**
 * Every post and channel of the selected range (T-322): today's sortable Post
 * Performance table, now reading the range read model so it follows the
 * presets and the channel filter. Last on the page, as in the confirmed
 * design. A post whose metrics are not in yet says "No data yet", never 0.
 */
export function AnalyzePostPerformance({
  answer,
  hasChannels,
  status,
  onRetry,
}: AnalyzeSectionProps) {
  const posts = answer?.posts ?? NO_POSTS;
  const [sort, setSort] = useState<SortState>({
    column: "reach",
    direction: "desc",
  });
  const rows = useMemo(() => sortPostRows(posts, sort), [posts, sort]);

  function handleSort(column: SortColumn) {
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
        aria-label="Loading posts"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <li key={index} className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-md" />
            <Skeleton className="h-4 w-2/5" />
            <span className="flex flex-1 justify-end gap-6">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-12" />
            </span>
          </li>
        ))}
      </ul>
    );
  } else if (status === "error") {
    body = <AnalyzePartAlert title="Couldn't load posts" onRetry={onRetry} />;
  } else if (rows.length === 0) {
    body = (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No data yet</EmptyTitle>
          <EmptyDescription>
            No posts in this range. Try another range or channel, or write a new
            post.
          </EmptyDescription>
        </EmptyHeader>
        {hasChannels ? (
          // Interim (T-322): the confirmed design puts "Create your first
          // post" once, in the Top 5 block, and T-323 moves it there. This
          // range can be empty while the workspace has older posts, so the
          // label here is the plain "Create a post".
          <EmptyContent>
            <CreateFirstPostButton label="Create a post" />
          </EmptyContent>
        ) : null}
      </Empty>
    );
  } else {
    body = (
      <Table>
        <TableHeader>
          <TableRow>
            <SortableHead
              column="caption"
              label="Post"
              sort={sort}
              onSort={handleSort}
            />
            <SortableHead
              column="accountHandle"
              label="Channel"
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
              column="engagementRate"
              label="Eng. Rate"
              right
              sort={sort}
              onSort={handleSort}
            />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const entry = PLATFORM_ICON[row.platform];
            return (
              <TableRow key={`${row.postId}-${row.connectedAccountId}`}>
                <TableCell>
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted"
                    >
                      {entry ? (
                        <entry.Icon size={16} color={entry.color} />
                      ) : null}
                    </span>
                    <span
                      className="block max-w-70 truncate"
                      title={row.caption}
                    >
                      {row.caption}
                    </span>
                  </span>
                </TableCell>
                <TableCell>
                  <AnalyzeChannelName
                    platform={row.platform}
                    handle={row.accountHandle}
                    showPlatform
                  />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.reach === null ? (
                    <span className="text-muted-foreground">No data yet</span>
                  ) : (
                    formatCount(row.reach)
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.engagementRate === null ? (
                    <span className="text-muted-foreground">No data yet</span>
                  ) : (
                    formatRate(row.engagementRate)
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Post Performance</CardTitle>
        <CardDescription>Every post in the range.</CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
