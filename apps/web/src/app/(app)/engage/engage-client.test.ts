import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPostGroupsPage } from "./engage-client";

afterEach(() => vi.unstubAllGlobals());

function respondWith(publishedAt: string | null) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          groups: [{ postSnapshot: { publishedAt } }],
          nextCursor: null,
          counts: null,
        }),
        { headers: { "content-type": "application/json" } },
      ),
    ),
  );
}

describe("fetchPostGroupsPage (#423)", () => {
  it("restores the publish date of a post as a Date", async () => {
    respondWith("2026-11-03T01:10:00.000Z");
    const page = await fetchPostGroupsPage({}, null);
    expect(page.groups[0].postSnapshot?.publishedAt).toEqual(
      new Date("2026-11-03T01:10:00Z"),
    );
  });

  it("keeps an unknown publish date as null", async () => {
    respondWith(null);
    const page = await fetchPostGroupsPage({}, null);
    expect(page.groups[0].postSnapshot?.publishedAt).toBeNull();
  });
});
