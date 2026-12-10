import { aiProviderCallLimit } from "./data-policy";

/*
 * Phase 22 (ruling 16; BE2-13; T-22-06a): at most a bounded number of CSRM AI provider calls run at once in one process.
 * A call takes a slot or waits, first in, first out, for one to free, and releases it in a `finally` however it ends.
 * A waiting call has no timer of its own: every running call ends within its configured request timeout. The bound
 * wraps CSRM's own provider call sites, never `openai-compatible-client.ts`, which lms shares and which stays unbounded.
 */

export type ProviderCallSlots = {
  run: <T>(call: () => Promise<T>) => Promise<T>;
  running: () => number;
  waiting: () => number;
};

/** A bound of `limit` concurrent calls (exported for its unit test; CSRM uses the one process-wide bound below). */
export function createProviderCallSlots(limit: number): ProviderCallSlots {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError("The provider call limit must be a whole number of at least 1.");
  let running = 0;
  const queue: Array<() => void> = [];
  const acquire = (): Promise<void> => {
    if (running < limit) {
      running += 1;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => { queue.push(resolve); });
  };
  // A freed slot passes straight to the longest-waiting call, so the count stays and the order holds.
  const release = (): void => {
    const next = queue.shift();
    if (next === undefined) running -= 1;
    else next();
  };
  return {
    async run<T>(call: () => Promise<T>): Promise<T> {
      await acquire();
      try {
        return await call();
      } finally {
        release();
      }
    },
    running: () => running,
    waiting: () => queue.length,
  };
}

let processSlots: ProviderCallSlots | null = null;

/** Runs one CSRM AI provider call inside the process-wide bound (aiProviderCallLimit, read once per process). */
export function withProviderCallSlot<T>(call: () => Promise<T>): Promise<T> {
  processSlots ??= createProviderCallSlots(aiProviderCallLimit());
  return processSlots.run(call);
}
