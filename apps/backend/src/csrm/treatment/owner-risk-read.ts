/*
 * The owner risk read (Phase 20 D-19 to D-21; record 1, "Owner Reads"): one released risk as a person holding a part on
 * it reads it, from the living record. Refusals, in record 1's order (404, 403, 400, 409): a missing or unreadable risk
 * 404 (the missing record's answer); a reader who holds no part 403 NOT_RISK_PERSON; an unreleased risk 409
 * RISK_NOT_RELEASED. The answer holds the
 * participant risk projection with its decision block, the tracking facts, the notes, the decision review, the latest
 * residual review, the closure and the acts the server allows the viewer. projectTrackingFacts and projectDecisionReview
 * are exported for the register's risk detail.
 */
import { loadAcceptanceReadFacts } from "../../api/csrm-assessment/services/acceptance-rounds";
import { ASSESSMENT_RISK_LIST_POPULATE, projectParticipantRiskWithDecision } from "../../api/csrm-assessment/services/assessment-scope";
import { readRiskHistory, type RiskHistoryEventView } from "../../api/csrm-risk-history-event/services/risk-history";
import { utcToday } from "../insights/utc-date";
import { isRiskRating, reviewIntervalMonths } from "../risk-scale";
import { completingActFacts, loadReviewRisk } from "./analyst-acts";
import { decisionReviewDate, decisionReviewOpensOn, decisionReviewState, type DecisionReviewState } from "./decision-review";
import { decisionReviewActFacts, type DecisionReviewActFacts } from "./decision-review-act";
import { allowedRiskActs, analystActWithholding, riskPartsOf, type AnalystWithholding, type RiskAct, type RiskActState, type RiskPart } from "./risk-people";
import { canReadRisk, loadRiskPeople, viewerFromState, type LoadedRiskPeople, type RiskViewer } from "./risk-people-repository";
import { effectiveTreatmentProgress, isTreatmentApplicable, isTreatmentTracked } from "./treatment-facts";
import { projectTreatmentTracking, TreatmentActError, type TreatmentTracking } from "./treatment-acts";

const RISK_UID = "api::csrm-risk.csrm-risk";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const NOTES_LIMIT = 200;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
function dateOnly(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}
function instant(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "string" || value === "") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
function personOf(value: unknown) {
  return isRecord(value) && typeof value.documentId === "string" ? { documentId: value.documentId, displayName: text(value.displayName) } : null;
}

type Docs = { findOne: (q: RecordValue) => Promise<RecordValue | null>; findMany: (q: RecordValue) => Promise<RecordValue[]> };
const docs = (strapi: unknown, uid: string) => (strapi as { documents: (uid: string) => Docs }).documents(uid);

/** The tracking facts of a released risk, as the owner page and the register's detail show them. */
export function projectTrackingFacts(strapi: unknown, loaded: LoadedRiskPeople, risk: RecordValue, today: string): Promise<TreatmentTracking> {
  return projectTreatmentTracking(strapi, { loaded, risk, today });
}

export type OwnerDecisionReview = Readonly<{
  date: string | null;
  state: DecisionReviewState;
  outcome: string | null;
  opensOn: string | null;
  intervalMonths: number | null;
  lastConfirmation: { by: { documentId: string; displayName: string | null } | null; at: string; outcome: string | null } | null;
}>;

/** The decision review as the owner page and the register's detail show it, or null when none applies. */
/**
 * The decision review's date and state from the risk and its completing-act facts, with no read: what a list of many
 * risks projects in memory (my-risks-repository), and the part of projectDecisionReview that is not its history row.
 */
export function decisionReviewDateAndState(
  loaded: Pick<LoadedRiskPeople, "released">, risk: RecordValue, completing: Readonly<{ reviewDate: string | null; hasRows: boolean }>, today: string,
): { date: string | null; state: DecisionReviewState } {
  const date = decisionReviewDate({
    decisionReviewDate: dateOnly(risk.decisionReviewDate), completingActReviewDate: completing.reviewDate, isExempted: risk.isExempted === true,
    exemptionReviewDate: (risk.exemptionReviewDate as string | Date | null) ?? null, hasDecisionRows: completing.hasRows,
  });
  const state = decisionReviewState({
    released: loaded.released, withdrawn: instant(risk.withdrawnAt) !== null, closureDate: dateOnly(risk.closureDate), treatmentAction: text(risk.treatmentAction),
    isExempted: risk.isExempted === true, reviewDate: date, outcome: text(risk.decisionReviewOutcome), reviewerMissing: false,
  }, today);
  return { date, state };
}

export async function projectDecisionReview(strapi: unknown, loaded: LoadedRiskPeople, risk: RecordValue, today: string): Promise<OwnerDecisionReview | null> {
  const completing = await completingActFacts(strapi, loaded.riskDocumentId);
  const { date, state } = decisionReviewDateAndState(loaded, risk, completing, today);
  if (state === "not-applicable") return null;
  const [last] = await docs(strapi, HISTORY_UID).findMany({
    filters: { risk: { documentId: { $eq: loaded.riskDocumentId } }, kind: { $eq: "decision-reviewed" } },
    sort: ["occurredAt:desc", "id:desc"], limit: 1, populate: { actor: { fields: ["documentId", "displayName"] } },
  });
  const outcome = last && isRecord(last.changes) && Array.isArray(last.changes.fields)
    ? (last.changes.fields as RecordValue[]).find((field) => field.field === "decisionReviewOutcome")?.to as string | null ?? null
    : null;
  return {
    date, state, outcome: text(risk.decisionReviewOutcome),
    opensOn: date ? decisionReviewOpensOn(date) : null,
    intervalMonths: isRiskRating(risk.residualRating) ? reviewIntervalMonths(risk.residualRating) : null,
    lastConfirmation: last ? { by: personOf(last.actor), at: instant(last.occurredAt) ?? "", outcome } : null,
  };
}

/**
 * The facts the served acts are decided on, as the acts themselves decide them (X-62: the web draws only the served
 * acts): the effective progress (D-07, BT-03), so an earlier release stored Complete is offered reopening and never
 * progress or completion; and the decision review's facts from the act's own rule (WT-01), so its reviewer is offered
 * review-decision once the review is open. The completer's Undo is offered by the completion's answer, never here.
 */
export function riskActStateOf(loaded: LoadedRiskPeople, risk: RecordValue, review: Readonly<{ facts: DecisionReviewActFacts; viewerDocumentId: string | null }>): RiskActState {
  const facts = { released: loaded.released, treatmentAction: text(risk.treatmentAction), withdrawnAt: instant(risk.withdrawnAt), closureDate: dateOnly(risk.closureDate) };
  const viewer = review.viewerDocumentId;
  return {
    released: loaded.released, withdrawn: loaded.withdrawn, applicable: isTreatmentApplicable(facts), tracked: isTreatmentTracked(facts), closed: facts.closureDate !== null,
    complete: effectiveTreatmentProgress({ treatmentProgress: text(risk.treatmentProgress), treatmentStatus: text(risk.treatmentStatus) }) === "Complete",
    completedByViewerWithinUndo: false, reviewable: review.facts.reviewable, viewerIsReviewer: viewer !== null && review.facts.allowed.includes(viewer),
    reviewApplicable: review.facts.applicable, reviewerMissing: review.facts.reviewerMissing,
  };
}

/** Readable, holding a part and released, or the refusal in record 1's order (404, 403, 409). */
export async function admitOwner(strapi: unknown, state: unknown, riskDocumentId: string): Promise<{ viewer: RiskViewer; loaded: LoadedRiskPeople; parts: RiskPart[] }> {
  const viewer = viewerFromState(state);
  const loaded = await loadRiskPeople(strapi, riskDocumentId);
  if (!loaded || !canReadRisk(viewer, loaded) || loaded.withdrawn) throw new TreatmentActError(404, "Not Found");
  const parts = riskPartsOf(viewer.documentId, loaded.people);
  if (parts.length === 0) throw new TreatmentActError(403, "CSRM Risk is not yours to track.", "NOT_RISK_PERSON");
  if (!loaded.released) throw new TreatmentActError(409, "CSRM Risk is not released.", "RISK_NOT_RELEASED");
  return { viewer, loaded, parts };
}

export type OwnerRiskDetail = RecordValue;

/** GET /v1/my_risks/{riskId}. */
export async function readOwnerRisk(input: Readonly<{ strapi: unknown; state: unknown; riskDocumentId: string; now?: Date }>): Promise<OwnerRiskDetail> {
  const today = utcToday(input.now ?? new Date());
  const { viewer, loaded, parts } = await admitOwner(input.strapi, input.state, input.riskDocumentId);
  const risk = await docs(input.strapi, RISK_UID).findOne({
    documentId: input.riskDocumentId,
    populate: { ...ASSESSMENT_RISK_LIST_POPULATE, executiveApprover: true, treatmentCompletedBy: true, closedBy: true, controlImplementations: { populate: { control: true, controlOwner: true } } },
  });
  const review = await loadReviewRisk(input.strapi, input.riskDocumentId);
  if (!risk || !review) throw new TreatmentActError(404, "Not Found");
  const assessment = await docs(input.strapi, ASSESSMENT_UID).findOne({ documentId: loaded.assessmentDocumentId, fields: ["documentId", "assessmentNumber"], populate: { assessmentRequest: { fields: ["title"] } } });
  const acceptance = { facts: await loadAcceptanceReadFacts(input.strapi as never, loaded.assessmentDocumentId), viewerId: viewer.documentId as string };
  const projected = projectParticipantRiskWithDecision(risk, { beingPrepared: false, released: true, acceptance });
  // BT-10 (D-11): the newest NOTES_LIMIT notes, served oldest first, so a note written today always shows.
  const notes = (await docs(input.strapi, HISTORY_UID).findMany({
    filters: { risk: { documentId: { $eq: input.riskDocumentId } }, kind: { $eq: "progress-noted" } },
    sort: ["occurredAt:desc", "id:desc"], limit: NOTES_LIMIT, populate: { actor: { fields: ["documentId", "displayName"] } },
  })).reverse();
  const [residual] = await docs(input.strapi, HISTORY_UID).findMany({
    filters: { risk: { documentId: { $eq: input.riskDocumentId } }, kind: { $eq: "residual-reviewed" } },
    sort: ["occurredAt:desc", "id:desc"], limit: 1, populate: { actor: { fields: ["documentId", "displayName"] } },
  });
  const closedOn = dateOnly(review.closureDate);
  const reviewFacts = await decisionReviewActFacts(input.strapi, loaded, review, today);
  const allowedActs: RiskAct[] = allowedRiskActs({
    parts, isHumanAnalyst: viewer.isHumanAnalyst, raisedRequest: viewer.documentId === loaded.requestorDocumentId,
    state: riskActStateOf(loaded, review, { facts: reviewFacts, viewerDocumentId: viewer.documentId }),
  });
  return {
    id: input.riskDocumentId,
    riskNumber: text(risk.riskNumber),
    assessment: { id: loaded.assessmentDocumentId, assessmentNumber: text(assessment?.assessmentNumber) },
    request: { title: isRecord(assessment?.assessmentRequest) ? text((assessment?.assessmentRequest as RecordValue).title) : null },
    parts,
    risk: projected,
    tracking: await projectTrackingFacts(input.strapi, loaded, review, today),
    notes: notes.map((note) => ({
      id: String(note.documentId), text: String(note.reason ?? ""), author: personOf(note.actor),
      authorPart: isRecord(note.changes) && typeof note.changes.actorPart === "string" ? note.changes.actorPart : "security-analyst",
      notedAt: instant(note.occurredAt) ?? "",
    })),
    decisionReview: await projectDecisionReview(input.strapi, loaded, review, today),
    residualReview: residual ? { reviewedBy: personOf(residual.actor), reviewedAt: instant(residual.occurredAt), rationale: text(residual.reason) } : null,
    closure: closedOn ? { closedOn, closedBy: personOf(review.closedBy), reason: text(review.closureReason) } : null,
    allowedActs,
  };
}

/** GET /v1/my_risks/{riskId}/history: the rows after release, actors the reader may see named, others by part. */
export async function readOwnerRiskHistory(input: Readonly<{ strapi: unknown; state: unknown; riskDocumentId: string; page?: number; pageSize?: number }>): Promise<{ events: RiskHistoryEventView[]; pagination: RecordValue; recordedFrom: string | null }> {
  const { loaded } = await admitOwner(input.strapi, input.state, input.riskDocumentId);
  const visible = new Set<string>([loaded.requestorDocumentId, loaded.people.riskOwner, loaded.people.executiveApprover, loaded.people.treatmentOwner, ...loaded.people.controlOwners]
    .filter((id): id is string => typeof id === "string"));
  for (const risk of loaded.participation?.risks ?? []) if (risk.ownerId) visible.add(risk.ownerId);
  return readRiskHistory(input.strapi, {
    riskDocumentId: input.riskDocumentId, postReleaseOnly: true, actorVisible: (id) => visible.has(id),
    ...(input.page === undefined ? {} : { page: input.page }), ...(input.pageSize === undefined ? {} : { pageSize: input.pageSize }),
  });
}

/** The register detail's post-release block (20-10; D-13 to D-16; 20-UI-SPEC §7): null fields before release. */
export type AnalystPostRelease = Readonly<{
  tracking: TreatmentTracking | null;
  decisionReview: OwnerDecisionReview | null;
  residualReview: { reviewedBy: { documentId: string; displayName: string | null } | null; reviewedAt: string | null; rationale: string | null } | null;
  closure: { closedOn: string; closedBy: { documentId: string; displayName: string | null } | null; reason: string | null } | null;
  allowedActs: RiskAct[];
  withheldReason: AnalystWithholding | null;
}>;

export const NO_POST_RELEASE: AnalystPostRelease = Object.freeze({
  tracking: null, decisionReview: null, residualReview: null, closure: null, allowedActs: [], withheldReason: null,
});

/** The living state of a released risk as the analyst's register detail shows it, from the living record (D-06). */
export async function readAnalystPostRelease(input: Readonly<{ strapi: unknown; state: unknown; riskDocumentId: string; now?: Date }>): Promise<AnalystPostRelease> {
  const today = utcToday(input.now ?? new Date());
  const loaded = await loadRiskPeople(input.strapi, input.riskDocumentId);
  if (!loaded || !loaded.released) return NO_POST_RELEASE;
  const review = await loadReviewRisk(input.strapi, input.riskDocumentId);
  if (!review) return NO_POST_RELEASE;
  const viewer = viewerFromState(input.state);
  const parts = riskPartsOf(viewer.documentId, loaded.people);
  const raisedRequest = viewer.documentId !== null && viewer.documentId === loaded.requestorDocumentId;
  const [residual] = await docs(input.strapi, HISTORY_UID).findMany({
    filters: { risk: { documentId: { $eq: input.riskDocumentId } }, kind: { $eq: "residual-reviewed" } },
    sort: ["occurredAt:desc", "id:desc"], limit: 1, populate: { actor: { fields: ["documentId", "displayName"] } },
  });
  const closedOn = dateOnly(review.closureDate);
  return {
    tracking: await projectTrackingFacts(input.strapi, loaded, review, today),
    decisionReview: await projectDecisionReview(input.strapi, loaded, review, today),
    residualReview: residual ? { reviewedBy: personOf(residual.actor), reviewedAt: instant(residual.occurredAt), rationale: text(residual.reason) } : null,
    closure: closedOn ? { closedOn, closedBy: personOf(review.closedBy), reason: text(review.closureReason) } : null,
    allowedActs: allowedRiskActs({
      parts, isHumanAnalyst: viewer.isHumanAnalyst, raisedRequest,
      state: riskActStateOf(loaded, review, { facts: await decisionReviewActFacts(input.strapi, loaded, review, today), viewerDocumentId: viewer.documentId }),
    }),
    withheldReason: viewer.isHumanAnalyst ? analystActWithholding({ raisedRequest, parts }) : null,
  };
}
