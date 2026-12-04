/*
 * The one write path to a released risk (Phase 20 D-05, D-06; 18-REVIEW BB-03; research §R3, §R9).
 *
 * Every post-release act and the scheduled run change a released risk through `withReleasedRiskMutation`, and nothing
 * else does: every pre-release write path keeps refusing a released assessment with ASSESSMENT_NOT_MUTABLE. The wrapper
 * takes BB-03's lock order, the order `withMutableAssessmentMutation` takes:
 *
 *   1. before any lock, read the risk's assessment and that assessment's request (documentIds only): a missing risk is
 *      404, and a risk with no assessment or request the broken record's 409 ASSESSMENT_RECORD_UNAVAILABLE;
 *   2. `withRequestLock` on the request (its in-process tail and its row lock), unless the caller already holds it
 *      (`requestLock: "held"`; nesting `withRequestLock` for one request waits on its own tail forever);
 *   3. `withAssessmentLock` on the assessment (its queue and its row lock);
 *   4. `forUpdate` on the risk row, bound to the same transaction;
 *   5. under the locks, the risk's assessment and that assessment's request read again: a moved one is 409
 *      ASSESSMENT_CHANGED, with nothing written;
 *   6. the risk loaded with its control implementations; an unreleased one refused (RISK_NOT_RELEASED, a last guard:
 *      each act decides its refusals first);
 *   7. `ensureReleaseBaseline`: one `release-baseline` history row before the first change to that risk, never a second;
 *   8. `mutate`, in the same transaction.
 *
 * So request → assessment → risk, and the baseline and the change commit or roll back together. Work queued with
 * `afterCommit` runs only once the transaction has committed, never after a rollback. The wrapper applies no
 * editability guard: the assessment is released.
 */
import { withRequestLock } from "../../api/csrm-assessment-request/services/request-lock";
import { AssessmentWorkflowError, withAssessmentLock, type AssessmentMutationStrapi } from "../../api/csrm-assessment/services/assessment-workflow";
import { isReleasedAssessment } from "../../api/csrm-assessment/services/released-assessment-read";
import { recordRiskHistory } from "../../api/csrm-risk-history-event/services/risk-history";
import { utcToday } from "../insights/utc-date";
import { buildReleaseBaselineChanges, type RiskHistorySource } from "../risk-history-changes";
import { RELEASE_TRACKED_RISK_FIELDS } from "./release-baseline-overlay";

export {
  loadReleaseBaselineOfRisk,
  loadReleaseBaselines,
  overlayReleaseBaseline,
  overlayReleaseBaselineControls,
  overlayReleaseBaselines,
  RELEASE_TRACKED_CONTROL_FIELDS,
  RELEASE_TRACKED_RISK_FIELDS,
  type ReleaseTrackedControlField,
  type ReleaseTrackedRiskField,
} from "./release-baseline-overlay";

const RISK_UID = "api::csrm-risk.csrm-risk";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentIdOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

/** The wrapper's own refusal: the risk is not released (a writer bug or a race, since each act decides first). */
export class ReleasedRiskMutationError extends Error {
  readonly status = 409;
  readonly reason = "RISK_NOT_RELEASED";
  constructor() {
    super("CSRM Risk is not released.");
    this.name = "ReleasedRiskMutationError";
  }
}

/** Who changes the released risk: a person, or nobody for the scheduled run. */
export type ReleasedRiskActor = Readonly<{ documentId: string }>;

export type ReleasedRiskMutationSource = Extract<RiskHistorySource, "post-release" | "scheduled-run">;

/** What `mutate` gets, inside the transaction under the three locks. */
export type ReleasedRiskMutationContext = Readonly<{
  /** The risk as loaded under its row lock, with its control implementations and its tracked people. */
  risk: RecordValue;
  /** The released assessment, loaded through the release relation set under its row lock. */
  assessment: RecordValue;
  trx: unknown;
  /** Queues `work` to run once the transaction has committed; it never runs after a rollback. */
  afterCommit: (work: () => Promise<void> | void) => void;
  /** Today's UTC calendar date at `now`. */
  today: string;
}>;

type WrapperStrapi = AssessmentMutationStrapi;

/** The risk as a post-release write and its baseline read it: every tracked relation and its control implementations. */
const RELEASED_RISK_POPULATE = Object.freeze({
  assessment: { fields: ["documentId"] },
  treatmentOwner: true,
  treatmentCompletedBy: true,
  closedBy: true,
  controlImplementations: true,
});

/** The risk's assessment and that assessment's request, by documentId, or the refusal for a missing or broken record. */
async function riskParents(strapi: WrapperStrapi, riskDocumentId: string): Promise<{ assessmentDocumentId: string; requestDocumentId: string }> {
  const risk = await strapi.documents(RISK_UID).findOne({ documentId: riskDocumentId, fields: ["documentId"], populate: { assessment: { fields: ["documentId"] } } });
  if (!risk) throw new AssessmentWorkflowError(404, "CSRM Risk was not found.");
  const assessmentDocumentId = documentIdOf(risk.assessment);
  if (!assessmentDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk record is unavailable.", "ASSESSMENT_RECORD_UNAVAILABLE");
  const assessment = await strapi.documents(ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  const requestDocumentId = documentIdOf(assessment?.assessmentRequest);
  if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk record is unavailable.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return { assessmentDocumentId, requestDocumentId };
}

async function lockRisk(strapi: WrapperStrapi, riskDocumentId: string, trx: unknown): Promise<void> {
  const query = strapi.db.queryBuilder(RISK_UID);
  query.select(["id"]);
  query.where({ documentId: riskDocumentId });
  query.forUpdate();
  query.transacting(trx);
  await query.execute<unknown>();
}

/**
 * Writes the risk's one `release-baseline` row when it has none (D-06), in the caller's transaction, under the risk's
 * row lock (which serialises writers, so the check is safe). Returns true when it wrote one. The actor is null only for
 * the scheduled run, as `recordRiskHistory` requires.
 */
export async function ensureReleaseBaseline(strapi: unknown, input: Readonly<{
  risk: RecordValue;
  assessmentDocumentId: string;
  actor: ReleasedRiskActor | null;
  source: ReleasedRiskMutationSource;
  /** The change's time, so the baseline sorts before the change it precedes (default: now). */
  occurredAt?: Date;
}>): Promise<boolean> {
  const riskDocumentId = documentIdOf(input.risk);
  if (!riskDocumentId) throw new Error("CSRM release baseline needs the risk's documentId.");
  const existing = await (strapi as { documents: (uid: string) => { findFirst: (query: RecordValue) => Promise<RecordValue | null> } })
    .documents(HISTORY_UID)
    .findFirst({ filters: { kind: { $eq: "release-baseline" }, risk: { documentId: { $eq: riskDocumentId } } }, fields: ["documentId"] });
  if (existing) return false;
  const controlImplementations = Array.isArray(input.risk.controlImplementations) ? input.risk.controlImplementations : [];
  await recordRiskHistory(strapi, {
    kind: "release-baseline",
    riskDocumentId,
    assessmentDocumentId: input.assessmentDocumentId,
    actorDocumentId: input.actor?.documentId ?? null,
    sourceKind: input.source,
    ...(input.occurredAt ? { occurredAt: input.occurredAt } : {}),
    changes: buildReleaseBaselineChanges({ risk: input.risk, controlImplementations, fields: RELEASE_TRACKED_RISK_FIELDS }),
  });
  return true;
}

/**
 * Runs `mutate` on the released risk `riskDocumentId` under BB-03's locks, after its one baseline (see the header).
 * With `requestLock: "held"` the caller already holds the request's lock and owns its transaction's commit, so it
 * passes `afterCommit`, the queue its own commit drains; the wrapper then never runs queued work itself.
 */
export async function withReleasedRiskMutation<T>(input: Readonly<{
  strapi: unknown;
  riskDocumentId: string;
  actor: ReleasedRiskActor | null;
  source: ReleasedRiskMutationSource;
  now: Date;
  requestLock?: "held";
  afterCommit?: (work: () => Promise<void> | void) => void;
  mutate: (context: ReleasedRiskMutationContext) => Promise<T>;
}>): Promise<T> {
  const strapi = input.strapi as WrapperStrapi;
  if (typeof input.riskDocumentId !== "string" || input.riskDocumentId.length === 0) {
    throw new AssessmentWorkflowError(400, "CSRM Risk identifier is invalid.");
  }
  if ((input.source === "scheduled-run") !== (input.actor === null)) throw new Error("CSRM post-release actor and source disagree.");
  if (input.requestLock === "held" && !input.afterCommit) throw new Error("CSRM post-release write under a held lock needs the caller's afterCommit.");
  const { assessmentDocumentId, requestDocumentId } = await riskParents(strapi, input.riskDocumentId);
  const queued: Array<() => Promise<void> | void> = [];
  const afterCommit = input.afterCommit ?? ((work: () => Promise<void> | void) => { queued.push(work); });

  const underLocks = () => withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    await lockRisk(strapi, input.riskDocumentId, trx);
    // BB-03: the request locked first is still this assessment's, and the risk is still this assessment's.
    if (documentIdOf(assessment.assessmentRequest) !== requestDocumentId) {
      throw new AssessmentWorkflowError(409, "CSRM Risk record changed.", "ASSESSMENT_CHANGED");
    }
    const risk = await strapi.documents(RISK_UID).findOne({ documentId: input.riskDocumentId, populate: RELEASED_RISK_POPULATE });
    if (!risk) throw new AssessmentWorkflowError(404, "CSRM Risk was not found.");
    if (documentIdOf(risk.assessment) !== assessmentDocumentId) {
      throw new AssessmentWorkflowError(409, "CSRM Risk record changed.", "ASSESSMENT_CHANGED");
    }
    if (!isReleasedAssessment(assessment)) throw new ReleasedRiskMutationError();
    await ensureReleaseBaseline(strapi, { risk, assessmentDocumentId, actor: input.actor, source: input.source, occurredAt: input.now });
    return input.mutate({ risk, assessment, trx, afterCommit, today: utcToday(input.now) });
  });

  if (input.requestLock === "held") return underLocks();
  const result = await withRequestLock(strapi, requestDocumentId, () => underLocks());
  // Committed: withRequestLock has returned, so the transaction is done. A throw above skips this, so a rollback runs nothing.
  for (const work of queued) await work();
  return result;
}

/**
 * Runs `work` under BB-03's locks on a risk (steps 1 to 5 of the header: the request, the assessment, the risk's row,
 * then both parents read again), with no baseline, no write and no released check of its own. The reminder run
 * re-derives a risk's reminders under them (record 2, "The Run"; 20-review BT-13), so an act that moves the risk's
 * facts commits either before the run's read or after its claim, never between them. Nested `strapi.db.transaction`
 * calls inside `work` join this transaction, and their commit callbacks run when it commits.
 */
export async function withReleasedRiskLocks<T>(strapiInput: unknown, riskDocumentId: string, work: (trx: unknown) => Promise<T>): Promise<T> {
  const strapi = strapiInput as WrapperStrapi;
  const { assessmentDocumentId, requestDocumentId } = await riskParents(strapi, riskDocumentId);
  return withRequestLock(strapi, requestDocumentId, () => withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    await lockRisk(strapi, riskDocumentId, trx);
    if (documentIdOf(assessment.assessmentRequest) !== requestDocumentId) {
      throw new AssessmentWorkflowError(409, "CSRM Risk record changed.", "ASSESSMENT_CHANGED");
    }
    const risk = await strapi.documents(RISK_UID).findOne({ documentId: riskDocumentId, fields: ["documentId"], populate: { assessment: { fields: ["documentId"] } } });
    if (!risk) throw new AssessmentWorkflowError(404, "CSRM Risk was not found.");
    if (documentIdOf(risk.assessment) !== assessmentDocumentId) {
      throw new AssessmentWorkflowError(409, "CSRM Risk record changed.", "ASSESSMENT_CHANGED");
    }
    return work(trx);
  }));
}
