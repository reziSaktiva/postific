/**
 * A comment the connected account wrote itself (T-368). It waits for no reply:
 * it has no status badge and is left out of the unreplied, replied and to-handle
 * counts. Derived from the handles at read time, so it also covers rows stored
 * before the rule.
 */
export function ownHandleCore(handle: string): string {
  return handle.trim().replace(/^@+/, "").toLowerCase();
}

export function isOwnComment(
  authorHandle: string,
  accountHandle: string | undefined,
): boolean {
  const account = ownHandleCore(accountHandle ?? "");
  return account !== "" && ownHandleCore(authorHandle) === account;
}
