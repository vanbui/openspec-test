import { CONTEST_POINTS_PER_ROUND } from "../../../csrm/contest-rules";
import { normalizeDateTime } from "../../../csrm/insights/utc-date";

/*
 * The contest reads behind two of the cycle-times round measures (Phase 21 D-10; 21-06): the contest points of given
 * acceptance rounds, and the first answers posted in a window. Contest points and entries are written only by their
 * acts (Phase 17.2 D-05; contest-points-static.unit), so this module reads them through the Document Service alone, with
 * `findMany` and no write, no raw query and no hand-off of the database. The caller narrows to the analyst's scope by
 * the rounds it reads itself. Every read is bounded; a bound met is reported as truncated, never as a partial count.
 */

type RecordValue = Record<string, unknown>;
type Documents = { findMany: (query: RecordValue) => Promise<RecordValue[]> };
export type ContestReadStrapi = { documents: (uid: string) => Documents };

const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";

/** Rounds or points named in one read (R-08-37 item 9's bound on an id list). */
const ID_CHUNK = 100;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function chunked<T>(values: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) chunks.push(values.slice(index, index + size));
  return chunks;
}

function documentIdOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" ? value.documentId : null;
}

/** How many contest points each round holds, by round documentId; a round with none is absent. */
export async function contestPointCountsOfRounds(strapi: ContestReadStrapi, roundDocumentIds: readonly string[]): Promise<{ counts: Map<string, number>; truncated: boolean }> {
  const counts = new Map<string, number>();
  let truncated = false;
  for (const chunk of chunked([...new Set(roundDocumentIds)], ID_CHUNK)) {
    // A round holds at most CONTEST_POINTS_PER_ROUND points, so one more than that per round means the read was cut.
    const limit = chunk.length * CONTEST_POINTS_PER_ROUND;
    const points = await strapi.documents(POINT_UID).findMany({
      filters: { round: { documentId: { $in: chunk } } },
      fields: ["documentId"],
      populate: { round: { fields: ["documentId"] } },
      sort: ["id:asc"],
      limit: limit + 1,
    });
    if (points.length > limit) truncated = true;
    for (const point of points.slice(0, limit)) {
      const round = documentIdOf(point.round);
      if (round !== null) counts.set(round, (counts.get(round) ?? 0) + 1);
    }
  }
  return { counts, truncated };
}

/** A point's first answer: its round, when it was raised and when its first `answer` entry (by sequence) was posted. */
export type FirstAnswer = { entryId: number; pointDocumentId: string; roundDocumentId: string | null; raisedAt: Date | null; postedAt: Date | null };

/** Newest first by posting, the higher entry id first on a tie: the order of the window's read. */
function newestFirst(left: RecordValue, right: RecordValue): number {
  const leftAt = normalizeDateTime(left.postedAt)?.getTime() ?? 0;
  const rightAt = normalizeDateTime(right.postedAt)?.getTime() ?? 0;
  return rightAt - leftAt || Number(right.id) - Number(left.id);
}

/**
 * The points first answered in `[start, end)`: each point's lowest-sequence `answer` entry, when that entry was posted
 * in the window, newest first. The window's answers are read newest first under `cap`; a point with an answer posted
 * before the window was first answered before it and is left out.
 *
 * Phase 21 code review MD-05 (b): given `roundDocumentIds` (the rounds in the caller's scope), only the answers on those
 * rounds' points are read, a chunk of rounds at a time, each chunk newest first under `cap`, merged newest first and cut
 * at `cap`; so the scope applies before the cap, and an out-of-scope answer never takes an in-scope one's place.
 */
export async function firstAnswersPostedIn(
  strapi: ContestReadStrapi,
  start: Date,
  end: Date,
  cap: number,
  roundDocumentIds?: readonly string[],
): Promise<{ answers: FirstAnswer[]; truncated: boolean }> {
  const entries = strapi.documents(ENTRY_UID);
  const windowRead = (rounds: readonly string[] | null) => entries.findMany({
    filters: {
      kind: { $eq: "answer" },
      postedAt: { $gte: start.toISOString(), $lt: end.toISOString() },
      ...(rounds === null ? {} : { point: { round: { documentId: { $in: [...rounds] } } } }),
    },
    fields: ["sequence", "postedAt"],
    populate: { point: { fields: ["documentId", "raisedAt"], populate: { round: { fields: ["documentId"] } } } },
    sort: ["postedAt:desc", "id:desc"],
    limit: cap + 1,
  });
  let posted: RecordValue[];
  if (roundDocumentIds === undefined) {
    posted = await windowRead(null);
  } else {
    posted = [];
    for (const chunk of chunked([...new Set(roundDocumentIds)], ID_CHUNK)) posted.push(...await windowRead(chunk));
    posted.sort(newestFirst);
  }
  let truncated = posted.length > cap;
  const window = posted.slice(0, cap);
  const pointIds = [...new Set(window.flatMap((entry) => {
    const point = documentIdOf(entry.point);
    return point === null ? [] : [point];
  }))];
  const answeredBefore = new Set<string>();
  for (const chunk of chunked(pointIds, ID_CHUNK)) {
    const limit = cap;
    const earlier = await entries.findMany({
      filters: { kind: { $eq: "answer" }, postedAt: { $lt: start.toISOString() }, point: { documentId: { $in: chunk } } },
      fields: ["sequence"],
      populate: { point: { fields: ["documentId"] } },
      sort: ["id:asc"],
      limit: limit + 1,
    });
    if (earlier.length > limit) truncated = true;
    for (const entry of earlier) {
      const point = documentIdOf(entry.point);
      if (point !== null) answeredBefore.add(point);
    }
  }
  const first = new Map<string, RecordValue>();
  for (const entry of window) {
    const point = documentIdOf(entry.point);
    if (point === null || answeredBefore.has(point)) continue;
    const kept = first.get(point);
    if (kept === undefined || Number(entry.sequence) < Number(kept.sequence)) first.set(point, entry);
  }
  const answers = [...first.entries()].map(([pointDocumentId, entry]) => {
    const point = entry.point as RecordValue;
    return {
      entryId: Number(entry.id),
      pointDocumentId,
      roundDocumentId: documentIdOf(point.round),
      raisedAt: normalizeDateTime(point.raisedAt),
      postedAt: normalizeDateTime(entry.postedAt),
    };
  });
  answers.sort((left, right) => (right.postedAt?.getTime() ?? 0) - (left.postedAt?.getTime() ?? 0) || right.entryId - left.entryId);
  return { answers, truncated };
}
