import {
  AssessmentWorkflowError,
  appendAiRunDecisionsWithinMutation,
  assertNoDecisionOnlyRiskFields,
  parseWritableRiskFields,
  riskEditDescriptor,
  type AssessmentMutationStrapi,
  type EditDescriptorKind,
  withMutableAssessmentMutation,
} from "../../csrm-assessment/services/assessment-workflow";
import { createWithRiskNumber } from "./risk-number";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { findEligiblePeopleByName } from "../../../csrm/people/eligible-person";
import { assertEligiblePersonOwner, assertEligibleRiskOwner, requestAssignedAnalyst } from "../../csrm-assessment/services/risk-owner-nomination";
import { withRequestLock } from "../../csrm-assessment-request/services/request-lock";
import { RISK_AI_FIELDS, applyAiFieldEdit, fieldEventsByRun, parseRiskAiProvenance } from "../../csrm-assessment/services/ai-provenance";
import { isActiveRisk } from "../../../csrm/active-risk";
import { RISK_HISTORY_FIELDS, RISK_HISTORY_RELATIONS_POPULATE, riskChanges } from "../../../csrm/risk-history-changes";
import { recordRiskHistory, type RiskHistoryEntry } from "../../csrm-risk-history-event/services/risk-history";
import { assertEligibleExecutiveApprover } from "../../csrm-assessment/services/executive-approvers";
import { executiveApproverRequired, isRiskRating } from "../../../csrm/risk-scale";

type RecordValue = Record<string, unknown>;
type DocumentService = {
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};
export type RiskWorkflowStrapi = {
  documents: (uid: string) => DocumentService;
  db: AssessmentMutationStrapi["db"];
};

const RISK_UID = "api::csrm-risk.csrm-risk";
const RELATION_UID = {
  riskType: "api::csrm-risk-type.csrm-risk-type",
  riskOwner: "api::idambox-user.idambox-user",
  informationSystemImpacted: "api::csrm-information-system.csrm-information-system",
  informationAssetImpacted: "api::csrm-information-asset.csrm-information-asset",
  treatmentOwner: "api::idambox-user.idambox-user",
} as const;

/*
 * Phase 17.1 (carried BE2-11): what a 400 refused, for an AI decision's mapping only (risk-proposal-decisions.ts
 * `decisionErrorOf`): a record the change names that no longer exists, an assessment limit, or any other invalid value.
 * The Risk routes' own 400 responses are unchanged.
 */
export type RiskWorkflowFailure = "missing-relation" | "limit" | "invalid";

export class RiskWorkflowError extends Error {
  constructor(public readonly status: 400 | 404 | 409, message: string, public readonly failure: RiskWorkflowFailure = "invalid") {
    super(message);
    this.name = "RiskWorkflowError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0
    ? value.documentId
    : null;
}

function assertDocumentId(value: unknown, message: string): asserts value is string {
  if (typeof value !== "string" || value.length === 0) throw new RiskWorkflowError(400, message);
}

function assertRequiredRiskStatement(data: RecordValue, required: boolean): void {
  if ((required || "riskStatement" in data)
    && (typeof data.riskStatement !== "string" || data.riskStatement.length === 0)) {
    throw new RiskWorkflowError(400, "CSRM Risk mutation data is invalid.");
  }
}

/*
 * Phase 17 (D-16, D-20; 17-PLAN-CHECK decision 7): the two person relations pass the one eligibility rule after iam's
 * registered-service check, which keeps its 400 and message first; riskOwner is never the request's assigned analyst,
 * read from the locked assessment's request (the caller holds the request lock when the change names riskOwner).
 * Phase 17.1 (D-16): nor the executive approver the Risk keeps after the change (`keptExecutiveApprover`), and the
 * executive approver itself is resolved to its documentId here and validated by the caller, which knows the Risk.
 */
async function resolveRelations(strapi: RiskWorkflowStrapi, data: RecordValue, assessment: RecordValue, keptExecutiveApprover: string | null = null): Promise<RecordValue> {
  const resolved = { ...data };
  if ("executiveApprover" in data) {
    const approver = data.executiveApprover;
    if (approver !== null && !documentId(approver)) throw new RiskWorkflowError(400, "CSRM Risk reference is invalid.");
    resolved.executiveApprover = approver === null ? null : documentId(approver);
  }
  for (const [field, uid] of Object.entries(RELATION_UID)) {
    if (!(field in data)) continue;
    const value = data[field];
    if (value === null) {
      resolved[field] = null;
      continue;
    }
    const relationId = documentId(value);
    if (!relationId) throw new RiskWorkflowError(400, "CSRM Risk reference is invalid.");
    // iam's registered-service refusal stays first, with its 400 and message (the eligibility rule repeats it for its other callers).
    if ((field === "riskOwner" || field === "treatmentOwner") && await isRegisteredSourceServiceUser(strapi, relationId)) {
      throw new RiskWorkflowError(400, "CSRM Risk reference is invalid.");
    }
    if (field === "riskOwner") {
      const requestDocumentId = documentId(assessment.assessmentRequest);
      if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk ancestor is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
      await assertEligibleRiskOwner({
        strapi: strapi as never,
        ownerDocumentId: relationId,
        assignedAnalystDocumentId: await requestAssignedAnalyst(strapi as never, requestDocumentId),
        executiveApproverDocumentId: keptExecutiveApprover,
        invalidMessage: "CSRM Risk reference is invalid.",
      });
    } else if (field === "treatmentOwner") {
      await assertEligiblePersonOwner({ strapi: strapi as never, ownerDocumentId: relationId, invalidMessage: "CSRM Risk reference is invalid." });
    } else if (!await strapi.documents(uid).findOne({ documentId: relationId })) {
      throw new RiskWorkflowError(400, "CSRM Risk reference is invalid.", "missing-relation");
    }
    resolved[field] = relationId;
  }
  return resolved;
}


const MAX_ASSESSMENT_RISKS = 1_000;
const MAX_ASSESSMENT_OWNER_LABELS = 2_000;

function relationDocumentId(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const valueDocumentId = typeof value === "string" ? value : isRecord(value) ? value.documentId : null;
  if (typeof valueDocumentId !== "string" || valueDocumentId.length === 0) {
    throw new RiskWorkflowError(400, "CSRM assessment Risk relation is invalid.");
  }
  return valueDocumentId;
}

/**
 * Loads the bounded persisted Risk aggregate used exclusively by the existing
 * authorised assessment-detail read.  The +1 probe makes an oversized
 * aggregate fail before any projection or owner identity resolution.
 */
export async function loadAnalystAssessmentRiskDetails(
  strapi: RiskWorkflowStrapi,
  assessmentDocumentId: string,
): Promise<RecordValue[]> {
  assertDocumentId(assessmentDocumentId, "CSRM assessment identifier is invalid.");
  const risks = await strapi.documents(RISK_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    sort: ["riskNumber:asc"],
    limit: MAX_ASSESSMENT_RISKS + 1,
    populate: {
      riskType: true,
      riskOwner: true,
      informationSystemImpacted: true,
      informationAssetImpacted: true,
      treatmentOwner: true,
      controlImplementations: { populate: { control: true } },
      // Phase 16 D-08: the withdrawing analyst, named in the analyst detail's withdrawal block (id and name only).
      withdrawnBy: { fields: ["documentId", "displayName"] },
      // Phase 17.1 (17.1-09; D-48): the executive approver, named in each risk's decision facts (id and name only).
      executiveApprover: { fields: ["documentId", "displayName"] },
    },
  });
  if (risks.length > MAX_ASSESSMENT_RISKS) {
    throw new RiskWorkflowError(400, "CSRM assessment Risk limit is exceeded.", "limit");
  }
  return risks;
}

/** Resolves only persisted Risk owner references; active-search policy is not used here. */
export async function loadAnalystAssessmentOwnerLabels(
  strapi: RiskWorkflowStrapi,
  risks: RecordValue[],
): Promise<RecordValue[]> {
  const ownerIds = new Set<string>();
  for (const risk of risks) {
    if (!isRecord(risk)) throw new RiskWorkflowError(400, "CSRM assessment Risk is invalid.");
    for (const field of ["riskOwner", "treatmentOwner"] as const) {
      const ownerId = relationDocumentId(risk[field]);
      if (ownerId) ownerIds.add(ownerId);
    }
  }
  if (ownerIds.size > MAX_ASSESSMENT_OWNER_LABELS) {
    throw new RiskWorkflowError(400, "CSRM assessment owner label limit is exceeded.", "limit");
  }
  const users = strapi.documents("api::idambox-user.idambox-user");
  const labels: RecordValue[] = [];
  for (const ownerId of [...ownerIds].sort((left, right) => left.localeCompare(right))) {
    const owner = await users.findOne({ documentId: ownerId });
    if (!owner || typeof owner.documentId !== "string" || typeof owner.displayName !== "string") {
      throw new RiskWorkflowError(400, "CSRM assessment Risk owner is invalid.");
    }
    labels.push({ documentId: owner.documentId, displayName: owner.displayName });
  }
  return labels;
}

/**
 * Where a change to a Risk comes from, for its history row (D-19): the analyst, an AI run whose proposal the analyst
 * accepted (the run, and the proposal item when there is one), (Phase 17) the owner nomination batch, with its id, or
 * (Phase 17, 17-13) the response item whose proposal the analyst decided, with its documentId.
 */
export type HistorySource =
  | { kind: "analyst" }
  | { kind: "ai-run"; runDocumentId: string; proposalItem?: string }
  | { kind: "nomination"; batchId: string }
  | { kind: "response"; proposalItem: string };

/** The history row's source fields for `source`: one mapping per kind, so no source falls to another's. */
export function historySourceFields(source: HistorySource): Pick<RiskHistoryEntry, "sourceKind" | "aiRunDocumentId" | "proposalItem" | "batchId"> {
  switch (source.kind) {
    case "ai-run":
      return { sourceKind: "ai-run", aiRunDocumentId: source.runDocumentId, ...(source.proposalItem ? { proposalItem: source.proposalItem } : {}) };
    case "nomination":
      return { sourceKind: "nomination", batchId: source.batchId };
    case "response":
      return { sourceKind: "response", proposalItem: source.proposalItem };
    case "analyst":
      return { sourceKind: "analyst" };
  }
}

/**
 * D-07: a withdrawn Risk is read-only. Every inner Risk and control implementation function and Phase 12's decisions
 * call this on the Risk they loaded inside the transaction, after the editable guard, so a released assessment still
 * answers ASSESSMENT_NOT_MUTABLE first. Reinstating the Risk is the only way to change it again.
 */
export function assertRiskActive(risk: unknown): void {
  if (!isActiveRisk(risk)) throw new AssessmentWorkflowError(409, "CSRM Risk has been withdrawn.", "RISK_WITHDRAWN");
}

/** Whether a Risk at this residual rating needs a named executive approver (D-17), through the appetite, never a literal. */
function needsExecutiveApprover(residualRating: unknown): boolean {
  return isRiskRating(residualRating) && executiveApproverRequired(residualRating);
}

type InnerRiskInput = {
  strapi: RiskWorkflowStrapi;
  /** The assessment withMutableAssessmentMutation (or withAssessmentLock) loaded and locked. */
  assessment: RecordValue;
  actorDocumentId: string;
  source: HistorySource;
};

const RISK_HISTORY_POPULATE = { assessment: true, ...RISK_HISTORY_RELATIONS_POPULATE } as const;

function lockedAssessmentId(assessment: RecordValue): string {
  const assessmentDocumentId = documentId(assessment);
  if (!assessmentDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk ancestor is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return assessmentDocumentId;
}

/**
 * Creates one Risk inside the caller's locked transaction and records its `created` history row there (D-19). It
 * never serialises, so a batch may call it repeatedly. The caller owns the guard and the transition.
 */
export async function createRiskWithinMutation(input: InnerRiskInput & { fields: unknown }): Promise<RecordValue & { changed: boolean }> {
  const assessmentDocumentId = lockedAssessmentId(input.assessment);
  const parsed = parseWritableRiskFields(input.fields);
  assertRequiredRiskStatement(parsed, true);
  // Phase 17.1 (D-44): the exception is the executive's, written only by release and close.
  assertNoDecisionOnlyRiskFields(parsed, "create");
  const data = await resolveRelations(input.strapi, parsed, input.assessment);
  const created = await createWithRiskNumber((riskNumber) => input.strapi.documents(RISK_UID).create({ data: {
    ...data,
    riskNumber,
    assessment: assessmentDocumentId,
  } }));
  const riskDocumentId = documentId(created);
  if (!riskDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk persistence is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  // Phase 17.1 (D-16, D-17; W9): a created Risk that names an executive approver passes the one validation, in this
  // transaction, so its refusal names the Risk it would have been and the refusal's rollback leaves nothing written.
  // An accepted AI Risk's creation lists its own fields, which name no approver.
  if (typeof data.executiveApprover === "string") {
    await assertEligibleExecutiveApprover({
      strapi: input.strapi as never,
      assessmentDocumentId,
      riskDocumentId,
      approverDocumentId: data.executiveApprover,
      riskOwnerDocumentId: documentId(data.riskOwner),
      residualRating: data.residualRating,
    });
  }
  // The approved record: a `created` row lists each starting value that holds one, with `from: null`.
  const stored = await input.strapi.documents(RISK_UID).findOne({ documentId: riskDocumentId, populate: RISK_HISTORY_POPULATE });
  if (!stored) throw new AssessmentWorkflowError(409, "CSRM Risk persistence is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  await recordRiskHistory(input.strapi, {
    kind: "created",
    riskDocumentId,
    assessmentDocumentId,
    actorDocumentId: input.actorDocumentId,
    ...historySourceFields(input.source),
    changes: { fields: riskChanges(null, stored, RISK_HISTORY_FIELDS) },
  });
  return { ...created, changed: true };
}

/**
 * Updates one Risk inside the caller's locked transaction (D-19, D-07, Phase 12 D-21). It re-reads the Risk with its
 * assessment and relations, refuses a moved Risk (409) and a withdrawn one (RISK_WITHDRAWN), resolves the relations
 * (a registered source service user is never an owner), marks the AI fields the change edits, and writes only when a
 * value changes. The `updated` history row lists exactly the changed fields, each relation with the label it has now;
 * a change of nothing writes nothing and returns `changed: false`. Phase 17.1 (D-07): `changedFields` names the fields
 * the change wrote, so the caller's edit descriptor says what it edited.
 *
 * An `ai-run` source (Phase 16 D-25, D-37) is a confirmed or undone AI proposal: the caller records each field's
 * per-field fact itself (`markFieldsConfirmedFromRun`, or the facts an Undo restores) with its decision event, so Phase
 * 12's `edited` marking and its run event are skipped. `undo` marks the history row of an Undo of a confirmed change.
 */
export async function updateRiskWithinMutation(input: InnerRiskInput & {
  riskDocumentId: string;
  fields: unknown;
  /** Verifier W-3: only a human Security Analyst's edit reviews an AI field. */
  humanAnalyst: boolean;
  /** The history row reverses a confirmed AI change (only with an `ai-run` source). */
  undo?: boolean;
}): Promise<RecordValue & { changed: boolean; changedFields: readonly string[] }> {
  assertDocumentId(input.riskDocumentId, "CSRM Risk identifier is invalid.");
  const assessmentDocumentId = lockedAssessmentId(input.assessment);
  const parsed = parseWritableRiskFields(input.fields);
  assertRequiredRiskStatement(parsed, false);
  // Phase 17.1 (D-44): the exception is the executive's, written only by release and close.
  assertNoDecisionOnlyRiskFields(parsed, "update");
  const risks = input.strapi.documents(RISK_UID);
  const before = await risks.findOne({ documentId: input.riskDocumentId, populate: RISK_HISTORY_POPULATE });
  if (!before) throw new RiskWorkflowError(404, "CSRM Risk was not found.");
  if (documentId(before.assessment) !== assessmentDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk ancestor changed.", "ASSESSMENT_CHANGED");
  assertRiskActive(before);
  // Phase 17.1 (D-16, D-17): the residual rating and owner the change leaves, and the executive approver it keeps.
  const previousApprover = documentId(before.executiveApprover);
  const needsApprover = needsExecutiveApprover("residualRating" in parsed ? parsed.residualRating : before.residualRating);
  const namesApprover = "executiveApprover" in parsed;
  const data = await resolveRelations(input.strapi, parsed, input.assessment, !namesApprover && needsApprover ? previousApprover : null);
  const ownerAfter = "riskOwner" in data ? documentId(data.riskOwner) : documentId(before.riskOwner);
  const approverAfter = namesApprover ? documentId(data.executiveApprover) : previousApprover;
  if (approverAfter !== null && !needsApprover) {
    // A newly named approver on a Risk that needs none is refused; one the Risk already had is cleared in this same
    // write, so its history row lists both changes (D-17; research Pitfall 18). Every rating path passes here.
    if (namesApprover && approverAfter !== previousApprover) {
      await assertEligibleExecutiveApprover({ strapi: input.strapi as never, assessmentDocumentId, riskDocumentId: input.riskDocumentId,
        approverDocumentId: approverAfter, riskOwnerDocumentId: ownerAfter, residualRating: null });
    }
    data.executiveApprover = null;
  } else if (approverAfter !== null && namesApprover && (approverAfter !== previousApprover || "riskOwner" in data)) {
    // A new approver, or the one the Risk keeps beside a new owner, passes the one validation.
    await assertEligibleExecutiveApprover({ strapi: input.strapi as never, assessmentDocumentId, riskDocumentId: input.riskDocumentId,
      approverDocumentId: approverAfter, riskOwnerDocumentId: ownerAfter, residualRating: "residualRating" in parsed ? parsed.residualRating : before.residualRating });
  }
  // Relations compare by documentId, so whether anything changes is known before any label is read.
  if (riskChanges(before, { ...before, ...data }, RISK_HISTORY_FIELDS).length === 0) return { ...before, changed: false, changedFields: [] };

  const provenance = input.source.kind === "ai-run" ? null : parseRiskAiProvenance(before.aiProvenance);
  const relationFields = new Set(["riskType", "informationSystemImpacted", "informationAssetImpacted"]);
  const valueChanged = provenance ? RISK_AI_FIELDS.filter((field) => field in data && (relationFields.has(field)
    ? documentId(data[field]) !== documentId(before[field])
    : data[field] !== before[field])) : [];
  const at = new Date().toISOString();
  // D-21, verifier W-3: who edits decides each changed AI field's review state, in this transaction with its run event.
  const edit = provenance ? applyAiFieldEdit(provenance, valueChanged, { documentId: input.actorDocumentId, humanAnalyst: input.humanAnalyst }, at) : null;
  await risks.update({ documentId: input.riskDocumentId, data: {
    ...data, ...(edit?.fields.length ? { aiProvenance: edit.provenance } : {}),
  } });
  // The Phase 16 code review amendment (2026-10-16, item 1; BE2-01, BE2-03): each field's event goes to the run that
  // proposed its value, one event per run, in this transaction.
  if (provenance && edit?.fields.length) {
    for (const [runId, fields] of fieldEventsByRun(provenance, edit.fields)) {
      await appendAiRunDecisionsWithinMutation(input.strapi, runId, [
        { schemaVersion: 1, kind: "edited", at, by: input.actorDocumentId, target: input.riskDocumentId, fields },
      ]);
    }
  }
  const after = await risks.findOne({ documentId: input.riskDocumentId, populate: RISK_HISTORY_POPULATE });
  if (!after) throw new RiskWorkflowError(404, "CSRM Risk was not found.");
  const fields = riskChanges(before, after, RISK_HISTORY_FIELDS);
  if (fields.length === 0) return { ...after, changed: false, changedFields: [] };
  await recordRiskHistory(input.strapi, {
    kind: "updated",
    riskDocumentId: input.riskDocumentId,
    assessmentDocumentId,
    actorDocumentId: input.actorDocumentId,
    ...historySourceFields(input.source),
    ...(input.undo ? { undo: true } : {}),
    occurredAt: new Date(at),
    changes: { fields },
  });
  return { ...after, changed: true, changedFields: fields.map((change) => change.field) };
}

/**
 * Phase 17.1 (D-07): the descriptor kind of a Risk update, from the fields it changed: `owner` when it changed the risk
 * owner alone, `executive-approver` when it changed the executive approver alone (17.1-06), otherwise `fields`.
 */
export function riskUpdateEditKind(changedFields: readonly string[]): EditDescriptorKind {
  if (changedFields.length > 0 && changedFields.every((field) => field === "riskOwner")) return "owner";
  if (changedFields.length > 0 && changedFields.every((field) => field === "executiveApprover")) return "executive-approver";
  return "fields";
}

/*
 * Phase 17 (research §G lock order; T-17-11): a change that names riskOwner reads the request's assigned analyst, so it
 * takes Phase 13's request lock first, then the assessment serialisation, the order reassignment and nomination take;
 * any other change keeps the assessment serialisation alone. Phase 17.1 (D-16): so does a change that names an
 * executive approver, who is never the assigned analyst.
 */
async function withOwnerRequestLock<T>(strapi: RiskWorkflowStrapi, parsed: RecordValue, assessmentDocumentId: string, work: () => Promise<T>): Promise<T> {
  const namesPerson = (field: string) => field in parsed && parsed[field] !== null;
  if (!namesPerson("riskOwner") && !namesPerson("executiveApprover")) return work();
  const assessment = await strapi.documents("api::csrm-assessment.csrm-assessment").findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const requestDocumentId = documentId(assessment.assessmentRequest);
  if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk ancestor is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return withRequestLock(strapi, requestDocumentId, work);
}

function withoutChanged(result: RecordValue & { changed: boolean; changedFields?: readonly string[] }): RecordValue {
  const { changed: _changed, changedFields: _changedFields, ...record } = result;
  return record;
}

export async function createAssessmentRisk(input: {
  strapi: RiskWorkflowStrapi;
  assessmentDocumentId: string;
  analystDocumentId: string;
  body: unknown;
}): Promise<RecordValue> {
  assertDocumentId(input.assessmentDocumentId, "CSRM assessment identifier is invalid.");
  const parsed = parseWritableRiskFields(input.body);
  assertRequiredRiskStatement(parsed, true);
  return withoutChanged(await withOwnerRequestLock(input.strapi, parsed, input.assessmentDocumentId, () => withMutableAssessmentMutation({
    strapi: input.strapi,
    assessmentDocumentId: input.assessmentDocumentId,
    analystDocumentId: input.analystDocumentId,
    transition: (result) => result.changed ? "accepted-edit" : "none",
    // Phase 17.1 (D-07): the Risk it created.
    editDescriptor: (result) => riskEditDescriptor(result, "created"),
    mutate: ({ assessment }) => createRiskWithinMutation({
      strapi: input.strapi,
      assessment,
      actorDocumentId: input.analystDocumentId,
      source: { kind: "analyst" },
      fields: parsed,
    }),
  })));
}

export async function updateRisk(input: {
  strapi: RiskWorkflowStrapi;
  riskDocumentId: string;
  analystDocumentId: string;
  /** Verifier W-3: the editor holds the update through the human Security Analyst Role, so its edit reviews an AI field. */
  humanAnalyst: boolean;
  body: unknown;
}): Promise<RecordValue> {
  assertDocumentId(input.riskDocumentId, "CSRM Risk identifier is invalid.");
  const parsed = parseWritableRiskFields(input.body);
  assertRequiredRiskStatement(parsed, false);
  const candidate = await input.strapi.documents(RISK_UID).findOne({
    documentId: input.riskDocumentId,
    populate: { assessment: true },
  });
  if (!candidate) throw new RiskWorkflowError(404, "CSRM Risk was not found.");
  const assessmentDocumentId = documentId(candidate.assessment);
  if (!assessmentDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk ancestor is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return withoutChanged(await withOwnerRequestLock(input.strapi, parsed, assessmentDocumentId, () => withMutableAssessmentMutation({
    strapi: input.strapi,
    assessmentDocumentId,
    analystDocumentId: input.analystDocumentId,
    // D-23: a PATCH that changes nothing withdraws no review.
    transition: (result) => result.changed ? "accepted-edit" : "none",
    // Phase 17.1 (D-07): the Risk it changed, its owner alone or its fields.
    editDescriptor: (result) => riskEditDescriptor(result, riskUpdateEditKind(result.changedFields ?? [])),
    mutate: ({ assessment }) => updateRiskWithinMutation({
      strapi: input.strapi,
      assessment,
      actorDocumentId: input.analystDocumentId,
      source: { kind: "analyst" },
      riskDocumentId: input.riskDocumentId,
      fields: parsed,
      humanAnalyst: input.humanAnalyst,
    }),
  })));
}

/**
 * The picker's Risk Types (D-31): each carries the controls that apply to it, so the mitigation control picker
 * can offer them first. Only the fields of the bounded applicable-control summary are loaded.
 */
export async function listRiskTypeDocuments(strapi: RiskWorkflowStrapi): Promise<RecordValue[]> {
  return strapi.documents("api::csrm-risk-type.csrm-risk-type").findMany({
    sort: ["name:asc"],
    limit: 1_000,
    populate: {
      applicableControls: {
        fields: ["controlNumber", "name", "framework"],
        sort: ["controlNumber:asc"],
      },
    },
  });
}

export async function listControlDocuments(strapi: RiskWorkflowStrapi): Promise<RecordValue[]> {
  return strapi.documents("api::csrm-control.csrm-control").findMany({
    sort: ["controlNumber:asc"],
    limit: 5_000,
  });
}

/**
 * The people search (Phase 17 D-16, D-52): delegates to the eligible-person module's set-level query, which keeps iam's
 * registered-service exclusion and adds the agent-role holders in one `$notIn` before its 20-person limit.
 */
export async function searchActiveUserDocuments(strapi: RiskWorkflowStrapi, search: string): Promise<RecordValue[]> {
  return findEligiblePeopleByName(strapi as never, search);
}

export { AssessmentWorkflowError };
