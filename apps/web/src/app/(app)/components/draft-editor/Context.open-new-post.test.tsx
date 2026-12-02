// @vitest-environment jsdom
/**
 * "Duplicate post" on Analyze (T-323) opens the editor through `openNewPost`.
 * What matters is what the user then sees: the editor is open with the
 * caption typed in and the channel chosen. The provider's internal state is
 * not asserted. Only the Server Actions are mocked.
 */
import { SocialPlatform } from "@postific/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  getConnectedAccountsAction: vi.fn(),
  getLastUsedAccountIdsAction: vi.fn(),
  getDraftAction: vi.fn(),
  publishNowAction: vi.fn(),
  saveDraftAction: vi.fn(),
  scheduleDraftAction: vi.fn(),
  updateDraftAction: vi.fn(),
  listPinterestBoardsAction: vi.fn(),
  uploadMediaAction: vi.fn(),
  deleteMediaAction: vi.fn(),
}));

vi.mock("./actions", () => actionMocks);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/analyze",
}));
vi.mock("@/lib/time/user-time-zone-context", () => ({
  useUserTimeZone: () => "Asia/Jakarta",
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/domains/publishing", async () => {
  const matrix = await import("@/domains/publishing/content-format-matrix");
  const story = await import("@/domains/publishing/story-caption-constraints");
  return {
    maxMediaCountForFormats: matrix.maxMediaCountForFormats,
    isCaptionRequiredForFormats: story.isCaptionRequiredForFormats,
  };
});

import { TooltipProvider } from "@/components/ui/tooltip";

import { DraftEditorProvider, useDraftEditor } from "./Context";
import { DraftEditorModal } from "./Modal";

const INSTAGRAM = {
  id: "acc-1",
  platform: SocialPlatform.Instagram,
  handle: "kopi_ig",
  status: "active",
};
const FACEBOOK = {
  id: "acc-2",
  platform: SocialPlatform.Facebook,
  handle: "kopi-fb",
  status: "active",
};

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  actionMocks.getConnectedAccountsAction.mockResolvedValue([
    INSTAGRAM,
    FACEBOOK,
  ]);
  actionMocks.getLastUsedAccountIdsAction.mockResolvedValue([]);
  actionMocks.listPinterestBoardsAction.mockResolvedValue([]);
});
afterEach(cleanup);

function Opener({
  preset,
  label,
}: {
  preset: Parameters<ReturnType<typeof useDraftEditor>["openNewPost"]>[0];
  label: string;
}) {
  const { openNewPost } = useDraftEditor();
  return (
    <button type="button" onClick={() => openNewPost(preset)}>
      {label}
    </button>
  );
}

function renderApp(
  preset: Parameters<ReturnType<typeof useDraftEditor>["openNewPost"]>[0],
) {
  render(
    <TooltipProvider>
      <DraftEditorProvider workspaceId="ws-1">
        <Opener preset={preset} label="Open editor" />
        <DraftEditorModal />
      </DraftEditorProvider>
    </TooltipProvider>,
  );
}

describe("openNewPost with a caption (Duplicate post, T-323)", () => {
  it("opens the editor with the caption typed in and the channel chosen", async () => {
    const user = userEvent.setup();
    renderApp({
      connectedAccountId: "acc-1",
      caption: "Brown sugar iced latte",
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Open editor" }));

    const caption = await screen.findByRole("textbox", { name: "Caption" });
    expect((caption as HTMLTextAreaElement).value).toBe(
      "Brown sugar iced latte",
    );
    // Only the named channel is chosen, not the other connected one.
    const chips = await screen.findAllByTestId("channel-chip");
    expect(chips).toHaveLength(1);
    expect(within(chips[0]).getByText(/kopi_ig/)).toBeTruthy();
    expect(screen.queryByText(/kopi-fb/)).toBeNull();
  });

  it("opens with the caption alone when the post names no channel", async () => {
    const user = userEvent.setup();
    renderApp({ caption: "Copied" });

    await user.click(screen.getByRole("button", { name: "Open editor" }));

    const caption = await screen.findByRole("textbox", { name: "Caption" });
    expect((caption as HTMLTextAreaElement).value).toBe("Copied");
    expect(screen.queryAllByTestId("channel-chip")).toHaveLength(0);
  });
});
