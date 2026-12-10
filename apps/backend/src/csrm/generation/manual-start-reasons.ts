/*
 * Phase 22 (22-14; D-23): the reasons a start without AI records, and what blocks one that is not available.
 *
 * A leaf module: the provenance and governance parsers read the reason list, and AI modules reach those parsers, so the
 * list must not pull the start's workflows into an AI module's import closure (D-21, TS-02).
 */

/** The reasons a start records (D-23): the condition that made generation refused or unavailable. */
export const MANUAL_START_REASONS = Object.freeze([
  "AI_CLASSIFICATION_ABOVE_CEILING",
  "AI_POLICY_NOT_CONFIGURED",
  "CONTEXT_TOO_LARGE",
  "GENERATION_FAILED",
  "GENERATION_INTERRUPTED",
] as const);
export type ManualStartReason = (typeof MANUAL_START_REASONS)[number];

export function isManualStartReason(value: unknown): value is ManualStartReason {
  return typeof value === "string" && (MANUAL_START_REASONS as readonly string[]).includes(value);
}

/** What blocks a start that is not available (MANUAL_START_NOT_AVAILABLE's `details.because`). */
export const MANUAL_START_UNAVAILABLE_BECAUSE = Object.freeze(["generation-allowed", "job-running", "record-exists"] as const);
export type ManualStartUnavailableBecause = (typeof MANUAL_START_UNAVAILABLE_BECAUSE)[number];
