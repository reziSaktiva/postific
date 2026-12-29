// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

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
