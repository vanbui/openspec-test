/**
 * Spaced-repetition mastery for one practice item (graduated boxes).
 *
 * A correct attempt moves the item up one box and schedules the next review further out; a wrong attempt
 * returns it to box 0 for immediate review. The item is resolved exactly while its streak is at or above
 * RESOLVED_STREAK, and keeps the time it first became resolved. Pure and deterministic: the caller supplies
 * the attempt time.
 */

/** Days until the next review for each box (1..MAX_MASTERY_BOX). */
export const MASTERY_INTERVALS_DAYS: Readonly<Record<number, number>> = Object.freeze({ 1: 7, 2: 14, 3: 30, 4: 60, 5: 90 });

/** The top box; longer streaks reuse its interval. */
export const MAX_MASTERY_BOX = 5;

/** A streak at or above this resolves the item. */
export const RESOLVED_STREAK = 2;

const DAY_MS = 86_400_000;

/** Days until the next review for a streak: 0 (immediate) for no streak, else the box interval, capped at the top box. */
export function intervalDaysForStreak(streak: number): number {
  if (!(streak > 0)) return 0;
  return MASTERY_INTERVALS_DAYS[Math.min(Math.floor(streak), MAX_MASTERY_BOX)];
}

export interface MasteryUpdateInput {
  currentStreak: number | null | undefined;
  currentResolvedAt: string | null | undefined;
  isCorrect: boolean;
  /** ISO time of the attempt being applied. */
  attemptedAt: string;
}

export interface MasteryUpdate {
  masteryStreak: number;
  nextReviewAt: string;
  resolvedAt: string | null;
}

/** The item's mastery state after one attempt. A missing, non-finite or non-positive prior streak counts as 0. */
export function computeMasteryUpdate(input: MasteryUpdateInput): MasteryUpdate {
  const { currentStreak, currentResolvedAt, isCorrect, attemptedAt } = input;
  if (!isCorrect) return { masteryStreak: 0, nextReviewAt: attemptedAt, resolvedAt: null };
  const base = typeof currentStreak === "number" && Number.isFinite(currentStreak) && currentStreak > 0 ? Math.floor(currentStreak) : 0;
  const masteryStreak = base + 1;
  const nextReviewAt = new Date(Date.parse(attemptedAt) + intervalDaysForStreak(masteryStreak) * DAY_MS).toISOString();
  const resolvedAt = masteryStreak >= RESOLVED_STREAK ? (currentResolvedAt ?? attemptedAt) : null;
  return { masteryStreak, nextReviewAt, resolvedAt };
}
