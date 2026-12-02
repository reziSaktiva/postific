import { HugeiconsIcon } from "@hugeicons/react";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";

import { ANALYZE_POSTS_TRUNCATED_NOTICE } from "@/domains/publishing";
import { cn } from "@/lib/utils";

/**
 * One short note for a part that reads `answer.posts` when the range holds
 * more rows than were loaded (`answer.postsTruncated`): the part then covers
 * the newest posts only, while the Posts tile and the channel table count all.
 */
export function AnalyzePostsTruncatedNotice({
  className,
}: {
  className?: string;
}) {
  return (
    <p
      role="note"
      className={cn(
        "flex items-start gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <HugeiconsIcon
        icon={InformationCircleIcon}
        size={14}
        className="mt-px flex-none"
        aria-hidden
      />
      <span>{ANALYZE_POSTS_TRUNCATED_NOTICE}</span>
    </p>
  );
}
