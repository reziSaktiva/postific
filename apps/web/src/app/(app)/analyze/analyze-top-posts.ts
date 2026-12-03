import {
  rankTopPosts,
  TOP_POSTS_LIMIT,
  type AnalyzeRangeSummary,
  type RankedPost,
  type TopPostMetric,
} from "@/domains/publishing";

// The ranking is pure domain logic shared with the MCP `get_analytics` tool
// (T-337); the page folder keeps importing it from here.
export { rankTopPosts, TOP_POSTS_LIMIT };
export type { RankedPost, TopPostMetric };

/**
 * The one "Create a post" button of Analyze (ADR-169 addendum 2, item 4) lives
 * in the Top 5 block when the channels are connected and the block is empty.
 * `"first"` ("Create your first post") when neither this range nor the one
 * before it has a post; `"plain"` ("Create a post") when older posts exist but
 * this range has none. No channel: the channel block carries the buttons.
 */
export function topPostsCreateButton(
  summary: Pick<AnalyzeRangeSummary, "posts"> | null,
  hasChannels: boolean,
): "first" | "plain" | null {
  if (!hasChannels || !summary) return null;
  return summary.posts.current === 0 && summary.posts.previous === 0
    ? "first"
    : "plain";
}
