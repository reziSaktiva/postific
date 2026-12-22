import type { AnalyzePostRow } from "./analyze-range.service";

/**
 * Top posts ranking of the Analyze range answer (T-323, S-010). Pure; lives in
 * the domain so the Analyze page and the MCP `get_analytics` tool (T-337,
 * S-011) rank the same rows the same way.
 */

/** What the Top 5 toggle ranks by (ADR-169 decision 5). */
export type TopPostMetric = "reactions" | "comments";

export const TOP_POSTS_LIMIT = 5;

export interface RankedPost {
  /** 1-based position in the list; tied posts keep distinct positions. */
  rank: number;
  count: number;
  row: AnalyzePostRow;
}

/**
 * The best posts of the range by Reactions or Comments (T-323). A post whose
 * metrics are not in yet (`null`) is left out: it has nothing to rank. A post
 * with a real 0 stays in, so a range where nothing got a reaction still lists
 * its posts. Ties go to the newer post, then to the post id, so the list does
 * not reorder between loads. Fewer than `limit` posts give a shorter list and
 * none gives an empty one.
 */
export function rankTopPosts(
  rows: readonly AnalyzePostRow[],
  metric: TopPostMetric,
  limit: number = TOP_POSTS_LIMIT,
): RankedPost[] {
  return rows
    .flatMap((row) => {
      const count = row[metric];
      return count === null ? [] : [{ count, row }];
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.row.publishedAt.getTime() - a.row.publishedAt.getTime() ||
        a.row.postId.localeCompare(b.row.postId) ||
        a.row.connectedAccountId.localeCompare(b.row.connectedAccountId),
    )
    .slice(0, Math.max(0, limit))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}
