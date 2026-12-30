"use client";

import { useState } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon } from "@hugeicons/core-free-icons";

import type { ContentFormat } from "@postific/shared";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { PLATFORM_ICON } from "../platform-icons";
import { resolveSelectedAccounts } from "./account-selection";
import { FacebookPreview } from "./FacebookPreview";
import {
  FORMAT_LABEL,
  PLATFORM_LABEL,
  getDefaultFormat,
  type ConnectedAccount,
  type PinterestBoardState,
} from "./form-shared";
import { InstagramPreview } from "./InstagramPreview";
import {
  buildPostPreview,
  resolveActivePreviewAccountId,
  type PostPreviewModel,
  type PreviewMediaInput,
} from "./preview-model";
import { VerticalPreview } from "./VerticalPreview";
import { GenericPreview } from "./GenericPreview";
import { PinterestPreview } from "./PinterestPreview";
import { TikTokPreview } from "./TikTokPreview";

function resolveBoards(state: PinterestBoardState | undefined) {
  return state?.status === "success" ? state.boards : [];
}

function PreviewCard({ model }: { model: PostPreviewModel }) {
  switch (model.kind) {
    case "facebook-post":
      return <FacebookPreview model={model} />;
    case "instagram-post":
      return <InstagramPreview model={model} />;
    case "vertical":
      return <VerticalPreview model={model} />;
    case "tiktok":
      return <TikTokPreview model={model} />;
    case "pinterest-pin":
      return <PinterestPreview model={model} />;
    case "generic":
      return <GenericPreview model={model} />;
  }
}

/**
 * Panel Pratinjau live di sisi kanan Draft Editor (ADR-155, T-203). Seluruh
 * tampilan dihitung di klien dari state form lewat `buildPostPreview`: tanpa
 * request jaringan, jadi ikut berubah saat mengetik atau mengganti media.
 */
export function PreviewPanel({
  selectedAccounts: selectedAccountsInput,
  selectedAccountIds,
  activeAccountId,
  onActiveAccountChange,
  formatByAccount,
  caption,
  mediaItems,
  pinTitle = "",
  pinLink = "",
  boardIdByAccount,
  pinterestBoardsByAccount,
  placement = "side",
}: {
  /** `side`: kolom 384px di samping form; `full`: mengisi lebar (tab layar sempit, T-206.3). */
  placement?: "side" | "full";
  selectedAccounts: ConnectedAccount[];
  /**
   * Urutan pilihan (sama dengan urutan chip). Bila diisi, pemilih Pratinjau
   * mengikuti urutan ini; bila tidak, memakai urutan `selectedAccounts`.
   */
  selectedAccountIds?: string[];
  /** The editor's active account. Without it the picker keeps its own choice. */
  activeAccountId?: string;
  onActiveAccountChange?: (accountId: string) => void;
  formatByAccount: Record<string, ContentFormat | undefined>;
  caption: string;
  mediaItems: PreviewMediaInput[];
  /** Data blok jaringan Pinterest (opsional; tanpa ini pin tampil tanpa judul/link/board). */
  pinTitle?: string;
  pinLink?: string;
  boardIdByAccount?: Record<string, string | undefined>;
  pinterestBoardsByAccount?: Record<string, PinterestBoardState | undefined>;
}) {
  const selectedAccounts = selectedAccountIds
    ? resolveSelectedAccounts(selectedAccountsInput, selectedAccountIds)
    : selectedAccountsInput;
  const [requestedAccountId, setRequestedAccountId] = useState<string | null>(
    null,
  );
  const activeId = resolveActivePreviewAccountId(
    selectedAccounts.map((account) => account.id),
    activeAccountId ?? requestedAccountId,
  );
  const activeAccount =
    selectedAccounts.find((account) => account.id === activeId) ?? null;
  const activeFormat = activeAccount
    ? (formatByAccount[activeAccount.id] ??
      getDefaultFormat(activeAccount.platform))
    : null;

  return (
    <aside
      aria-label="Preview"
      className={cn(
        "flex min-h-0 flex-col bg-muted/30",
        placement === "side"
          ? "w-96 shrink-0 border-l border-border"
          : "min-w-0 flex-1",
      )}
    >
      <header className="flex flex-col gap-2 px-4 pt-3.5 pb-2.5">
        <span className="flex items-baseline justify-between gap-2">
          <h3 className="font-heading text-sm font-semibold">Preview</h3>
          {activeAccount && activeFormat ? (
            <span className="text-xs text-muted-foreground">
              {PLATFORM_LABEL[activeAccount.platform]} ·{" "}
              {FORMAT_LABEL[activeFormat]}
            </span>
          ) : null}
        </span>
        {selectedAccounts.length > 1 && activeId ? (
          <Select
            value={activeId}
            onValueChange={(accountId) => {
              setRequestedAccountId(accountId);
              onActiveAccountChange?.(accountId);
            }}
          >
            <SelectTrigger
              className="w-full"
              aria-label={`Previewing account: ${
                activeAccount
                  ? `${PLATFORM_LABEL[activeAccount.platform]} ${activeAccount.handle}`
                  : ""
              }`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {selectedAccounts.map((account) => {
                const entry = PLATFORM_ICON[account.platform];
                return (
                  <SelectItem key={account.id} value={account.id}>
                    <entry.Icon size={14} color={entry.color} aria-hidden />
                    {PLATFORM_LABEL[account.platform]}{" "}
                    <span className="truncate text-muted-foreground">
                      {account.handle}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        ) : null}
      </header>
      <section className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto px-4 pt-1 pb-5">
        {activeAccount && activeFormat ? (
          <>
            <PreviewCard
              model={buildPostPreview({
                account: activeAccount,
                format: activeFormat,
                caption,
                media: mediaItems,
                pinterest: {
                  title: pinTitle,
                  link: pinLink,
                  boardId: boardIdByAccount?.[activeAccount.id],
                  boards: resolveBoards(
                    pinterestBoardsByAccount?.[activeAccount.id],
                  ),
                },
              })}
            />
            <p className="max-w-80 text-center text-xs text-muted-foreground">
              Approximate preview. How it looks on{" "}
              {PLATFORM_LABEL[activeAccount.platform]} may differ slightly.
            </p>
          </>
        ) : (
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} />
              </EmptyMedia>
              <EmptyTitle>Preview appears here</EmptyTitle>
              <EmptyDescription>
                Choose a destination account and write a caption to see how the
                post looks on each network.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>
    </aside>
  );
}
