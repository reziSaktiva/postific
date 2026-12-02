"use client";

import { useCallback, useRef, useState } from "react";

import type {
  AnalyzeRangeAnswer,
  AnalyzeSearchParams,
} from "@/domains/publishing";

import {
  buildAnalyzeSearch,
  selectionFromAnswer,
  toActionParams,
  type AnalyzeSelection,
} from "../analyze-url-state";

export type AnalyzeStatus = "ready" | "loading" | "error";

/**
 * Holds the Analyze view (T-322): the selection, the answer for it and the
 * state of the request. A change updates the address bar with
 * `history.replaceState` (no navigation, no full reload) and asks the server
 * for the new answer; a refresh reopens the same view because the RSC reads
 * the same URL.
 *
 * Guard: every request gets a number and only the newest one may write
 * state, so a slow answer for an older selection is ignored (same idea as
 * the old `latestRequestedPeriod`). `load` and `replaceUrl` are injected so
 * the behavior is testable without a browser or a server.
 */
export function useAnalyzeRange({
  initialAnswer,
  initialSelection,
  load,
  replaceUrl = defaultReplaceUrl,
}: {
  /** `null` when the server could not answer the first load. */
  initialAnswer: AnalyzeRangeAnswer | null;
  initialSelection: AnalyzeSelection;
  load: (params: AnalyzeSearchParams) => Promise<AnalyzeRangeAnswer>;
  replaceUrl?: (search: string) => void;
}) {
  const [selection, setSelection] = useState(initialSelection);
  const [answer, setAnswer] = useState(initialAnswer);
  const [status, setStatus] = useState<AnalyzeStatus>(
    initialAnswer ? "ready" : "error",
  );
  const latestRequest = useRef(0);

  const run = useCallback(
    async (next: AnalyzeSelection) => {
      const requestId = ++latestRequest.current;
      setStatus("loading");
      try {
        const result = await load(toActionParams(next));
        if (requestId !== latestRequest.current) return;
        // The server may have fallen back (bad range, unknown channel):
        // show and keep in the URL what it actually used.
        const used = selectionFromAnswer(result);
        setAnswer(result);
        setSelection(used);
        replaceUrl(buildAnalyzeSearch(used));
        setStatus("ready");
      } catch {
        if (requestId !== latestRequest.current) return;
        setStatus("error");
      }
    },
    [load, replaceUrl],
  );

  const apply = useCallback(
    (next: AnalyzeSelection) => {
      setSelection(next);
      replaceUrl(buildAnalyzeSearch(next));
      void run(next);
    },
    [replaceUrl, run],
  );

  const retry = useCallback(() => {
    void run(selection);
  }, [run, selection]);

  return { selection, answer, status, apply, retry };
}

function defaultReplaceUrl(search: string) {
  const url = `${window.location.pathname}${search ? `?${search}` : ""}`;
  window.history.replaceState(window.history.state, "", url);
}
