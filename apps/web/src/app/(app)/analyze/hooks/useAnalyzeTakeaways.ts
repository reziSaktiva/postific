"use client";

import { useCallback, useEffect, useState } from "react";

import type { AnalyzeTakeawaysInput } from "@/domains/publishing";

export type AnalyzeTakeawaysStatus = "idle" | "loading" | "ready" | "error";

/**
 * Loads the Weekly Takeaways data (T-326). It follows the channel filter and
 * nothing else: a new date range does not reload it, a new channel selection
 * does. The status is derived from which request the stored result answers,
 * so an answer that arrives late for an older selection is never shown.
 * `load` is injected so the hook is testable without a server.
 */
export function useAnalyzeTakeaways({
  channelIds,
  enabled,
  load,
}: {
  channelIds: string[];
  /** Off while there is no connected channel: nothing to read, nothing asked. */
  enabled: boolean;
  load: (channelIds: string[]) => Promise<AnalyzeTakeawaysInput>;
}) {
  const channelKey = channelIds.join(",");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    requestKey: string;
    input: AnalyzeTakeawaysInput | null;
  } | null>(null);
  const requestKey = `${channelKey}#${attempt}`;

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    load(channelKey ? channelKey.split(",") : []).then(
      (input) => {
        if (current) setResult({ requestKey, input });
      },
      () => {
        if (current) setResult({ requestKey, input: null });
      },
    );
    return () => {
      current = false;
    };
  }, [enabled, channelKey, requestKey, load]);

  const answered = result?.requestKey === requestKey;
  let status: AnalyzeTakeawaysStatus = "loading";
  if (!enabled) status = "idle";
  else if (answered) status = result.input ? "ready" : "error";

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return {
    status,
    input: answered ? result.input : null,
    retry,
  };
}
