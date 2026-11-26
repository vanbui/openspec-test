/*
 * Phase 17 response decisions (D-38 to D-43; docs/contract-gaps/phase-17-response-rounds.md "Decisions on Responses"
 * and "Write Discipline"). Once a round is closed, a human Security Analyst decides what the participants proposed:
 * the second line decides, the first line only proposes (D-04).
 *
 * - One batch, `POST /api/v1/risk_assessments/{assessmentId}/response_decisions`, of 1 to 200 decisions, each on one
 *   item: `accept`, `reject` or `restore` (Undo). It runs under Phase 13's request lock, then as ONE
 *   withMutableAssessmentMutation (the assessment serialisation, its transaction and the one editable guard: not
 *   editable, a round open, the actor a named owner; D-43), so every create, update and removal below joins that one
 *   mutation and transaction and none opens its own (W21). Any refusal throws, and the transaction rolls the whole
 *   batch back.
 * - Every item must be an item of a submitted response on this assessment, else 404 for the whole batch; then per item
 *   in order: a comment takes no decision (400); an item on a withdrawn Risk is 409 RISK_WITHDRAWN; an applied repeat
 *   is unchanged; a decided item and a different action other than `restore` is 409 RESPONSE_ITEM_DECIDED.
 * - Accept a proposed control: a library control is required (400). The values default to the proposal; a value the
 *   analyst changes is listed in `changed` and needs a reason (400). A library control already implemented on the Risk
 *   is 409 CONTROL_ALREADY_ON_RISK. The control implementation is created through the existing within-mutation
 *   creation path, never the outer operation (whose own mutation would wait on the queue this batch holds), with
 *   effectiveness defaulting to Not Assessed, and its history row names this item (source `response`). The item keeps
 *   the implementation and `acceptedFingerprint`, the SHA-256 of the implementation's writable snapshot.
 * - Accept a proposed owner: the nomination rules (an eligible person who is not the request's assigned analyst),
 *   through the inner Risk update, with source `response`; the item keeps the previous owner.
 * - Reject: a reason of 1 to 500 characters, which the participants read.
 * - Restore (Undo, D-39): an accepted control returns to undecided only while its implementation is unchanged (its
 *   fingerprint equals `acceptedFingerprint`), by removing it through the within-mutation removal; an accepted owner
 *   only while the Risk's owner is still the accepted one, by restoring the previous owner; a rejection always.
 *   Anything else is 409 RESPONSE_DECISION_UNDO_UNAVAILABLE.
 * - Every applied action appends one event to the item's `decisionLog` (at most 50; a restore that would leave no room
 *   for the next decision is refused). The accepted-edit transition runs once per batch whose content changed (an
 *   accept, or the restore of an accept); rejections and their restores take none (D-42).
 * - Withdrawal (D-40): `lapseUndecidedItemsForRisk` closes every undecided item of the withdrawn Risk as `lapsed`,
 *   citing the withdrawal, inside withdrawRisks' own mutation; a reinstatement reopens none.
 *
 * Who may decide is the human-only grant and the guard's owner rule; this module derives no participant of its own.
 */
import { createHash } from "node:crypto";

import { isActiveRisk } from "../../../csrm/active-risk";
import { withRequestLock, type RequestLockStrapi } from "../../csrm-assessment-request/services/request-lock";
import { parseReasonText } from "../../csrm-assessment-request/services/revert-reason";
import {
  controlImplementationWritableSnapshot,
  createControlImplementationWithinMutation,
  findControlImplementationForSnapshot,
  implementedControlIdsForRisk,
  removeControlImplementationWithinMutation,
  type ControlImplementationWorkflowStrapi,
} from "../../csrm-control-implementation/services/control-implementation-workflow";
import { updateRiskWithinMutation, type RiskWorkflowStrapi } from "../../csrm-risk/services/risk-workflow";
import { AssessmentWorkflowError, loadRiskEditDescriptor, withMutableAssessmentMutation, type AssessmentActor, type AssessmentMutationStrapi } from "./assessment-workflow";
import { assertEligiblePersonOwner, assertEligibleRiskOwner, requestAssignedAnalyst } from "./risk-owner-nomination";
import { isPlainResponseText } from "./response-drafts";
import { relationId } from "./response-stage-helpers";

type RecordValue = Record<string, unknown>;

/** The most decisions one batch holds (D-38; research §B). */
export const RESPONSE_DECISION_BATCH_MAX = 200;
/** The most events an item's decision log holds (Write Discipline). */
export const RESPONSE_DECISION_LOG_MAX = 50;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const RISK_UID = "api::csrm-risk.csrm-risk";
/* The item kinds that take a decision; a comment takes none (D-38) and never lapses. */
const DECIDABLE_KINDS = ["proposed-control", "proposed-owner"] as const;
const ID_MAX_LENGTH = 255;
const EVIDENCE_MAX_LENGTH = 2000;
const DECISION_INVALID = "CSRM response decision is invalid.";
const ITEM_NOT_FOUND = "CSRM response item was not found.";
const ITEM_MALFORMED = "CSRM response item state is malformed.";

export type ResponseDecisionAction = "accept" | "reject" | "restore";
const ACTIONS: readonly ResponseDecisionAction[] = ["accept", "reject", "restore"];
const DECISION_KEYS: ReadonlySet<string> = new Set(["itemId", "action", "accept", "reason"]);
const ACCEPT_KEYS: ReadonlySet<string> = new Set(["controlId", "controlStatus", "ownerId", "dueDate", "evidence", "effectivenessRating"]);
const PROPOSED_CONTROL_STATUSES = ["Existing", "Planned"] as const;
const EFFECTIVENESS_RATINGS = ["Effective", "Partially Effective", "Ineffective", "Not Assessed"] as const;
const DEFAULT_EFFECTIVENESS = "Not Assessed";
/** The proposed values an analyst may change while accepting a control, in the order `changed` lists them. */
export const RESPONSE_DECISION_CHANGEABLE_FIELDS = ["controlStatus", "ownerId", "dueDate", "evidence"] as const;
export type ResponseDecisionChangeableField = (typeof RESPONSE_DECISION_CHANGEABLE_FIELDS)[number];

/** The analyst's values for an accepted proposed control; an absent key keeps the proposal's value. */
export type ResponseDecisionAccept = {
  controlId?: string;
  controlStatus?: (typeof PROPOSED_CONTROL_STATUSES)[number];
  ownerId?: string | null;
  dueDate?: string | null;
  evidence?: string | null;
  effectivenessRating?: (typeof EFFECTIVENESS_RATINGS)[number];
};

/** One parsed decision, in the order the batch sent it. */
export type ResponseDecision = { itemId: string; action: ResponseDecisionAction; accept?: ResponseDecisionAccept; reason?: string };

/** ResponseDecisionResult: the applied decisions, each with the implementation an accept created, and the no-ops. */
export type ResponseDecisionResult = {
  applied: Array<{ itemId: string; action: ResponseDecisionAction; controlImplementationId?: string }>;
  unchanged: Array<{ itemId: string }>;
};

/** What the decisions need of Strapi: the Document Service, the request lock and the assessment mutation. */
export type ResponseDecisionStrapi = AssessmentMutationStrapi & RequestLockStrapi;

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};
type DocumentReader = { documents: (uid: string) => unknown };
const documents = (strapi: DocumentReader, uid: string): Documents => strapi.documents(uid) as Documents;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH;
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, DECISION_INVALID);
}

function malformed(): never {
  throw new Error(ITEM_MALFORMED);
}

function refuse(message: string, reason: "RESPONSE_ITEM_DECIDED" | "RESPONSE_DECISION_UNDO_UNAVAILABLE" | "CONTROL_ALREADY_ON_RISK" | "RISK_WITHDRAWN"): never {
  throw new AssessmentWorkflowError(409, message, reason);
}

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !CALENDAR_DATE.test(value)) return false;
  const time = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(time.getTime()) && time.toISOString().slice(0, 10) === value;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The body
 * ------------------------------------------------------------------------------------------------------------------- */

function parseAccept(value: unknown): ResponseDecisionAccept {
  if (!isRecord(value) || Object.keys(value).some((key) => !ACCEPT_KEYS.has(key))) invalid();
  const accept: ResponseDecisionAccept = {};
  if ("controlId" in value) {
    if (!isId(value.controlId)) invalid();
    accept.controlId = value.controlId;
  }
  if ("controlStatus" in value) {
    if (!(PROPOSED_CONTROL_STATUSES as readonly unknown[]).includes(value.controlStatus)) invalid();
    accept.controlStatus = value.controlStatus as ResponseDecisionAccept["controlStatus"];
  }
  if ("ownerId" in value) {
    if (value.ownerId !== null && !isId(value.ownerId)) invalid();
    accept.ownerId = value.ownerId as string | null;
  }
  if ("dueDate" in value) {
    if (value.dueDate !== null && !isCalendarDate(value.dueDate)) invalid();
    accept.dueDate = value.dueDate as string | null;
  }
  if ("evidence" in value) {
    // 17-REVIEW BR-04: trimmed and checked as the participant's draft parser does, so whitespace is never a change.
    if (value.evidence !== null && typeof value.evidence !== "string") invalid();
    const evidence = typeof value.evidence === "string" ? value.evidence.trim() : null;
    if (evidence !== null && (evidence.length === 0 || evidence.length > EVIDENCE_MAX_LENGTH || !isPlainResponseText(evidence))) invalid();
    accept.evidence = evidence;
  }
  if ("effectivenessRating" in value) {
    if (!(EFFECTIVENESS_RATINGS as readonly unknown[]).includes(value.effectivenessRating)) invalid();
    accept.effectivenessRating = value.effectivenessRating as ResponseDecisionAccept["effectivenessRating"];
  }
  return accept;
}

/**
 * The closed batch body (ResponseDecisionRequest): exactly `{ decisions: [...] }`, 1 to 200 decisions, each
 * `{ itemId, action, accept?, reason? }` with every `itemId` once; `accept` only with `action: "accept"`; a reason of 1
 * to 500 characters after trimming, required for a rejection. Anything else is the batch's 400.
 */
export function parseResponseDecisions(body: unknown): ResponseDecision[] {
  if (!isRecord(body) || Object.keys(body).length !== 1 || !Array.isArray(body.decisions)) invalid();
  const decisions: unknown[] = body.decisions;
  if (decisions.length < 1 || decisions.length > RESPONSE_DECISION_BATCH_MAX) invalid();
  const seen = new Set<string>();
  return decisions.map((entry) => {
    if (!isRecord(entry) || Object.keys(entry).some((key) => !DECISION_KEYS.has(key))) invalid();
    if (!isId(entry.itemId) || seen.has(entry.itemId)) invalid();
    seen.add(entry.itemId);
    const action = ACTIONS.find((candidate) => candidate === entry.action);
    if (!action) invalid();
    if ("accept" in entry && action !== "accept") invalid();
    const decision: ResponseDecision = { itemId: entry.itemId, action };
    if ("accept" in entry) decision.accept = parseAccept(entry.accept);
    if ("reason" in entry) {
      const reason = parseReasonText(entry.reason);
      if (reason === null) invalid();
      decision.reason = reason;
    }
    if (action === "reject" && decision.reason === undefined) invalid();
    return decision;
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The item
 * ------------------------------------------------------------------------------------------------------------------- */

type ItemDecision = "accepted" | "rejected" | "lapsed" | null;

/** One event of an item's decision log, append-only, schema version 1. */
type DecisionLogEvent = { schemaVersion: 1; action: ResponseDecisionAction | "lapse"; by: string; at: string; reason?: string };

function decisionOf(item: RecordValue): ItemDecision {
  const value = item.decision;
  if (value === null || value === undefined) return null;
  if (value === "accepted" || value === "rejected" || value === "lapsed") return value;
  return malformed();
}

/* The stored log, fail closed: none yet is empty; anything but a bounded list of v1 events is malformed. */
function decisionLogOf(item: RecordValue): DecisionLogEvent[] {
  const value = item.decisionLog;
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value) || value.length > RESPONSE_DECISION_LOG_MAX) malformed();
  for (const event of value) if (!isRecord(event) || event.schemaVersion !== 1 || typeof event.action !== "string") malformed();
  return value as DecisionLogEvent[];
}

function logEvent(action: DecisionLogEvent["action"], by: string, at: string, reason?: string): DecisionLogEvent {
  return { schemaVersion: 1, action, by, at, ...(reason === undefined ? {} : { reason }) };
}

/* The item's stored proposal (item v1), server-written at submission; anything else fails closed. */
function proposalOf(item: RecordValue): RecordValue {
  if (!isRecord(item.proposal) || item.proposal.schemaVersion !== 1) malformed();
  return item.proposal;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** The SHA-256 of an implementation's writable snapshot, serialised in the snapshot's fixed key order (D-39). */
export function controlImplementationFingerprint(implementation: RecordValue): string {
  return createHash("sha256").update(JSON.stringify(controlImplementationWritableSnapshot(implementation))).digest("hex");
}

/*
 * The longest log a restore may append to: the restored item must keep room for one more event (its next decision, or
 * a lapse), so the log never outgrows RESPONSE_DECISION_LOG_MAX. A restore beyond it is unavailable.
 */
const RESTORE_LOG_MAX = RESPONSE_DECISION_LOG_MAX - 2;

/* The decision facts an item holds while undecided. */
const UNDECIDED_FACTS = {
  decision: null, decidedValues: null, decisionReason: null, decidedBy: null, decidedAt: null, controlImplementation: null, acceptedFingerprint: null,
} as const;

/** The values an accepted proposed control is created with (decidedValues v1). */
type AcceptedControlValues = {
  schemaVersion: 1;
  kind: "proposed-control";
  controlId: string;
  controlStatus: string;
  ownerId: string | null;
  dueDate: string | null;
  evidence: string | null;
  effectivenessRating: string;
  changed: ResponseDecisionChangeableField[];
};

/* The accept's values: each absent key keeps the proposal's value; `changed` lists the ones that differ from it. */
function acceptedControlValues(proposal: RecordValue, accept: ResponseDecisionAccept | undefined): AcceptedControlValues {
  if (!accept || accept.controlId === undefined) invalid();
  const proposed: Record<ResponseDecisionChangeableField, string | null> = {
    controlStatus: textOrNull(proposal.status),
    ownerId: textOrNull(proposal.ownerId),
    dueDate: textOrNull(proposal.dueDate),
    evidence: textOrNull(proposal.evidence),
  };
  const chosen: Record<ResponseDecisionChangeableField, string | null> = {
    controlStatus: accept.controlStatus ?? proposed.controlStatus,
    ownerId: "ownerId" in accept ? accept.ownerId ?? null : proposed.ownerId,
    dueDate: "dueDate" in accept ? accept.dueDate ?? null : proposed.dueDate,
    evidence: "evidence" in accept ? accept.evidence ?? null : proposed.evidence,
  };
  if (chosen.controlStatus !== "Existing" && chosen.controlStatus !== "Planned") malformed();
  // 17-REVIEW BR-04: an Existing control has no due date, so the decision records none, as the implementation holds.
  if (chosen.controlStatus === "Existing") chosen.dueDate = null;
  return {
    schemaVersion: 1,
    kind: "proposed-control",
    controlId: accept.controlId,
    controlStatus: chosen.controlStatus,
    ownerId: chosen.ownerId,
    dueDate: chosen.dueDate,
    evidence: chosen.evidence,
    effectivenessRating: accept.effectivenessRating ?? DEFAULT_EFFECTIVENESS,
    changed: RESPONSE_DECISION_CHANGEABLE_FIELDS.filter((field) => chosen[field] !== proposed[field]),
  };
}

function sameAcceptedValues(stored: unknown, requested: AcceptedControlValues): boolean {
  if (!isRecord(stored)) return false;
  return (["controlId", "controlStatus", "ownerId", "dueDate", "evidence", "effectivenessRating"] as const)
    .every((key) => (stored[key] ?? null) === requested[key]);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The batch
 * ------------------------------------------------------------------------------------------------------------------- */

/** The request the assessment belongs to, read before the locks so the request lock is taken first. */
async function assessmentRequestId(strapi: DocumentReader, assessmentDocumentId: string): Promise<string> {
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const requestDocumentId = relationId(assessment.assessmentRequest);
  if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return requestDocumentId;
}

/*
 * Every item the batch names, read inside the transaction: each must be an item of a submitted response on this
 * assessment, otherwise the whole batch is 404 and names no id.
 */
async function loadBatchItems(strapi: DocumentReader, assessmentDocumentId: string, decisions: readonly ResponseDecision[]): Promise<Map<string, RecordValue>> {
  const rows = await documents(strapi, ITEM_UID).findMany({
    filters: { documentId: { $in: decisions.map((decision) => decision.itemId) } },
    populate: {
      assessment: { fields: ["documentId"] },
      response: { fields: ["documentId", "status"] },
      risk: { fields: ["documentId", "withdrawnAt"] },
      controlImplementation: { fields: ["documentId"] },
    },
    limit: decisions.length,
  });
  const byId = new Map(rows.map((row) => [String(row.documentId), row] as const));
  for (const { itemId } of decisions) {
    const row = byId.get(itemId);
    if (!row || relationId(row.assessment) !== assessmentDocumentId || !isRecord(row.response) || row.response.status !== "submitted") {
      throw new AssessmentWorkflowError(404, ITEM_NOT_FOUND);
    }
  }
  return byId;
}

type BatchContext = {
  strapi: ResponseDecisionStrapi;
  assessmentDocumentId: string;
  /** The assessment withMutableAssessmentMutation loaded and locked, for the inner Risk update. */
  assessment: RecordValue;
  /** The request's assigned analyst, read under the request lock (the nomination rule, G-11). */
  assignedAnalystId: string | null;
  actor: AssessmentActor;
  at: string;
};

/*
 * The batch's result, with whether its content changed (the transition rule, D-42) and (Phase 17.1, D-07) the first
 * Risk whose content it changed, which names the edit.
 */
type BatchOutcome = ResponseDecisionResult & { contentChanged: boolean; firstEditRiskId: string | null };

type ItemOutcome = { applied: boolean; contentChanged: boolean; controlImplementationId?: string };
const UNCHANGED: ItemOutcome = { applied: false, contentChanged: false };

async function writeItem(context: BatchContext, item: RecordValue, data: RecordValue, event: DecisionLogEvent): Promise<void> {
  await documents(context.strapi, ITEM_UID).update({
    documentId: String(item.documentId),
    data: { ...data, decisionLog: [...decisionLogOf(item), event] },
  });
}

/* Accept a proposed control (D-38, D-19): the implementation through the within-mutation create, then the item. */
async function acceptControl(context: BatchContext, item: RecordValue, riskDocumentId: string, decision: ResponseDecision): Promise<ItemOutcome> {
  const values = acceptedControlValues(proposalOf(item), decision.accept);
  if (decisionOf(item) === "accepted") {
    if (sameAcceptedValues(item.decidedValues, values)) return UNCHANGED;
    refuse("CSRM response item has already been decided.", "RESPONSE_ITEM_DECIDED");
  }
  if (values.changed.length > 0 && decision.reason === undefined) invalid();
  if (values.ownerId !== null) {
    await assertEligiblePersonOwner({ strapi: context.strapi as never, ownerDocumentId: values.ownerId, invalidMessage: DECISION_INVALID });
  }
  const strapi = context.strapi as unknown as ControlImplementationWorkflowStrapi;
  if ((await implementedControlIdsForRisk(strapi, riskDocumentId)).has(values.controlId)) {
    refuse("CSRM control is already implemented on this Risk.", "CONTROL_ALREADY_ON_RISK");
  }
  const created = await createControlImplementationWithinMutation(strapi, {
    riskDocumentId,
    assessmentDocumentId: context.assessmentDocumentId,
    actorDocumentId: context.actor.documentId,
    source: { kind: "response", proposalItem: String(item.documentId) },
    body: {
      control: values.controlId,
      controlStatus: values.controlStatus,
      controlOwner: values.ownerId,
      implementationDueDate: values.controlStatus === "Planned" ? values.dueDate : null,
      evidence: values.evidence,
      effectivenessRating: values.effectivenessRating,
    },
  });
  const implementationId = relationId(created);
  if (!implementationId) malformed();
  const stored = await findControlImplementationForSnapshot(strapi, implementationId);
  if (!stored) malformed();
  await writeItem(context, item, {
    decision: "accepted",
    decidedValues: values,
    decisionReason: decision.reason ?? null,
    decidedBy: context.actor.documentId,
    decidedAt: context.at,
    controlImplementation: implementationId,
    acceptedFingerprint: controlImplementationFingerprint(stored),
  }, logEvent("accept", context.actor.documentId, context.at, decision.reason));
  return { applied: true, contentChanged: true, controlImplementationId: implementationId };
}

/* Reject (D-38): the reason, which the participants read; no content changes. */
async function reject(context: BatchContext, item: RecordValue, decision: ResponseDecision): Promise<ItemOutcome> {
  if (decisionOf(item) === "rejected") return UNCHANGED;
  const reason = decision.reason;
  if (reason === undefined) invalid();
  await writeItem(context, item, {
    ...UNDECIDED_FACTS,
    decision: "rejected",
    decisionReason: reason,
    decidedBy: context.actor.documentId,
    decidedAt: context.at,
  }, logEvent("reject", context.actor.documentId, context.at, reason));
  return { applied: true, contentChanged: false };
}

/* The Risk's current owner, read inside the transaction. */
async function riskOwnerOf(context: BatchContext, riskDocumentId: string): Promise<string | null> {
  const risk = await documents(context.strapi, RISK_UID).findOne({
    documentId: riskDocumentId, fields: ["documentId"], populate: { riskOwner: { fields: ["documentId"] } },
  });
  if (!risk) malformed();
  return relationId(risk.riskOwner);
}

/* Changes the Risk's owner through the inner Risk update, with the item as the history row's source (D-19, D-21). */
async function setRiskOwner(context: BatchContext, item: RecordValue, riskDocumentId: string, ownerId: string | null): Promise<boolean> {
  const updated = await updateRiskWithinMutation({
    strapi: context.strapi as unknown as RiskWorkflowStrapi,
    assessment: context.assessment,
    actorDocumentId: context.actor.documentId,
    source: { kind: "response", proposalItem: String(item.documentId) },
    riskDocumentId,
    fields: { riskOwner: ownerId },
    // The route is human Security Analyst only (HUMAN_ANALYST_ONLY_OPERATIONS); riskOwner is no AI field.
    humanAnalyst: true,
  });
  return updated.changed;
}

/* Accept a proposed owner (D-21, D-38): the nomination rules, then the owner through the inner Risk update. */
async function acceptOwner(context: BatchContext, item: RecordValue, riskDocumentId: string, decision: ResponseDecision): Promise<ItemOutcome> {
  if (decision.accept !== undefined) invalid();
  if (decisionOf(item) === "accepted") return UNCHANGED;
  const ownerId = proposalOf(item).ownerId;
  if (!isId(ownerId)) malformed();
  await assertEligibleRiskOwner({ strapi: context.strapi as never, ownerDocumentId: ownerId, assignedAnalystDocumentId: context.assignedAnalystId, invalidMessage: DECISION_INVALID });
  const previousOwnerId = await riskOwnerOf(context, riskDocumentId);
  const changed = await setRiskOwner(context, item, riskDocumentId, ownerId);
  await writeItem(context, item, {
    ...UNDECIDED_FACTS,
    decision: "accepted",
    decidedValues: { schemaVersion: 1, kind: "proposed-owner", previousOwnerId, ownerId, changed: [] },
    decisionReason: decision.reason ?? null,
    decidedBy: context.actor.documentId,
    decidedAt: context.at,
  }, logEvent("accept", context.actor.documentId, context.at, decision.reason));
  return { applied: true, contentChanged: changed };
}

/*
 * Restore (Undo, D-39): an undecided item is unchanged; a rejection returns to undecided; an accepted control only
 * while its implementation is unchanged (its fingerprint equals acceptedFingerprint), by removing it; an accepted owner
 * only while the Risk's owner is still the accepted one, by restoring the previous owner. Anything else, a lapsed item
 * included, is 409 RESPONSE_DECISION_UNDO_UNAVAILABLE. The assessment is editable: the guard has already passed.
 */
async function restore(context: BatchContext, item: RecordValue, riskDocumentId: string, decision: ResponseDecision): Promise<ItemOutcome> {
  const state = decisionOf(item);
  if (state === null) return UNCHANGED;
  const unavailable = (): never => refuse("CSRM response decision can no longer be undone.", "RESPONSE_DECISION_UNDO_UNAVAILABLE");
  if (state === "lapsed" || decisionLogOf(item).length > RESTORE_LOG_MAX) unavailable();
  const event = logEvent("restore", context.actor.documentId, context.at, decision.reason);
  if (state === "rejected") {
    await writeItem(context, item, { ...UNDECIDED_FACTS }, event);
    return { applied: true, contentChanged: false };
  }
  const values = isRecord(item.decidedValues) ? item.decidedValues : malformed();
  let changed: boolean;
  if (item.kind === "proposed-control") {
    const implementationId = relationId(item.controlImplementation);
    const current = implementationId ? await findControlImplementationForSnapshot(context.strapi as unknown as ControlImplementationWorkflowStrapi, implementationId) : null;
    if (!implementationId || !current || typeof item.acceptedFingerprint !== "string" || controlImplementationFingerprint(current) !== item.acceptedFingerprint) unavailable();
    // The item lets go of the implementation first, then the within-mutation removal deletes it with its history row.
    await writeItem(context, item, { ...UNDECIDED_FACTS }, event);
    await removeControlImplementationWithinMutation(context.strapi as unknown as ControlImplementationWorkflowStrapi, {
      implementationDocumentId: implementationId as string,
      riskDocumentId,
      assessmentDocumentId: context.assessmentDocumentId,
      actorDocumentId: context.actor.documentId,
      source: { kind: "response", proposalItem: String(item.documentId) },
    });
    changed = true;
  } else {
    if ((await riskOwnerOf(context, riskDocumentId)) !== values.ownerId) unavailable();
    const previousOwnerId = values.previousOwnerId === null || isId(values.previousOwnerId) ? values.previousOwnerId : malformed();
    // 17-REVIEW BR-05: a previous owner the nomination rules now refuse (the assigned analyst, or no longer eligible)
    // makes the Undo unavailable, as the operation's description says; the refusal is still decided by those rules.
    try {
      changed = await setRiskOwner(context, item, riskDocumentId, previousOwnerId);
    } catch (error) {
      if (error instanceof AssessmentWorkflowError && (error.reason === "OWNER_IS_ASSIGNED_ANALYST" || error.reason === "OWNER_NOT_ELIGIBLE")) unavailable();
      throw error;
    }
    await writeItem(context, item, { ...UNDECIDED_FACTS }, event);
  }
  return { applied: true, contentChanged: changed };
}

/* One decision on one item, in the batch's order: the item's kind and Risk first, then its state, then the action. */
async function decideItem(context: BatchContext, item: RecordValue, decision: ResponseDecision): Promise<ItemOutcome> {
  const kind = item.kind;
  if (kind === "comment") invalid();
  if (kind !== "proposed-control" && kind !== "proposed-owner") malformed();
  const riskDocumentId = relationId(item.risk);
  if (!riskDocumentId) malformed();
  if (!isActiveRisk(item.risk)) refuse("CSRM Risk has been withdrawn.", "RISK_WITHDRAWN");
  const state = decisionOf(item);
  if (decision.action === "restore") return restore(context, item, riskDocumentId, decision);
  if (state === "lapsed" || (state === "accepted" && decision.action !== "accept") || (state === "rejected" && decision.action !== "reject")) {
    refuse("CSRM response item has already been decided.", "RESPONSE_ITEM_DECIDED");
  }
  if (decision.action === "reject") return reject(context, item, decision);
  if (kind === "proposed-control") return acceptControl(context, item, riskDocumentId, decision);
  return acceptOwner(context, item, riskDocumentId, decision);
}

/**
 * Decides the batch (D-38 to D-43). Returns the decisions it applied, in the request's order, each accept with the
 * implementation it created, and the ones that changed nothing.
 */
export async function decideResponseItems(input: {
  strapi: ResponseDecisionStrapi;
  assessmentDocumentId: string;
  /** The acting human Security Analyst (`ctx.state.idamboxUser`). */
  actor: AssessmentActor;
  decisions: readonly ResponseDecision[];
  /** The server clock; a test may pin it. */
  now?: () => Date;
}): Promise<ResponseDecisionResult> {
  if (!isId(input.assessmentDocumentId) || !isRecord(input.actor) || !isId(input.actor.documentId)) invalid();
  if (input.decisions.length < 1 || input.decisions.length > RESPONSE_DECISION_BATCH_MAX) invalid();
  const requestDocumentId = await assessmentRequestId(input.strapi, input.assessmentDocumentId);
  const outcome = await withRequestLock(input.strapi, requestDocumentId, () => withMutableAssessmentMutation({
    // 18-REVIEW BB-03: the request lock is taken above, before the assessment queue.
    requestLock: "held",
    strapi: input.strapi,
    assessmentDocumentId: input.assessmentDocumentId,
    analystDocumentId: input.actor.documentId,
    // D-42: once per batch that created, changed or removed content; never for rejections and their restores.
    transition: (result: BatchOutcome) => (result.contentChanged ? "accepted-edit" : "none"),
    // Phase 17.1 (D-07): a response decision that created a control or changed an owner; its first Risk names the batch.
    editDescriptor: (result: BatchOutcome) => loadRiskEditDescriptor(input.strapi, String(result.firstEditRiskId), "response-accepted"),
    mutate: async ({ assessment, assessmentRequest }): Promise<BatchOutcome> => {
      if (assessmentRequest.documentId !== requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
      const items = await loadBatchItems(input.strapi, input.assessmentDocumentId, input.decisions);
      const context: BatchContext = {
        strapi: input.strapi,
        assessmentDocumentId: input.assessmentDocumentId,
        assessment,
        assignedAnalystId: await requestAssignedAnalyst(input.strapi as never, requestDocumentId),
        actor: input.actor,
        at: (input.now ?? (() => new Date()))().toISOString(),
      };
      const result: BatchOutcome = { applied: [], unchanged: [], contentChanged: false, firstEditRiskId: null };
      for (const decision of input.decisions) {
        const item = items.get(decision.itemId) as RecordValue;
        const applied = await decideItem(context, item, decision);
        if (!applied.applied) {
          result.unchanged.push({ itemId: decision.itemId });
          continue;
        }
        result.applied.push({ itemId: decision.itemId, action: decision.action, ...(applied.controlImplementationId ? { controlImplementationId: applied.controlImplementationId } : {}) });
        result.contentChanged ||= applied.contentChanged;
        if (applied.contentChanged) result.firstEditRiskId ??= relationId(item.risk);
      }
      return result;
    },
  }));
  return { applied: outcome.applied, unchanged: outcome.unchanged };
}

/*
 * D-40 (W21): withdrawing a Risk closes each of its undecided items, the proposals of submitted responses, as `lapsed`,
 * citing the withdrawal: the withdrawal's reason, and one `lapse` event by the withdrawing analyst. withdrawRisks calls
 * it inside its own withMutableAssessmentMutation, for each Risk it applies, after that Risk's `withdrawn` history row,
 * so the lapse joins the withdrawal's lock and transaction and opens no mutation of its own. A comment takes no
 * decision and never lapses; a decided item keeps its decision; a reinstatement reopens nothing. Returns how many
 * items lapsed.
 */
export async function lapseUndecidedItemsForRisk(
  strapi: DocumentReader,
  riskDocumentId: string,
  input: { by: string; at: Date | string; withdrawalReason: string },
): Promise<number> {
  if (!isId(riskDocumentId) || !isId(input.by)) invalid();
  const at = input.at instanceof Date ? input.at.toISOString() : new Date(input.at).toISOString();
  const items = await documents(strapi, ITEM_UID).findMany({
    filters: {
      risk: { documentId: { $eq: riskDocumentId } },
      decision: { $null: true },
      kind: { $in: [...DECIDABLE_KINDS] },
      response: { status: { $eq: "submitted" } },
    },
    fields: ["documentId", "decisionLog"],
  });
  const reason = parseReasonText(input.withdrawalReason) ?? undefined;
  for (const item of items) {
    const log = decisionLogOf(item);
    if (log.length >= RESPONSE_DECISION_LOG_MAX) malformed();
    await documents(strapi, ITEM_UID).update({
      documentId: String(item.documentId),
      data: {
        ...UNDECIDED_FACTS,
        decision: "lapsed",
        decisionReason: reason ?? null,
        decidedBy: input.by,
        decidedAt: at,
        decisionLog: [...log, logEvent("lapse", input.by, at, reason)],
      },
    });
  }
  return items.length;
}
