import type { AnalyzeRangeAnswer } from "@/domains/publishing";

import type { AnalyzeSelection } from "./analyze-url-state";
import type { AnalyzeStatus } from "./hooks/useAnalyzeRange";

/**
 * The props every Analyze section receives from `AnalyzeDashboard` (S-010
 * wave 3). One shape, so a section ticket fills its own component file and
 * never edits the dashboard, which keeps parallel lanes off the same file.
 */
export interface AnalyzeSectionProps {
  /** `null` while the first load failed; sections show their Retry alert. */
  answer: AnalyzeRangeAnswer | null;
  /** The validated selection now applied (preset, custom range, channels). */
  selection: AnalyzeSelection;
  status: AnalyzeStatus;
  /** The workspace has at least one active connected channel. */
  hasChannels: boolean;
  onRetry: () => void;
  /** Apply a new selection (for example "View More" on a channel row). */
  onApply: (next: AnalyzeSelection) => void;
}
