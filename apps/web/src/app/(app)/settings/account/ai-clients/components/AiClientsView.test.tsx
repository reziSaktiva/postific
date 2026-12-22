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

  it("menampilkan nama, workspace, scope, dan 'Belum pernah dipakai'", () => {
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    expect(screen.getByText("Claude")).toBeTruthy();
    expect(screen.getByText(/Kopi Selasar/)).toBeTruthy();
    expect(screen.getByText(/Never used/)).toBeTruthy();
    expect(screen.getByText("read")).toBeTruthy();
    expect(screen.getByText("draft")).toBeTruthy();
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

  it("menampilkan 'Terakhir dipakai' relatif dan tanggal singkat", () => {
    const lastUsedAt = new Date(Date.now() - 3 * 3600_000).toISOString();
    render(
      <AiClientsView clients={[client({ lastUsedAt })]} mcpUrl={MCP_URL} />,
    );
    expect(screen.getByText(/Last used 3 hours ago/)).toBeTruthy();
    expect(screen.getByText(/Connected 2 Oct 2026/)).toBeTruthy();
  });

  it("dialog untuk workspace tak tersedia memakai 'workspace ini'", async () => {
    render(
      <AiClientsView
        clients={[client({ workspaceName: null })]}
        mcpUrl={MCP_URL}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    expect(await screen.findByText(/data in this workspace\./)).toBeTruthy();
  });

  it("tombol Salin menulis URL ke clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AiClientsView clients={[]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: /Copy/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(MCP_URL));
  });

  it("tanpa URL MCP: tidak ada input/tombol Salin, ada pesan", () => {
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

  it("Cabut membuka dialog; Batal tidak memanggil action", async () => {
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    expect(await screen.findByText("Revoke access for Claude?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(revokeMock).not.toHaveBeenCalled();
  });

  it("konfirmasi memanggil action dengan id grant", async () => {
    revokeMock.mockResolvedValue({ ok: true });
    render(<AiClientsView clients={[client()]} mcpUrl={MCP_URL} />);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Revoke access" }),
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
      await screen.findByRole("button", { name: "Revoke access" }),
    );
    expect(await screen.findByText("Could not revoke access.")).toBeTruthy();
  });
});
