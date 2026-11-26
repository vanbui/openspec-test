/*
 * The one English list and count every sentence of the response stage and the review module words (WD-11;
 * 17.1-PLAN-CHECK iteration 2, W2 and decision 8). Plain and zod-free, so a client module, a Server Action and a
 * server-only module can all share it. The copies outside the response stage are WD-11's residue, recorded in
 * 17.1-13-SUMMARY.md, and are not read through here yet.
 */

/** An English list: `A`, `A and B`, `A, B and C`; empty for none. */
export function englishList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** A count in the en-AU form: `1,234`. */
export function formatCount(count: number): string {
  return count.toLocaleString('en-AU');
}
