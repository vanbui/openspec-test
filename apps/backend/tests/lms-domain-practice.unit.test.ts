import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { applyPracticeMastery } from "../src/lms/model/practice";
import { MASTERY_INTERVALS_DAYS, MAX_MASTERY_BOX, RESOLVED_STREAK, computeMasteryUpdate, intervalDaysForStreak } from "../src/lms/practice/mastery";

const AT = "2026-06-30T00:00:00.000Z";
const EARLIER = "2026-05-15T09:00:00.000Z";
const plusDays = (iso: string, days: number) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();

test("the box intervals, top box and resolved threshold are the record's", () => {
  assert.equal(MAX_MASTERY_BOX, 5);
  assert.equal(RESOLVED_STREAK, 2);
  assert.deepEqual(MASTERY_INTERVALS_DAYS, { 1: 7, 2: 14, 3: 30, 4: 60, 5: 90 });
  assert.deepEqual([-3, 0, 1, 2, 3, 4, 5, 6, 99].map(intervalDaysForStreak), [0, 0, 7, 14, 30, 60, 90, 90, 90]);
});

test("a wrong attempt resets the box, schedules an immediate review and clears resolvedAt", () => {
  assert.deepEqual(computeMasteryUpdate({ currentStreak: 4, currentResolvedAt: EARLIER, isCorrect: false, attemptedAt: AT }),
    { masteryStreak: 0, nextReviewAt: AT, resolvedAt: null });
});

test("a correct attempt raises the box by one and pushes the review out by the box interval", () => {
  assert.deepEqual(computeMasteryUpdate({ currentStreak: 0, currentResolvedAt: null, isCorrect: true, attemptedAt: AT }),
    { masteryStreak: 1, nextReviewAt: plusDays(AT, 7), resolvedAt: null });
  assert.deepEqual(computeMasteryUpdate({ currentStreak: 5, currentResolvedAt: EARLIER, isCorrect: true, attemptedAt: AT }),
    { masteryStreak: 6, nextReviewAt: plusDays(AT, 90), resolvedAt: EARLIER });
});

test("resolved holds exactly when the streak reaches the threshold, keeping an earlier resolvedAt", () => {
  assert.deepEqual(computeMasteryUpdate({ currentStreak: 1, currentResolvedAt: null, isCorrect: true, attemptedAt: AT }),
    { masteryStreak: 2, nextReviewAt: plusDays(AT, 14), resolvedAt: AT });
  assert.deepEqual(computeMasteryUpdate({ currentStreak: 2, currentResolvedAt: EARLIER, isCorrect: true, attemptedAt: AT }),
    { masteryStreak: 3, nextReviewAt: plusDays(AT, 30), resolvedAt: EARLIER });
  for (let streak = 0; streak < 8; streak += 1) {
    const next = computeMasteryUpdate({ currentStreak: streak, currentResolvedAt: null, isCorrect: true, attemptedAt: AT });
    assert.equal(next.resolvedAt !== null, next.masteryStreak >= RESOLVED_STREAK, `streak ${streak}`);
  }
});

test("a null, missing or invalid prior streak starts from 0", () => {
  for (const streak of [null, undefined, Number.NaN, -2, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(computeMasteryUpdate({ currentStreak: streak as unknown as number, currentResolvedAt: undefined, isCorrect: true, attemptedAt: AT }),
      { masteryStreak: 1, nextReviewAt: plusDays(AT, 7), resolvedAt: null }, String(streak));
  }
  assert.equal(computeMasteryUpdate({ currentStreak: 1.9, currentResolvedAt: null, isCorrect: true, attemptedAt: AT }).masteryStreak, 2);
});

test("the mastery function imports no framework code", () => {
  const source = readFileSync(resolve(__dirname, "../../../src/lms/practice/mastery.ts"), "utf8");
  assert.doesNotMatch(source, /@strapi/);
  assert.doesNotMatch(source, /new Date\(\)/);
});

// A minimal in-memory host: rows by uid and id, with a transaction that rolls the store back on failure.
function fakeHost(options: { failItemUpdate?: boolean } = {}) {
  const ATTEMPT = "api::lms-question-attempt.lms-question-attempt";
  const ITEM = "api::lms-question-set-item.lms-question-set-item";
  let store: Record<string, Record<number, Record<string, unknown>>> = {
    [ATTEMPT]: { 1: { id: 1, documentId: "attempt1", isCorrect: true, attemptedAt: AT, masteryAppliedAt: null, questionSetItem: { id: 7, documentId: "item7" } } },
    [ITEM]: { 7: { id: 7, documentId: "item7", masteryStreak: 1, resolvedAt: null, nextReviewAt: null } },
  };
  let transactions = 0;
  const host = {
    db: {
      dialect: { client: "sqlite" },
      metadata: { get: () => ({ tableName: "lms_question_set_items" }) },
      async transaction<T>(work: (context: { trx: unknown }) => Promise<T>): Promise<T> {
        transactions += 1;
        const snapshot = structuredClone(store);
        try { return await work({ trx: {} }); } catch (error) { store = snapshot; throw error; }
      },
      query: (uid: string) => ({
        findOne: async ({ where }: { where: { documentId?: string; id?: number } }) => {
          const row = Object.values(store[uid]).find((candidate) => (where.id === undefined || candidate.id === where.id)
            && (where.documentId === undefined || candidate.documentId === where.documentId));
          return row ? structuredClone(row) : null;
        },
        update: async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => {
          if (uid === ITEM && options.failItemUpdate) throw new Error("injected item failure");
          Object.assign(store[uid][where.id], data);
          return structuredClone(store[uid][where.id]);
        },
      }),
    },
  };
  return { host, item: () => store[ITEM][7], attempt: () => store[ATTEMPT][1], transactions: () => transactions };
}

test("applying an attempt updates its item and marks the attempt applied in one transaction", async () => {
  const fake = fakeHost();
  await applyPracticeMastery(fake.host as never, "attempt1");
  assert.equal(fake.item().masteryStreak, 2);
  assert.equal(fake.item().resolvedAt, AT);
  assert.equal(fake.item().nextReviewAt, plusDays(AT, 14));
  assert.ok(fake.attempt().masteryAppliedAt);
  assert.equal(fake.transactions(), 1);
});

test("replaying the same attempt changes the item once", async () => {
  const fake = fakeHost();
  await applyPracticeMastery(fake.host as never, "attempt1");
  await applyPracticeMastery(fake.host as never, "attempt1");
  assert.equal(fake.item().masteryStreak, 2);
});

test("a failed item update is not swallowed and leaves the attempt unapplied", async () => {
  const fake = fakeHost({ failItemUpdate: true });
  await assert.rejects(applyPracticeMastery(fake.host as never, "attempt1"), /injected item failure/);
  assert.equal(fake.item().masteryStreak, 1);
  assert.equal(fake.attempt().masteryAppliedAt, null);
});
