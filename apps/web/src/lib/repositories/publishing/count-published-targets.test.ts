import { describe, expect, it } from "vitest";

import { countPublishedTargetsWhere } from "./count-published-targets";

describe("countPublishedTargetsWhere (T-321)", () => {
  it("counts published targets of published and imported posts only, never failed posts", () => {
    const since = new Date("2026-11-01T00:00:00.000Z");
    const until = new Date("2026-12-01T00:00:00.000Z");

    expect(
      countPublishedTargetsWhere("workspace-1", since, until, ["ch-1"]),
    ).toEqual({
      status: "published",
      connectedAccountId: { in: ["ch-1"] },
      post: {
        workspaceId: "workspace-1",
        deletedAt: null,
        status: { in: ["published", "imported"] },
        publishedAt: { gte: since, lt: until },
      },
    });
  });
});
