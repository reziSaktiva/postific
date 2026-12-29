"use client";

import Link from "next/link";

import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Message01Icon } from "@hugeicons/core-free-icons";

import type { ConnectedAccountId, PostId } from "@postific/shared";

import { Button } from "@/components/ui/button";
import { engagePostHref } from "@/domains/engagement";

import { useDraftEditor } from "../../components/draft-editor/Context";

/**
 * "View comments" (T-323, T-367): links to that post in Engage. The link comes
 * from the Engagement public API, so Analyze never spells the Engage route
 * itself. Weekly Takeaways reuses this button with its own label (T-326).
 */
export function ViewCommentsButton({
  postId,
  label = "View comments",
  className,
}: {
  postId?: PostId;
  label?: string;
  className?: string;
}) {
  return (
    <Button asChild variant="outline" size="sm" className={className}>
      <Link href={engagePostHref(postId)}>
        <HugeiconsIcon icon={Message01Icon} size={14} aria-hidden />
        {label}
      </Link>
    </Button>
  );
}

/**
 * "Duplicate post" (T-323): the Draft Editor's existing open function, with
 * the post's caption copied and its channel pre-selected. Media and schedule
 * start empty. Weekly Takeaways reuses this button (T-326).
 */
export function DuplicatePostButton({
  connectedAccountId,
  caption,
  className,
}: {
  connectedAccountId: ConnectedAccountId;
  caption: string;
  className?: string;
}) {
  const { openNewPost } = useDraftEditor();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      title="Copies the caption and the channel. Media is not copied."
      onClick={() => openNewPost({ connectedAccountId, caption })}
    >
      <HugeiconsIcon icon={Copy01Icon} size={14} aria-hidden />
      Duplicate post
    </Button>
  );
}
