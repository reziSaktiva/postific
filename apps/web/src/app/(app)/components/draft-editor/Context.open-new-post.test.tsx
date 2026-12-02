// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DraftEditorProvider, useDraftEditor } from "./Context";

function setup() {
  return renderHook(() => useDraftEditor(), {
    wrapper: ({ children }) => (
      <DraftEditorProvider workspaceId="ws-1">{children}</DraftEditorProvider>
    ),
  });
}

describe("openNewPost with a caption (Duplicate post, T-323)", () => {
  it("opens a new post with the caption and the channel already set", () => {
    const { result } = setup();

    act(() =>
      result.current.openNewPost({
        connectedAccountId: "acc-1",
        caption: "Brown sugar iced latte",
      }),
    );

    expect(result.current.state).toEqual({
      mode: "create",
      preSelectedAccountId: "acc-1",
      prefillCaption: "Brown sugar iced latte",
      preset: {
        connectedAccountId: "acc-1",
        caption: "Brown sugar iced latte",
      },
    });
  });

  it("opens with the caption alone when the post names no channel", () => {
    const { result } = setup();

    act(() => result.current.openNewPost({ caption: "Copied" }));

    expect(result.current.state).toMatchObject({
      mode: "create",
      prefillCaption: "Copied",
    });
  });
});
