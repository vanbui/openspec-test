/*
 * Phase 17.2 (D-05, D-09; docs/contract-gaps/phase-17.2-contest-points.md "Statuses, the Thread and Undo"): a contest
 * point's status, as one pure fold over its append-only entries. The stored `status` is this fold's cached result,
 * written in the same transaction as each entry (17.1 D-33's posture); gates, readiness and lists read the cached fact,
 * and tests prove the cache equals the fold. The module is pure and imports nothing from Strapi.
 */

export const CONTEST_POINT_STATUSES = Object.freeze(["open", "answered", "resolved", "withdrawn"] as const);
export type ContestPointStatus = (typeof CONTEST_POINT_STATUSES)[number];

export const CONTEST_ENTRY_KINDS = Object.freeze(["reply", "answer", "resolved", "withdrawn", "undo"] as const);
export type ContestEntryKind = (typeof CONTEST_ENTRY_KINDS)[number];

/** One entry as the fold reads it. Callers may carry more fields. */
export type ContestEntryFacts = Readonly<{ sequence: number; kind: ContestEntryKind }>;

/** The closed statuses: a resolved or withdrawn point's thread is read-only. */
export function isClosedContestPointStatus(status: ContestPointStatus): boolean {
  return status === "resolved" || status === "withdrawn";
}

/*
 * One entry's transition. `answer` gives `answered` from `open` or `answered`; `resolved` is set only from `answered`;
 * `withdrawn` from `open` or `answered`; a `reply` changes nothing. There is no reopen: an entry the rules never accept
 * (an answer on a closed point, a resolution of an open one) leaves the status as it was.
 */
function next(status: ContestPointStatus, kind: Exclude<ContestEntryKind, "undo">): ContestPointStatus {
  if (kind === "answer") return isClosedContestPointStatus(status) ? status : "answered";
  if (kind === "resolved") return status === "answered" ? "resolved" : status;
  if (kind === "withdrawn") return isClosedContestPointStatus(status) ? status : "withdrawn";
  return status;
}

function bySequence(left: ContestEntryFacts, right: ContestEntryFacts): number {
  return left.sequence - right.sequence;
}

/**
 * The point's status from its entries, read in `sequence` order: `open` when raised, and each entry's transition. An
 * `undo` always undoes the entry just before it (`sequence - 1`), so it restores the status that held before that
 * entry.
 */
export function deriveContestPointStatus(entries: readonly ContestEntryFacts[]): ContestPointStatus {
  // history[i] is the status after the first i entries; history[0] is the raise.
  const history: ContestPointStatus[] = ["open"];
  for (const entry of [...entries].sort(bySequence)) {
    const current = history[history.length - 1];
    if (entry.kind === "undo") {
      history.push(history.length >= 2 ? history[history.length - 2] : current);
    } else {
      history.push(next(current, entry.kind));
    }
  }
  return history[history.length - 1];
}

/** The point's last entry (the highest sequence), or null for a point with none. */
export function lastContestEntry<T extends ContestEntryFacts>(entries: readonly T[]): T | null {
  let last: T | null = null;
  for (const entry of entries) if (last === null || entry.sequence > last.sequence) last = entry;
  return last;
}
