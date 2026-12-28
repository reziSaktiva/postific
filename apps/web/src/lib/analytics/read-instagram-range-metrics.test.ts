import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));

vi.mock("@/lib/adapters/outstand", () => ({
  getOutstandAdapter: () => ({ fetchInstagramRangeMetrics: fetchMock }),
}));

describe("readInstagramRangeMetrics", () => {
  const range = { since: 1_000_000, until: 1_086_400 };

  beforeEach(() => {
    vi.resetModules();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ status: "ok" });
  });

  it("shares one read between separately loaded copies of the module", async () => {
    // Next.js can bundle the Server Action and the MCP route separately.
    const page = await import("./read-instagram-range-metrics");
    vi.resetModules();
    const mcp = await import("./read-instagram-range-metrics");
    expect(mcp).not.toBe(page);

    await page.readInstagramRangeMetrics("account-1", range);
    await mcp.readInstagramRangeMetrics("account-1", range);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("account-1", range);
  });
});
