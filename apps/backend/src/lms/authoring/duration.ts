import { assertDuration } from "../model/online-test";
import { LmsDomainError } from "../model/rules";

/** The largest duration a 32-bit integer column holds as whole minutes. */
export const MAX_DURATION_SECONDS = 2_147_483_640;

export const DURATION_INVARIANT_MESSAGE =
  "Duration must be empty (no time limit) or a whole number of minutes of at least 1 — " +
  "durationSeconds must be null, or a positive multiple of 60.";

/** The model's duration rule (src/lms/model/online-test.ts), plus the column bound. */
export function isValidDurationSeconds(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value > MAX_DURATION_SECONDS) return false;
  try { assertDuration(value); return true; } catch (error) { if (error instanceof LmsDomainError) return false; throw error; }
}
