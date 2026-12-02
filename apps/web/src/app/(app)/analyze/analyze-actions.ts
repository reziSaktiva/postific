"use server";

import {
  asUserId,
  type FetchInstagramRangeMetricsResult,
} from "@postific/shared";
import { redirect } from "next/navigation";

import { AnalyticsService } from "@/domains/analytics";
import { EngagementService } from "@/domains/engagement";
import type {
  AnalyzeRangeAnswer,
  AnalyzeSearchParams,
  AnalyzeTakeawaysInput,
} from "@/domains/publishing";
import {
  AnalyzeRangeService,
  AnalyzeTakeawaysService,
} from "@/domains/publishing";
import { WorkspaceService } from "@/domains/workspace";
import { getOutstandAdapter } from "@/lib/adapters/outstand";
import { getCachedSession } from "@/lib/better-auth/session";
import { getCachedUserTimeZone } from "@/lib/better-auth/user-time-zone";
import { analyticsRepository } from "@/lib/repositories/analytics";
import { engagementRepository } from "@/lib/repositories/engagement";
import { publishingRepository } from "@/lib/repositories/publishing";
import { workspaceRepository } from "@/lib/repositories/workspace";
import { getWorkspaceContext } from "@/lib/workspace/workspace-context";

import { createInstagramReadCache } from "./analyze-instagram-cache";

const instagramRead =
  createInstagramReadCache<FetchInstagramRangeMetricsResult>();

/**
 * Server Action for the range-based Analyze answer (T-321, T-322, S-010,
 * ADR-169): `searchParams` is the raw URL state (`dateRange`, `start`,
 * `end`, `channels[]`). The first load (`page.tsx`) and every later change
 * of the preset, the custom range or the channels call it. The entry point
 * only resolves the session, the user's time zone (ADR-146) and one shared
 * `now`, wires the services and delegates; parsing, validation with safe
 * fallbacks, both ranges and all numbers live in `AnalyzeRangeService`.
 *
 * The earlier per-card actions of the Weekly/Monthly screen (post
 * performance, account overview, summary, engagement summary, comparative
 * report) are gone with the Overview and Reports tabs (T-322); their
 * services stay in `publishing` for other readers such as MCP.
 */
export async function getAnalyzeRangeAction(
  searchParams: AnalyzeSearchParams,
): Promise<AnalyzeRangeAnswer> {
  const { workspaceId } = await getWorkspaceContext();
  const session = await getCachedSession();
  if (!session) {
    redirect("/login");
  }
  const timeZone = await getCachedUserTimeZone();

  const service = new AnalyzeRangeService(
    publishingRepository,
    new AnalyticsService(analyticsRepository, undefined, {
      // Resolved only when a single Instagram channel is shown, so a missing
      // `OUTSTAND_API_KEY` does not break the other views (ADR-119).
      fetchInstagramRangeMetrics: (outstandAccountId, range) =>
        instagramRead(outstandAccountId, range, () =>
          getOutstandAdapter().fetchInstagramRangeMetrics(
            outstandAccountId,
            range,
          ),
        ),
    }),
    new WorkspaceService(workspaceRepository),
  );

  return service.getAnalyzeRange(
    workspaceId,
    asUserId(session.user.id),
    searchParams,
    { now: new Date(), timeZone },
  );
}

/**
 * Server Action for the Weekly Takeaways band (T-326, S-010, ADR-169
 * decision 7): the last 7 days of the chosen channels, whatever date range the
 * page shows. `channelIds` is the channel filter as the browser holds it (empty
 * means every channel; the range read model validates it against the
 * workspace). It returns the service results the Takeaway rules read; the
 * rules themselves are pure functions in the page folder. The entry point only
 * resolves the session and the user's time zone and wires the services.
 */
export async function getAnalyzeTakeawaysAction(
  channelIds: string[],
): Promise<AnalyzeTakeawaysInput> {
  const { workspaceId } = await getWorkspaceContext();
  const session = await getCachedSession();
  if (!session) {
    redirect("/login");
  }
  const timeZone = await getCachedUserTimeZone();

  const rangeService = new AnalyzeRangeService(
    publishingRepository,
    new AnalyticsService(analyticsRepository),
    new WorkspaceService(workspaceRepository),
  );
  const service = new AnalyzeTakeawaysService(
    rangeService,
    new EngagementService(
      engagementRepository,
      getOutstandAdapter(),
      publishingRepository,
      workspaceRepository,
    ),
    publishingRepository,
  );

  return service.getTakeawaysInput(
    workspaceId,
    asUserId(session.user.id),
    // Server Action input is not guaranteed to be strings.
    Array.isArray(channelIds)
      ? channelIds.filter((id): id is string => typeof id === "string")
      : [],
    { now: new Date(), timeZone },
  );
}
