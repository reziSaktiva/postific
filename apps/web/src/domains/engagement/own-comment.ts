import type { InboxItemStatus } from "./types";

/**
 * A comment the connected account wrote itself (T-368). It waits for no reply:
 * it has no status badge and is left out of the unreplied, replied and to-handle
 * counts. Derived from the handles at read time, so it also covers rows stored
 * before the rule.
 */
export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, "").toLowerCase();
}

export function isOwnComment(
  authorHandle: string,
  accountHandle: string | undefined,
): boolean {
  const account = normalizeHandle(accountHandle ?? "");
  return account !== "" && normalizeHandle(authorHandle) === account;
}

/** Still waiting for a reply: unreplied, and not the account's own comment. */
export function isAwaitingReply(item: {
  status: InboxItemStatus;
  isOwn: boolean;
}): boolean {
  return item.status === "unread" && !item.isOwn;
}

/** Comments of a post group there are to handle: all but the account's own. */
export function countToHandle(group: {
  totalCount: number;
  ownCount: number;
}): number {
  return group.totalCount - group.ownCount;
}
