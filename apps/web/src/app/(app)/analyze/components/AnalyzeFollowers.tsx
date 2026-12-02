"use client";

import { useId, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartStyle,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Empty,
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type {
  AnalyzeFollowerChannelRow,
  AnalyzeRangeAnswer,
} from "@/domains/publishing";

import { platformBrandColors } from "../../components/platform-icons";
import {
  bucketFollowers,
  followerAxisLabel,
  followersChartSummary,
  followerTitle,
  formatSigned,
  summarizeGrowth,
  type FollowersView,
} from "../analyze-followers";
import { formatCount, formatDateKey, formatRangeText } from "../analyze-format";
import { shadeSeriesColor } from "../analyze-posts-chart";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import { AnalyzeChangeBadge } from "./AnalyzeChangeBadge";
import { AnalyzeChannelName } from "./AnalyzeChannelName";
import { AnalyzePartAlert } from "./AnalyzePartAlert";

function PercentCell({ row }: { row: AnalyzeFollowerChannelRow }) {
  if (row.changePercent === null) {
    return <span className="text-muted-foreground">–</span>;
  }
  if (row.changePercent === 0) return <span>0%</span>;
  return (
    <AnalyzeChangeBadge
      change={{
        direction: row.changePercent > 0 ? "up" : "down",
        value: row.changePercent,
        unit: "percent",
      }}
    />
  );
}

function FollowersTable({ rows }: { rows: AnalyzeFollowerChannelRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Channel</TableHead>
          <TableHead className="text-right">At start</TableHead>
          <TableHead className="text-right">Change</TableHead>
          <TableHead className="text-right">Now</TableHead>
          <TableHead className="text-right">% change</TableHead>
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
            {row.now === null || row.atStart === null || row.change === null ? (
              <TableCell
                colSpan={4}
                className="text-right text-muted-foreground"
              >
                No data yet
              </TableCell>
            ) : (
              <>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.atStart)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatSigned(row.change)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.now)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <span className="flex justify-end">
                    <PercentCell row={row} />
                  </span>
                </TableCell>
              </>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FollowersChart({
  answer,
  view,
  rows,
}: {
  answer: AnalyzeRangeAnswer;
  view: FollowersView;
  rows: AnalyzeFollowerChannelRow[];
}) {
  const styleId = `chart-${useId().replace(/:/g, "")}`;
  const { followers } = answer;
  const currentRange = answer.selection.current;
  const included = useMemo(
    () => rows.filter((row) => row.now !== null),
    [rows],
  );
  const includedIds = useMemo(
    () => included.map((row) => row.connectedAccountId),
    [included],
  );
  const { buckets } = useMemo(
    () => bucketFollowers(followers.series, includedIds, currentRange),
    [followers.series, includedIds, currentRange],
  );
  const growthDays = useMemo(
    () => followers.growth?.days ?? [],
    [followers.growth],
  );
  const growth = useMemo(() => summarizeGrowth(growthDays), [growthDays]);

  const config: ChartConfig = {
    total: { label: "Total followers", color: "var(--chart-3)" },
  };
  const perPlatform = new Map<string, number>();
  included.forEach((row, index) => {
    const sameBefore = perPlatform.get(row.platform) ?? 0;
    perPlatform.set(row.platform, sameBefore + 1);
    const brand = platformBrandColors(row.platform);
    config[`ch${index}`] = {
      label: row.accountHandle,
      theme: {
        light: shadeSeriesColor(brand.light, sameBefore),
        dark: shadeSeriesColor(brand.dark, sameBefore),
      },
    };
  });
  config.net = { label: "Net change", color: "var(--chart-3)" };

  const summary = followersChartSummary({ view, buckets, growth });

  let chart;
  if (view === "growth") {
    if (growthDays.length === 0) {
      return (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No data yet</EmptyTitle>
            <EmptyDescription>
              Instagram needs a stored follower count for two days in a row to
              show a net change.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      );
    }
    const data = growthDays.map((entry) => ({
      label: formatDateKey(entry.day, false),
      title: formatDateKey(entry.day, true),
      net: entry.net,
    }));
    chart = (
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          interval="preserveStartEnd"
          minTickGap={12}
          tickLine={false}
          axisLine={false}
          className="text-xs"
        />
        <YAxis
          width={36}
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: number) => formatSigned(value)}
        />
        <ReferenceLine y={0} stroke="var(--border)" />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) =>
                String(payload?.[0]?.payload?.title ?? "")
              }
              formatter={(value) => (
                <span className="font-medium tabular-nums">
                  {formatSigned(Number(value))} followers
                </span>
              )}
            />
          }
        />
        <Bar dataKey="net" maxBarSize={24} isAnimationActive={false}>
          {data.map((entry) => (
            <Cell
              key={entry.title}
              fill={entry.net >= 0 ? "var(--color-net)" : "var(--destructive)"}
            />
          ))}
        </Bar>
      </BarChart>
    );
  } else if (buckets.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No data yet</EmptyTitle>
          <EmptyDescription>
            Not enough stored follower counts to draw this chart yet.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else {
    const data = buckets.map((bucket) => {
      const row: Record<string, number | string> = {
        label: followerAxisLabel(bucket),
        title: followerTitle(bucket),
        total: bucket.total,
      };
      included.forEach((channel, index) => {
        row[`ch${index}`] = bucket.byChannel[channel.connectedAccountId] ?? 0;
      });
      return row;
    });
    if (view === "bar") {
      chart = (
        <BarChart
          data={data}
          margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
          barCategoryGap="12%"
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            interval="preserveStartEnd"
            minTickGap={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            width={44}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => formatCount(value)}
          />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) =>
                  String(payload?.[0]?.payload?.title ?? "")
                }
              />
            }
          />
          {included.map((_, index) => (
            <Bar
              key={index}
              dataKey={`ch${index}`}
              stackId="followers"
              fill={`var(--color-ch${index})`}
              stroke="var(--card)"
              maxBarSize={32}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      );
    } else {
      const totals = buckets.map((bucket) => bucket.total);
      const low = Math.min(...totals);
      const high = Math.max(...totals);
      const pad = Math.max(1, Math.ceil((high - low) * 0.2));
      chart = (
        <LineChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            interval="preserveStartEnd"
            minTickGap={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            width={44}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            domain={[Math.max(0, low - pad), high + pad]}
            tickFormatter={(value: number) => formatCount(value)}
          />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) =>
                  String(payload?.[0]?.payload?.title ?? "")
                }
              />
            }
          />
          <Line
            type="monotone"
            dataKey="total"
            stroke="var(--color-total)"
            strokeWidth={2}
            dot={buckets.length < 40}
            isAnimationActive={false}
          />
        </LineChart>
      );
    }
  }

  return (
    <figure
      data-chart={styleId}
      role="img"
      aria-label={summary}
      className="flex min-w-0 flex-col gap-3"
    >
      <ChartStyle id={styleId} config={config} />
      {view === "growth" && growth ? (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground tabular-nums">
          <span>
            Net change{" "}
            <b className="font-semibold text-foreground">
              {formatSigned(growth.net)}
            </b>
          </span>
          <span>
            Best day{" "}
            <b className="font-semibold text-foreground">
              {formatSigned(growth.bestDay.net)}
            </b>
          </span>
          <span>
            Worst day{" "}
            <b className="font-semibold text-foreground">
              {formatSigned(growth.worstDay.net)}
            </b>
          </span>
        </p>
      ) : null}
      {view === "bar" ? (
        <ul
          aria-label="Channels in the chart"
          className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm"
        >
          {included.map((row, index) => (
            <li
              key={row.connectedAccountId}
              className="flex items-center gap-1.5"
            >
              <svg aria-hidden="true" viewBox="0 0 10 10" className="size-2.5">
                <rect
                  width="10"
                  height="10"
                  rx="2"
                  fill={`var(--color-ch${index})`}
                />
              </svg>
              <span className="truncate">{row.accountHandle}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <ChartContainer
        config={config}
        className="aspect-auto h-52 w-full min-w-0 sm:h-64"
      >
        {chart}
      </ChartContainer>
      {view === "growth" ? (
        <p className="text-xs text-muted-foreground">
          Instagram only. Net change per day: followers at the end of the day
          minus the day before. It is not a count of new followers, and gained
          and lost are not shown separately.
          {followers.growth?.otherChannelsSelected
            ? " Other selected channels are not included."
            : ""}
        </p>
      ) : null}
    </figure>
  );
}

/**
 * Followers section (T-331, S-010 Phase B, ADR-169 addendum, design
 * `ScreenAnalyzeRedesign` scenarios 14, 26, 27): Bar and Line of the stored
 * daily counts, plus Growth (net day-to-day change) when Instagram is among
 * the selected channels, and a per-channel table (At start, Change, Now,
 * % change). A range with fewer than two days of data says "No data yet".
 */
export function AnalyzeFollowers({
  answer,
  status,
  hasChannels,
  onRetry,
}: AnalyzeSectionProps) {
  const [chosen, setChosen] = useState<FollowersView>("bar");
  const hasGrowth = answer?.followers.growth != null;
  // Growth only exists with Instagram selected; otherwise fall back to Bar.
  const view: FollowersView =
    chosen === "growth" && !hasGrowth ? "bar" : chosen;
  const rows = answer?.followers.channels ?? [];
  const noData = answer !== null && !rows.some((row) => row.now !== null);

  let body;
  if (status === "loading") {
    body = (
      <span
        role="status"
        aria-label="Loading followers"
        className="flex flex-col gap-3"
      >
        <Skeleton className="h-52 w-full sm:h-64" />
        <Skeleton className="h-16 w-full" />
      </span>
    );
  } else if (status === "error" || !answer) {
    body = (
      <AnalyzePartAlert title="Couldn't load followers" onRetry={onRetry} />
    );
  } else if (!hasChannels || answer.selection.channelIds.length === 0) {
    body = (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No data yet</EmptyTitle>
          <EmptyDescription>
            No channels connected to show for this range.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else if (noData) {
    body = (
      <>
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No data yet</EmptyTitle>
            <EmptyDescription>
              Follower counts are captured once a day, so a range needs at least
              two days of data to show a change. Check back tomorrow.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
        <FollowersTable rows={rows} />
      </>
    );
  } else {
    body = (
      <>
        <FollowersChart answer={answer} view={view} rows={rows} />
        <FollowersTable rows={rows} />
      </>
    );
  }

  const showToggle =
    status === "ready" && answer !== null && hasChannels && !noData;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Followers</CardTitle>
        <CardDescription>
          {answer ? `${formatRangeText(answer.selection.current)} · ` : ""}
          Counted once a day
        </CardDescription>
        {showToggle ? (
          <CardAction>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={view}
              aria-label="Followers chart"
              onValueChange={(value) => {
                if (value) setChosen(value as FollowersView);
              }}
            >
              <ToggleGroupItem value="bar">Bar</ToggleGroupItem>
              <ToggleGroupItem value="line">Line</ToggleGroupItem>
              {hasGrowth ? (
                <ToggleGroupItem value="growth">Growth</ToggleGroupItem>
              ) : null}
            </ToggleGroup>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{body}</CardContent>
    </Card>
  );
}
