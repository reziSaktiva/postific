// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  AnalyzeRangeAnswer,
  AnalyzeSearchParams,
} from "@/domains/publishing";

import type { AnalyzeSelection } from "../analyze-url-state";
import { useAnalyzeRange } from "./useAnalyzeRange";

const DEFAULT: AnalyzeSelection = {
  preset: "30d",
  custom: null,
  channelIds: [],
};

/** Only what the hook reads: the used selection and the channels on offer. */
function answerFor(
  preset: string,
  channelIds = ["ig", "fb"],
  marker = preset,
): AnalyzeRangeAnswer {
  return {
    selection: {
      preset,
      current: { startDate: "2026-11-02", endDate: "2026-12-01" },
      previous: { startDate: "2026-10-03", endDate: "2026-11-01" },
      channelIds,
    },
    today: "2026-12-01",
    channelOptions: ["ig", "fb"].map((id) => ({
      connectedAccountId: id,
      platform: "instagram",
      accountHandle: marker,
    })),
  } as unknown as AnalyzeRangeAnswer;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useAnalyzeRange", () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/analyze");
  });

  it("puts the new view in the URL at once and shows the answer for it", async () => {
    const load = vi.fn().mockResolvedValue(answerFor("7d"));
    const replaceUrl = vi.fn();
    const { result } = renderHook(() =>
      useAnalyzeRange({
        initialAnswer: answerFor("30d"),
        initialSelection: DEFAULT,
        load,
        replaceUrl,
      }),
    );
    expect(result.current.status).toBe("ready");

    act(() => result.current.apply({ ...DEFAULT, preset: "7d" }));

    expect(replaceUrl).toHaveBeenCalledWith("dateRange=7d");
    expect(result.current.status).toBe("loading");
    expect(load).toHaveBeenCalledWith({ dateRange: "7d" });

    await act(async () => {});
    expect(result.current.status).toBe("ready");
    expect(result.current.answer?.selection.preset).toBe("7d");
  });

  it("ignores a late answer for an older selection", async () => {
    const slow = deferred<AnalyzeRangeAnswer>();
    const fast = deferred<AnalyzeRangeAnswer>();
    const load = vi
      .fn<(p: AnalyzeSearchParams) => Promise<AnalyzeRangeAnswer>>()
      .mockReturnValueOnce(slow.promise)
      .mockReturnValueOnce(fast.promise);
    const { result } = renderHook(() =>
      useAnalyzeRange({
        initialAnswer: answerFor("30d"),
        initialSelection: DEFAULT,
        load,
        replaceUrl: vi.fn(),
      }),
    );

    act(() => result.current.apply({ ...DEFAULT, preset: "7d" }));
    act(() => result.current.apply({ ...DEFAULT, preset: "mtd" }));
    await act(async () => fast.resolve(answerFor("mtd")));
    await act(async () => slow.resolve(answerFor("7d")));

    expect(result.current.answer?.selection.preset).toBe("mtd");
    expect(result.current.selection.preset).toBe("mtd");
    expect(result.current.status).toBe("ready");
  });

  it("ignores a late failure of an older selection too", async () => {
    const slow = deferred<AnalyzeRangeAnswer>();
    const load = vi
      .fn<(p: AnalyzeSearchParams) => Promise<AnalyzeRangeAnswer>>()
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(answerFor("mtd"));
    const { result } = renderHook(() =>
      useAnalyzeRange({
        initialAnswer: answerFor("30d"),
        initialSelection: DEFAULT,
        load,
        replaceUrl: vi.fn(),
      }),
    );

    act(() => result.current.apply({ ...DEFAULT, preset: "7d" }));
    act(() => result.current.apply({ ...DEFAULT, preset: "mtd" }));
    await act(async () => {});
    await act(async () => slow.reject(new Error("late")));

    expect(result.current.status).toBe("ready");
    expect(result.current.answer?.selection.preset).toBe("mtd");
  });

  it("shows an error and Retry asks again for the same selection", async () => {
    const load = vi
      .fn<(p: AnalyzeSearchParams) => Promise<AnalyzeRangeAnswer>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(answerFor("7d"));
    const { result } = renderHook(() =>
      useAnalyzeRange({
        initialAnswer: answerFor("30d"),
        initialSelection: DEFAULT,
        load,
        replaceUrl: vi.fn(),
      }),
    );

    act(() => result.current.apply({ ...DEFAULT, preset: "7d" }));
    await act(async () => {});
    expect(result.current.status).toBe("error");

    act(() => result.current.retry());
    expect(load).toHaveBeenLastCalledWith({ dateRange: "7d" });
    await act(async () => {});
    expect(result.current.status).toBe("ready");
  });

  it("starts in error when the first load failed, and Retry loads the view from the URL", async () => {
    const load = vi.fn().mockResolvedValue(answerFor("mtd"));
    window.history.replaceState(null, "", "/analyze?dateRange=mtd");
    const initialSelection: AnalyzeSelection = { ...DEFAULT, preset: "mtd" };
    const { result } = renderHook(() =>
      useAnalyzeRange({
        initialAnswer: null,
        initialSelection,
        load,
        replaceUrl: vi.fn(),
      }),
    );
    expect(result.current.status).toBe("error");

    act(() => result.current.retry());
    await act(async () => {});

    expect(load).toHaveBeenCalledWith({ dateRange: "mtd" });
    expect(result.current.status).toBe("ready");
  });

  it("keeps in the URL what the server really used after its fallback", async () => {
    // A custom range the server refused comes back as 30 days.
    const load = vi.fn().mockResolvedValue(answerFor("30d"));
    const replaceUrl = vi.fn();
    const { result } = renderHook(() =>
      useAnalyzeRange({
        initialAnswer: answerFor("30d"),
        initialSelection: DEFAULT,
        load,
        replaceUrl,
      }),
    );

    act(() =>
      result.current.apply({
        preset: "custom",
        custom: { startDate: "2026-12-10", endDate: "2026-12-01" },
        channelIds: [],
      }),
    );
    await act(async () => {});

    expect(replaceUrl).toHaveBeenLastCalledWith("");
    expect(result.current.selection.preset).toBe("30d");
  });
});

// T-365: the page stays mounted when the router shows it again (sidebar link,
// back, forward), so the view has to follow the address bar.
describe("useAnalyzeRange and the address bar", () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/analyze");
  });

  const SEVEN: AnalyzeSelection = { ...DEFAULT, preset: "7d" };

  /** One server render of `/analyze`: its props are new objects each time. */
  function serverRender(preset: "7d" | "30d") {
    return {
      initialAnswer: answerFor(preset),
      initialSelection: { ...DEFAULT, preset },
    };
  }

  function setup(
    props: ReturnType<typeof serverRender>,
    load: (params: AnalyzeSearchParams) => Promise<AnalyzeRangeAnswer>,
  ) {
    return renderHook(
      (current: ReturnType<typeof serverRender>) =>
        useAnalyzeRange({ ...current, load }),
      { initialProps: props },
    );
  }

  it("shows the server's view when a link leads back to /analyze", () => {
    window.history.replaceState(null, "", "/analyze?dateRange=7d");
    const load = vi.fn();
    const { result, rerender } = setup(serverRender("7d"), load);

    window.history.replaceState(null, "", "/analyze");
    rerender(serverRender("30d"));

    expect(result.current.selection).toEqual(DEFAULT);
    expect(result.current.answer?.selection.preset).toBe("30d");
    expect(result.current.status).toBe("ready");
    expect(load).not.toHaveBeenCalled();
  });

  // When the page was opened at plain `/analyze`, the router reuses it for the
  // sidebar link: the address changes and no new server props arrive.
  it("follows a link that changes the address and brings no new props", async () => {
    const load = vi.fn(async (params: AnalyzeSearchParams) =>
      answerFor(params.dateRange === "7d" ? "7d" : "30d"),
    );
    const props = serverRender("30d");
    const { result, rerender } = renderHook(
      ({ addressSearch }: { addressSearch: string }) =>
        useAnalyzeRange({ ...props, load, addressSearch }),
      { initialProps: { addressSearch: "" } },
    );
    await act(async () => result.current.apply(SEVEN));
    rerender({ addressSearch: "dateRange=7d" });
    expect(load).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.history.replaceState(null, "", "/analyze");
      rerender({ addressSearch: "" });
    });

    expect(result.current.selection).toEqual(DEFAULT);
    expect(result.current.answer?.selection.preset).toBe("30d");
    expect(load).toHaveBeenLastCalledWith({});
  });

  it("ignores a late answer for the view the link replaced", async () => {
    const older = deferred<AnalyzeRangeAnswer>();
    const { result, rerender } = setup(
      serverRender("30d"),
      () => older.promise,
    );
    act(() => result.current.apply(SEVEN));

    window.history.replaceState(null, "", "/analyze");
    rerender(serverRender("30d"));
    await act(async () => older.resolve(answerFor("7d")));

    expect(result.current.selection).toEqual(DEFAULT);
    expect(result.current.answer?.selection.preset).toBe("30d");
    expect(window.location.search).toBe("");
  });

  it("loads the address's view when a restored page brings older props", async () => {
    // Filtered to 7 days, left the page, came back with Back: the router
    // replays the first server render under the filtered address.
    window.history.replaceState(null, "", "/analyze?dateRange=7d");
    const load = vi.fn().mockResolvedValue(answerFor("7d"));
    const { result } = setup(serverRender("30d"), load);
    await act(async () => {});

    expect(load).toHaveBeenCalledWith({ dateRange: "7d" });
    expect(result.current.selection).toEqual(SEVEN);
    expect(result.current.answer?.selection.preset).toBe("7d");
  });

  it("follows back and forward between two views of the page", async () => {
    const load = vi.fn(async (params: AnalyzeSearchParams) =>
      answerFor(params.dateRange === "7d" ? "7d" : "30d"),
    );
    const { result } = setup(serverRender("30d"), load);

    for (const [url, preset] of [
      ["/analyze?dateRange=7d", "7d"],
      ["/analyze", "30d"],
    ]) {
      await act(async () => {
        window.history.replaceState(null, "", url);
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      expect(result.current.selection.preset).toBe(preset);
      expect(result.current.answer?.selection.preset).toBe(preset);
    }
  });

  it("leaves the view alone when back or forward goes to another page", async () => {
    window.history.replaceState(null, "", "/analyze?dateRange=7d");
    const load = vi.fn();
    setup(serverRender("7d"), load);

    await act(async () => {
      window.history.replaceState(null, "", "/publish");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    expect(load).not.toHaveBeenCalled();
  });
});

// T-365: Next patches `history.replaceState`. A call whose state carries its
// `__NA` marker is taken for Next's own and the router never learns the URL;
// a later refresh then renders, and writes back, the URL it still holds. This
// stand-in follows `next/dist/client/components/app-router.js` (16.2).
describe("useAnalyzeRange and the Next router", () => {
  const original = window.history.replaceState.bind(window.history);
  let routerUrl: URL;

  beforeEach(() => {
    original({ __NA: true }, "", "/analyze");
    routerUrl = new URL(window.location.href);
    window.history.replaceState = (data, unused, url) => {
      if (data?.__NA) return original(data, unused, url);
      if (url) routerUrl = new URL(url, window.location.href);
      original({ ...data, __NA: true }, unused, url);
    };
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState = original;
    original(null, "", "/analyze");
  });

  const SEVEN: AnalyzeSelection = { ...DEFAULT, preset: "7d" };
  const nextTask = () => act(() => new Promise<void>((r) => setTimeout(r)));

  /** One server render of the URL the router holds. */
  function serverRender() {
    const preset =
      routerUrl.searchParams.get("dateRange") === "7d" ? "7d" : "30d";
    return {
      initialAnswer: answerFor(preset),
      initialSelection: { ...DEFAULT, preset } as AnalyzeSelection,
    };
  }

  function setup(
    load: (p: AnalyzeSearchParams) => Promise<AnalyzeRangeAnswer>,
  ) {
    return renderHook(
      (props: ReturnType<typeof serverRender>) =>
        useAnalyzeRange({ ...props, load }),
      { initialProps: serverRender() },
    );
  }

  it("keeps a changed filter through a refresh", async () => {
    const { result, rerender } = setup(async () => answerFor("7d"));
    act(() => result.current.apply(SEVEN));
    await nextTask();

    // `router.refresh()`: the router's URL goes back to the address bar and
    // the server renders it.
    original({ __NA: true }, "", routerUrl);
    rerender(serverRender());
    await act(async () => {});

    expect(window.location.search).toBe("?dateRange=7d");
    expect(result.current.selection).toEqual(SEVEN);
    expect(result.current.answer?.selection.preset).toBe("7d");
  });

  // Next 16.2's action queue drops a server action dispatched while its URL
  // restore is running over a pending one, so the router must be told in a
  // task of its own, never between the click and the load.
  it("tells the router only after the load was asked, in its own task", async () => {
    let routerSearchAtLoad: string | undefined;
    const { result } = setup(async () => {
      routerSearchAtLoad = routerUrl.search;
      return answerFor("7d");
    });

    act(() => result.current.apply(SEVEN));

    expect(window.location.search).toBe("?dateRange=7d");
    expect(routerSearchAtLoad).toBe("");
    expect(routerUrl.search).toBe("");
    await nextTask();
    expect(routerUrl.search).toBe("?dateRange=7d");
  });

  it("does not write over another page left for in the meantime", async () => {
    const { result } = setup(async () => answerFor("7d"));
    act(() => result.current.apply(SEVEN));

    original({ __NA: true }, "", "/publish");
    await nextTask();

    expect(window.location.pathname).toBe("/publish");
    expect(routerUrl.pathname).toBe("/analyze");
  });
});
