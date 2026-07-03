/**
 * Bounded-concurrency worker pool (P4, Fase 12). The 3 routine runners
 * (`run-ingest`, `run-ideate`, `run-enrich`) previously processed every item
 * strictly one at a time, so a run's latency was the sum of every LLM/HTTP
 * call. `mapWithConcurrency` runs `fn` over `items` with at most `limit` in
 * flight, each worker pulling the next item off a shared cursor as soon as it
 * finishes one — a classic work-stealing pool, not fixed batches.
 */

/** Conservative default for LLM-calling runners (Ideate/Enrich). */
export const DEFAULT_CONCURRENCY = 3;

/**
 * Runs `fn(item, index)` over `items`, at most `limit` concurrently. `fn` is
 * responsible for its own error handling (a throw aborts the whole run via
 * `Promise.all` — callers that need per-item resilience, as every runner
 * here does, must catch inside `fn`).
 *
 * `shouldStop`, when given, is polled by each worker immediately before it
 * pulls the next item (never mid-item) — so once it flips true, no *new* item
 * starts, though items already in flight still finish. This is how a
 * per-run token budget stops the batch early without needing a global lock:
 * the check happens inside the worker loop, not between fixed-size batches.
 */
export async function mapWithConcurrency<TItem>(
  items: readonly TItem[],
  limit: number,
  fn: (item: TItem, index: number) => Promise<void>,
  shouldStop: () => boolean = () => false,
): Promise<void> {
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < items.length) {
      if (shouldStop()) {
        return;
      }
      const index = nextIndex;
      nextIndex += 1;
      await fn(items[index], index);
    }
  }

  const workerCount =
    items.length === 0 ? 0 : Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}
