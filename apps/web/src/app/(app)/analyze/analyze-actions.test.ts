import { asUserId, asWorkspaceId } from "@postific/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionMock, redirectMock, timeZoneMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  redirectMock: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
  timeZoneMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("@/lib/better-auth/session", () => ({
  getCachedSession: getSessionMock,
}));
vi.mock("@/lib/better-auth/user-time-zone", () => ({
  getCachedUserTimeZone: timeZoneMock,
}));
vi.mock("@/lib/workspace/workspace-context", () => ({
  getWorkspaceContext: async () => ({ workspaceId: "workspace-1" }),
}));

// Repository and adapter modules load the Prisma client and server env at
// module scope; stubbed so the test needs neither a database nor an Outstand
// key. The production Outstand singleton is never used (AGENTS.md rule 11).
vi.mock("@/lib/repositories/analytics", () => ({ analyticsRepository: {} }));
vi.mock("@/lib/repositories/engagement", () => ({ engagementRepository: {} }));
vi.mock("@/lib/repositories/publishing", () => ({ publishingRepository: {} }));
vi.mock("@/lib/repositories/workspace", () => ({ workspaceRepository: {} }));
vi.mock("@/lib/adapters/outstand", () => ({
  getOutstandAdapter: () => ({}),
}));

import {
  AnalyzeTakeawaysService,
  type AnalyzeTakeawaysInput,
} from "@/domains/publishing";
import { getAnalyzeTakeawaysAction } from "./analyze-actions";

const INPUT: AnalyzeTakeawaysInput = {
  window: {
    current: { startDate: "2026-11-26", endDate: "2026-12-02" },
    previous: { startDate: "2026-11-19", endDate: "2026-11-25" },
  },
  channels: [],
};

describe("getAnalyzeTakeawaysAction", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    getSessionMock.mockReset();
    timeZoneMock.mockReset();
    redirectMock.mockClear();
    timeZoneMock.mockResolvedValue("Asia/Jakarta");
  });

  it("redirects to /login and reads nothing when there is no session", async () => {
    getSessionMock.mockResolvedValue(null);
    const readSpy = vi.spyOn(
      AnalyzeTakeawaysService.prototype,
      "getTakeawaysInput",
    );

    await expect(getAnalyzeTakeawaysAction(["ig-1"])).rejects.toThrow(
      "REDIRECT:/login",
    );

    expect(redirectMock).toHaveBeenCalledWith("/login");
    expect(readSpy).not.toHaveBeenCalled();
  });

  it("hands the workspace, the user, the channels and the user's time zone to the takeaways service and returns its result", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    const readSpy = vi
      .spyOn(AnalyzeTakeawaysService.prototype, "getTakeawaysInput")
      .mockResolvedValue(INPUT);

    const result = await getAnalyzeTakeawaysAction(["ig-1", "fb-1"]);

    expect(result).toBe(INPUT);
    expect(readSpy).toHaveBeenCalledOnce();
    const [workspaceId, userId, channelIds, context] = readSpy.mock.calls[0];
    expect(workspaceId).toBe(asWorkspaceId("workspace-1"));
    expect(userId).toBe(asUserId("user-1"));
    expect(channelIds).toEqual(["ig-1", "fb-1"]);
    expect(context.timeZone).toBe("Asia/Jakarta");
    expect(context.now).toBeInstanceOf(Date);
  });

  it("keeps only string channel ids, because Server Action input is not guaranteed to be strings", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    const readSpy = vi
      .spyOn(AnalyzeTakeawaysService.prototype, "getTakeawaysInput")
      .mockResolvedValue(INPUT);

    await getAnalyzeTakeawaysAction([
      "ig-1",
      42,
      null,
      { id: "x" },
      "fb-1",
    ] as unknown as string[]);

    expect(readSpy.mock.calls[0][2]).toEqual(["ig-1", "fb-1"]);
  });

  it("treats a channel list that is not an array as no filter", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    const readSpy = vi
      .spyOn(AnalyzeTakeawaysService.prototype, "getTakeawaysInput")
      .mockResolvedValue(INPUT);

    await getAnalyzeTakeawaysAction("ig-1" as unknown as string[]);
    await getAnalyzeTakeawaysAction(null as unknown as string[]);

    expect(readSpy.mock.calls[0][2]).toEqual([]);
    expect(readSpy.mock.calls[1][2]).toEqual([]);
  });
});
