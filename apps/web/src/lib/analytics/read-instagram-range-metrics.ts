import type { FetchInstagramRangeMetricsResult } from "@postific/shared";

import { getOutstandAdapter } from "@/lib/adapters/outstand";

import { createInstagramReadCache } from "./instagram-read-cache";

type InstagramReadCache = ReturnType<
  typeof createInstagramReadCache<FetchInstagramRangeMetricsResult>
>;

// On `globalThis` so the Analyze Server Action and the MCP route share one
// cache even when Next.js bundles them separately.
const globalForInstagramRead = globalThis as unknown as {
  instagramReadCache: InstagramReadCache | undefined;
};

const cached = (globalForInstagramRead.instagramReadCache ??=
  createInstagramReadCache<FetchInstagramRangeMetricsResult>());

/**
 * The live Instagram range read behind `/analyze` and MCP `get_analytics`, so
 * both show the same numbers. The Outstand adapter is resolved only on a real
 * read, so a missing `OUTSTAND_API_KEY` does not break other views (ADR-119).
 */
export function readInstagramRangeMetrics(
  outstandAccountId: string,
  range: { since: number; until: number },
): Promise<FetchInstagramRangeMetricsResult> {
  return cached(outstandAccountId, range, () =>
    getOutstandAdapter().fetchInstagramRangeMetrics(outstandAccountId, range),
  );
}
