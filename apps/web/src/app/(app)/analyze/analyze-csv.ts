import type { SocialPlatform } from "@postific/shared";

import type {
  AnalyzeMetric,
  AnalyzePostRow,
  AnalyzePostsMetric,
  AnalyzeRangeAnswer,
  MetricChange,
} from "@/domains/publishing";
import { ANALYZE_POSTS_TRUNCATED_NOTICE } from "@/domains/publishing";

import { PLATFORM_ICON } from "../components/platform-icons";
import { formatRate } from "./analyze-format";
import { rankTopPosts, type TopPostMetric } from "./analyze-top-posts";

// CSV of the current Analyze view (T-327, S-010, ADR-169 decision 8). Built
// in the browser from the `AnalyzeRangeAnswer` already on the page, so there
// is no server call and the file always matches what the page shows. Pure:
// no DOM, so the values and the escaping are covered by unit tests.

/** Byte order mark so Excel opens the file as UTF-8 instead of guessing. */
export const CSV_BOM = "\uFEFF";

/** RFC 4180 line break. */
const CRLF = "\r\n";

/**
 * A cell. `null` is an empty cell ("No data yet", never 0). A number is
 * written as is. A string is user or channel text, so it is escaped and
 * guarded against spreadsheet formulas. `trusted` text is generated here
 * (a change label such as "-8%") and is only escaped.
 */
type CsvCell = string | number | null | { trusted: string };
type CsvRow = CsvCell[];

const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One cell as CSV text. A string that starts with `=`, `+`, `-`, `@`, tab or
 * carriage return gets a single quote in front, so a spreadsheet reads it as
 * text and never runs it as a formula (CSV injection). Then RFC 4180: a cell
 * holding a quote, a comma or a line break is wrapped in quotes and each
 * quote inside is doubled.
 */
export function csvCell(cell: CsvCell): string {
  if (cell === null) return "";
  if (typeof cell === "number")
    return Number.isFinite(cell) ? String(cell) : "";
  const text =
    typeof cell === "string"
      ? FORMULA_START.test(cell)
        ? `'${cell}`
        : cell
      : cell.trusted;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRow(row: CsvRow): string {
  return row.map(csvCell).join(",");
}

/** Marker for a number that could not be read, distinct from an empty cell. */
const UNAVAILABLE = "unavailable";

const trusted = (text: string): CsvCell => ({ trusted: text });

/**
 * "up 8%", "down 0.6 pt". Words, never a leading + or -, which a spreadsheet
 * reads as a formula. No change stays empty.
 */
function changeCell(change: MetricChange | null): CsvCell {
  if (!change) return null;
  const size = Math.abs(change.value);
  return trusted(
    change.unit === "points"
      ? `${change.direction} ${size.toFixed(1)} pt`
      : `${change.direction} ${size}%`,
  );
}

function metricRow(
  label: string,
  metric: AnalyzeMetric,
  format?: (value: number) => string,
): CsvRow {
  const cell = (value: number | null): CsvCell =>
    value === null ? null : format ? trusted(format(value)) : value;
  return [
    label,
    cell(metric.current),
    cell(metric.previous),
    changeCell(metric.change),
  ];
}

/**
 * Posts is a count. A range and its previous range with no post at all has
 * nothing to show, so both cells stay empty, as the Posts tile says "No data
 * yet" there; a real 0 keeps its number.
 */
function postsRow(posts: AnalyzePostsMetric): CsvRow {
  const noPosts = posts.current === 0 && posts.previous === 0;
  return [
    "Posts",
    noPosts ? null : posts.current,
    noPosts ? null : posts.previous,
    changeCell(posts.change),
  ];
}

/**
 * A channel handle. A cell starting with `@` is a formula start for Excel
 * (Lotus-style `@SUM`), so "@brand" could show as #NAME?. A plain handle is
 * therefore written without the `@` ("brand"; the Platform column says which
 * network it is on); it then starts with a letter, digit, `_` or `.` and
 * needs no guard. Any other text goes through the formula guard.
 */
const PLAIN_HANDLE = /^@[\w.]+$/;

/**
 * A handle without the `@` that a spreadsheet would still turn into a number
 * ("0123", "2024.10", "1e5"), a boolean ("true") or a date ("mar1", "1mar").
 * It gets the same leading quote as the formula guard, so it stays text.
 */
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)";
const SHEET_COERCED = new RegExp(
  `^(?:\\.?\\d[\\d.]*(?:e\\d+)?|true|false|${MONTH}\\d{1,2}|\\d{1,2}${MONTH})$`,
  "i",
);

const handleCell = (handle: string): CsvCell => {
  if (!PLAIN_HANDLE.test(handle)) return handle;
  const name = handle.slice(1);
  return trusted(SHEET_COERCED.test(name) ? `'${name}` : name);
};

function platformLabel(platform: SocialPlatform): string {
  return PLATFORM_ICON[platform]?.label ?? platform;
}

/** The decimal rate as the page shows it: `0.065` becomes "6.5%". */
const rateCell = (value: number | null): CsvCell =>
  value === null ? null : trusted(formatRate(value));

const TOP_TITLE: Record<TopPostMetric, string> = {
  reactions: "Top 5 by Reactions",
  comments: "Top 5 by Comments",
};

function topPostRows(
  posts: readonly AnalyzePostRow[],
  metric: TopPostMetric,
): CsvRow[] {
  return rankTopPosts(posts, metric).map(({ rank, row }) => [
    rank,
    handleCell(row.accountHandle),
    platformLabel(row.platform),
    trusted(row.publishedAt.toISOString()),
    row.caption,
    row.reach,
    row.impressions,
    row.reactions,
    row.comments,
    rateCell(row.engagementRate),
  ]);
}

/** File name for the view: `analyze-2026-11-02_2026-12-01.csv`. */
export function analyzeCsvFileName(answer: AnalyzeRangeAnswer): string {
  const { startDate, endDate } = answer.selection.current;
  return `analyze-${startDate}_${endDate}.csv`;
}

/**
 * The whole file: Summary, Performance by channel, Top 5 by Reactions and
 * Top 5 by Comments, each with a title row and a blank row between them.
 * Counts are plain numbers so a spreadsheet can sum them; the engagement rate
 * is the percent text the page shows. When the answer holds only the newest
 * posts, a note under each Top 5 says so.
 */
export function buildAnalyzeCsv(answer: AnalyzeRangeAnswer): string {
  const { summary, selection } = answer;
  const range = (r: { startDate: string; endDate: string }) =>
    `${r.startDate} to ${r.endDate}`;
  const sections: CsvRow[][] = [];

  sections.push([
    [
      "Summary",
      range(selection.current),
      `Compared to ${range(selection.previous)}`,
    ],
    ["Metric", "Current", "Previous", "Change"],
    postsRow(summary.posts),
    metricRow("Reach", summary.reach),
    // Instagram calls it Views (T-332): the same number, named as on the page.
    metricRow(summary.impressionsLabel, summary.impressions),
    metricRow("Reactions", summary.reactions),
    metricRow("Comments", summary.comments),
    metricRow("Engagement rate", summary.engagementRate, formatRate),
    // Only with exactly Instagram selected. A failed live read is written as
    // "unavailable" so it is not mistaken for "No data yet" (an empty cell).
    ...(summary.instagram
      ? summary.instagram.status === "unavailable"
        ? ["Shares", "Saves", "Stories"].map((label): CsvRow => [
            label,
            UNAVAILABLE,
            UNAVAILABLE,
            UNAVAILABLE,
          ])
        : [
            metricRow("Shares", summary.instagram.shares),
            metricRow("Saves", summary.instagram.saves),
            metricRow("Stories", summary.instagram.stories),
          ]
      : []),
    metricRow("Followers", summary.followers),
    // A count of active channels now: no previous value and no change.
    ["Accounts", summary.accounts, null, null],
  ]);

  sections.push([
    ["Performance by channel"],
    [
      "Channel",
      "Platform",
      "Posts",
      "Reach",
      "Reactions",
      "Comments",
      "Engagement rate",
    ],
    ...answer.channels.map((channel): CsvRow => [
      handleCell(channel.accountHandle),
      platformLabel(channel.platform),
      channel.posts.current,
      channel.reach.current,
      channel.reactions.current,
      channel.comments.current,
      rateCell(channel.engagementRate.current),
    ]),
  ]);

  for (const metric of ["reactions", "comments"] as const) {
    sections.push([
      [TOP_TITLE[metric]],
      [
        "Rank",
        "Channel",
        "Platform",
        "Published (UTC)",
        "Caption",
        "Reach",
        "Impressions (Views on Instagram)",
        "Reactions",
        "Comments",
        "Engagement rate",
      ],
      ...topPostRows(answer.posts, metric),
      ...(answer.postsTruncated ? [[ANALYZE_POSTS_TRUNCATED_NOTICE]] : []),
    ]);
  }

  return (
    CSV_BOM +
    sections.map((rows) => rows.map(csvRow).join(CRLF)).join(CRLF + CRLF) +
    CRLF
  );
}
