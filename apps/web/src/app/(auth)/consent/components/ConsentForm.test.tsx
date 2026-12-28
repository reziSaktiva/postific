// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { consent, chooseWorkspace } = vi.hoisted(() => ({
  consent: vi.fn(),
  chooseWorkspace: vi.fn(),
}));

vi.mock("@/lib/better-auth/client", () => ({
  authClient: { oauth2: { consent } },
}));
vi.mock("../../_mcp-oauth/actions", () => ({
  chooseWorkspaceAction: chooseWorkspace,
}));

import { selectableConsentScopes } from "../../_mcp-oauth/scope-copy";
import { ConsentForm } from "./ConsentForm";

const CLAUDE = { name: "Claude", hosts: ["claude.ai"], isUnusual: false };
const UNUSUAL = { name: null, hosts: ["localhost:6274"], isUnusual: true };
const WORKSPACE = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Kopi Selasar",
  roleLabel: "Owner",
};
const REQUESTED = ["mcp:read", "mcp:draft", "mcp:schedule", "offline_access"];

function renderForm(
  overrides: Partial<React.ComponentProps<typeof ConsentForm>> = {},
) {
  return render(
    <ConsentForm
      client={CLAUDE}
      workspace={WORKSPACE}
      changeWorkspaceHref="/select-workspace?client_id=c1&sig=abc"
      scopes={selectableConsentScopes(REQUESTED)}
      passthroughScopes={["offline_access"]}
      {...overrides}
    />,
  );
}

function checkbox(scope: string) {
  return screen.getByRole("checkbox", {
    name: new RegExp(`^${scope.replace("mcp:", "")}`),
  });
}

beforeEach(() => {
  consent.mockReset();
  chooseWorkspace.mockReset();
  chooseWorkspace.mockResolvedValue({ ok: true });
  consent.mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe("ConsentForm (T-151, KSP-09 step 2)", () => {
  it("shows client name and host, workspace with role and a link to change it", () => {
    renderForm();

    expect(screen.getByText("Claude is requesting access")).toBeTruthy();
    expect(screen.getByText("claude.ai")).toBeTruthy();
    expect(screen.getByText("Kopi Selasar")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Change" }).getAttribute("href"),
    ).toBe("/select-workspace?client_id=c1&sig=abc");
  });

  it("checks read and draft by default, leaves schedule unchecked and flags it as impactful", () => {
    renderForm();

    expect(checkbox("mcp:read").getAttribute("aria-checked")).toBe("true");
    expect(checkbox("mcp:draft").getAttribute("aria-checked")).toBe("true");
    expect(checkbox("mcp:schedule").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("High impact")).toBeTruthy();
  });

  it("hides the 'Schedule off by default' note once schedule is checked", () => {
    renderForm();
    const note = /The Schedule permission is off by default/;
    expect(screen.queryByText(note)).toBeTruthy();

    fireEvent.click(checkbox("mcp:schedule"));
    expect(screen.queryByText(note)).toBeNull();

    fireEvent.click(checkbox("mcp:schedule"));
    expect(screen.queryByText(note)).toBeTruthy();
  });

  it("never lists publish or reply", () => {
    renderForm({
      scopes: selectableConsentScopes([
        ...REQUESTED,
        "mcp:publish",
        "mcp:reply",
      ]),
    });

    // Descriptions mention publishing and replying, so assert on the exact
    // checkbox ids instead of the screen text.
    expect(screen.getAllByRole("checkbox").map((box) => box.id)).toEqual([
      "mcp:read",
      "mcp:draft",
      "mcp:schedule",
    ]);
  });

  it("does not restrict scopes by role: every scope stays enabled for Creator", () => {
    renderForm({ workspace: { ...WORKSPACE, roleLabel: "Creator" } });

    for (const box of screen.getAllByRole("checkbox")) {
      expect((box as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it("re-saves the displayed workspace, then sends only the checked scopes plus offline_access", async () => {
    renderForm();

    fireEvent.click(checkbox("mcp:schedule"));
    fireEvent.click(checkbox("mcp:draft"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    });

    expect(chooseWorkspace).toHaveBeenCalledWith(WORKSPACE.id);
    expect(consent).toHaveBeenCalledWith({
      accept: true,
      scope: "mcp:read mcp:schedule offline_access",
    });
    expect(chooseWorkspace.mock.invocationCallOrder[0]).toBeLessThan(
      consent.mock.invocationCallOrder[0]!,
    );
  });

  it("Deny denies without sending scopes or touching the workspace choice", async () => {
    renderForm();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Deny" }));
    });

    expect(consent).toHaveBeenCalledWith({ accept: false, scope: undefined });
    expect(chooseWorkspace).not.toHaveBeenCalled();
  });

  it("disables Allow when every scope is unchecked", () => {
    renderForm();

    fireEvent.click(checkbox("mcp:read"));
    fireEvent.click(checkbox("mcp:draft"));

    expect(
      (screen.getByRole("button", { name: "Allow" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("locks every control and shows 'Saving…' while saving", async () => {
    let finish: (value: { error: null }) => void = () => {};
    consent.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderForm();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    });

    expect(screen.getByRole("button", { name: /Saving…/ })).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Deny" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    for (const box of screen.getAllByRole("checkbox")) {
      expect((box as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.queryByRole("link", { name: "Change" })).toBeNull();

    await act(async () => finish({ error: null }));
  });

  it("shows the error banner and 'Try Again' when saving fails, keeping the user's choices", async () => {
    consent.mockResolvedValue({ error: { message: "boom" } });
    renderForm();

    fireEvent.click(checkbox("mcp:schedule"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    });

    expect(
      screen.getByText(/The approval could not be saved\. No access/),
    ).toBeTruthy();
    const retry = screen.getByRole("button", { name: "Try Again" });
    expect(retry).toBeTruthy();
    // Fokus kembali ke tombol, bukan jatuh ke body (T-180.3).
    expect(document.activeElement).toBe(retry);
    expect(checkbox("mcp:schedule").getAttribute("aria-checked")).toBe("true");
  });

  it("returns focus to Deny, not Allow, when denying fails", async () => {
    consent.mockResolvedValue({ error: { message: "boom" } });
    renderForm();

    const deny = screen.getByRole("button", { name: "Deny" });
    await act(async () => {
      fireEvent.click(deny);
    });

    expect(document.activeElement).toBe(deny);
  });

  it("treats a thrown Server Action as a failed save (no access granted)", async () => {
    chooseWorkspace.mockRejectedValue(new Error("network"));
    renderForm();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    });

    expect(consent).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
  });

  it("does not send consent when re-saving the workspace is refused", async () => {
    chooseWorkspace.mockResolvedValue({ ok: false, error: "not a member" });
    renderForm();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    });

    expect(consent).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
  });

  describe("unnamed client or unusual host", () => {
    it("warns loudly, shows the host, and renames the allow button", () => {
      renderForm({ client: UNUSUAL });

      expect(screen.getByText("Unnamed client")).toBeTruthy();
      expect(screen.getByText("localhost:6274")).toBeTruthy();
      expect(screen.getByText(/Postific cannot verify who owns/)).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "I understand, allow" }),
      ).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
    });

    it("makes Deny the primary button and Allow the secondary one", () => {
      renderForm({ client: UNUSUAL });

      expect(
        screen
          .getByRole("button", { name: "Deny" })
          .getAttribute("data-variant"),
      ).toBe("default");
      expect(
        screen
          .getByRole("button", { name: "I understand, allow" })
          .getAttribute("data-variant"),
      ).toBe("outline");
    });

    it("keeps Allow primary and Deny secondary for a usual client", () => {
      renderForm();

      expect(
        screen
          .getByRole("button", { name: "Allow" })
          .getAttribute("data-variant"),
      ).toBe("default");
      expect(
        screen
          .getByRole("button", { name: "Deny" })
          .getAttribute("data-variant"),
      ).toBe("outline");
    });

    it("shows a placeholder host when none could be read", () => {
      renderForm({ client: { name: "X", hosts: [], isUnusual: true } });

      expect(screen.getByText("unknown host")).toBeTruthy();
    });
  });

  it("explains and blocks approval when the client requested no known scope", () => {
    renderForm({ scopes: [], passthroughScopes: [] });

    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(
      screen.getByText(/did not ask for any permission that Postific knows/),
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Allow" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
