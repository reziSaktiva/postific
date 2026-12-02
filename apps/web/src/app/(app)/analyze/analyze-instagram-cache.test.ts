import { describe, expect, it, vi } from "vitest";

import { createInstagramReadCache } from "./analyze-instagram-cache";

describe("createInstagramReadCache", () => {
  const range = { since: 1_000_000, until: 1_086_400 };

  it("reads once for the same account and range inside the TTL", async () => {
    const cached = createInstagramReadCache<number>(60_000, () => 0);
    const read = vi.fn().mockResolvedValue(7);

    expect(await cached("a", range, read)).toBe(7);
    expect(await cached("a", range, read)).toBe(7);

    expect(read).toHaveBeenCalledTimes(1);
  });

  it("treats a range that ends a few seconds later as the same minute", async () => {
    const cached = createInstagramReadCache<number>(60_000, () => 0);
    const read = vi.fn().mockResolvedValue(1);

    await cached("a", { since: 5, until: 120 }, read);
    await cached("a", { since: 5, until: 125 }, read);

    expect(read).toHaveBeenCalledTimes(1);
  });

  it("reads again for another account, another start, or after the TTL", async () => {
    let now = 0;
    const cached = createInstagramReadCache<number>(60_000, () => now);
    const read = vi.fn().mockResolvedValue(1);

    await cached("a", range, read);
    await cached("b", range, read);
    await cached("a", { ...range, since: range.since + 1 }, read);
    expect(read).toHaveBeenCalledTimes(3);

    now = 61_000;
    await cached("a", range, read);
    expect(read).toHaveBeenCalledTimes(4);
  });

  it("does not keep a failed read", async () => {
    const cached = createInstagramReadCache<number>(60_000, () => 0);
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error("429"))
      .mockResolvedValue(3);

    await expect(cached("a", range, read)).rejects.toThrow("429");
    await Promise.resolve();
    expect(await cached("a", range, read)).toBe(3);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
