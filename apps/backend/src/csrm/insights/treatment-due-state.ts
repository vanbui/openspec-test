/*
 * D-04 (Phase 7), Phase 11 D-35 to D-38 and Phase 20 D-07 to D-09: the treatment due state and the derived treatment
 * status. This is the single definition.
 *
 * It decides when a Risk treatment is tracked, overdue or due soon, and which status it shows. The Risk Register
 * projection, its dueState and treatmentStatus filters and its status sort, the alerts, the treatment-performance and
 * exposure reports and the analyst dashboard all cite it, so they cannot disagree.
 *
 * Phase 20 (G-16, D-09) switched this rule, here and in its SQL together:
 * - only an applicable treatment (released, Treat, not withdrawn; open or closed) has a due state; every other Risk
 *   reads `not-tracked`, so a Risk under assessment leaves every due figure (D-04, narrowing Phase 11 D-43);
 * - the governing date is `treatmentResolveDate`, falling back to `targetDate` (governingTreatmentDate);
 * - completeness reads the effective progress (effectiveTreatmentProgress), never the stored status alone.
 *
 * D-08: people set progress and the server sets the status. The server writes Overdue (in the daily run and in every
 * treatment act), and every read derives it here (deriveTreatmentStatus and applyTreatmentStatusPredicate), so a read
 * between runs is never stale and the stored "Overdue" is never read as a due state.
 */
import {
  effectiveTreatmentProgress,
  governingTreatmentDate,
  isTreatmentApplicable,
  type TreatmentTrackingFacts,
} from "../treatment/treatment-facts";
import { ALERT_DUE_SOON_WINDOW_DAYS } from "./insight-constants";
import { addUtcDays, isUtcDate } from "./utc-date";

export type { TreatmentTrackingFacts } from "../treatment/treatment-facts";

export const TREATMENT_DUE_STATES = Object.freeze([
  "overdue",
  "due-soon",
  "later",
  "no-target-date",
  "complete-or-closed",
  "not-tracked",
] as const);
export type TreatmentDueState = typeof TREATMENT_DUE_STATES[number];

/** The four states of a date window alone: what a request, a review or a control implementation falls due by. */
export type DateWindowState = Extract<TreatmentDueState, "overdue" | "due-soon" | "later" | "no-target-date">;

/** The treatment status filters: the four published statuses and `none` (null or off the vocabulary, D-35). */
export const TREATMENT_STATUS_FILTER_VALUES = Object.freeze(["Not Started", "In Progress", "Overdue", "Complete", "none"] as const);
export type TreatmentStatusFilter = typeof TREATMENT_STATUS_FILTER_VALUES[number];
const PUBLISHED_TREATMENT_STATUSES = Object.freeze(["Not Started", "In Progress", "Overdue", "Complete"] as const);

function isPresent(value: string | null | undefined): value is string {
  return typeof value === "string" && value !== "";
}

function assertRuleInputs(today: string, windowDays: number): void {
  if (!isUtcDate(today)) throw new RangeError("today must be a YYYY-MM-DD UTC calendar date.");
  if (!Number.isSafeInteger(windowDays) || windowDays < 0) {
    throw new RangeError("windowDays must be a whole number of days, zero or more.");
  }
}

/**
 * The window applied to one date on `today`: overdue before today, due soon on or before today plus `windowDays`
 * (inclusive at both ends), later after that, and no-target-date without a date. Dates compare as `YYYY-MM-DD`
 * strings, exactly as the stored date columns compare in SQL.
 */
export function deriveDateWindowState(
  date: string | null | undefined,
  today: string,
  windowDays: number = ALERT_DUE_SOON_WINDOW_DAYS,
): DateWindowState {
  assertRuleInputs(today, windowDays);
  if (!isPresent(date)) return "no-target-date";
  if (date < today) return "overdue";
  if (date <= addUtcDays(today, windowDays)) return "due-soon";
  return "later";
}

/**
 * The due state of a treatment on `today`, a `YYYY-MM-DD` UTC date. Phase 20 (G-16, D-09) switched this rule; the
 * first matching rule wins:
 * 1. not-tracked: the treatment is not applicable (not released, not Treat, or withdrawn);
 * 2. complete-or-closed: the Risk is closed, or its effective progress is Complete;
 * 3. no-target-date: no governing date (no resolve date and no target date);
 * 4. overdue: the governing date is before today;
 * 5. due-soon: the governing date is on or before today plus `windowDays`, inclusive at both ends;
 * 6. later.
 *
 * applyTreatmentDueStatePredicate below is this rule in SQL.
 */
export function deriveTreatmentDueState(
  facts: TreatmentTrackingFacts,
  today: string,
  windowDays: number = ALERT_DUE_SOON_WINDOW_DAYS,
): TreatmentDueState {
  assertRuleInputs(today, windowDays);
  if (!isTreatmentApplicable(facts)) return "not-tracked";
  if (isPresent(facts.closureDate) || effectiveTreatmentProgress(facts) === "Complete") return "complete-or-closed";
  return deriveDateWindowState(governingTreatmentDate(facts), today, windowDays);
}

/** The one method the predicates call. Both knex's builder and the Risk Register's QueryBuilder satisfy it. */
export type TreatmentDueStateQuery = { whereRaw: unknown };

function whereRaw(query: TreatmentDueStateQuery, ...args: [sql: string, bindings?: unknown[]]): void {
  (query.whereRaw as (...args: [sql: string, bindings?: unknown[]]) => unknown)(...args);
}

/*
 * The SQL fragments, on the outer query that aliases csrm_risks as `r`. Every fragment is a constant of this module and
 * every value a bound parameter.
 */

/** G-16: the one governing date, `treatmentResolveDate` with the `targetDate` fallback (governingTreatmentDate). */
export const TREATMENT_GOVERNING_DATE_SQL = "COALESCE(r.treatment_resolve_date, r.target_date)";

/** D-07: what a person last set, else the stored status when it is a progress value, else Not Started. */
export const TREATMENT_EFFECTIVE_PROGRESS_SQL =
  "COALESCE(r.treatment_progress, CASE WHEN r.treatment_status IN ('Not Started','In Progress','Complete') THEN r.treatment_status ELSE 'Not Started' END)";

/*
 * The released branch of the Risk Register's scope (11-14's applyReleasedParent: an approved parent with an approval
 * date and an approver), as one SQL expression so the derived status can be selected, sorted and counted. The parity
 * test (treatment-due-state-parity.integration.test.ts) proves it equals the register's stage.
 */
export const RELEASED_PARENT_SQL = "EXISTS (SELECT 1 FROM csrm_risks_assessment_lnk AS tds_link"
  + " JOIN csrm_assessments AS tds_parent ON tds_parent.id = tds_link.csrm_assessment_id"
  + " WHERE tds_link.csrm_risk_id = r.id AND tds_parent.assessment_status = 'approved'"
  + " AND tds_parent.approval_date IS NOT NULL"
  + " AND EXISTS (SELECT 1 FROM csrm_assessments_approved_by_lnk AS tds_approver"
  + " WHERE tds_approver.csrm_assessment_id = tds_parent.id))";

/** isTreatmentApplicable in SQL: released, Treat and not withdrawn, open or closed. */
export const TREATMENT_APPLICABLE_SQL = `(${RELEASED_PARENT_SQL} AND r.treatment_action = 'Treat' AND r.withdrawn_at IS NULL)`;

/** Its negation, written out so a NULL action or a NULL comparison never drops a Risk from `not-tracked`. */
const TREATMENT_NOT_APPLICABLE_SQL =
  `(NOT ${RELEASED_PARENT_SQL} OR r.treatment_action IS NULL OR r.treatment_action <> 'Treat' OR r.withdrawn_at IS NOT NULL)`;

const CLOSED_OR_COMPLETE_SQL = `(r.closure_date IS NOT NULL OR ${TREATMENT_EFFECTIVE_PROGRESS_SQL} = 'Complete')`;
const OPEN_INCOMPLETE_SQL = `(r.closure_date IS NULL AND ${TREATMENT_EFFECTIVE_PROGRESS_SQL} <> 'Complete')`;

/**
 * deriveTreatmentStatus (treatment-facts.ts) in SQL, with one bound parameter, `today`: the stored status when the
 * treatment is not applicable; on a closed Risk the stored status, or its effective progress when none is stored;
 * Complete on Complete progress; Overdue when the governing date is before today; else the effective progress.
 */
export const TREATMENT_DERIVED_STATUS_SQL = `(CASE WHEN ${TREATMENT_NOT_APPLICABLE_SQL} THEN r.treatment_status`
  + ` WHEN r.closure_date IS NOT NULL THEN COALESCE(r.treatment_status, ${TREATMENT_EFFECTIVE_PROGRESS_SQL})`
  + ` WHEN ${TREATMENT_EFFECTIVE_PROGRESS_SQL} = 'Complete' THEN 'Complete'`
  + ` WHEN ${TREATMENT_GOVERNING_DATE_SQL} < ? THEN 'Overdue'`
  + ` ELSE ${TREATMENT_EFFECTIVE_PROGRESS_SQL} END)`;

/** Narrows `query` to the Risks whose treatment is applicable (isTreatmentApplicable). */
export function applyTreatmentApplicablePredicate<T extends TreatmentDueStateQuery>(query: T): T {
  whereRaw(query, TREATMENT_APPLICABLE_SQL);
  return query;
}

/**
 * deriveTreatmentDueState in SQL, for a list or a count: narrows `query` (which aliases csrm_risks as `r`) to the Risks
 * whose treatment is in `state` on `today`. Each branch matches one rule of deriveTreatmentDueState, in its order:
 * not-tracked is the treatment that is not applicable; every other state starts from the applicable conjunct, then
 * complete-or-closed is the closed or complete one, and the four date states start from the open, incomplete one and
 * read the governing date (TREATMENT_GOVERNING_DATE_SQL). `today` and the window end bind as `YYYY-MM-DD` strings.
 */
export function applyTreatmentDueStatePredicate<T extends TreatmentDueStateQuery>(
  query: T,
  state: TreatmentDueState,
  options: { today: string; windowDays?: number },
): T {
  const { today, windowDays = ALERT_DUE_SOON_WINDOW_DAYS } = options;
  assertRuleInputs(today, windowDays);
  if (!TREATMENT_DUE_STATES.includes(state)) throw new RangeError("state must be a treatment due state.");
  if (state === "not-tracked") {
    whereRaw(query, TREATMENT_NOT_APPLICABLE_SQL);
    return query;
  }
  applyTreatmentApplicablePredicate(query);
  if (state === "complete-or-closed") {
    whereRaw(query, CLOSED_OR_COMPLETE_SQL);
    return query;
  }
  whereRaw(query, OPEN_INCOMPLETE_SQL);
  const date = TREATMENT_GOVERNING_DATE_SQL;
  const windowEnd = addUtcDays(today, windowDays);
  if (state === "no-target-date") whereRaw(query, `${date} IS NULL`);
  else if (state === "overdue") whereRaw(query, `${date} < ?`, [today]);
  else if (state === "due-soon") whereRaw(query, `(${date} >= ? AND ${date} <= ?)`, [today, windowEnd]);
  else whereRaw(query, `${date} > ?`, [windowEnd]);
  return query;
}

/**
 * deriveTreatmentStatus in SQL, for the register's treatmentStatus filter and every count by status: narrows `query`
 * to the Risks whose derived status is `status` on `today`, or, for `none`, whose derived status is null or off the
 * published vocabulary (Phase 11 D-35's `none`, as the reports' notProvided counts it).
 */
export function applyTreatmentStatusPredicate<T extends TreatmentDueStateQuery>(
  query: T,
  status: TreatmentStatusFilter,
  options: { today: string },
): T {
  const { today } = options;
  assertRuleInputs(today, 0);
  if (!TREATMENT_STATUS_FILTER_VALUES.includes(status)) throw new RangeError("status must be a treatment status filter.");
  if (status === "none") {
    whereRaw(query,
      `(${TREATMENT_DERIVED_STATUS_SQL} IS NULL OR ${TREATMENT_DERIVED_STATUS_SQL} NOT IN (?, ?, ?, ?))`,
      [today, today, ...PUBLISHED_TREATMENT_STATUSES],
    );
    return query;
  }
  whereRaw(query, `${TREATMENT_DERIVED_STATUS_SQL} = ?`, [today, status]);
  return query;
}
