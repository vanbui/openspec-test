import assert from "node:assert/strict";
import test from "node:test";

import { firstAnswersPostedIn, type ContestReadStrapi } from "../src/api/csrm-analyst-insight/services/contest-measure-reads";

/*
 * Phase 21 code review MD-05 (b) (D-25, D-26): the days-to-first-answer sample applies the analyst's scope before its
 * cap. Given the in-scope rounds, the window's answers are read only on their points, so out-of-scope answers never take
 * a place under the cap. The reads run over a fake Document Service that honours the filters, sort and limit used.
 */

type Entry = { id: number; kind: string; sequence: number; postedAt: string; point: { documentId: string; raisedAt: string; round: { documentId: string } } };
type Filter = Record<string, unknown>;

function matches(entry: Entry, filters: Filter): boolean {
  const kind = filters.kind as { $eq?: string } | undefined;
  if (kind?.$eq !== undefined && entry.kind !== kind.$eq) return false;
  const posted = filters.postedAt as { $gte?: string; $lt?: string } | undefined;
  if (posted?.$gte !== undefined && !(entry.postedAt >= posted.$gte)) return false;
  if (posted?.$lt !== undefined && !(entry.postedAt < posted.$lt)) return false;
  const point = filters.point as { documentId?: { $in?: string[] }; round?: { documentId?: { $in?: string[] } } } | undefined;
  if (point?.documentId?.$in !== undefined && !point.documentId.$in.includes(entry.point.documentId)) return false;
  if (point?.round?.documentId?.$in !== undefined && !point.round.documentId.$in.includes(entry.point.round.documentId)) return false;
  return true;
}

function fakeStrapi(entries: readonly Entry[]): { strapi: ContestReadStrapi; reads: Filter[] } {
  const reads: Filter[] = [];
  return {
    reads,
    strapi: {
      documents: () => ({
        findMany: async (query) => {
          const filters = (query.filters ?? {}) as Filter;
          reads.push(filters);
          const sort = (query.sort ?? []) as string[];
          const found = entries.filter((entry) => matches(entry, filters));
          if (sort[0] === "postedAt:desc") found.sort((left, right) => (left.postedAt < right.postedAt ? 1 : left.postedAt > right.postedAt ? -1 : right.id - left.id));
          else found.sort((left, right) => left.id - right.id);
          return found.slice(0, typeof query.limit === "number" ? query.limit : found.length).map((entry) => ({ ...entry }));
        },
      }),
    },
  };
}

const START = new Date("2026-11-01T00:00:00.000Z");
const END = new Date("2026-12-01T00:00:00.000Z");

function answer(id: number, round: string, day: string): Entry {
  return { id, kind: "answer", sequence: 2, postedAt: `2026-11-${day}T09:00:00.000Z`, point: { documentId: `point-${id}`, raisedAt: "2026-10-20T09:00:00.000Z", round: { documentId: round } } };
}

const scopedFirstAnswers = firstAnswersPostedIn;

test("given the in-scope rounds, out-of-scope answers never take a place under the cap (MD-05)", async () => {
  // Three newer answers on an out-of-scope round, one older on the in-scope round, and a cap of two.
  const { strapi } = fakeStrapi([answer(1, "round-out", "20"), answer(2, "round-out", "21"), answer(3, "round-out", "22"), answer(4, "round-in", "05")]);
  const result = await scopedFirstAnswers(strapi, START, END, 2, ["round-in"]);
  assert.deepEqual(result.answers.map((first) => [first.pointDocumentId, first.roundDocumentId]), [["point-4", "round-in"]], "THE_IN_SCOPE_ANSWER");
  assert.equal(result.truncated, false, "NOT_TRUNCATED");
});

test("the in-scope rounds are read in chunks, merged newest first under the cap, and a cut is reported (MD-05)", async () => {
  const rounds = Array.from({ length: 150 }, (_, index) => `round-${index}`);
  const { strapi, reads } = fakeStrapi([answer(1, "round-5", "03"), answer(2, "round-120", "04"), answer(3, "round-140", "02"), answer(4, "round-out", "28")]);
  const all = await scopedFirstAnswers(strapi, START, END, 5, rounds);
  assert.deepEqual(all.answers.map((first) => first.pointDocumentId), ["point-2", "point-1", "point-3"], "NEWEST_FIRST_ACROSS_CHUNKS");
  assert.equal(all.truncated, false, "NOT_TRUNCATED");
  assert.ok(reads.every((filters) => ((filters.point as { round?: { documentId?: { $in?: string[] } } } | undefined)?.round?.documentId?.$in?.length ?? 0) <= 100), "A_CHUNK_OVER_100_ROUNDS");
  const cut = await scopedFirstAnswers(strapi, START, END, 2, rounds);
  assert.deepEqual(cut.answers.map((first) => first.pointDocumentId), ["point-2", "point-1"], "THE_NEWEST_TWO");
  assert.equal(cut.truncated, true, "TRUNCATED");
});

test("with no in-scope round there is no answer and no read of the entries (MD-05)", async () => {
  const { strapi, reads } = fakeStrapi([answer(1, "round-out", "20")]);
  const result = await scopedFirstAnswers(strapi, START, END, 2, []);
  assert.deepEqual(result, { answers: [], truncated: false }, "EMPTY");
  assert.equal(reads.length, 0, "NO_READ");
});
