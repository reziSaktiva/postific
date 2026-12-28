// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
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

describe("AiClientsView", () => {
  beforeEach(() => {
    revokeMock.mockReset();
    toastMock.mockClear();
  });
  afterEach(cleanup);

  it("shows name, workspace, scope titles and 'Never used'", () => {
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    expect(screen.getByText("Claude")).toBeTruthy();
    expect(screen.getByText(/Kopi Selasar/)).toBeTruthy();
    expect(screen.getByText(/Never used/)).toBeTruthy();
    expect(screen.getByText("View workspace data")).toBeTruthy();
    expect(screen.getByText("Create and edit drafts, add media")).toBeTruthy();
  });

  it("shows the schedule title and keeps an unknown scope code as is", () => {
    render(
      <AiClientsView
        clients={[client({ scopes: ["schedule", "future"] })]}
        mcpUrl={MCP_URL}
      />,
    );
    expect(screen.getByText("Schedule posts")).toBeTruthy();
    expect(screen.queryByText("schedule")).toBeNull();
    expect(screen.getByText("future")).toBeTruthy();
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

  it("tombol Copy menulis URL ke clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: /Copy/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(MCP_URL));
  });

  it("tanpa URL MCP: tidak ada input/tombol Copy, ada pesan", () => {
    render(<AiClientsView clients={[]} mcpUrl={null} />);
    expect(screen.queryByLabelText("Postific MCP URL")).toBeNull();
    expect(screen.queryByRole("button", { name: /Copy/ })).toBeNull();
    expect(screen.getByText(/The MCP URL is not configured/)).toBeTruthy();
  });

  it("empty state menampilkan URL MCP", () => {
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    expect(screen.getByText("No AI clients connected yet")).toBeTruthy();
    expect(
      (screen.getByLabelText("Postific MCP URL") as HTMLInputElement).value,
    ).toBe(MCP_URL);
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
});
