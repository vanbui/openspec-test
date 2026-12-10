import { randomUUID } from "node:crypto";

import {
  AssessmentWorkflowError,
  DECISION_ONLY_RISK_FIELDS,
  loadRiskEditDescriptor,
  parseWritableControlImplementationFields,
  parseWritableRiskFields,
  RISK_WRITABLE_FIELDS,
  validateWritableRiskFields,
  withMutableAssessmentMutation,
  type AssessmentMutationStrapi,
  type RiskCellConflictView,
} from "../../api/csrm-assessment/services/assessment-workflow";
import { MAX_ASSESSMENT_RISKS, projectAnalystRiskDetail } from "../../api/csrm-assessment/services/assessment-scope";
import { assertEligibleExecutiveApprover, namingAppetite } from "../../api/csrm-assessment/services/executive-approvers";
import { assertEligiblePersonOwner, assertEligibleRiskOwner, requestAssignedAnalyst } from "../../api/csrm-assessment/services/risk-owner-nomination";
import { withRequestLock } from "../../api/csrm-assessment-request/services/request-lock";
import {
  createControlImplementationWithinMutation,
  updateControlImplementationWithinMutation,
} from "../../api/csrm-control-implementation/services/control-implementation-workflow";
import {
  assertRiskActive,
  riskTypeRetired,
  createRiskWithinMutation,
  updateRiskWithinMutation,
  type HistorySource,
  type OverrideCleared,
} from "../../api/csrm-risk/services/risk-workflow";
import { fieldChangeKey, latestFieldChangeAuthors } from "../../api/csrm-risk-history-event/services/risk-history";
import { isRegisteredSourceServiceUser } from "../../iam/identity/source-principal";
import type { ConflictReason } from "../conflict-reasons";
import { CONTROL_IMPLEMENTATION_HISTORY_FIELDS, RISK_HISTORY_RELATIONS_POPULATE } from "../risk-history-changes";
import { executiveApproverRequired, overlayStageWrite, RATING_STAGES, resolveRatingWrite, scaleLabel } from "../risk-scale";
import { compareCellBases, DATE_FIELDS } from "./compare-and-set";
import {
  parseRiskChangesBody,
  type ParsedRiskChanges,
  type RiskCellError,
  type RiskCellReason,
  type RiskChangeValues,
  type RiskControlEntry,
} from "./risk-changes-body";

/*
 * The bulk risk change core (Phase 18 D-13, D-14; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The Bulk
 * Change Operation" and "Write Discipline"): the one write path of a risk table save and (18-09) an import commit.
 *
 * One call is one act: one `withMutableAssessmentMutation`, so the assessment's serialisation, row lock and one guard
 * (17.1 D-23's order) run once, and the accepted-edit transition runs once and only when the batch changed something,
 * naming its edit `table-saved` or `import-committed` with the first changed risk (ruling 11). Every refusal is decided
 * before any write, in the record's order: the body (400), the guard (409), every named risk read once on the
 * transaction (404 for a risk absent or of another assessment, 409 RISK_WITHDRAWN), the assessment's room for the
 * creates (409 ASSESSMENT_RISK_LIMIT), every base (409 RISK_CHANGES_CONFLICT with every stale cell) and every cell (400
 * RISK_CHANGES_INVALID with every invalid cell). Only then are the entries applied, sequentially (never concurrently):
 * the updates, then the creates, then the control entries, each through Phase 16's inner functions with the source
 * `table` or `import` and the act's one batch id, so the history, the edited marking, the withdrawn guard, the
 * eligibility rules and the rating rule apply through no second path. No error is caught and continued inside the
 * transaction: any thrown error rolls the whole act back.
 */

type RecordValue = Record<string, unknown>;
type DocumentService = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  count: (query: RecordValue) => Promise<number>;
};
type RiskChangesStrapi = AssessmentMutationStrapi;

const RISK_UID = "api::csrm-risk.csrm-risk";
const CONTROL_UID = "api::csrm-control.csrm-control";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RELATION_UID: Readonly<Record<string, string>> = {
  riskType: "api::csrm-risk-type.csrm-risk-type",
  informationSystemImpacted: "api::csrm-information-system.csrm-information-system",
  informationAssetImpacted: "api::csrm-information-asset.csrm-information-asset",
};

/** A control entry's fields: a control implementation's writable fields but its control, which `controlId` names. */
export const RISK_CHANGES_CONTROL_FIELDS: readonly string[] = Object.freeze(CONTROL_IMPLEMENTATION_HISTORY_FIELDS.filter((field) => field !== "control"));

/** Where a bulk act comes from: a risk table save (18-07) or an import commit (18-09). */
export type RiskChangesSource = { kind: "table" } | { kind: "import" };

export type RiskChangesResult = {
  batchId: string;
  changed: boolean;
  /** The first risk the act changed, in the order applied (updates, then creates, then control entries); null when nothing changed. */
  firstChangedRiskId: string | null;
  updated: Array<{ riskId: string; fields: string[] }>;
  created: Array<{ key: string; riskId: string; riskNumber: string }>;
  controls: Array<{ riskId: string; controlImplementationId: string; controlNumber: string | null; created: boolean }>;
  overridesCleared: Array<{ riskId: string; stage: OverrideCleared["stage"]; reason: string }>;
  /** Every risk the act named or created, as the analyst risk projection reads it after the act, in the order applied. */
  risks: RecordValue[];
};

/**
 * A refusal the core decides before any write, with its closed reason and the cells or conflicts it serves (the first
 * 5,000, R5). `staleRiskIds` is every risk a stale cell is on, never served: an import commit names its drifted risks
 * from it, so R5's cut leaves RISK_IMPORT_DRIFTED's list whole.
 */
export class RiskChangesError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
    readonly reason?: ConflictReason,
    readonly cells: readonly RiskCellError[] = [],
    readonly conflicts: readonly RiskCellConflictView[] = [],
    readonly staleRiskIds: readonly string[] = conflicts.map((conflict) => conflict.riskId),
  ) {
    super(message);
    this.name = "RiskChangesError";
  }
}

const RISK_NOT_FOUND = "CSRM Risk was not found.";
const RISK_LIMIT = "CSRM assessment Risk limit is exceeded.";
const CHANGED_SINCE_READ = "CSRM Risk changed since it was read.";
const CELLS_INVALID = "CSRM risk changes have invalid cells.";
const OWNER_INVALID = "CSRM Risk reference is invalid.";

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

function documents(strapi: RiskChangesStrapi, uid: string): DocumentService {
  return strapi.documents(uid) as unknown as DocumentService;
}

function hasOwn(record: RiskChangeValues, field: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, field);
}

type RowRef = { riskId: string } | { newRowKey: string };

/*
 * Phase 22 (22-09; D-18; ruling 12): an update or a new row that chooses a retired Risk Type refuses the whole act with
 * 409 RISK_TYPE_RETIRED naming the first, in the record's order; naming the type a risk already holds is no new choice,
 * so a risk that holds a retired type saves unchanged. The types are read here, under the request lock, and no Risk Type
 * lock is taken: a retirement racing the act either lands first (the act is refused) or after (the risk keeps the type).
 */
async function assertNoRetiredRiskTypeChosen(strapi: RiskChangesStrapi, parsed: ParsedRiskChanges, risks: ReadonlyMap<string, RecordValue>): Promise<void> {
  const chosen: string[] = [];
  const choose = (fields: RiskChangeValues, stored: string | null) => {
    if (!hasOwn(fields, "riskType")) return;
    const id = documentId(fields.riskType);
    if (id && id !== stored && !chosen.includes(id)) chosen.push(id);
  };
  for (const entry of parsed.updates) choose(entry.fields, documentId(risks.get(entry.riskId)?.riskType));
  for (const entry of parsed.creates) choose(entry.fields, null);
  for (const id of chosen) {
    const type = await documents(strapi, RELATION_UID.riskType).findOne({ documentId: id, fields: ["isActive"] });
    if (type && type.isActive === false) throw riskTypeRetired(id);
  }
}

function cell(ref: RowRef, field: string, reason: RiskCellReason): RiskCellError {
  return { ...ref, field, reason };
}

/* A cell's shape reason from the one parser: a calendar date that does not read, else a value the field does not take. */
function shapeReason(field: string): RiskCellReason {
  return DATE_FIELDS.includes(field) ? "DATE_INVALID" : "VALUE_NOT_ALLOWED";
}

/* The cell reason of an owner or approver refusal from the one eligibility rule; any other error is not the core's. */
function eligibilityReason(error: unknown, fallback: RiskCellReason): RiskCellReason {
  if (!(error instanceof AssessmentWorkflowError)) throw error;
  if (error.status === 400) return "RECORD_NOT_FOUND";
  const reason = error.reason;
  return reason === "OWNER_NOT_ELIGIBLE" || reason === "OWNER_IS_ASSIGNED_ANALYST" || reason === "EXECUTIVE_APPROVER_NOT_ELIGIBLE" || reason === "EXECUTIVE_APPROVER_NOT_NEEDED"
    ? reason
    : fallback;
}

/*
 * 18-REVIEW BB-02 (step 6's "bounded text"): the two risk fields stored as Strapi `string` attributes, a varchar(255)
 * column on PostgreSQL, bounded at 255 characters after the parser's trim, so a longer value is a VALUE_TOO_LONG cell
 * decided with the others, never a failed write.
 */
const STRING_FIELD_MAX_LENGTH = 255;
const STRING_FIELDS: readonly string[] = Object.freeze(["riskCategory", "riskSubCategory"]);

/*
 * The Phase 18 code review amendment R2 (BB-02; record 3, "Bounds"): a risk entry's long text fields and a control
 * entry's evidence are bounded at 65,535 characters as stored (after the parser's trim), counted in UTF-16 code units as
 * the web counts SAVE_TEXT_MAX_LENGTH, so a longer value is a VALUE_TOO_LONG cell decided with the others.
 */
const LONG_TEXT_MAX_LENGTH = 65_535;
const LONG_TEXT_FIELDS: readonly string[] = Object.freeze([
  "issueStatement", "riskStatement", "riskCause", "potentialImpact", "inherentRatingRationale", "residualRatingRationale", "comments", "treatmentPlan",
]);

/*
 * The Phase 18 code review amendment R5 (TS-06; record 3, "Bounds"): a RISK_CHANGES_INVALID refusal lists at most the
 * first 5,000 invalid cells and a RISK_CHANGES_CONFLICT refusal the first 5,000 stale cells, in the order the core checks
 * them (updates, then creates, then control entries, each in the body's order), the specification's published bound.
 * The rest are found on the next save; nothing is written either way.
 */
const REFUSAL_LIST_MAX = 5_000;

/** Facts read once per act, on the transaction, for the cell checks. */
type CellContext = {
  strapi: RiskChangesStrapi;
  assessmentDocumentId: string;
  assignedAnalyst: string | null;
};

/* A person named as an owner: never a registered source service, an eligible person under the one rule. */
async function personCell(context: CellContext, ref: RowRef, field: string, ownerId: string, risk?: { assignedAnalyst: string | null; keptApprover: string | null }): Promise<RiskCellError | null> {
  if (await isRegisteredSourceServiceUser(context.strapi as never, ownerId)) return cell(ref, field, "OWNER_NOT_ELIGIBLE");
  try {
    if (risk) {
      await assertEligibleRiskOwner({ strapi: context.strapi as never, ownerDocumentId: ownerId, assignedAnalystDocumentId: risk.assignedAnalyst, executiveApproverDocumentId: risk.keptApprover, invalidMessage: OWNER_INVALID });
    } else {
      await assertEligiblePersonOwner({ strapi: context.strapi as never, ownerDocumentId: ownerId, invalidMessage: OWNER_INVALID });
    }
    return null;
  } catch (error) {
    return cell(ref, field, eligibilityReason(error, "OWNER_NOT_ELIGIBLE"));
  }
}

/*
 * Every invalid cell of one risk row against `current` (the stored risk, or an empty record for a create), by the same
 * rules the inner functions apply: each field's shape, the required statement, the scales, the derived rating and its
 * override, the exception fields (17.1 D-44), unknown records, owner, treatment owner and executive approver eligibility.
 * The inner functions still apply every rule at write time; this collects every cell first, so the refusal names them all.
 */
async function riskRowCells(context: CellContext, input: {
  ref: RowRef;
  fields: RiskChangeValues;
  current: RecordValue;
  write: "create" | "update";
  riskDocumentId: string;
}): Promise<RiskCellError[]> {
  const { ref, fields, current } = input;
  const cells: RiskCellError[] = [];
  const valid: RecordValue = {};
  for (const field of Object.keys(fields)) {
    try {
      parseWritableRiskFields({ [field]: fields[field] });
      valid[field] = fields[field];
    } catch (error) {
      if (!(error instanceof AssessmentWorkflowError)) throw error;
      cells.push(cell(ref, field, field === "riskStatement" ? "VALUE_REQUIRED" : shapeReason(field)));
    }
  }
  const parsed = Object.keys(valid).length > 0 ? parseWritableRiskFields(valid) : {};
  // The statement is required: a create names one, and an update never empties it (an empty one is refused above).
  const statementMissing = hasOwn(valid, "riskStatement")
    ? typeof parsed.riskStatement !== "string" || parsed.riskStatement.length === 0
    : input.write === "create" && !hasOwn(fields, "riskStatement");
  if (statementMissing) cells.push(cell(ref, "riskStatement", "VALUE_REQUIRED"));
  for (const field of STRING_FIELDS) {
    const value = parsed[field];
    if (typeof value === "string" && value.length > STRING_FIELD_MAX_LENGTH) cells.push(cell(ref, field, "VALUE_TOO_LONG"));
  }
  for (const field of LONG_TEXT_FIELDS) {
    const value = parsed[field];
    if (typeof value === "string" && value.length > LONG_TEXT_MAX_LENGTH) cells.push(cell(ref, field, "VALUE_TOO_LONG"));
  }
  // Phase 17.1 (D-44): the exception is the executive's, written only by release and close.
  for (const field of DECISION_ONLY_RISK_FIELDS) {
    if (hasOwn(fields, field) && (input.write === "update" || (fields[field] !== null && fields[field] !== undefined))) {
      cells.push(cell(ref, field, "DECISION_FIELD_NOT_WRITABLE"));
    }
  }
  // Phase 18 (D-20, D-22): the scales, the derived ratings and their override reasons, from the one rule.
  for (const error of validateWritableRiskFields(parsed, current)) cells.push(cell(ref, error.field, error.reason));
  const ruled: RecordValue = { ...parsed };
  for (const stage of RATING_STAGES) {
    const resolution = resolveRatingWrite({ stage, current, incoming: parsed });
    // 18-REVIEW BS-01: the residual rating the write will store, trimmed when the rule judged it not sent.
    if (resolution.ok) overlayStageWrite(ruled, stage, resolution.write);
  }
  // Unknown records the risk would name.
  for (const [field, uid] of Object.entries(RELATION_UID)) {
    if (!hasOwn(valid, field) || valid[field] === null) continue;
    const id = documentId(valid[field]);
    if (!id || !await documents(context.strapi, uid).findOne({ documentId: id })) cells.push(cell(ref, field, "RECORD_NOT_FOUND"));
  }
  // The executive approver the change leaves (17.1 D-16, D-17), read with the residual rating it derives.
  const residual = hasOwn(ruled, "residualRating") ? ruled.residualRating : current.residualRating;
  // 18-REVIEW BS-02: the stored rating read through readScaleValue, as the write path and readiness read it.
  const residualLabel = scaleLabel("rating", residual);
  const needsApprover = residualLabel !== null && executiveApproverRequired(residualLabel);
  const previousApprover = documentId(current.executiveApprover);
  const namesApprover = hasOwn(valid, "executiveApprover");
  if (hasOwn(valid, "riskOwner") && valid.riskOwner !== null) {
    const ownerId = documentId(valid.riskOwner);
    const refused = ownerId
      ? await personCell(context, ref, "riskOwner", ownerId, { assignedAnalyst: context.assignedAnalyst, keptApprover: !namesApprover && needsApprover ? previousApprover : null })
      : cell(ref, "riskOwner", "VALUE_NOT_ALLOWED");
    if (refused) cells.push(refused);
  }
  if (hasOwn(valid, "treatmentOwner") && valid.treatmentOwner !== null) {
    const ownerId = documentId(valid.treatmentOwner);
    const refused = ownerId ? await personCell(context, ref, "treatmentOwner", ownerId) : cell(ref, "treatmentOwner", "VALUE_NOT_ALLOWED");
    if (refused) cells.push(refused);
  }
  if (namesApprover && valid.executiveApprover !== null) {
    const approverId = documentId(valid.executiveApprover);
    const ownerAfter = hasOwn(valid, "riskOwner") ? documentId(valid.riskOwner) : documentId(current.riskOwner);
    if (!approverId) cells.push(cell(ref, "executiveApprover", "VALUE_NOT_ALLOWED"));
    else if (!needsApprover) {
      if (approverId !== previousApprover) cells.push(cell(ref, "executiveApprover", "EXECUTIVE_APPROVER_NOT_NEEDED"));
    } else if (approverId !== previousApprover || hasOwn(valid, "riskOwner")) {
      try {
        await assertEligibleExecutiveApprover({
          strapi: context.strapi as never,
          assessmentDocumentId: context.assessmentDocumentId,
          riskDocumentId: input.riskDocumentId,
          approverDocumentId: approverId,
          riskOwnerDocumentId: ownerAfter,
          residualRating: residual,
          appetite: await namingAppetite(context.strapi as never, context.assessmentDocumentId),
        });
      } catch (error) {
        cells.push(cell(ref, "executiveApprover", eligibilityReason(error, "EXECUTIVE_APPROVER_NOT_ELIGIBLE")));
      }
    }
  }
  return cells;
}

/* Every invalid cell of one control entry: its control, a second entry for the same control and row, each field's shape and its owner. */
async function controlEntryCells(context: CellContext, entry: RiskControlEntry, ref: RowRef, control: RecordValue | null, duplicate: boolean): Promise<RiskCellError[]> {
  const cells: RiskCellError[] = [];
  if (!control) cells.push(cell(ref, "controlId", "RECORD_NOT_FOUND"));
  if (duplicate) cells.push(cell(ref, "controlId", "CONTROL_ALREADY_ON_RISK"));
  for (const field of Object.keys(entry.fields)) {
    try {
      parseWritableControlImplementationFields({ [field]: entry.fields[field] });
    } catch (error) {
      if (!(error instanceof AssessmentWorkflowError)) throw error;
      cells.push(cell(ref, field, shapeReason(field)));
      continue;
    }
    // R2: the evidence is long text, stored as sent.
    if (field === "evidence" && typeof entry.fields.evidence === "string" && entry.fields.evidence.length > LONG_TEXT_MAX_LENGTH) {
      cells.push(cell(ref, "evidence", "VALUE_TOO_LONG"));
    }
    if (field === "controlOwner" && entry.fields.controlOwner !== null) {
      const ownerId = documentId(entry.fields.controlOwner);
      const refused = ownerId ? await personCell(context, ref, "controlOwner", ownerId) : cell(ref, "controlOwner", "VALUE_NOT_ALLOWED");
      if (refused) cells.push(refused);
    }
  }
  return cells;
}

/*
 * Phase 17 (research §G lock order; T-17-11) and 18-REVIEW BB-03: every act takes Phase 13's request lock first, then
 * the assessment serialisation (withMutableAssessmentMutation, told the lock is held). An act that names a risk owner
 * or an executive approver reads the request's assigned analyst, and any act's accepted-edit transition may write the
 * request row (a drafted assessment's first edit), so no act holds the queue while it waits for the request row.
 */
async function withActRequestLock<T>(strapi: RiskChangesStrapi, assessmentDocumentId: string, work: () => Promise<T>): Promise<T> {
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const requestDocumentId = documentId(assessment.assessmentRequest);
  // 18-REVIEW BB-08: the same broken record (an assessment with no request) reads one message, the wrapper's.
  if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return withRequestLock(strapi as never, requestDocumentId, work);
}

const NAMED_RISK_POPULATE = {
  assessment: { fields: ["documentId"] },
  ...RISK_HISTORY_RELATIONS_POPULATE,
  controlImplementations: { populate: { control: true, controlOwner: true } },
} as const;

const PROJECTED_RISK_POPULATE = {
  riskType: true,
  riskOwner: true,
  informationSystemImpacted: true,
  informationAssetImpacted: true,
  treatmentOwner: true,
  controlImplementations: { populate: { control: true } },
  withdrawnBy: { fields: ["documentId", "displayName"] },
} as const;

/* The analyst risk projection of each risk, in `riskIds`' order, without the AI provenance the full detail read carries. */
async function projectedRisks(strapi: RiskChangesStrapi, riskIds: readonly string[]): Promise<RecordValue[]> {
  if (riskIds.length === 0) return [];
  const rows = await documents(strapi, RISK_UID).findMany({ filters: { documentId: { $in: [...riskIds] } }, populate: PROJECTED_RISK_POPULATE, limit: riskIds.length });
  const byId = new Map(rows.map((row) => [String(row.documentId), row]));
  return riskIds.flatMap((riskId) => {
    const row = byId.get(riskId);
    if (!row) return [];
    const { aiProvenance: _aiProvenance, ...projection } = projectAnalystRiskDetail(row);
    return [projection];
  });
}

/* The implementation of `controlId` on a stored risk, from the risk read, or null. */
function implementationOf(risk: RecordValue | undefined, controlId: string): RecordValue | null {
  const implementations = risk && Array.isArray(risk.controlImplementations) ? risk.controlImplementations : [];
  return implementations.find((implementation) => isRecord(implementation) && documentId(implementation.control) === controlId) as RecordValue | undefined ?? null;
}

function controlRef(entry: RiskControlEntry): RowRef {
  return entry.target.kind === "risk" ? { riskId: entry.target.riskId } : { newRowKey: entry.target.newRowKey };
}

/**
 * One bulk act (see the module comment). `actor` is the resolved IdamBox User's documentId; `generateRiskNumber` is
 * research Answer 4's test seam for `createWithRiskNumber`. `assertBeforeWrite` (18-09; D-23) is an import commit's
 * drift check: it is called inside the transaction, under the lock, with every named risk as step 3 read it (its
 * control implementations populated), before any other refusal is decided or anything is written; whatever it throws
 * refuses the act.
 */
export async function saveRiskChanges(strapi: RiskChangesStrapi, input: {
  assessmentDocumentId: string;
  actor: string;
  body: unknown;
  source: RiskChangesSource;
  /*
   * 18-REVIEW BB-04: whether the caller holds the operation through the human Security Analyst Role, as the single path
   * computes it (isHumanSecurityAnalyst, which also excludes a registered source service); only such an edit reviews an
   * AI field it changes. The handler refuses any caller the policy did not admit as a human analyst first.
   */
  humanAnalyst: boolean;
  generateRiskNumber?: () => string;
  assertBeforeWrite?: (loaded: readonly RecordValue[]) => void | Promise<void>;
}): Promise<RiskChangesResult> {
  // (1) The body, closed and bounded, before any read.
  const parsed = parseRiskChangesBody(input.body, { writableFields: RISK_WRITABLE_FIELDS, controlFields: RISK_CHANGES_CONTROL_FIELDS });
  const batchId = randomUUID();
  const historySource: HistorySource = { kind: input.source.kind, batchId };
  const editKind = input.source.kind === "import" ? "import-committed" : "table-saved";

  return withActRequestLock(strapi, input.assessmentDocumentId, () => withMutableAssessmentMutation({
    requestLock: "held",
    strapi,
    assessmentDocumentId: input.assessmentDocumentId,
    analystDocumentId: input.actor,
    // (2) The guard runs once in the wrapper; the transition runs once, and only when the act changed something.
    transition: (result: RiskChangesResult) => result.changed ? "accepted-edit" : "none",
    editDescriptor: (result: RiskChangesResult) => loadRiskEditDescriptor(strapi, String(result.firstChangedRiskId), editKind),
    mutate: async ({ assessment, assessmentRequest }) => {
      const assessmentDocumentId = input.assessmentDocumentId;
      // (3) Every named risk, read once on the transaction: one absent or of another assessment fails the whole act.
      const namedIds = [...new Set([
        ...parsed.updates.map((entry) => entry.riskId),
        ...parsed.controls.flatMap((entry) => entry.target.kind === "risk" ? [entry.target.riskId] : []),
      ])];
      const named = namedIds.length === 0 ? [] : await documents(strapi, RISK_UID).findMany({
        filters: { documentId: { $in: namedIds } },
        populate: NAMED_RISK_POPULATE,
        limit: namedIds.length,
      });
      const risks = new Map(named.map((risk) => [String(risk.documentId), risk]));
      // 18-09 (D-23): an import commit decides drift here, under the lock, before any refusal or write.
      if (input.assertBeforeWrite) await input.assertBeforeWrite(named);
      for (const riskId of namedIds) {
        const risk = risks.get(riskId);
        if (!risk || documentId(risk.assessment) !== assessmentDocumentId) throw new RiskChangesError(404, RISK_NOT_FOUND);
      }
      for (const riskId of namedIds) assertRiskActive(risks.get(riskId));

      // (4) The assessment's room for the creates.
      if (parsed.creates.length > 0) {
        const count = await documents(strapi, RISK_UID).count({ filters: { assessment: { documentId: { $eq: assessmentDocumentId } } } });
        if (parsed.creates.length > MAX_ASSESSMENT_RISKS - count) throw new RiskChangesError(409, RISK_LIMIT, "ASSESSMENT_RISK_LIMIT");
      }

      // (5) Every base, compared with the stored value under the lock.
      // A control cell keeps its control for the author read only; the served conflict names no control (BB-05).
      const stale: Array<{ riskId: string; field: string; base: RiskCellConflictView["base"]; current: RiskCellConflictView["current"]; controlId?: string }> = [];
      for (const entry of parsed.updates) {
        for (const conflict of compareCellBases({ current: risks.get(entry.riskId) ?? {}, bases: entry.bases })) stale.push({ riskId: entry.riskId, ...conflict });
      }
      for (const entry of parsed.controls) {
        if (entry.target.kind !== "risk" || Object.keys(entry.bases).length === 0) continue;
        const riskId = entry.target.riskId;
        const implementation = implementationOf(risks.get(riskId), entry.controlId) ?? {};
        for (const conflict of compareCellBases({ current: implementation, bases: entry.bases })) stale.push({ riskId, ...conflict, controlId: entry.controlId });
      }
      if (stale.length > 0) {
        const listed = stale.slice(0, REFUSAL_LIST_MAX);
        const authors = await latestFieldChangeAuthors(strapi, { cells: listed });
        throw new RiskChangesError(409, CHANGED_SINCE_READ, "RISK_CHANGES_CONFLICT", [], listed.map(({ controlId, ...entry }) => ({
          ...entry,
          changedBy: authors.get(entry.riskId)?.get(fieldChangeKey(entry.field, controlId))?.changedBy ?? null,
          changedAt: authors.get(entry.riskId)?.get(fieldChangeKey(entry.field, controlId))?.changedAt ?? null,
        })), [...new Set(stale.map((entry) => entry.riskId))]);
      }

      // (6) Every cell, against its risk's current values.
      const requestDocumentId = documentId(assessmentRequest);
      const context: CellContext = {
        strapi,
        assessmentDocumentId,
        assignedAnalyst: requestDocumentId ? await requestAssignedAnalyst(strapi as never, requestDocumentId) : null,
      };
      // R5: once the first 5,000 cells are known, no later entry can change which are listed, so checking stops there.
      const cells: RiskCellError[] = [];
      const listFull = () => cells.length >= REFUSAL_LIST_MAX;
      for (const entry of parsed.updates) {
        if (listFull()) break;
        cells.push(...await riskRowCells(context, { ref: { riskId: entry.riskId }, fields: entry.fields, current: risks.get(entry.riskId) ?? {}, write: "update", riskDocumentId: entry.riskId }));
      }
      for (const entry of parsed.creates) {
        if (listFull()) break;
        cells.push(...await riskRowCells(context, { ref: { newRowKey: entry.key }, fields: entry.fields, current: {}, write: "create", riskDocumentId: entry.key }));
      }
      const controls = new Map<string, RecordValue | null>();
      const seenControls = new Set<string>();
      for (const entry of parsed.controls) {
        if (listFull()) break;
        if (!controls.has(entry.controlId)) controls.set(entry.controlId, await documents(strapi, CONTROL_UID).findOne({ documentId: entry.controlId }));
        const ref = controlRef(entry);
        const rowKey = `${"riskId" in ref ? `risk:${ref.riskId}` : `new:${ref.newRowKey}`}|${entry.controlId}`;
        cells.push(...await controlEntryCells(context, entry, ref, controls.get(entry.controlId) ?? null, seenControls.has(rowKey)));
        seenControls.add(rowKey);
      }
      if (cells.length > 0) throw new RiskChangesError(400, CELLS_INVALID, "RISK_CHANGES_INVALID", cells.slice(0, REFUSAL_LIST_MAX));
      // Phase 22 (22-09; D-18; ruling 12): a retired Risk Type is no new choice, so the whole act is refused.
      await assertNoRetiredRiskTypeChosen(strapi, parsed, risks);

      // (7) Apply, one entry at a time, in the record's order, through Phase 16's inner functions.
      const result: RiskChangesResult = { batchId, changed: false, firstChangedRiskId: null, updated: [], created: [], controls: [], overridesCleared: [], risks: [] };
      const touched: string[] = [];
      const touch = (riskId: string) => { if (!touched.includes(riskId)) touched.push(riskId); };
      const changedRisk = (riskId: string) => {
        result.changed = true;
        result.firstChangedRiskId ??= riskId;
      };
      for (const entry of parsed.updates) {
        touch(entry.riskId);
        if (Object.keys(entry.fields).length === 0) continue;
        const updated = await updateRiskWithinMutation({
          strapi: strapi as never,
          assessment,
          actorDocumentId: input.actor,
          source: historySource,
          riskDocumentId: entry.riskId,
          fields: entry.fields,
          // The operation is human-only (HUMAN_ANALYST_ONLY_OPERATIONS); the caller's own fact decides the AI review (BB-04).
          humanAnalyst: input.humanAnalyst,
        });
        for (const cleared of updated.overridesCleared) result.overridesCleared.push({ riskId: entry.riskId, ...cleared });
        if (!updated.changed) continue;
        changedRisk(entry.riskId);
        result.updated.push({ riskId: entry.riskId, fields: [...updated.changedFields] });
      }
      const createdIds = new Map<string, string>();
      for (const entry of parsed.creates) {
        const created = await createRiskWithinMutation({
          strapi: strapi as never,
          assessment,
          actorDocumentId: input.actor,
          source: historySource,
          fields: entry.fields,
          ...(input.generateRiskNumber ? { generateRiskNumber: input.generateRiskNumber } : {}),
        });
        const riskId = String(created.documentId);
        createdIds.set(entry.key, riskId);
        touch(riskId);
        changedRisk(riskId);
        for (const cleared of created.overridesCleared) result.overridesCleared.push({ riskId, ...cleared });
        result.created.push({ key: entry.key, riskId, riskNumber: String(created.riskNumber) });
      }
      for (const entry of parsed.controls) {
        const riskId = entry.target.kind === "risk" ? entry.target.riskId : String(createdIds.get(entry.target.newRowKey));
        touch(riskId);
        const existing = entry.target.kind === "risk" ? implementationOf(risks.get(riskId), entry.controlId) : null;
        const control = controls.get(entry.controlId) ?? null;
        const controlNumber = typeof control?.controlNumber === "string" ? control.controlNumber : null;
        if (existing) {
          if (Object.keys(entry.fields).length === 0) continue;
          const updated = await updateControlImplementationWithinMutation(strapi as never, {
            implementationDocumentId: String(existing.documentId),
            riskDocumentId: riskId,
            assessmentDocumentId,
            body: entry.fields,
            actorDocumentId: input.actor,
            source: historySource,
          });
          if (!updated.changed) continue;
          changedRisk(riskId);
          result.controls.push({ riskId, controlImplementationId: String(existing.documentId), controlNumber, created: false });
        } else {
          // A control not on the risk is added as Planned unless its fields set a status (the record's control entries);
          // a null status sets none, so it is Planned too (18-REVIEW BB-06).
          const created = await createControlImplementationWithinMutation(strapi as never, {
            riskDocumentId: riskId,
            assessmentDocumentId,
            body: { ...entry.fields, controlStatus: entry.fields.controlStatus ?? "Planned", control: entry.controlId },
            actorDocumentId: input.actor,
            source: historySource,
          });
          changedRisk(riskId);
          result.controls.push({ riskId, controlImplementationId: String(created.documentId), controlNumber, created: true });
        }
      }
      result.risks = await projectedRisks(strapi, touched);
      return result;
    },
  }));
}
