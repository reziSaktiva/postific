// Route `/analyze` (T-322, S-010, ADR-169): thin Server Component. It reads
// the raw URL state (`dateRange`, `start`, `end`, `channels[]`), asks the
// range read model for the first answer and hands it to `AnalyzeDashboard`,
// which keeps the view in the URL and reloads parts through the same Server
// Action. Parsing, fallbacks and every number live in `AnalyzeRangeService`
// (T-321); nothing is computed here (AGENTS.md rule 3).
import { unstable_rethrow } from "next/navigation";

import type {
  AnalyzeRangeAnswer,
  AnalyzeSearchParams,
} from "@/domains/publishing";

import { getAnalyzeRangeAction } from "./analyze-actions";
import {
  selectionFromAnswer,
  selectionFromSearchParams,
} from "./analyze-url-state";
import { AnalyzeDashboard } from "./components/AnalyzeDashboard";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<AnalyzeSearchParams>;
}) {
  const rawSearchParams = await searchParams;

  let answer: AnalyzeRangeAnswer | null = null;
  try {
    answer = await getAnalyzeRangeAction(rawSearchParams);
  } catch (error) {
    // Keep redirects (no session) and not-found working; any other failure
    // becomes an inline alert with Retry instead of a broken page.
    unstable_rethrow(error);
  }

  return (
    <AnalyzeDashboard
      initialAnswer={answer}
      initialSelection={
        answer
          ? selectionFromAnswer(answer)
          : selectionFromSearchParams(rawSearchParams)
      }
    />
  );
}
