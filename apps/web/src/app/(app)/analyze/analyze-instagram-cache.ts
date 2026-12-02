/**
 * Short-lived cache of the live Instagram range read (T-332), so flipping
 * presets or filters on the single-Instagram view does not repeat the same
 * Outstand calls (rate limit). Per server process and per account and range;
 * `until` is bucketed by minute because a range that ends today moves it every
 * second. A failed read is never kept.
 */
export const INSTAGRAM_CACHE_TTL_MS = 60_000;

interface Entry<T> {
  expiresAt: number;
  value: Promise<T>;
}

export function createInstagramReadCache<T>(
  ttlMs: number = INSTAGRAM_CACHE_TTL_MS,
  clock: () => number = Date.now,
) {
  const entries = new Map<string, Entry<T>>();
  return function cached(
    outstandAccountId: string,
    range: { since: number; until: number },
    read: () => Promise<T>,
  ): Promise<T> {
    const now = clock();
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= now) entries.delete(key);
    }
    const key = `${outstandAccountId}|${range.since}|${Math.floor(range.until / 60)}`;
    const hit = entries.get(key);
    if (hit) return hit.value;
    const value = read();
    entries.set(key, { expiresAt: now + ttlMs, value });
    value.catch(() => {
      if (entries.get(key)?.value === value) entries.delete(key);
    });
    return value;
  };
}
