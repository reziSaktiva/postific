"use client";

import { useId, useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  Card,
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
import type { AnalyzeRangeAnswer } from "@/domains/publishing";
import { cn } from "@/lib/utils";
import { useUserTimeZone } from "@/lib/time/user-time-zone-context";

import {
  PLATFORM_ICON,
  platformBrandColors,
} from "../../components/platform-icons";
import {
  bucketPostsForChart,
  channelTotal,
  postsChartSummary,
  shadeSeriesColor,
  toChartRows,
  type PostsChartSeries,
} from "../analyze-posts-chart";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import { formatCount } from "../analyze-format";
import { AnalyzePartAlert } from "./AnalyzePartAlert";
import { AnalyzePostsTruncatedNotice } from "./AnalyzePostsTruncatedNotice";

// Bar heights as Tailwind fractions (no inline style): about 30% to 90%.
const SKELETON_BAR_HEIGHTS = [
  "h-2/5",
  "h-3/4",
  "h-1/2",
  "h-11/12",
  "h-1/3",
  "h-3/5",
  "h-4/5",
  "h-2/5",
  "h-2/3",
  "h-1/3",
  "h-3/4",
  "h-1/2",
  "h-11/12",
  "h-2/5",
  "h-3/5",
  "h-3/4",
  "h-1/3",
  "h-1/2",
  "h-4/5",
  "h-2/5",
];

function ChartSkeleton() {
  return (
    <span
      role="status"
      aria-label="Loading chart"
      className="flex h-44 items-end gap-1.5"
    >
      {SKELETON_BAR_HEIGHTS.map((height, index) => (
        <Skeleton
          key={index}
          className={cn("min-w-0 flex-1 rounded-sm", height)}
        />
      ))}
    </span>
  );
}

/**
 * X-axis label. The first label starts at its bar and the last one ends at its
 * bar, so neither is cut off at the card edge; the others sit centred.
 */
function AxisTick({
  x,
  y,
  payload,
  lastIndex,
}: {
  x?: number;
  y?: number;
  payload?: { value: string; index: number };
  lastIndex: number;
}) {
  if (payload === undefined) return null;
  const anchor =
    payload.index === 0
      ? "start"
      : payload.index === lastIndex
        ? "end"
        : "middle";
  return (
    <text
      x={x}
      y={y}
      dy={12}
      textAnchor={anchor}
      className="fill-muted-foreground text-xs"
    >
      {payload.value}
    </text>
  );
}

function PostsChartBody({ answer }: { answer: AnalyzeRangeAnswer }) {
  const timeZone = useUserTimeZone();
  const styleId = `chart-${useId().replace(/:/g, "")}`;

  const selectedIds = answer.selection.channelIds;
  const options = answer.channelOptions;
  const channels = useMemo(
    () =>
      selectedIds.flatMap((id) => {
        const option = options.find((item) => item.connectedAccountId === id);
        return option ? [option] : [];
      }),
    [selectedIds, options],
  );
  const series: PostsChartSeries[] = useMemo(
    () =>
      channels.map((channel, index) => ({
        key: `ch${index}`,
        connectedAccountId: channel.connectedAccountId,
      })),
    [channels],
  );

  const range = answer.selection.current;
  const posts = answer.posts;
  const { granularity, buckets } = useMemo(
    () => bucketPostsForChart(posts, range, timeZone),
    [posts, range, timeZone],
  );
  const rows = useMemo(() => toChartRows(buckets, series), [buckets, series]);

  const config: ChartConfig = {};
  const perPlatform = new Map<string, number>();
  channels.forEach((channel, index) => {
    // A second account of the same platform keeps the brand hue but is shaded,
    // so its bars and legend swatch can be told apart from the first.
    const sameBefore = perPlatform.get(channel.platform) ?? 0;
    perPlatform.set(channel.platform, sameBefore + 1);
    const brand = platformBrandColors(channel.platform);
    config[`ch${index}`] = {
      label: channel.accountHandle,
      theme: {
        light: shadeSeriesColor(brand.light, sameBefore),
        dark: shadeSeriesColor(brand.dark, sameBefore),
      },
    };
  });

  const totals = channels.map((channel) =>
    channelTotal(buckets, channel.connectedAccountId),
  );
  const summary = postsChartSummary({
    granularity,
    buckets,
    channels: channels.map((channel, index) => ({
      label: `${channel.accountHandle} on ${PLATFORM_ICON[channel.platform]?.label ?? channel.platform}`,
      total: totals[index],
    })),
  });

  return (
    <figure
      data-chart={styleId}
      role="img"
      aria-label={summary}
      className="flex min-w-0 flex-col gap-3"
    >
      <ChartStyle id={styleId} config={config} />
      <ul
        aria-label="Channels in the chart"
        className="flex flex-wrap gap-x-4 gap-y-1.5"
      >
        {channels.map((channel, index) => {
          const entry = PLATFORM_ICON[channel.platform];
          const color = `var(--color-ch${index})`;
          return (
            <li
              key={channel.connectedAccountId}
              className="flex min-w-0 items-center gap-1.5 text-sm"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 10 10"
                className="size-2.5 flex-none"
              >
                {/* The series colour is the platform brand colour for the active theme. */}
                <rect width="10" height="10" rx="2" fill={color} />
              </svg>
              {entry ? (
                <entry.Icon size={14} color={color} aria-hidden />
              ) : null}
              <span className="min-w-0 truncate" title={channel.accountHandle}>
                {channel.accountHandle}
              </span>
              <span className="font-semibold tabular-nums">
                {formatCount(totals[index])}
              </span>
            </li>
          );
        })}
      </ul>
      <ChartContainer
        config={config}
        className="aspect-auto h-52 w-full min-w-0 sm:h-64"
      >
        <BarChart
          data={rows}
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
            tick={<AxisTick lastIndex={rows.length - 1} />}
          />
          <YAxis
            width={28}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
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
          {series.map((item) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              stackId="posts"
              fill={`var(--color-${item.key})`}
              stroke="var(--card)"
              maxBarSize={32}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
    </figure>
  );
}

/**
 * Posts per channel (T-325, S-010, ADR-169 decision 6, design
 * `ScreenAnalyzeRedesign`): posts sent per day, or per week when the range is
 * longer than 31 days, stacked by selected channel in the platform brand
 * colours. Days follow the user's time zone (ADR-146). The chart always fits
 * its card (no sideways scroll); the x-axis thins its labels only when they
 * would not fit and always shows the first and the last.
 */
export function AnalyzePostsChart({
  answer,
  status,
  hasChannels,
  onRetry,
}: AnalyzeSectionProps) {
  let body;
  if (status === "loading") {
    body = <ChartSkeleton />;
  } else if (status === "error" || !answer) {
    body = (
      <AnalyzePartAlert
        title="Couldn't load the posts chart"
        onRetry={onRetry}
      />
    );
  } else if (
    !hasChannels ||
    answer.selection.channelIds.length === 0 ||
    answer.posts.length === 0
  ) {
    body = (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No data yet</EmptyTitle>
          <EmptyDescription>
            No published posts in this range yet.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else {
    body = <PostsChartBody answer={answer} />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Posts per channel</CardTitle>
        <CardDescription>
          Posts sent per day, split by channel (per week when the range is
          longer than 31 days). Built from published posts.
        </CardDescription>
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
