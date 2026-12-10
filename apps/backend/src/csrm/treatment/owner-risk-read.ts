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
const USER_UID = "api::idambox-user.idambox-user";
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

type Docs = { findOne: (q: RecordValue) => Promise<RecordValue | null>; findMany: (q: RecordValue) => Promise<RecordValue[]>; count: (q: RecordValue) => Promise<number> };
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
  /**
   * 22-26 (ruling 11; follow-up item 4; 20 D-17): who reviews now, the first person the review act admits under the
   * current appetite (decisionReviewActFacts' allowed, risk owner before executive approver) and the part they hold on the
   * risk, so the page names the person the act admits; both null when nobody can review.
   */
  reviewerPart: DecisionReviewerPart | null;
  reviewerName: string | null;
  /**
   * 22-09 (ruling 12; follow-up item 7): the risk's decision-reviewed rows after the latest (which is lastConfirmation),
   * newest first and at most EARLIER_REVIEWS_LIMIT, and the count of all of them.
   */
  earlierReviews: EarlierDecisionReview[];
  earlierReviewCount: number;
}>;

/** One earlier decision review: `exception` when the row moved the exemption review date (an exception renewed, WR-02). */
export type EarlierDecisionReview = Readonly<{
  outcome: "confirmed" | "not-confirmed";
  exception: boolean;
  reviewer: { documentId: string; displayName: string | null } | null;
  part: DecisionReviewerPart;
  reviewedAt: string;
  rationale: string | null;
}>;

export const EARLIER_REVIEWS_LIMIT = 50;

/* A decision-reviewed row as an earlier review; a row whose outcome, part or time does not read is not served. */
function earlierReviewOf(row: RecordValue): EarlierDecisionReview | null {
  const changes = isRecord(row.changes) ? row.changes : null;
  const fields = changes && Array.isArray(changes.fields) ? changes.fields.filter(isRecord) : [];
  const outcome = fields.find((field) => field.field === "decisionReviewOutcome")?.to;
  const part = changes?.actorPart;
  const reviewedAt = instant(row.occurredAt);
  if ((outcome !== "confirmed" && outcome !== "not-confirmed") || (part !== "risk-owner" && part !== "executive-approver") || reviewedAt === null) return null;
  return {
    outcome, exception: fields.some((field) => field.field === "exemptionReviewDate"), reviewer: personOf(row.actor), part, reviewedAt,
    rationale: text(row.reason),
  };
}

export type DecisionReviewerPart = "risk-owner" | "executive-approver";

/**
 * The decision review's date and state from the risk and its completing-act facts, with no read: what a list of many
 * risks projects in memory (my-risks-repository), and the part of projectDecisionReview that is not its history row.
 * `reviewerMissing` is the review act's fact (22-26); a list reads its reviewer from the risk's links alone, so passes none.
 */
export function decisionReviewDateAndState(
  loaded: Pick<LoadedRiskPeople, "released">, risk: RecordValue, completing: Readonly<{ reviewDate: string | null; hasRows: boolean }>, today: string,
  reviewerMissing = false,
): { date: string | null; state: DecisionReviewState } {
  const date = decisionReviewDate({
    decisionReviewDate: dateOnly(risk.decisionReviewDate), completingActReviewDate: completing.reviewDate, isExempted: risk.isExempted === true,
    exemptionReviewDate: (risk.exemptionReviewDate as string | Date | null) ?? null, hasDecisionRows: completing.hasRows,
  });
  const state = decisionReviewState({
    released: loaded.released, withdrawn: instant(risk.withdrawnAt) !== null, closureDate: dateOnly(risk.closureDate), treatmentAction: text(risk.treatmentAction),
    isExempted: risk.isExempted === true, reviewDate: date, outcome: text(risk.decisionReviewOutcome), reviewerMissing,
  }, today);
  return { date, state };
}

/**
 * The decision review as the owner page and the register's detail show it, or null when none applies. `facts` are the
 * review act's own (decisionReviewActFacts, computed once per read and shared with the served acts), so the reviewer
 * named and the reviewer the act admits cannot differ (20 D-17; T-22-26a). A rated risk nobody can review reads
 * reviewer-missing, as the act refuses it; an unrated one keeps its date's state, as the register's filters read it.
 */
export async function projectDecisionReview(strapi: unknown, loaded: LoadedRiskPeople, risk: RecordValue, today: string, facts: DecisionReviewActFacts): Promise<OwnerDecisionReview | null> {
  const completing = await completingActFacts(strapi, loaded.riskDocumentId);
  const { date, state } = decisionReviewDateAndState(loaded, risk, completing, today, facts.rating !== null && facts.reviewerMissing);
  if (state === "not-applicable") return null;
  const reviewed = { risk: { documentId: { $eq: loaded.riskDocumentId } }, kind: { $eq: "decision-reviewed" } };
  // 22-09 (ruling 12; follow-up item 7): the latest row and the earlier ones in one read, then the count of all of them.
  const [last, ...earlier] = await docs(strapi, HISTORY_UID).findMany({
    filters: reviewed, sort: ["occurredAt:desc", "id:desc"], limit: 1 + EARLIER_REVIEWS_LIMIT, populate: { actor: { fields: ["documentId", "displayName"] } },
  });
  const earlierReviewCount = last ? Math.max(0, await docs(strapi, HISTORY_UID).count({ filters: reviewed }) - 1) : 0;
  const outcome = last && isRecord(last.changes) && Array.isArray(last.changes.fields)
    ? (last.changes.fields as RecordValue[]).find((field) => field.field === "decisionReviewOutcome")?.to as string | null ?? null
    : null;
  const reviewer = await servedReviewerOf(strapi, loaded, facts);
  return {
    date, state, outcome: text(risk.decisionReviewOutcome),
    opensOn: date ? decisionReviewOpensOn(date) : null,
    intervalMonths: isRiskRating(risk.residualRating) ? reviewIntervalMonths(risk.residualRating) : null,
    lastConfirmation: last ? { by: personOf(last.actor), at: instant(last.occurredAt) ?? "", outcome } : null,
    reviewerPart: reviewer.part, reviewerName: reviewer.name,
    earlierReviews: earlier.flatMap((row) => { const entry = earlierReviewOf(row); return entry ? [entry] : []; }),
    earlierReviewCount,
  };
}

/**
 * The reviewer the act admits first (allowed is in decisionReviewers' order: the risk owner, then the executive
 * approver) and the part they hold: the risk owner when they are the risk's risk owner, else the executive approver. So
 * a Low risk whose risk owner is no longer eligible names the executive approver who can act. None when nobody can.
 */
async function servedReviewerOf(strapi: unknown, loaded: LoadedRiskPeople, facts: DecisionReviewActFacts): Promise<{ part: DecisionReviewerPart | null; name: string | null }> {
  const [first] = facts.allowed;
  if (facts.reviewerMissing || first === undefined) return { part: null, name: null };
  const user = await docs(strapi, USER_UID).findOne({ documentId: first, fields: ["documentId", "displayName"] });
  return { part: first === loaded.people.riskOwner ? "risk-owner" : "executive-approver", name: text(user?.displayName) };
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
    populate: {
      ...ASSESSMENT_RISK_LIST_POPULATE, executiveApprover: true, treatmentCompletedBy: true, closedBy: true,
      controlImplementations: { populate: { control: true, controlOwner: true } }, riskType: { fields: ["documentId", "name", "isActive"] },
    },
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
  // 20 D-17 (WT-01; 22-26): the review act's facts, read once, decide both the served acts and the served reviewer.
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
    // 22-09 (ruling 12; follow-up item 6): the risk's category, Risk Type and mitigation controls, beside `risk`.
    ...projectOwnerRiskFacts(risk),
    tracking: await projectTrackingFacts(input.strapi, loaded, review, today),
    notes: notes.map((note) => ({
      id: String(note.documentId), text: String(note.reason ?? ""), author: personOf(note.actor),
      authorPart: isRecord(note.changes) && typeof note.changes.actorPart === "string" ? note.changes.actorPart : "security-analyst",
      notedAt: instant(note.occurredAt) ?? "",
    })),
    decisionReview: await projectDecisionReview(input.strapi, loaded, review, today, reviewFacts),
    residualReview: residual ? { reviewedBy: personOf(residual.actor), reviewedAt: instant(residual.occurredAt), rationale: text(residual.reason) } : null,
    closure: closedOn ? { closedOn, closedBy: personOf(review.closedBy), reason: text(review.closureReason) } : null,
    allowedActs,
  };
}

/*
 * 22-09 (ruling 12; follow-up item 6): what the owner page shows of the risk beyond the participant projection: its
 * category, its Risk Type with its active flag (a retired type stays on the risk that holds it) and one entry per
 * control implementation with the control's label, owner, status and dates, ordered by label. Effectiveness, evidence
 * and the review date are the analyst's and never served here.
 */
export function projectOwnerRiskFacts(risk: RecordValue): { category: string | null; riskType: { id: string; name: string; isActive: boolean } | null; mitigationControls: OwnerMitigationControl[] } {
  const type = isRecord(risk.riskType) && typeof risk.riskType.documentId === "string" ? risk.riskType : null;
  const implementations = Array.isArray(risk.controlImplementations) ? risk.controlImplementations.filter(isRecord) : [];
  const mitigationControls = implementations.flatMap((implementation): OwnerMitigationControl[] => {
    const control = isRecord(implementation.control) && typeof implementation.control.documentId === "string" ? implementation.control : null;
    if (typeof implementation.documentId !== "string" || !control) return [];
    return [{
      id: implementation.documentId,
      control: { id: String(control.documentId), label: controlLabel(control) },
      controlOwner: personOf(implementation.controlOwner),
      status: CONTROL_STATUSES.includes(implementation.controlStatus as never) ? implementation.controlStatus as OwnerMitigationControl["status"] : null,
      implementationDueDate: dateOnly(implementation.implementationDueDate),
      implementedDate: dateOnly(implementation.implementedDate),
    }];
  }).sort((left, right) => left.control.label.localeCompare(right.control.label, "en-AU") || left.id.localeCompare(right.id));
  return {
    category: text(risk.riskCategory),
    riskType: type ? { id: String(type.documentId), name: typeof type.name === "string" ? type.name : "", isActive: type.isActive !== false } : null,
    mitigationControls,
  };
}

const CONTROL_STATUSES = ["Existing", "Planned", "Implemented", "Retired"] as const;

export type OwnerMitigationControl = {
  id: string;
  control: { id: string; label: string };
  controlOwner: { documentId: string; displayName: string | null } | null;
  status: (typeof CONTROL_STATUSES)[number] | null;
  implementationDueDate: string | null;
  implementedDate: string | null;
};

/*
 * The control label rule (10-UI-SPEC §16.1, the web's control-label.ts): the number, then the name without a leading
 * copy of the number (joined by a spaced dash, a spaced middle dot or a colon), else the framework, else the number alone.
 */
function controlLabel(control: RecordValue): string {
  const number = typeof control.controlNumber === "string" ? control.controlNumber.trim() : "";
  let title = typeof control.name === "string" ? control.name.trim() : "";
  if (number.length > 0) {
    const prefix = new RegExp(`^${number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s+[—–-]\\s*|\\s+·\\s*|\\s*:\\s*)`, "u");
    title = title.replace(prefix, "").trim();
  }
  if (title.length > 0 && title !== number) return `${number} · ${title}`;
  const framework = typeof control.framework === "string" ? control.framework.trim() : "";
  return framework ? `${number} · ${framework}` : number;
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
  // 20 D-17 (WT-01; 22-26): the review act's facts, read once, decide both the served acts and the served reviewer.
  const reviewFacts = await decisionReviewActFacts(input.strapi, loaded, review, today);
  return {
    tracking: await projectTrackingFacts(input.strapi, loaded, review, today),
    decisionReview: await projectDecisionReview(input.strapi, loaded, review, today, reviewFacts),
    residualReview: residual ? { reviewedBy: personOf(residual.actor), reviewedAt: instant(residual.occurredAt), rationale: text(residual.reason) } : null,
    closure: closedOn ? { closedOn, closedBy: personOf(review.closedBy), reason: text(review.closureReason) } : null,
    allowedActs: allowedRiskActs({
      parts, isHumanAnalyst: viewer.isHumanAnalyst, raisedRequest,
      state: riskActStateOf(loaded, review, { facts: reviewFacts, viewerDocumentId: viewer.documentId }),
    }),
    withheldReason: viewer.isHumanAnalyst ? analystActWithholding({ raisedRequest, parts }) : null,
  };
}
