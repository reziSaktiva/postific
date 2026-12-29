import {
  ANALYZE_PRESETS,
  type AnalyzePreset,
  type AnalyzeRangeAnswer,
  type AnalyzeSearchParams,
  type DateKeyRange,
} from "@/domains/publishing";

/**
 * The Analyze view as the browser holds it (T-322, S-010, ADR-169 decision
 * 3): the date preset, the custom range when the preset is `custom`, and the
 * selected channels. An empty `channelIds` means every channel, the same
 * rule the server applies to a URL without `channels[]`.
 *
 * URL keys are the ones `resolveAnalyzeViewState` reads (T-321):
 * `dateRange`, `start`, `end`, `channels[]`. Defaults are left out of the URL
 * so the plain `/analyze` link stays clean.
 */
export interface AnalyzeSelection {
  preset: AnalyzePreset;
  custom: DateKeyRange | null;
  channelIds: string[];
}

export const DEFAULT_SELECTION: AnalyzeSelection = {
  preset: "30d",
  custom: null,
  channelIds: [],
};

/** Raw URL state handed to `getAnalyzeRangeAction`. */
export function toActionParams(
  selection: AnalyzeSelection,
): AnalyzeSearchParams {
  const params: AnalyzeSearchParams = {};
  if (selection.preset !== DEFAULT_SELECTION.preset) {
    params.dateRange = selection.preset;
  }
  if (selection.preset === "custom" && selection.custom) {
    params.start = selection.custom.startDate;
    params.end = selection.custom.endDate;
  }
  if (selection.channelIds.length > 0) {
    params["channels[]"] = selection.channelIds;
  }
  return params;
}

/** Query string for the address bar: `""` for the default view. */
export function buildAnalyzeSearch(selection: AnalyzeSelection): string {
  const search = new URLSearchParams();
  const params = toActionParams(selection);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      search.append(key, item);
    }
  }
  return search.toString();
}

/**
 * Lenient read of the raw URL: for a first load the server could not answer
 * (Retry asks for the same view) and for following the address bar (T-365).
 * The server stays the one that validates (T-321).
 */
export function selectionFromSearchParams(
  searchParams: AnalyzeSearchParams,
): AnalyzeSelection {
  const first = (key: string) => {
    const raw = searchParams[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    return typeof value === "string" ? value : undefined;
  };
  const rawPreset = first("dateRange");
  const preset = (ANALYZE_PRESETS as readonly string[]).includes(
    rawPreset ?? "",
  )
    ? (rawPreset as AnalyzePreset)
    : DEFAULT_SELECTION.preset;
  const start = first("start");
  const end = first("end");
  const custom =
    preset === "custom" && start && end
      ? { startDate: start, endDate: end }
      : null;
  const rawChannels = searchParams["channels[]"] ?? searchParams.channels;
  const channelIds = (
    Array.isArray(rawChannels) ? rawChannels : rawChannels ? [rawChannels] : []
  ).filter((id): id is string => typeof id === "string");
  return {
    preset: preset === "custom" && !custom ? DEFAULT_SELECTION.preset : preset,
    custom,
    channelIds: [...new Set(channelIds)],
  };
}

/** The same lenient read, from the address bar's query string. */
export function selectionFromSearch(search: string): AnalyzeSelection {
  const params = new URLSearchParams(search);
  const searchParams: AnalyzeSearchParams = {};
  for (const key of new Set(params.keys())) {
    searchParams[key] = params.getAll(key);
  }
  return selectionFromSearchParams(searchParams);
}

/**
 * The selection the server actually used, after its safe fallbacks (a bad
 * custom range becomes 30 days, an unknown channel is dropped). A selection
 * of every active channel is stored as "all" (`[]`), so the URL stays clean
 * and a channel connected later joins the view.
 */
export function selectionFromAnswer(
  answer: Pick<AnalyzeRangeAnswer, "selection" | "channelOptions">,
): AnalyzeSelection {
  const { preset, current, channelIds } = answer.selection;
  const everyChannel =
    channelIds.length === answer.channelOptions.length &&
    answer.channelOptions.every((option) =>
      channelIds.includes(option.connectedAccountId),
    );
  return {
    preset,
    custom: preset === "custom" ? current : null,
    channelIds: everyChannel ? [] : [...channelIds],
  };
}

/** Channels selected right now, `[]` meaning all, as a list of ids. */
export function effectiveChannelIds(
  selection: AnalyzeSelection,
  allChannelIds: string[],
): string[] {
  return selection.channelIds.length > 0 ? selection.channelIds : allChannelIds;
}

/**
 * Toggle one channel in the filter. The last selected channel cannot be
 * removed: an empty selection would mean "every channel" on the server, which
 * the checkboxes would not show. Selecting every channel is stored as "all".
 */
export function toggleChannel(
  selection: AnalyzeSelection,
  channelId: string,
  allChannelIds: string[],
): AnalyzeSelection {
  const current = effectiveChannelIds(selection, allChannelIds);
  const next = current.includes(channelId)
    ? current.filter((id) => id !== channelId)
    : [...current, channelId];
  if (next.length === 0) return selection;
  const everyChannel =
    next.length === allChannelIds.length &&
    allChannelIds.every((id) => next.includes(id));
  return { ...selection, channelIds: everyChannel ? [] : next };
}
