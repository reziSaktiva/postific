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
// Sections render in the final page order and all take `AnalyzeSectionProps`:
// Weekly Takeaways (T-326, above the toolbar), Top 5 posts (T-323), the
// channel table (T-324), Followers (T-331), Posts per channel (T-325), Post
// Performance last.
// A section ticket fills its own component file. The header carries the
// Export menu (T-327): a CSV of the current view, PDF disabled as "Later".
import { useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Analytics01Icon } from "@hugeicons/core-free-icons";

import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import { getAnalyzeRangeAction } from "../analyze-actions";
import type { AnalyzeSectionProps } from "../analyze-section-props";
import { dateToKey, formatRangeText } from "../analyze-format";
import type { AnalyzeSelection } from "../analyze-url-state";
import { useAnalyzeRange } from "../hooks/useAnalyzeRange";
import { AnalyzeChannelFilter } from "./AnalyzeChannelFilter";
import { AnalyzeChannelOverview } from "./AnalyzeChannelOverview";
import { AnalyzeExport } from "./AnalyzeExport";
import { AnalyzeFollowers } from "./AnalyzeFollowers";
import { AnalyzePostPerformance } from "./AnalyzePostPerformance";
import { AnalyzePostsChart } from "./AnalyzePostsChart";
import { AnalyzePresetBar } from "./AnalyzePresetBar";
import { AnalyzeSummary } from "./AnalyzeSummary";
import { AnalyzeTakeaways } from "./AnalyzeTakeaways";
import { AnalyzeTopPosts } from "./AnalyzeTopPosts";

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
    addressSearch: useSearchParams()?.toString(),
  });

  const hasChannels = (answer?.summary.accounts ?? 0) > 0;
  const sectionProps: AnalyzeSectionProps = {
    answer,
    selection,
    status,
    hasChannels,
    onRetry: retry,
    onApply: apply,
  };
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
        <span className="ml-auto">
          <AnalyzeExport
            answer={answer}
            status={status}
            hasChannels={hasChannels}
          />
        </span>
      </header>

      <AnalyzeTakeaways {...sectionProps} />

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
        selectedChannels={answer?.selection.channelIds.length ?? 0}
        status={status}
        description={description}
        onRetry={retry}
      />
      <AnalyzeTopPosts {...sectionProps} />
      <AnalyzeChannelOverview {...sectionProps} />
      <AnalyzeFollowers {...sectionProps} />
      <AnalyzePostsChart {...sectionProps} />
      <AnalyzePostPerformance {...sectionProps} />
    </section>
  );
}
