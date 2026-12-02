"use client";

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
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnalyzeChannelRow } from "@/domains/publishing";

import { formatCount } from "../analyze-format";
import type { AnalyzeStatus } from "../hooks/useAnalyzeRange";
import { AnalyzeChangeBadge } from "./AnalyzeChangeBadge";
import { AnalyzeChannelName } from "./AnalyzeChannelName";
import { NoChannelActions } from "./AnalyzeEmptyActions";
import { AnalyzePartAlert } from "./AnalyzePartAlert";

/**
 * Reach per selected channel (T-322). This is today's "Account Overview"
 * kept alive on the range read model, so the channel-level content keeps
 * working and follows the presets and the channel filter, with the change
 * against the previous range that the Reports tab used to show. The channel
 * table (T-324) replaces it. A channel with no stored reach says "No data
 * yet", never a 0 bar.
 */
export function AnalyzeChannelOverview({
  channels,
  hasChannels,
  status,
  onRetry,
}: {
  channels: AnalyzeChannelRow[];
  /** The workspace has at least one active connected channel. */
  hasChannels: boolean;
  status: AnalyzeStatus;
  onRetry: () => void;
}) {
  const maxReach = channels.reduce(
    (max, row) => Math.max(max, row.reach.current ?? 0),
    0,
  );

  let body;
  if (status === "loading") {
    body = (
      <ul
        className="flex flex-col gap-3.5"
        role="status"
        aria-label="Loading channels"
      >
        {Array.from({ length: 3 }, (_, index) => (
          <li key={index} className="flex items-center gap-4">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3 flex-1" />
            <Skeleton className="h-4 w-14" />
          </li>
        ))}
      </ul>
    );
  } else if (status === "error") {
    body = (
      <AnalyzePartAlert title="Couldn't load the channels" onRetry={onRetry} />
    );
  } else if (!hasChannels) {
    body = (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No data yet</EmptyTitle>
          <EmptyDescription>
            No channels connected to show for this range.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row flex-wrap justify-center">
          <NoChannelActions />
        </EmptyContent>
      </Empty>
    );
  } else {
    body = (
      <ul className="flex flex-col">
        {channels.map((row) => {
          const reach = row.reach.current;
          const postLabel = row.posts.current === 1 ? "post" : "posts";
          return (
            <li
              key={row.connectedAccountId}
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border py-2.5 last:border-b-0 sm:flex-nowrap"
            >
              <span className="w-44 shrink-0">
                <AnalyzeChannelName
                  platform={row.platform}
                  handle={row.accountHandle}
                />
              </span>
              <span className="w-20 shrink-0 text-sm text-muted-foreground">
                {`${formatCount(row.posts.current)} ${postLabel}`}
              </span>
              {reach === null ? (
                <span className="flex-1 text-sm text-muted-foreground">
                  No data yet
                </span>
              ) : (
                <>
                  <Progress
                    value={maxReach > 0 ? (reach / maxReach) * 100 : 0}
                    className="min-w-24 flex-1"
                    aria-label={`Reach ${row.accountHandle}`}
                  />
                  <span className="flex w-28 shrink-0 items-center justify-end gap-1.5 text-sm tabular-nums">
                    {formatCount(reach)}
                    <AnalyzeChangeBadge change={row.reach.change} />
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account Overview</CardTitle>
        <CardDescription>
          Reach per channel, with its change against the previous range.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
