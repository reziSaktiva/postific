"use client";

// Analyze page (T-322, S-010, ADR-169, design `ScreenAnalyzeRedesign`): one
// page, no Overview/Reports tabs and no Weekly/Monthly select. Date presets
// and the channel filter sit under the title; the preset, the custom range
// and the channels live in the URL (`dateRange`, `start`, `end`,
// `channels[]`), so a view survives a refresh and can be shared. A change
// updates the address bar without navigating and reloads the parts through
// `getAnalyzeRangeAction`; `useAnalyzeRange` ignores an answer that arrives
// late for an older selection.
//
// Later S-010 tickets add their blocks between Summary and Post Performance:
// Top 5 posts (T-323), the channel table that replaces Account Overview
// (T-324), Posts per channel (T-325), Weekly Takeaways above the toolbar
// (T-326) and Export in the header (T-327).
import { HugeiconsIcon } from "@hugeicons/react";
import { Analytics01Icon } from "@hugeicons/core-free-icons";

import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import { getAnalyzeRangeAction } from "../analyze-actions";
import { dateToKey, formatRangeText } from "../analyze-format";
import type { AnalyzeSelection } from "../analyze-url-state";
import { useAnalyzeRange } from "../hooks/useAnalyzeRange";
import { AnalyzeChannelFilter } from "./AnalyzeChannelFilter";
import { AnalyzeChannelOverview } from "./AnalyzeChannelOverview";
import { AnalyzePostPerformance } from "./AnalyzePostPerformance";
import { AnalyzePresetBar } from "./AnalyzePresetBar";
import { AnalyzeSummary } from "./AnalyzeSummary";

export function AnalyzeDashboard({
  initialAnswer,
  initialSelection,
}: {
  /** `null` when the server could not answer the first load (Retry is shown). */
  initialAnswer: AnalyzeRangeAnswer | null;
  initialSelection: AnalyzeSelection;
}) {
  const { selection, answer, status, apply, retry } = useAnalyzeRange({
    initialAnswer,
    initialSelection,
    load: getAnalyzeRangeAction,
  });

  const hasChannels = (answer?.summary.accounts ?? 0) > 0;
  const description = answer
    ? `${formatRangeText(answer.selection.current)} · Compared to ${formatRangeText(answer.selection.previous)}`
    : null;

  return (
    <section aria-label="Analyze" className="flex flex-col gap-4 sm:gap-6">
      <header className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-10 flex-none items-center justify-center rounded-xl border border-border bg-card"
        >
          <HugeiconsIcon icon={Analytics01Icon} strokeWidth={2} />
        </span>
        <h1 className="font-heading text-xl font-semibold tracking-tight sm:text-2xl">
          Analyze
        </h1>
      </header>

      <section
        aria-label="Filters"
        className="flex flex-wrap items-center justify-between gap-2 sm:gap-3"
      >
        <AnalyzePresetBar
          selection={selection}
          today={answer?.today ?? dateToKey(new Date())}
          fallbackRange={answer?.selection.current ?? null}
          onChange={apply}
        />
        <AnalyzeChannelFilter
          options={answer?.channelOptions ?? []}
          selection={selection}
          onChange={apply}
        />
      </section>

      <AnalyzeSummary
        summary={answer?.summary ?? null}
        status={status}
        description={description}
        onRetry={retry}
      />
      <AnalyzeChannelOverview
        channels={answer?.channels ?? []}
        hasChannels={hasChannels}
        status={status}
        onRetry={retry}
      />
      <AnalyzePostPerformance
        posts={answer?.posts ?? []}
        hasChannels={hasChannels}
        status={status}
        onRetry={retry}
      />
    </section>
  );
}
