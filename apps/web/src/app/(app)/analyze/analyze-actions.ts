"use server";

import { asUserId } from "@postific/shared";
import { redirect } from "next/navigation";

import { AnalyticsService } from "@/domains/analytics";
import type {
  AnalyzeRangeAnswer,
  AnalyzeSearchParams,
} from "@/domains/publishing";
import { AnalyzeRangeService } from "@/domains/publishing";
import { WorkspaceService } from "@/domains/workspace";
import { getCachedSession } from "@/lib/better-auth/session";
import { getCachedUserTimeZone } from "@/lib/better-auth/user-time-zone";
import { analyticsRepository } from "@/lib/repositories/analytics";
import { publishingRepository } from "@/lib/repositories/publishing";
import { workspaceRepository } from "@/lib/repositories/workspace";
import { getWorkspaceContext } from "@/lib/workspace/workspace-context";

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
    new AnalyticsService(analyticsRepository),
    new WorkspaceService(workspaceRepository),
  );

  return service.getAnalyzeRange(
    workspaceId,
    asUserId(session.user.id),
    searchParams,
    { now: new Date(), timeZone },
  );
}
