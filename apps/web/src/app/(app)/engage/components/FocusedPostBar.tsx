/* eslint-disable no-restricted-syntax -- T-334: dikomposisi Tailwind langsung di atas shadcn/ui (ADR-097); layout-only, mengikuti kartu Postific ScreenEngagePerPosting (skenario 20-22) */
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Comment01Icon } from "@hugeicons/core-free-icons";

import type { ConnectedAccountRecord } from "@/domains/workspace";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import type { InboxPostGroupDto } from "../engage-dto";
import { accountLabel } from "./PostCard";

/**
 * Bar tampilan satu posting dari `/engage?postId=` (T-334): menyatakan
 * inbox sedang disempitkan ke satu posting dan menyediakan jalan kembali ke
 * semua komentar. Kartu Postific `ScreenEngagePerPosting`, skenario 20-22.
 */
export function FocusedPostBar({
  group,
  accounts,
  onShowAll,
}: {
  group: InboxPostGroupDto;
  accounts: ConnectedAccountRecord[];
  onShowAll: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-none flex-wrap items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm"
    >
      <HugeiconsIcon
        icon={Comment01Icon}
        strokeWidth={2}
        className="size-3.5"
      />
      <span>Showing comments on one post</span>
      <Badge variant="secondary" className="max-w-90 min-w-0 truncate">
        {accountLabel(group, accounts)}
      </Badge>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="ml-auto"
        onClick={onShowAll}
      >
        <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
        Show all comments
      </Button>
    </div>
  );
}
