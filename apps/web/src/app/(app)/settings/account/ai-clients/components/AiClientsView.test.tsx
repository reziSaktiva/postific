// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { redirect } from "next/navigation";
import { Component, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { revokeMock, toastMock } = vi.hoisted(() => ({
  revokeMock: vi.fn(),
  toastMock: vi.fn(),
}));

vi.mock("../actions", () => ({ revokeAiClientAction: revokeMock }));
vi.mock("sonner", () => ({ toast: toastMock }));
vi.mock("@/lib/time/user-time-zone-context", () => ({
  useUserTimeZone: () => "Asia/Jakarta",
}));

import { AiClientsView, type AiClientItem } from "./AiClientsView";

const MCP_URL = "https://app.test/api/mcp";

/** The connected clients list; the guide below repeats the scope titles. */
function list() {
  return within(screen.getByRole("table"));
}

// Radix selects a tab on mouse down.
function open(name: string) {
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
}

function client(over: Partial<AiClientItem> = {}): AiClientItem {
  return {
    id: "grant-1",
    clientName: "Claude",
    workspaceName: "Kopi Selasar",
    scopes: ["read", "draft"],
    connectedAt: "2026-10-02T03:00:00.000Z",
    lastUsedAt: null,
    ...over,
  };
}

/** Stands in for Next's redirect boundary: records what reaches it. */
class Boundary extends Component<
  { onError: (error: unknown) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The error Next rejects a Server Action with when it redirects. */
function redirectError(): unknown {
  try {
    redirect("/login");
  } catch (error) {
    return error;
  }
}

describe("AiClientsView", () => {
  beforeEach(() => {
    revokeMock.mockReset();
    toastMock.mockClear();
  });
  afterEach(cleanup);

  it("shows name, workspace, scope titles and 'Never used'", () => {
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    expect(list().getByText("Claude")).toBeTruthy();
    expect(list().getByText(/Kopi Selasar/)).toBeTruthy();
    expect(list().getByText(/Never used/)).toBeTruthy();
    expect(list().getByText("View workspace data")).toBeTruthy();
    expect(list().getByText("Create and edit drafts, add media")).toBeTruthy();
  });

  it("shows the schedule title and keeps an unknown scope code as is", () => {
    render(
      <AiClientsView
        clients={[client({ scopes: ["schedule", "future"] })]}
        mcpUrl={MCP_URL}
      />,
    );
    expect(list().getByText("Schedule posts")).toBeTruthy();
    expect(list().queryByText("schedule")).toBeNull();
    expect(list().getByText("future")).toBeTruthy();
  });

  it("memakai fallback untuk nama klien dan workspace yang tidak ada", () => {
    render(
      <AiClientsView
        clients={[client({ clientName: null, workspaceName: null })]}
        mcpUrl={MCP_URL}
      />,
    );
    expect(screen.getByText("AI client")).toBeTruthy();
    expect(screen.getByText(/Workspace unavailable/)).toBeTruthy();
  });

  it("shows relative 'Last used' and the short date", () => {
    const lastUsedAt = new Date(Date.now() - 3 * 3600_000).toISOString();
    render(
      <AiClientsView clients={[client({ lastUsedAt })]} mcpUrl={MCP_URL} />,
    );
    expect(screen.getByText(/Last used 3 hours ago/)).toBeTruthy();
    expect(screen.getByText(/Connected 2 Oct 2026/)).toBeTruthy();
  });

  it("dialog untuk workspace tak tersedia memakai 'this workspace'", async () => {
    render(
      <AiClientsView
        clients={[client({ workspaceName: null })]}
        mcpUrl={MCP_URL}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    expect(await screen.findByText(/data in this workspace\./)).toBeTruthy();
  });

  it("no client: the guide replaces the empty state, with the configured MCP link", () => {
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    expect(screen.getByText("Connect your AI")).toBeTruthy();
    expect(screen.queryByText("No AI clients connected yet")).toBeNull();
    expect(
      (screen.getByLabelText("Postific MCP link") as HTMLInputElement).value,
    ).toBe(MCP_URL);
  });

  it("clients connected: the guide stays under the list", () => {
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    expect(screen.getByText("Connect another AI client")).toBeTruthy();
    const table = screen.getByRole("table");
    const link = screen.getByLabelText("Postific MCP link");
    expect(
      table.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("links 'AI clients' in the guide to the list only when there is one", () => {
    const name = "Settings → Account → AI clients";
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    const href = screen.getByRole("link", { name }).getAttribute("href")!;
    expect(document.querySelector(href)?.querySelector("table")).toBeTruthy();
    cleanup();
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    expect(screen.queryByRole("link", { name })).toBeNull();
  });

  it("Copy writes the link to the clipboard and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Copy the Postific link" }),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(MCP_URL));
    expect(
      await screen.findByText("Link copied. Paste it in your AI app."),
    ).toBeTruthy();
  });

  it("a failed link copy tells the person to copy by hand", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Copy the Postific link" }),
    );
    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith(
        "Could not copy. Copy it manually.",
      ),
    );
    expect(screen.queryByText(/Link copied/)).toBeNull();
  });

  it("a failed snippet copy gives the same message, without naming the URL", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    open("Grok Build (Cursor)");
    fireEvent.click(screen.getByRole("button", { name: "Copy snippet" }));
    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith(
        "Could not copy. Copy it manually.",
      ),
    );
    expect(screen.queryByRole("button", { name: "Copied" })).toBeNull();
  });

  it("has steps for Claude, ChatGPT, Grok Build (Cursor) and other apps", () => {
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    const panel = () => screen.getByRole("tabpanel").textContent;
    expect(panel()).toContain("Add custom connector");
    open("ChatGPT");
    expect(panel()).toContain("Add custom MCP server");
    open("Grok Build (Cursor)");
    expect(panel()).toContain("mcp.json");
    open("Other");
    expect(panel()).toContain("remote server");
  });

  it("the Cursor snippet carries the MCP link and can be copied", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    open("Grok Build (Cursor)");
    fireEvent.click(screen.getByRole("button", { name: "Copy snippet" }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(JSON.parse(writeText.mock.calls[0]![0] as string)).toEqual({
      mcpServers: { postific: { url: MCP_URL } },
    });
  });

  it("without an MCP URL: no link, Copy or snippet, only the message", () => {
    render(<AiClientsView clients={[]} mcpUrl={null} />);
    expect(screen.queryByLabelText("Postific MCP link")).toBeNull();
    expect(screen.queryByRole("button", { name: /Copy/ })).toBeNull();
    expect(screen.getByText(/The MCP URL is not configured/)).toBeTruthy();
    open("Grok Build (Cursor)");
    expect(screen.queryByRole("button", { name: /Copy/ })).toBeNull();
  });

  it("lists what the AI can do: each scope with its code, title and description", () => {
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    const section = within(
      screen.getByRole("region", { name: "What your AI can do" }),
    );
    for (const text of [
      "read",
      "View workspace data",
      "draft",
      "Create and edit drafts, add media",
      "schedule",
      "Schedule posts",
      "Off unless you tick it",
    ]) {
      expect(section.getByText(text)).toBeTruthy();
    }
    for (const description of [
      "See your connected accounts, media library, drafts, scheduled and published posts, analytics, and comments from your audience. Changes nothing and cannot reply to comments.",
      "Creates new drafts and edits any draft in this workspace, including drafts in review or ready to schedule. Adds images and videos to the media library from web links. Cannot schedule, publish, or delete anything.",
      "Creates new posts and schedules them to your connected accounts (not Pinterest). They publish automatically at the set time, even if that is only minutes away. The client cannot edit or cancel them; you can cancel in Postific.",
    ]) {
      expect(section.getByText(description)).toBeTruthy();
    }
  });

  it("Revoke membuka dialog; Cancel tidak memanggil action", async () => {
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    expect(await screen.findByText("Revoke Claude's access?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(revokeMock).not.toHaveBeenCalled();
  });

  it("konfirmasi memanggil action dengan id grant", async () => {
    revokeMock.mockResolvedValue({ ok: true });
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Revoke Access" }),
    );
    await waitFor(() => expect(revokeMock).toHaveBeenCalledWith("grant-1"));
    await waitFor(() => expect(toastMock).toHaveBeenCalled());
  });

  it("menampilkan error bila action gagal", async () => {
    revokeMock.mockResolvedValue({
      ok: false,
      error: "Could not revoke access.",
    });
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Revoke Access" }),
    );
    expect(await screen.findByText("Could not revoke access.")).toBeTruthy();
  });

  it("keeps the page and says so when the revoke request itself fails", async () => {
    revokeMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Revoke Access" }),
    );
    expect(
      await screen.findByText("Could not revoke access. Try again."),
    ).toBeTruthy();
    expect(toastMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("lets the sign-in redirect of an expired session through", async () => {
    const error = redirectError();
    revokeMock.mockRejectedValue(error);
    const onError = vi.fn();
    // React logs what a boundary catches; keep the test output clean.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Boundary onError={onError}>
        <AiClientsView clients={[client()]} mcpUrl={MCP_URL} />
      </Boundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Revoke Access" }),
    );
    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
    log.mockRestore();
  });
});
