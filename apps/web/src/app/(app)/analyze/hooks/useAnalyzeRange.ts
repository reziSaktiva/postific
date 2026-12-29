"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

import type {
  AnalyzeRangeAnswer,
  AnalyzeSearchParams,
} from "@/domains/publishing";

import {
  buildAnalyzeSearch,
  selectionFromAnswer,
  selectionFromSearch,
  toActionParams,
  type AnalyzeSelection,
} from "../analyze-url-state";

export type AnalyzeStatus = "ready" | "loading" | "error";

const ANALYZE_PATH = "/analyze";

/**
 * Holds the Analyze view (T-322): the selection, the answer for it and the
 * state of the request. A change updates the address bar with
 * `history.replaceState` (no navigation, no full reload) and asks the server
 * for the new answer; a refresh reopens the same view because the RSC reads
 * the same URL.
 *
 * The address bar says which view to show (T-365). The page stays mounted
 * when the router shows it again (sidebar link, back, forward), so new server
 * props are adopted when they match the address, and the address's view is
 * loaded when they do not (a restored page can bring older props). A link can
 * also change the address and bring no new props at all, so the address itself
 * is followed too (`addressSearch`).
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
  addressSearch,
  replaceUrl = defaultReplaceUrl,
}: {
  /** `null` when the server could not answer the first load. */
  initialAnswer: AnalyzeRangeAnswer | null;
  initialSelection: AnalyzeSelection;
  load: (params: AnalyzeSearchParams) => Promise<AnalyzeRangeAnswer>;
  /** The router's query string (`useSearchParams`): changes on navigation. */
  addressSearch?: string;
  replaceUrl?: (search: string) => void;
}) {
  const [selection, setSelection] = useState(initialSelection);
  const [answer, setAnswer] = useState(initialAnswer);
  const [status, setStatus] = useState<AnalyzeStatus>(
    initialAnswer ? "ready" : "error",
  );
  const latestRequest = useRef(0);
  /** Query string of the view on screen or being loaded. */
  const shownSearch = useRef(buildAnalyzeSearch(initialSelection));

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
        shownSearch.current = buildAnalyzeSearch(used);
        replaceUrl(shownSearch.current);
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
      shownSearch.current = buildAnalyzeSearch(next);
      replaceUrl(shownSearch.current);
      void run(next);
    },
    [replaceUrl, run],
  );

  /** Show the view the address bar asks for, if it is not on screen. */
  const loadAddress = useEffectEvent((address: AnalyzeSelection) => {
    const search = buildAnalyzeSearch(address);
    if (search === shownSearch.current) return;
    shownSearch.current = search;
    setSelection(address);
    void run(address);
  });

  const adoptServerView = useEffectEvent(() => {
    const address = selectionFromSearch(window.location.search);
    const search = buildAnalyzeSearch(initialSelection);
    if (buildAnalyzeSearch(address) !== search) {
      loadAddress(address);
      return;
    }
    latestRequest.current += 1; // an older load must not overwrite this
    shownSearch.current = search;
    setSelection(initialSelection);
    setAnswer(initialAnswer);
    setStatus(initialAnswer ? "ready" : "error");
  });

  // `initialSelection` is a new object on every server render of the page.
  useEffect(() => {
    // The address bar is outside React and only current after the commit.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    adoptServerView();
  }, [initialSelection]);

  // The router reuses a page it already holds: opened at `/analyze`, filtered,
  // then the sidebar link, renders no new props. The address bar is read, not
  // `addressSearch`: that can still be one change behind.
  useEffect(() => {
    if (window.location.pathname !== ANALYZE_PATH) return;
    loadAddress(selectionFromSearch(window.location.search));
  }, [addressSearch]);

  useEffect(() => {
    const path = window.location.pathname;
    const onPopState = () => {
      if (window.location.pathname !== path) return; // leaving the page
      loadAddress(selectionFromSearch(window.location.search));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const retry = useCallback(() => {
    void run(selection);
  }, [run, selection]);

  return { selection, answer, status, apply, retry };
}

/**
 * The address bar changes at once; the router learns the URL one task later.
 *
 * - Next 16.2 takes a `replaceState` carrying `window.history.state` (its
 *   `__NA` marker) for its own and keeps the old URL, so a refresh would reset
 *   the filter. A `null` state is what tells the router.
 * - Telling it restores the router state. When a server action (Weekly
 *   Takeaways) is pending, an action dispatched during that restore is never
 *   run (`app-router-instance.js`, stale `actionQueue.last`), so the router
 *   must not be told between the click and the load.
 */
function defaultReplaceUrl(search: string) {
  // An answer can arrive after the user left: leave the other page's URL alone.
  const isOnAnalyze = () => window.location.pathname === ANALYZE_PATH;
  if (!isOnAnalyze()) return;
  const url = `${ANALYZE_PATH}${search ? `?${search}` : ""}`;
  window.history.replaceState(window.history.state, "", url);
  setTimeout(() => {
    if (!isOnAnalyze()) return;
    window.history.replaceState(null, "", window.location.href);
  });
}
