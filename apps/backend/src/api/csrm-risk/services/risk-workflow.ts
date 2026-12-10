import {
  AssessmentWorkflowError,
  appendAiRunDecisionsWithinMutation,
  assertNoDecisionOnlyRiskFields,
  parseWritableRiskFields,
  ratingRefusal,
  riskEditDescriptor,
  validateWritableRiskFields,
  type AssessmentMutationStrapi,
  type EditDescriptorKind,
  withMutableAssessmentMutation,
} from "../../csrm-assessment/services/assessment-workflow";
import { createWithRiskNumber } from "./risk-number";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { findEligiblePeopleByName } from "../../../csrm/people/eligible-person";
import { assertEligiblePersonOwner, assertEligibleRiskOwner, requestAssignedAnalyst } from "../../csrm-assessment/services/risk-owner-nomination";
import { RISK_AI_FIELDS, applyAiFieldEdit, fieldEventsByRun, parseRiskAiProvenance } from "../../csrm-assessment/services/ai-provenance";
import { isActiveRisk } from "../../../csrm/active-risk";
import { RISK_HISTORY_FIELDS, RISK_HISTORY_RELATIONS_POPULATE, riskChanges } from "../../../csrm/risk-history-changes";
import { latestFieldChangeAuthors, recordRiskHistory, type RiskHistoryEntry } from "../../csrm-risk-history-event/services/risk-history";
import { overlayReleaseBaselines } from "../../../csrm/treatment/release-baseline-overlay";
import { assertEligibleExecutiveApprover, namingAppetite } from "../../csrm-assessment/services/executive-approvers";
import { executiveApproverRequired, overlayStageWrite, RATING_FIELDS, RATING_STAGES, resolveRatingWrite, scaleLabel, type RatingStage } from "../../../csrm/risk-scale";
import { compareCellBases } from "../../../csrm/risk-table/compare-and-set";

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

/*
 * Phase 22 (22-09; D-18; ruling 12): a risk write that newly names a retired Risk Type, refused 409 RISK_TYPE_RETIRED with
 * the type it named (details.riskTypeId). A type the risk already holds is no new choice, so it stays accepted. The bulk
 * changes, the risk import and an AI proposal's acceptance reach the same check through the inner create and update.
 */
export function riskTypeRetired(riskTypeId: string): AssessmentWorkflowError & { readonly riskTypeId: string } {
  // A factory, not a subclass: this module and assessment-workflow.ts import each other, so a class extending
  // AssessmentWorkflowError here would be evaluated before its base exists.
  return Object.assign(new AssessmentWorkflowError(409, "CSRM Risk Type is retired, so it cannot be newly chosen.", "RISK_TYPE_RETIRED"), { riskTypeId });
}

/** RISK_TYPE_RETIRED's details: the reason and the retired type the write named; null for any other error. */
export function riskTypeRetiredDetails(error: unknown): { reason: "RISK_TYPE_RETIRED"; riskTypeId: string } | null {
  if (!(error instanceof AssessmentWorkflowError) || error.reason !== "RISK_TYPE_RETIRED") return null;
  const riskTypeId = (error as { riskTypeId?: unknown }).riskTypeId;
  return typeof riskTypeId === "string" ? { reason: "RISK_TYPE_RETIRED", riskTypeId } : null;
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
async function resolveRelations(
  strapi: RiskWorkflowStrapi,
  data: RecordValue,
  assessment: RecordValue,
  keptExecutiveApprover: string | null = null,
  /** Phase 22 (22-09; D-18): the Risk Type the risk holds now (null for a create); naming it again is no new choice. */
  storedRiskType: string | null = null,
): Promise<RecordValue> {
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
    } else if (field === "riskType") {
      const riskType = await strapi.documents(uid).findOne({ documentId: relationId, fields: ["isActive"] });
      if (!riskType) throw new RiskWorkflowError(400, "CSRM Risk reference is invalid.", "missing-relation");
      // Phase 22 (22-09; D-18): a retired type is refused as a new choice and kept where it is already held.
      if (riskType.isActive === false && relationId !== storedRiskType) throw riskTypeRetired(relationId);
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
  // Phase 20 (D-06; F-B11): a released assessment's risks as released, from each risk's baseline when one exists, so
  // the analyst detail, Phase 18's table read and its export show the released record while the living reads move on.
  return overlayReleaseBaselines(strapi, assessmentDocumentId, risks);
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
 * (Phase 17, 17-13) the response item whose proposal the analyst decided, with its documentId, or (Phase 18, the Phase 16
 * record's Phase 18 amendment) a risk table save or an import commit, with the act's one batch id.
 */
export type HistorySource =
  | { kind: "analyst" }
  | { kind: "ai-run"; runDocumentId: string; proposalItem?: string }
  | { kind: "nomination"; batchId: string }
  | { kind: "response"; proposalItem: string }
  | { kind: "table"; batchId: string }
  | { kind: "import"; batchId: string }
  // Phase 18 (ruling 9): an edit by a caller the policy admitted without the human Security Analyst role.
  | { kind: "analyst-agent" };

/** The history row's source fields for `source`: one mapping per kind, so no source falls to another's. */
export function historySourceFields(source: HistorySource): Pick<RiskHistoryEntry, "sourceKind" | "aiRunDocumentId" | "proposalItem" | "batchId"> {
  switch (source.kind) {
    case "ai-run":
      return { sourceKind: "ai-run", aiRunDocumentId: source.runDocumentId, ...(source.proposalItem ? { proposalItem: source.proposalItem } : {}) };
    case "nomination":
      return { sourceKind: "nomination", batchId: source.batchId };
    case "table":
      return { sourceKind: "table", batchId: source.batchId };
    case "import":
      return { sourceKind: "import", batchId: source.batchId };
    case "response":
      return { sourceKind: "response", proposalItem: source.proposalItem };
    case "analyst":
      return { sourceKind: "analyst" };
    case "analyst-agent":
      return { sourceKind: "analyst-agent" };
  }
}

/**
 * Phase 18 (ruling 9; F-B16): an analyst route's source, from the fact the controller computed from the resolved IdamBox
 * User (`isHumanSecurityAnalyst`), never from the request: the human Security Analyst's edit is `analyst`, and an edit
 * by a caller admitted without that role (the Security Analyst Agent) is `analyst-agent`.
 */
export function analystEditSource(humanAnalyst: boolean): HistorySource {
  return humanAnalyst ? { kind: "analyst" } : { kind: "analyst-agent" };
}

/**
 * D-07: a withdrawn Risk is read-only. Every inner Risk and control implementation function and Phase 12's decisions
 * call this on the Risk they loaded inside the transaction, after the editable guard, so a released assessment still
 * answers ASSESSMENT_NOT_MUTABLE first. Reinstating the Risk is the only way to change it again.
 */
export function assertRiskActive(risk: unknown): void {
  if (!isActiveRisk(risk)) throw new AssessmentWorkflowError(409, "CSRM Risk has been withdrawn.", "RISK_WITHDRAWN");
}

/**
 * Whether a Risk at this residual rating needs a named executive approver (D-17), through the appetite, never a literal,
 * with the stored rating read through readScaleValue (18-REVIEW BS-02), as readiness reads it.
 */
function needsExecutiveApprover(residualRating: unknown): boolean {
  const rating = scaleLabel("rating", residualRating);
  return rating !== null && executiveApproverRequired(rating);
}

/** Phase 18 (D-22 step 6): an override reason a write dropped because it changed its stage's likelihood or consequence. */
export type OverrideCleared = Readonly<{ stage: RatingStage; reason: string }>;

/**
 * Phase 18 (D-20, D-22; the record's "The Derived Rating and Its Override"): the write's fields with each stage resolved
 * by the one rule against `current` (the stored Risk; an empty record for a create). The first rating cell error is a
 * 400 naming its reason and nothing is written; otherwise the stage's derived rating and reason join the fields, and
 * each reason the write dropped is reported.
 */
function applyRatingRules(parsed: RecordValue, current: RecordValue, overrideHumanOnly = false): { fields: RecordValue; overridesCleared: OverrideCleared[] } {
  const [first] = validateWritableRiskFields(parsed, current);
  if (first) throw ratingRefusal(first);
  const fields: RecordValue = { ...parsed };
  const overridesCleared: OverrideCleared[] = [];
  let writesOverride = false;
  for (const stage of RATING_STAGES) {
    const resolution = resolveRatingWrite({ stage, current, incoming: parsed });
    if (!resolution.ok) throw ratingRefusal({ field: resolution.field, reason: resolution.reason });
    // 18-REVIEW BS-01: a value the rule judged not sent is stored trimmed, never verbatim.
    overlayStageWrite(fields, stage, resolution.write);
    if (resolution.overrideCleared !== null) overridesCleared.push({ stage, reason: resolution.overrideCleared });
    if (typeof resolution.write[RATING_FIELDS[stage].overrideReason] === "string") writesOverride = true;
  }
  // The Phase 18 code review amendment R1 (BS-03): after the rule's own 400s and before anything is written, a caller
  // without the human Security Analyst Role whose write the rule resolves to an override reason (a departing rating that
  // keeps a person's stored reason) is refused; the body's own reasons were refused before the lock.
  if (overrideHumanOnly && writesOverride) throw new AssessmentWorkflowError(403, RATING_OVERRIDE_HUMAN_ONLY);
  return { fields, overridesCleared };
}

/** Phase 18 (D-14): the base values a single PATCH may carry, by the body's own field keys. */
export type RiskFieldBases = Readonly<Record<string, string | number | boolean | null>>;

const INVALID_RISK_MUTATION = "CSRM Risk mutation data is invalid.";

/**
 * Phase 18 (D-14): a risk PATCH's flat body without its optional top-level `bases` key, and the bases. `bases` is an
 * object whose every key is a field the same body carries and whose every value is text, a number, a boolean or null;
 * anything else is 400 and nothing is read or written.
 */
export function splitRiskBases(body: unknown): { body: unknown; bases: RiskFieldBases | null } {
  if (typeof body !== "object" || body === null || Array.isArray(body) || !Object.prototype.hasOwnProperty.call(body, "bases")) return { body, bases: null };
  const { bases, ...fields } = body as RecordValue;
  if (typeof bases !== "object" || bases === null || Array.isArray(bases)) throw new AssessmentWorkflowError(400, INVALID_RISK_MUTATION);
  for (const [field, value] of Object.entries(bases)) {
    if (!Object.prototype.hasOwnProperty.call(fields, field)) throw new AssessmentWorkflowError(400, INVALID_RISK_MUTATION);
    if (value !== null && !["string", "number", "boolean"].includes(typeof value)) throw new AssessmentWorkflowError(400, INVALID_RISK_MUTATION);
  }
  return { body: fields, bases: bases as RiskFieldBases };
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
 * The Phase 18 code review amendment R4 (TS-01; record 3, "Bounds"; D-04): an assessment holds at most 1,000 risks on
 * every create path. Inside the assessment's lock, on the transaction, before the create, every stored risk of the
 * assessment counts, withdrawn ones included (a withdrawn risk keeps its row and number, D-06, and nothing deletes one,
 * D-16), as the bulk save counts them, so two concurrent creates can't both pass. A full assessment refuses with the bulk
 * save's 409 ASSESSMENT_RISK_LIMIT and its message. The single create and an AI risk suggestion's accept call it; the
 * bulk save and the import keep their own checks.
 */
export async function assertAssessmentRiskRoom(strapi: RiskWorkflowStrapi, assessmentDocumentId: string): Promise<void> {
  const stored = await strapi.documents(RISK_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    fields: ["documentId"],
    limit: MAX_ASSESSMENT_RISKS,
  });
  if (stored.length >= MAX_ASSESSMENT_RISKS) throw new AssessmentWorkflowError(409, "CSRM assessment Risk limit is exceeded.", "ASSESSMENT_RISK_LIMIT");
}

/**
 * Creates one Risk inside the caller's locked transaction and records its `created` history row there (D-19). It
 * never serialises, so a batch may call it repeatedly. The caller owns the guard and the transition.
 */
export async function createRiskWithinMutation(input: InnerRiskInput & {
  fields: unknown;
  /** Research Answer 4's test seam: the risk number generator `createWithRiskNumber` retries with. */
  generateRiskNumber?: () => string;
}): Promise<RecordValue & { changed: boolean; overridesCleared: readonly OverrideCleared[] }> {
  const assessmentDocumentId = lockedAssessmentId(input.assessment);
  const parsed = parseWritableRiskFields(input.fields);
  assertRequiredRiskStatement(parsed, true);
  // Phase 17.1 (D-44): the exception is the executive's, written only by release and close.
  assertNoDecisionOnlyRiskFields(parsed, "create");
  // Phase 18 (D-20, D-22): the scales, the derived ratings and their override reasons, from an empty start.
  const ruled = applyRatingRules(parsed, {});
  const data = await resolveRelations(input.strapi, ruled.fields, input.assessment);
  const created = await createWithRiskNumber((riskNumber) => input.strapi.documents(RISK_UID).create({ data: {
    ...data,
    riskNumber,
    assessment: assessmentDocumentId,
  } }), input.generateRiskNumber);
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
      appetite: await namingAppetite(input.strapi as never, assessmentDocumentId),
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
  return { ...created, changed: true, overridesCleared: ruled.overridesCleared };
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
  /**
   * Phase 18 (D-14): the values the editor changed each field from, compared with the stored Risk inside this
   * transaction before anything is written; a stale one refuses the whole update with 409 RISK_CHANGES_CONFLICT.
   */
  bases?: RiskFieldBases | null;
  /**
   * The Phase 18 code review amendment R1 (BS-03): the risk update's caller lacks the human Security Analyst Role, so a
   * write the rule resolves to an override reason is 403. Only `updateRisk` sets it; AI decisions keep their own rule.
   */
  overrideHumanOnly?: boolean;
}): Promise<RecordValue & { changed: boolean; changedFields: readonly string[]; overridesCleared: readonly OverrideCleared[] }> {
  assertDocumentId(input.riskDocumentId, "CSRM Risk identifier is invalid.");
  const assessmentDocumentId = lockedAssessmentId(input.assessment);
  const parsedFields = parseWritableRiskFields(input.fields);
  assertRequiredRiskStatement(parsedFields, false);
  // Phase 17.1 (D-44): the exception is the executive's, written only by release and close.
  assertNoDecisionOnlyRiskFields(parsedFields, "update");
  const risks = input.strapi.documents(RISK_UID);
  const before = await risks.findOne({ documentId: input.riskDocumentId, populate: RISK_HISTORY_POPULATE });
  if (!before) throw new RiskWorkflowError(404, "CSRM Risk was not found.");
  if (documentId(before.assessment) !== assessmentDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk ancestor changed.", "ASSESSMENT_CHANGED");
  assertRiskActive(before);
  // Phase 18 (D-14): every stale base, with who last changed its field and when (narrative only; no gate reads it).
  if (input.bases && Object.keys(input.bases).length > 0) {
    const stale = compareCellBases({ current: before, bases: input.bases });
    if (stale.length > 0) {
      const authors = await latestFieldChangeAuthors(input.strapi, { cells: stale.map((cell) => ({ riskId: input.riskDocumentId, field: cell.field })) });
      const byField = authors.get(input.riskDocumentId);
      throw new AssessmentWorkflowError(409, "CSRM Risk changed since it was read.", "RISK_CHANGES_CONFLICT", undefined, undefined, stale.map((cell) => ({
        riskId: input.riskDocumentId,
        field: cell.field,
        base: cell.base,
        current: cell.current,
        changedBy: byField?.get(cell.field)?.changedBy ?? null,
        changedAt: byField?.get(cell.field)?.changedAt ?? null,
      })));
    }
  }
  // Phase 18 (D-20, D-22): the scales and the derived ratings against the stored Risk; a changed input clears its override.
  const ruled = applyRatingRules(parsedFields, before, input.overrideHumanOnly === true);
  const parsed = ruled.fields;
  // Phase 17.1 (D-16, D-17): the residual rating and owner the change leaves, and the executive approver it keeps.
  const previousApprover = documentId(before.executiveApprover);
  const needsApprover = needsExecutiveApprover("residualRating" in parsed ? parsed.residualRating : before.residualRating);
  const namesApprover = "executiveApprover" in parsed;
  const data = await resolveRelations(input.strapi, parsed, input.assessment, !namesApprover && needsApprover ? previousApprover : null,
    documentId(before.riskType));
  const ownerAfter = "riskOwner" in data ? documentId(data.riskOwner) : documentId(before.riskOwner);
  const approverAfter = namesApprover ? documentId(data.executiveApprover) : previousApprover;
  if (approverAfter !== null && !needsApprover) {
    // A newly named approver on a Risk that needs none is refused; one the Risk already had is cleared in this same
    // write, so its history row lists both changes (D-17; research Pitfall 18). Every rating path passes here.
    if (namesApprover && approverAfter !== previousApprover) {
      await assertEligibleExecutiveApprover({ strapi: input.strapi as never, assessmentDocumentId, riskDocumentId: input.riskDocumentId,
        approverDocumentId: approverAfter, riskOwnerDocumentId: ownerAfter, residualRating: null,
        appetite: await namingAppetite(input.strapi as never, assessmentDocumentId) });
    }
    data.executiveApprover = null;
  } else if (approverAfter !== null && namesApprover && (approverAfter !== previousApprover || "riskOwner" in data)) {
    // A new approver, or the one the Risk keeps beside a new owner, passes the one validation.
    await assertEligibleExecutiveApprover({ strapi: input.strapi as never, assessmentDocumentId, riskDocumentId: input.riskDocumentId,
      approverDocumentId: approverAfter, riskOwnerDocumentId: ownerAfter, residualRating: "residualRating" in parsed ? parsed.residualRating : before.residualRating,
      appetite: await namingAppetite(input.strapi as never, assessmentDocumentId) });
  }
  // Relations compare by documentId, so whether anything changes is known before any label is read.
  if (riskChanges(before, { ...before, ...data }, RISK_HISTORY_FIELDS).length === 0) return { ...before, changed: false, changedFields: [], overridesCleared: [] };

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
  if (fields.length === 0) return { ...after, changed: false, changedFields: [], overridesCleared: [] };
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
  return { ...after, changed: true, changedFields: fields.map((change) => change.field), overridesCleared: ruled.overridesCleared };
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
 * Phase 17 (research §G lock order; T-17-11) and 18-REVIEW BB-03: a change that names riskOwner or an executive approver
 * reads the request's assigned analyst under Phase 13's request lock, and the accepted-edit transition writes the request
 * row; withMutableAssessmentMutation takes that lock before the assessment serialisation for every write, so the create
 * and the update take no lock of their own.
 */

/*
 * Phase 17.1 code review BA-01 (D-15, D-59; record 2 "Executive Approvers"): naming an executive approver is a human
 * Security Analyst's act on every path. The batch's literal is human-only in the policy; the risk update and the risk
 * create stay granted to the service identity for its other edits, so here the field is refused, not the route: any
 * `executiveApprover` in the body, `null` included, from a caller without the human grant is 403 in the batch's own
 * approved sentence (csrm-authorization.ts humanAnalystDenialMessage), before any lock, read or write.
 */
const EXECUTIVE_APPROVER_NAMING_HUMAN_ONLY = "CSRM executive approver naming requires a human Security Analyst.";

function assertHumanExecutiveApproverNaming(parsed: RecordValue, humanAnalyst: boolean): void {
  if ("executiveApprover" in parsed && humanAnalyst !== true) throw new AssessmentWorkflowError(403, EXECUTIVE_APPROVER_NAMING_HUMAN_ONLY);
}

/*
 * The Phase 18 code review amendment R1 (BS-03; record 1, "rating overrides are a human Security Analyst's"): an
 * override is a person's judgement (17.1 D-47), so a caller without the human Security Analyst Role can't set or change
 * one. Any override reason in the body, `null` included, is refused here, on the update and the create, before any lock,
 * read or write, in the established human-only form and with no `details.reason`. On a create this is the whole rule;
 * the update's one remaining case, a departing rating alone that keeps a person's stored reason, is refused by
 * `applyRatingRules` inside the lock.
 */
const RATING_OVERRIDE_HUMAN_ONLY = "CSRM rating overrides require a human Security Analyst.";

function assertHumanRatingOverride(parsed: RecordValue, humanAnalyst: boolean): void {
  if (humanAnalyst === true) return;
  if (RATING_STAGES.some((stage) => RATING_FIELDS[stage].overrideReason in parsed)) throw new AssessmentWorkflowError(403, RATING_OVERRIDE_HUMAN_ONLY);
}

function withoutChanged(result: RecordValue & { changed: boolean; changedFields?: readonly string[] }): RecordValue {
  const { changed: _changed, changedFields: _changedFields, ...record } = result;
  return record;
}

export async function createAssessmentRisk(input: {
  strapi: RiskWorkflowStrapi;
  assessmentDocumentId: string;
  analystDocumentId: string;
  /** BA-01: whether the caller holds the create through the human Security Analyst Role (it may name an approver). */
  humanAnalyst: boolean;
  body: unknown;
}): Promise<RecordValue> {
  assertDocumentId(input.assessmentDocumentId, "CSRM assessment identifier is invalid.");
  // Phase 18 (D-14): bases belong to an update of a stored Risk; the create shares the schema and refuses them.
  if (typeof input.body === "object" && input.body !== null && Object.prototype.hasOwnProperty.call(input.body, "bases")) {
    throw new AssessmentWorkflowError(400, INVALID_RISK_MUTATION);
  }
  const parsed = parseWritableRiskFields(input.body);
  assertRequiredRiskStatement(parsed, true);
  assertHumanExecutiveApproverNaming(parsed, input.humanAnalyst);
  assertHumanRatingOverride(parsed, input.humanAnalyst);
  return withoutChanged(await withMutableAssessmentMutation({
    strapi: input.strapi,
    assessmentDocumentId: input.assessmentDocumentId,
    analystDocumentId: input.analystDocumentId,
    transition: (result) => result.changed ? "accepted-edit" : "none",
    // Phase 17.1 (D-07): the Risk it created.
    editDescriptor: (result) => riskEditDescriptor(result, "created"),
    mutate: async ({ assessment }) => {
      // R4: the 1,000-risk bound, counted under the lock before the create.
      await assertAssessmentRiskRoom(input.strapi, input.assessmentDocumentId);
      return createRiskWithinMutation({
        strapi: input.strapi,
        assessment,
        actorDocumentId: input.analystDocumentId,
        source: analystEditSource(input.humanAnalyst),
        fields: parsed,
      });
    },
  }));
}

export async function updateRisk(input: {
  strapi: RiskWorkflowStrapi;
  riskDocumentId: string;
  analystDocumentId: string;
  /**
   * Verifier W-3: the editor holds the update through the human Security Analyst Role, so its edit reviews an AI field.
   * BA-01: and only such a caller names or clears the executive approver.
   */
  humanAnalyst: boolean;
  body: unknown;
}): Promise<RecordValue> {
  assertDocumentId(input.riskDocumentId, "CSRM Risk identifier is invalid.");
  // Phase 18 (D-14): the flat body's optional `bases`; a caller without it keeps today's behaviour.
  const { body, bases } = splitRiskBases(input.body);
  const parsed = parseWritableRiskFields(body);
  assertRequiredRiskStatement(parsed, false);
  assertHumanExecutiveApproverNaming(parsed, input.humanAnalyst);
  assertHumanRatingOverride(parsed, input.humanAnalyst);
  const candidate = await input.strapi.documents(RISK_UID).findOne({
    documentId: input.riskDocumentId,
    populate: { assessment: true },
  });
  if (!candidate) throw new RiskWorkflowError(404, "CSRM Risk was not found.");
  const assessmentDocumentId = documentId(candidate.assessment);
  if (!assessmentDocumentId) throw new AssessmentWorkflowError(409, "CSRM Risk ancestor is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return withoutChanged(await withMutableAssessmentMutation({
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
      source: analystEditSource(input.humanAnalyst),
      riskDocumentId: input.riskDocumentId,
      fields: parsed,
      humanAnalyst: input.humanAnalyst,
      bases,
      overrideHumanOnly: input.humanAnalyst !== true,
    }),
  }));
}

/**
 * The picker's Risk Types (D-31): each carries the controls that apply to it, so the mitigation control picker
 * can offer them first. Only the fields of the bounded applicable-control summary are loaded. Phase 22 (22-09; D-18):
 * a new choice is offered from the active types only; a stored null reads as active.
 */
export async function listRiskTypeDocuments(strapi: RiskWorkflowStrapi): Promise<RecordValue[]> {
  return strapi.documents("api::csrm-risk-type.csrm-risk-type").findMany({
    filters: { $or: [{ isActive: true }, { isActive: { $null: true } }] },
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
