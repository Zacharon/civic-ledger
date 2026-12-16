/**
 * Process-wide memo of capability results for bundled-data builds (the Vercel demo and public
 * snapshot, A100/A101). Their database is a read-only archive frozen at build time and every
 * deploy starts new processes, so the same read with the same input returns the same answer
 * for the life of the process. Without this, every page view re-ran 10-12 queries against the
 * in-memory WASM Postgres, which serializes them; crawler traffic turned that into hours of
 * Vercel CPU. Builds with a live database (`BUNDLED_DATA` null) never memoize.
 *
 * The memo holds the in-flight promise, so concurrent requests for the same read share one
 * query. A rejected read is dropped, so failures (timeouts, invalid input) are retried. The key
 * includes the UTC date because a few capabilities read the database's `current_date` (A88).
 */

export const READ_MEMO_MAX_ENTRIES = 500;

export interface ReadMemo {
  run<T>(key: string, compute: () => Promise<T>): Promise<T>;
  readonly size: number;
}

export function createReadMemo(
  maxEntries: number = READ_MEMO_MAX_ENTRIES,
  today: () => string = () => new Date().toISOString().slice(0, 10),
): ReadMemo {
  const entries = new Map<string, Promise<unknown>>();
  return {
    get size() {
      return entries.size;
    },
    run<T>(key: string, compute: () => Promise<T>): Promise<T> {
      const fullKey = `${today()}\0${key}`;
      const hit = entries.get(fullKey);
      if (hit) {
        // Refresh recency: Map keeps insertion order, so the oldest entry is evicted first.
        entries.delete(fullKey);
        entries.set(fullKey, hit);
        return hit as Promise<T>;
      }
      const pending = compute();
      entries.set(fullKey, pending);
      pending.catch(() => {
        if (entries.get(fullKey) === pending) entries.delete(fullKey);
      });
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
      return pending;
    },
  };
}

declare global {
  var __civicLedgerReadMemo: ReadMemo | undefined;
}

/** The shared memo for this process, or null when results must not be reused (live database). */
export function processReadMemo(bundledData: string | null): ReadMemo | null {
  if (bundledData === null) return null;
  globalThis.__civicLedgerReadMemo ??= createReadMemo();
  return globalThis.__civicLedgerReadMemo;
}
