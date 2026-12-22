"use client";

import Link from "next/link";

import { HugeiconsIcon } from "@hugeicons/react";
import { PlusSignIcon } from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";

import { useDraftEditor } from "../../components/draft-editor/Context";

/** "Create your first post": opens the Draft Editor (ADR-169 addendum 2, point 4). */
export function CreateFirstPostButton({
  variant,
  label = "Create your first post",
}: {
  variant?: "outline";
  label?: string;
}) {
  const { openNewPost } = useDraftEditor();
  return (
    <Button type="button" variant={variant} onClick={() => openNewPost()}>
      <HugeiconsIcon icon={PlusSignIcon} size={16} aria-hidden />
      {label}
    </Button>
  );
}

/** Empty workspace, no connected channel: "Connect a channel" first, then the post button. */
export function NoChannelActions() {
  return (
    <>
      <Button asChild>
        <Link href="/settings/connected-accounts">
          <HugeiconsIcon icon={PlusSignIcon} size={16} aria-hidden />
          Connect a channel
        </Link>
      </Button>
      <CreateFirstPostButton variant="outline" />
    </>
  );
}
