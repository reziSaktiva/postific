import {
  MemberRole,
  MemberStatus,
  asMemberId,
  asUserId,
  asWorkspaceId,
} from "@postific/shared";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionCookieMock, getSessionMock } = vi.hoisted(() => ({
  getSessionCookieMock: vi.fn(),
  getSessionMock: vi.fn(),
}));

vi.mock("better-auth/cookies", () => ({
  getSessionCookie: getSessionCookieMock,
}));

// T-140/KI-100 — nama cookie session nyata (resolve via `auth.options`) tidak
// relevan untuk test ini (proxy.ts hanya perlu memanggil expireSessionCookie); fixed value supaya tidak perlu mock `auth.options` lengkap.
const STALE_SESSION_COOKIE_NAME = "better-auth.session_token";
vi.mock("@/lib/better-auth/session-cookie-name", () => ({
  expireSessionCookie: (response: {
    cookies: { set: (cookie: Record<string, unknown>) => void };
  }) =>
    response.cookies.set({
      name: STALE_SESSION_COOKIE_NAME,
      value: "",
      expires: new Date(0),
    }),
}));

vi.mock("@/lib/better-auth/auth", () => ({
  auth: { api: { getSession: getSessionMock } },
}));

// `@/lib/repositories/workspace` loads the Prisma client at module scope —
// stub it out so this test doesn't need a real DB connection.
// `WorkspaceService.prototype.getMembership` is spied on directly below.
vi.mock("@/lib/repositories/workspace", () => ({
  workspaceRepository: {},
}));

// CI runs with `SKIP_ENV_VALIDATION=1` (BETTER_AUTH_URL unset) — proxy.ts
// needs a real origin to build redirect URLs, same as production.
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ BETTER_AUTH_URL: "http://localhost:3000" }),
}));

import { WorkspaceService } from "@/domains/workspace";
import { proxy } from "./proxy";

const WORKSPACE_ID = asWorkspaceId("workspace-1");

function makeRequest(
  pathname: string,
  cookie?: string,
  extraHeaders?: Record<string, string>,
): NextRequest {
  return new NextRequest(new URL(pathname, "http://localhost:3000"), {
    headers: { ...(cookie ? { cookie } : {}), ...extraHeaders },
  });
}

describe("proxy (middleware)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    getSessionCookieMock.mockReset();
    getSessionMock.mockReset();
  });

  it("redirects to /login when there is no session cookie on a protected route", async () => {
    getSessionCookieMock.mockReturnValue(null);

    const response = await proxy(makeRequest("/"));

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
    expect(getSessionMock).not.toHaveBeenCalled();
  });

  it("passes through /login, /register, /forgot-password, /reset-password when there is no session cookie (regression: infinite redirect loop, QA Najwa)", async () => {
    getSessionCookieMock.mockReturnValue(null);

    for (const pathname of [
      "/login",
      "/register",
      "/forgot-password",
      "/reset-password",
    ]) {
      const response = await proxy(makeRequest(pathname));
      expect(response.headers.get("location")).toBeNull();
    }
    expect(getSessionMock).not.toHaveBeenCalled();
  });

  it("redirects to / when a session cookie exists on a public auth page", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");

    const response = await proxy(makeRequest("/login"));

    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/publish",
    );
  });

  it("passes /onboarding through without validating session or workspace", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");

    const response = await proxy(makeRequest("/onboarding"));

    expect(response.headers.get("location")).toBeNull();
    expect(getSessionMock).not.toHaveBeenCalled();
  });

  it("strips a client-forged x-workspace-id/x-workspace-role on /onboarding instead of forwarding it", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");

    const response = await proxy(
      makeRequest("/onboarding", undefined, {
        "x-workspace-id": "forged-workspace",
        "x-workspace-role": MemberRole.Owner,
      }),
    );

    expect(response.headers.get("x-middleware-override-headers")).not.toMatch(
      /x-workspace-id/,
    );
    expect(
      response.headers.get("x-middleware-request-x-workspace-id"),
    ).toBeNull();
  });

  it("strips a client-forged x-workspace-id/x-workspace-role on a bypassed API route", async () => {
    const response = await proxy(
      makeRequest("/api/jobs/run", undefined, {
        "x-workspace-id": "forged-workspace",
        "x-workspace-role": MemberRole.Owner,
      }),
    );

    expect(response.headers.get("x-middleware-override-headers")).not.toMatch(
      /x-workspace-id/,
    );
    expect(
      response.headers.get("x-middleware-request-x-workspace-id"),
    ).toBeNull();
  });

  it("redirects to /login when the session cookie is stale (getSession returns null)", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");
    getSessionMock.mockResolvedValue(null);

    const response = await proxy(
      makeRequest("/", "active-workspace-id=workspace-1"),
    );

    expect(new URL(response.headers.get("location")!).pathname).toBe("/login");
  });

  it("clears the stale session cookie when redirecting to /login (regression: T-140/KI-100 infinite redirect loop)", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");
    getSessionMock.mockResolvedValue(null);

    const response = await proxy(
      makeRequest("/", "active-workspace-id=workspace-1"),
    );

    // Tanpa fix ini, cookie session stale tidak pernah dihapus — request
    // berikutnya ke /login masih melihat `hasSessionCookie` true dan
    // redirect balik ke "/", menghasilkan infinite redirect loop.
    const clearedCookie = response.cookies.get(STALE_SESSION_COOKIE_NAME);
    expect(clearedCookie?.value).toBe("");
    expect(clearedCookie?.expires).toBeDefined();
    expect(new Date(clearedCookie!.expires!).getTime()).toBeLessThan(
      Date.now(),
    );
  });

  it("does NOT clear the session cookie when getSession throws (lookup DB gagal sementara bukan session invalid)", async () => {
    // Better Auth: endpoint `getSession` melempar APIError(INTERNAL_SERVER_ERROR)
    // kalau lookup DB gagal; `null` hanya berarti cookie tidak valid / session
    // tidak ada / kedaluwarsa. Jadi error sementara tidak pernah mencapai
    // pembersihan cookie — request gagal, session user tetap utuh.
    getSessionCookieMock.mockReturnValue("some-cookie-value");
    getSessionMock.mockRejectedValue(new Error("FAILED_TO_GET_SESSION"));

    await expect(
      proxy(makeRequest("/", "active-workspace-id=workspace-1")),
    ).rejects.toThrow("FAILED_TO_GET_SESSION");
  });

  it("redirects to /onboarding when the active-workspace-id cookie is missing", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    const getMembershipSpy = vi.spyOn(
      WorkspaceService.prototype,
      "getMembership",
    );

    const response = await proxy(makeRequest("/"));

    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/onboarding",
    );
    expect(getMembershipSpy).not.toHaveBeenCalled();
  });

  it("redirects to /onboarding when there is no membership for the cookie's workspace", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    vi.spyOn(WorkspaceService.prototype, "getMembership").mockResolvedValue(
      null,
    );

    const response = await proxy(
      makeRequest("/", "active-workspace-id=workspace-1"),
    );

    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/onboarding",
    );
  });

  it("redirects to /onboarding when the membership is not Active", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    vi.spyOn(WorkspaceService.prototype, "getMembership").mockResolvedValue({
      id: asMemberId("member-1"),
      workspaceId: WORKSPACE_ID,
      userId: asUserId("user-1"),
      role: MemberRole.Owner,
      status: MemberStatus.Removed,
    });

    const response = await proxy(
      makeRequest("/", "active-workspace-id=workspace-1"),
    );

    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/onboarding",
    );
  });

  it("injects x-workspace-id/x-workspace-role headers when membership is active", async () => {
    getSessionCookieMock.mockReturnValue("some-cookie-value");
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    vi.spyOn(WorkspaceService.prototype, "getMembership").mockResolvedValue({
      id: asMemberId("member-1"),
      workspaceId: WORKSPACE_ID,
      userId: asUserId("user-1"),
      role: MemberRole.Owner,
      status: MemberStatus.Active,
    });

    const response = await proxy(
      makeRequest("/", "active-workspace-id=workspace-1"),
    );

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-workspace-id")).toBe(
      WORKSPACE_ID,
    );
    expect(response.headers.get("x-middleware-request-x-workspace-role")).toBe(
      MemberRole.Owner,
    );
  });

  it("bypasses auth entirely for /api/auth, /api/jobs, /api/health", async () => {
    for (const pathname of [
      "/api/auth/session",
      "/api/jobs/run",
      "/api/health",
    ]) {
      getSessionCookieMock.mockReturnValue(null);
      const response = await proxy(makeRequest(pathname));
      expect(response.headers.get("location")).toBeNull();
    }
    expect(getSessionMock).not.toHaveBeenCalled();
  });
  describe("/u/[slug] public Start Page (T-070.4/T-070.7, ADR-128)", () => {
    it("does not redirect to /login with no cookie at all, and never validates a session", async () => {
      getSessionCookieMock.mockReturnValue(null);

      for (const pathname of ["/u/raka", "/u/raka/", "/u/some-slug-123"]) {
        const response = await proxy(makeRequest(pathname));
        expect(response.status).toBe(200);
        expect(response.headers.get("location")).toBeNull();
      }
      expect(getSessionMock).not.toHaveBeenCalled();
    });

    it("lets the click-redirect route /u/[slug]/go/[linkId] through with no cookie (T-074)", async () => {
      getSessionCookieMock.mockReturnValue(null);

      const response = await proxy(
        makeRequest("/u/raka/go/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
      expect(getSessionMock).not.toHaveBeenCalled();
    });

    it("does not redirect a logged-in visitor to / (bypass, not PUBLIC_AUTH_PATHS)", async () => {
      getSessionCookieMock.mockReturnValue("some-cookie-value");

      const response = await proxy(makeRequest("/u/raka", "x=y"));

      expect(response.headers.get("location")).toBeNull();
      expect(getSessionMock).not.toHaveBeenCalled();
    });

    it("strips client-forged x-workspace-* headers on the public route", async () => {
      getSessionCookieMock.mockReturnValue(null);

      const response = await proxy(
        makeRequest("/u/raka", undefined, {
          "x-workspace-id": "forged-workspace",
          "x-workspace-role": "owner",
        }),
      );

      expect(response.headers.get("x-middleware-request-x-workspace-id")).toBe(
        null,
      );
      expect(
        response.headers.get("x-middleware-request-x-workspace-role"),
      ).toBe(null);
    });

    it("sets a per-request nonce CSP on /u/* (request + response header, T-160)", async () => {
      getSessionCookieMock.mockReturnValue(null);

      const first = await proxy(makeRequest("/u/raka"));
      const second = await proxy(makeRequest("/u/raka/go/abc"));

      const nonceOf = (response: Response) =>
        response.headers.get("x-middleware-request-x-nonce")!;
      const csp = first.headers.get("content-security-policy")!;
      expect(nonceOf(first)).toBeTruthy();
      expect(nonceOf(first)).not.toBe(nonceOf(second));
      expect(csp).toContain(`'nonce-${nonceOf(first)}'`);
      expect(csp).toContain("frame-ancestors 'none'");
      expect(
        first.headers.get("x-middleware-request-content-security-policy"),
      ).toBe(csp);
    });

    it("overwrites a client-forged x-nonce on /u/*", async () => {
      getSessionCookieMock.mockReturnValue(null);

      const response = await proxy(
        makeRequest("/u/raka", undefined, { "x-nonce": "forged" }),
      );

      expect(response.headers.get("x-middleware-request-x-nonce")).not.toBe(
        "forged",
      );
    });

    it("does not add the public CSP to any other route (auth/app/bypass)", async () => {
      getSessionCookieMock.mockReturnValue(null);

      for (const pathname of [
        "/login",
        "/invite/abc",
        "/verify-email",
        "/api/health",
      ]) {
        const response = await proxy(makeRequest(pathname));
        expect(response.headers.get("content-security-policy")).toBeNull();
        expect(response.headers.get("x-middleware-request-x-nonce")).toBeNull();
      }
    });

    it("does not widen the bypass to look-alike prefixes (/user, /uploads)", async () => {
      getSessionCookieMock.mockReturnValue(null);

      for (const pathname of ["/user", "/uploads/x", "/u-raka"]) {
        const response = await proxy(makeRequest(pathname));
        expect(new URL(response.headers.get("location")!).pathname).toBe(
          "/login",
        );
      }
    });
  });

  it("bypasses the session gate for /api/mcp and /.well-known/* (T-150: OAuth discovery + Bearer, tanpa cookie)", async () => {
    for (const pathname of [
      "/api/mcp",
      "/.well-known/oauth-protected-resource/api/mcp",
      "/.well-known/oauth-authorization-server",
    ]) {
      getSessionCookieMock.mockReturnValue(null);
      const response = await proxy(makeRequest(pathname));
      expect(response.headers.get("location")).toBeNull();
    }
    expect(getSessionMock).not.toHaveBeenCalled();
  });
});
