// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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
    const { result } = renderHook(() =>
      useAnalyzeRange({
        initialAnswer: null,
        initialSelection: { ...DEFAULT, preset: "mtd" },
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
