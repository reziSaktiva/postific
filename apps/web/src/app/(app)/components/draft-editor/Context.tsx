"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import type { NewPostPreset } from "./new-post-preset";

export type { NewPostPreset };

/**
 * Browser-only backup for an unfinished New Post — KSP-05-F13, ADR-052.
 * Scoped per workspace: the sidebar CTA (ADR-053) can open the editor from any
 * section of any workspace, so a shared key would offer workspace A's caption
 * while the user is in workspace B — and save it there.
 */
const STORAGE_KEY_PREFIX = "sm_draft_editor_new_post_unsaved_v1";

function storageKey(workspaceId: string): string {
  return `${STORAGE_KEY_PREFIX}:${workspaceId}`;
}

export interface UnsavedNewPost {
  caption: string;
  savedAt: number;
}

export type DraftEditorState =
  | { mode: "closed" }
  | {
      mode: "resume-check";
      unsaved: UnsavedNewPost;
      /** A new post with a caption (Duplicate post) that waits for the choice: discarding starts it. */
      pending?: NewPostPreset;
    }
  | {
      mode: "create";
      prefillCaption?: string;
      preSelectedAccountId?: string;
      /** Date, time and account the new post starts with (T-287). */
      preset?: NewPostPreset;
    }
  | {
      mode: "edit";
      postId: string;
      /**
       * Publish Now dari Queue (T-032.4) — begitu data post selesai dimuat
       * di `Modal.tsx` dan siap (`isReadyToPublishNow`), lompat otomatis ke
       * step konfirmasi Publish Now, bukan berhenti di form edit dulu.
       * Kalau belum ready (mis. akun target belum valid), `Modal.tsx`
       * sengaja TIDAK memaksa lompat — fallback ke form biasa supaya user
       * tetap bisa lihat kenapa belum bisa publish.
       */
      initialPendingAction?: "publish-now";
    };

interface DraftEditorContextValue {
  state: DraftEditorState;
  /**
   * `preSelectedAccountId` is passed by entry points scoped to a specific
   * connected account (e.g. the sidebar "Channels" quick-compose "+" button,
   * T-012 / ADR-058 addendum poin 9). When provided, the Resume Unfinished
   * Post check is intentionally skipped — that flow belongs to a different
   * context (a specific account) than the generic "+ New Post" CTA.
   *
   * A `NewPostPreset` (T-287, S-008) starts the post with a date, a time
   * and/or an account already set: the Calendar day button and the Queue
   * suggestions use it. It skips the Resume check for the same reason.
   * An empty preset behaves like no argument.
   */
  openNewPost: (arg?: string | NewPostPreset) => void;
  openEditDraft: (postId: string, initialPendingAction?: "publish-now") => void;
  resume: () => void;
  discardAndStartNew: () => void;
  close: () => void;
  persistUnsavedNewPost: (caption: string) => void;
  /** Does nothing in a session that skipped the Resume check (#433). */
  clearUnsavedNewPost: () => void;
}

const DraftEditorContext = createContext<DraftEditorContextValue | null>(null);

function readUnsavedNewPost(workspaceId: string): UnsavedNewPost | null {
  if (typeof window === "undefined") {
    return null;
  }
  const raw = window.localStorage.getItem(storageKey(workspaceId));
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<UnsavedNewPost>;
    return parsed.caption ? (parsed as UnsavedNewPost) : null;
  } catch {
    return null;
  }
}

/** The "create" state a preset opens (account, caption, date and time). */
function createStateFromPreset(preset: NewPostPreset): DraftEditorState {
  return {
    mode: "create",
    preSelectedAccountId: preset.connectedAccountId,
    prefillCaption: preset.caption,
    preset,
  };
}

export function DraftEditorProvider({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<DraftEditorState>({ mode: "closed" });
  // True while the open new post skipped the Resume check with a post still
  // stored: the user never chose to drop it, so this session must not (#433).
  const keepStoredRef = useRef(false);

  const openNewPost = useCallback(
    (arg?: string | NewPostPreset) => {
      // Entry point berbeda konteks (terikat akun tertentu, atau tanggal/
      // waktu dari Calendar/Queue) — skip resume-check sepenuhnya, ADR-058
      // addendum poin 9, T-287.
      keepStoredRef.current = false;
      if (typeof arg === "string" && arg) {
        keepStoredRef.current = readUnsavedNewPost(workspaceId) !== null;
        setState({ mode: "create", preSelectedAccountId: arg });
        return;
      }
      if (arg && typeof arg === "object") {
        const { connectedAccountId, caption, date, time } = arg;
        if (connectedAccountId || caption || date || time) {
          // A preset with a caption (Duplicate post) would replace the stored
          // unsaved post on the next autosave, so ask first (resume or discard).
          const unsaved = readUnsavedNewPost(workspaceId);
          // Asking hands the choice to the user, so nothing is held back then.
          keepStoredRef.current = !caption && unsaved !== null;
          setState(
            caption && unsaved
              ? { mode: "resume-check", unsaved, pending: arg }
              : createStateFromPreset(arg),
          );
          return;
        }
      }
      const unsaved = readUnsavedNewPost(workspaceId);
      setState(
        unsaved ? { mode: "resume-check", unsaved } : { mode: "create" },
      );
    },
    [workspaceId],
  );

  const openEditDraft = useCallback(
    (postId: string, initialPendingAction?: "publish-now") => {
      setState({ mode: "edit", postId, initialPendingAction });
    },
    [],
  );

  const resume = useCallback(() => {
    setState((prev) =>
      prev.mode === "resume-check"
        ? { mode: "create", prefillCaption: prev.unsaved.caption }
        : prev,
    );
  }, []);

  const discardAndStartNew = useCallback(() => {
    window.localStorage.removeItem(storageKey(workspaceId));
    setState((prev) =>
      prev.mode === "resume-check" && prev.pending
        ? createStateFromPreset(prev.pending)
        : { mode: "create" },
    );
  }, [workspaceId]);

  const close = useCallback(() => setState({ mode: "closed" }), []);

  const persistUnsavedNewPost = useCallback(
    (caption: string) => {
      window.localStorage.setItem(
        storageKey(workspaceId),
        JSON.stringify({ caption, savedAt: Date.now() }),
      );
    },
    [workspaceId],
  );

  const clearUnsavedNewPost = useCallback(() => {
    if (keepStoredRef.current) {
      return;
    }
    window.localStorage.removeItem(storageKey(workspaceId));
  }, [workspaceId]);

  const value = useMemo<DraftEditorContextValue>(
    () => ({
      state,
      openNewPost,
      openEditDraft,
      resume,
      discardAndStartNew,
      close,
      persistUnsavedNewPost,
      clearUnsavedNewPost,
    }),
    [
      state,
      openNewPost,
      openEditDraft,
      resume,
      discardAndStartNew,
      close,
      persistUnsavedNewPost,
      clearUnsavedNewPost,
    ],
  );

  return (
    <DraftEditorContext.Provider value={value}>
      {children}
    </DraftEditorContext.Provider>
  );
}

export function useDraftEditor(): DraftEditorContextValue {
  const ctx = useContext(DraftEditorContext);
  if (!ctx) {
    throw new Error("useDraftEditor must be used within DraftEditorProvider");
  }
  return ctx;
}
