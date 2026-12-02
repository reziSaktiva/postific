"use client";

import type { AnalyzeSectionProps } from "../analyze-section-props";

/**
 * Top 5 posts (T-323, S-010). Empty slot placed by the wave 3 wiring commit so
 * `AnalyzeDashboard` already renders it in the final page order; the ticket
 * fills this file and does not edit the dashboard.
 */
export function AnalyzeTopPosts(props: AnalyzeSectionProps) {
  void props;
  return null;
}
