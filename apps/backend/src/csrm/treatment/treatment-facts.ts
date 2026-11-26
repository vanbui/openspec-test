import { isUtcDate } from "../insights/utc-date";

/*
 * The tracking rules after release (Phase 20 D-07, D-08, D-09; G-16; record 1, "The Treatment Lifecycle and the One
 * Due-State Rule"). Every route, list, run and email asks these functions; none holds a rule of its own.
 *
 * - Applicable: the risk is released, its treatment action is Treat and it is not withdrawn, open or closed.
 * - Tracked: applicable and open (no closure date). Tracking gates every act and every reminder.
 * - Effective progress: `treatmentProgress` once a person sets it; before that (an earlier release) the stored
 *   `treatmentStatus` when it is a progress value, else Not Started, because nothing recorded says work began.
 * - The governing date: `treatmentResolveDate`, else `targetDate`. `targetDate` is read nowhere else.
 * - The derived status: Complete on Complete progress, Overdue when the governing date is before today, else the
 *   progress. People set progress; the server sets the status.
 *
 * Pure: no Strapi import, no write and no clock. Today is the UTC calendar date the caller passes.
 */

export const TREATMENT_PROGRESS_VALUES = Object.freeze(["Not Started", "In Progress", "Complete"] as const);
export type TreatmentProgress = typeof TREATMENT_PROGRESS_VALUES[number];

/** The statuses this rule derives for a tracked treatment: a progress value or Overdue. */
export type DerivedTreatmentStatus = TreatmentProgress | "Overdue";

/** Every key is required, so no caller can omit a fact by accident (the treatment-due-state.ts discipline). */
export type TreatmentApplicabilityFacts = {
  released: boolean;
  treatmentAction: string | null;
  withdrawnAt: string | Date | null;
};

export type TreatmentTrackingFacts = TreatmentApplicabilityFacts & {
  closureDate: string | null;
  treatmentProgress: string | null;
  treatmentStatus: string | null;
  treatmentResolveDate: string | null;
  targetDate: string | null;
};

function isPresent(value: string | null | undefined): value is string {
  return typeof value === "string" && value !== "";
}

function isProgress(value: unknown): value is TreatmentProgress {
  return typeof value === "string" && (TREATMENT_PROGRESS_VALUES as readonly string[]).includes(value);
}

function isWithdrawn(withdrawnAt: string | Date | null): boolean {
  if (withdrawnAt instanceof Date) return true;
  return isPresent(withdrawnAt);
}

/** Released, Treat and not withdrawn, whether open or closed (the Orchestrator Confirmation, 2026-10-01). */
export function isTreatmentApplicable(facts: TreatmentApplicabilityFacts): boolean {
  return facts.released === true && facts.treatmentAction === "Treat" && !isWithdrawn(facts.withdrawnAt);
}

/** Applicable and open: the narrower sense that gates every treatment act and every reminder. */
export function isTreatmentTracked(facts: TreatmentApplicabilityFacts & Pick<TreatmentTrackingFacts, "closureDate">): boolean {
  return isTreatmentApplicable(facts) && !isPresent(facts.closureDate);
}

/** D-07: what a person last set, else the stored status when it is a progress value, else Not Started. */
export function effectiveTreatmentProgress(
  facts: Pick<TreatmentTrackingFacts, "treatmentProgress" | "treatmentStatus">,
): TreatmentProgress {
  if (isProgress(facts.treatmentProgress)) return facts.treatmentProgress;
  if (isProgress(facts.treatmentStatus)) return facts.treatmentStatus;
  return "Not Started";
}

/** G-16: the one governing date, `treatmentResolveDate` with the `targetDate` fallback, or null. */
export function governingTreatmentDate(
  facts: Pick<TreatmentTrackingFacts, "treatmentResolveDate" | "targetDate">,
): string | null {
  if (isPresent(facts.treatmentResolveDate)) return facts.treatmentResolveDate;
  if (isPresent(facts.targetDate)) return facts.targetDate;
  return null;
}

/**
 * The status the server records and every read derives (D-08), on `today`, a `YYYY-MM-DD` UTC date:
 * 1. not applicable: the stored status as is (the rule does not own it);
 * 2. closed: the stored status, or the effective progress when none is stored (closure leaves it as it was, D-15);
 * 3. Complete progress: Complete;
 * 4. a governing date before today: Overdue;
 * 5. otherwise the effective progress.
 * Dates compare as `YYYY-MM-DD` strings, as the stored date columns compare in SQL.
 */
export function deriveTreatmentStatus(facts: TreatmentTrackingFacts, today: string): string | null {
  if (!isUtcDate(today)) throw new RangeError("today must be a YYYY-MM-DD UTC calendar date.");
  if (!isTreatmentApplicable(facts)) return facts.treatmentStatus;
  const progress = effectiveTreatmentProgress(facts);
  if (isPresent(facts.closureDate)) return isPresent(facts.treatmentStatus) ? facts.treatmentStatus : progress;
  if (progress === "Complete") return "Complete";
  const governing = governingTreatmentDate(facts);
  if (governing !== null && governing < today) return "Overdue";
  return progress;
}
