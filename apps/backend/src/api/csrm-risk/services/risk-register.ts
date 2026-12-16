import { ALERT_DUE_SOON_WINDOW_DAYS, HEAT_MAP_RISK_CAP, TREND_ID_CHUNK } from "../../../csrm/insights/insight-constants";
import { foldHeatMap, NOT_ON_SCALE, type HeatMapRow, type HeatMapSideCounts } from "../../../csrm/insights/heat-map-fold";
import {
  applyTreatmentDueStatePredicate,
  applyTreatmentStatusPredicate,
  deriveTreatmentDueState,
  TREATMENT_APPLICABLE_SQL,
  TREATMENT_DERIVED_STATUS_SQL,
  TREATMENT_EFFECTIVE_PROGRESS_SQL,
  TREATMENT_GOVERNING_DATE_SQL,
  type TreatmentDueState,
} from "../../../csrm/insights/treatment-due-state";
import {
  deriveTreatmentStatus,
  effectiveTreatmentProgress,
  governingTreatmentDate,
  isTreatmentApplicable,
  type TreatmentTrackingFacts,
} from "../../../csrm/treatment/treatment-facts";
import {
  applyConfirmedAcceptancePredicate,
  applyDecisionReviewStatePredicate,
  COMPLETING_ACT_REVIEW_DATE_SQL,
  decisionReviewDate,
  decisionReviewDateSql,
  decisionReviewers,
  decisionReviewState,
  type DecisionReviewSqlDialect,
  type DecisionReviewState,
} from "../../../csrm/treatment/decision-review";
import { executiveApproverRequired, isException, isRiskRating, publishedRiskScale, riskAppetite, RISK_RATINGS, type PublishedRiskScale } from "../../../csrm/risk-scale";
import { NO_POST_RELEASE, readAnalystPostRelease, type AnalystPostRelease } from "../../../csrm/treatment/owner-risk-read";
import { isUtcDate } from "../../../csrm/insights/utc-date";
import { activeRiskSql, isActiveRisk, withdrawnRiskSql } from "../../../csrm/active-risk";
import { releasedDecisionOfRisk } from "../../../csrm/acceptance/released-decision";
import { projectRiskAuthority, projectRiskDecision, RISK_DECISION_POPULATE } from "../../csrm-assessment/services/acceptance-projection";
import { decisionRowFactsOf } from "../../csrm-assessment/services/acceptance-rounds";
import { projectRiskWithdrawal } from "../../csrm-assessment/services/assessment-scope";
import { isReleased } from "../../csrm-assessment/services/assessment-workflow";
import {
  parseRiskRegisterExportQuery,
  parseRiskRegisterQuery,
  RiskRegisterQueryError,
  RISK_REGISTER_ASSESSMENT_TYPES,
  RISK_REGISTER_EFFECTIVENESS_RATINGS,
  RISK_REGISTER_POSITION_FILTERS,
  RISK_REGISTER_RATINGS,
  RISK_REGISTER_TREATMENT_ACTIONS,
  RISK_REGISTER_TREATMENT_STATUSES,
  type RiskRegisterFilters,
  type RiskRegisterSort,
} from "./risk-register-query";

type RecordValue = Record<string, unknown>;
type QueryBuilder = {
  clone: () => QueryBuilder;
  countDistinct: (value: RecordValue) => QueryBuilder;
  first: () => Promise<RecordValue | undefined>;
  leftJoin: (table: string, left: string, right: string) => QueryBuilder;
  limit: (value: number) => QueryBuilder;
  offset: (value: number) => QueryBuilder;
  orderBy: (column: string, direction: "asc" | "desc") => QueryBuilder;
  orderByRaw: (sql: string, bindings?: unknown[]) => QueryBuilder;
  select: (column: string) => QueryBuilder;
  where: ((column: string, value: unknown) => QueryBuilder)
    & ((column: string, operator: string, value: unknown) => QueryBuilder)
    & ((callback: (query: QueryBuilder) => void) => QueryBuilder);
  orWhere: ((column: string, value: unknown) => QueryBuilder)
    & ((column: string, operator: string, value: unknown) => QueryBuilder)
    & ((callback: (query: QueryBuilder) => void) => QueryBuilder);
  orWhereRaw: (sql: string, bindings?: unknown[]) => QueryBuilder;
  whereExists: (callback: (query: QueryBuilder) => void) => QueryBuilder;
  whereNotExists: (callback: (query: QueryBuilder) => void) => QueryBuilder;
  whereRaw: (sql: string, bindings?: unknown[]) => QueryBuilder;
  from: (table: string) => QueryBuilder;
  then: Promise<RecordValue[]>["then"];
};
type Connection = ((table: string) => QueryBuilder) & { raw: (sql: string, bindings?: unknown[]) => unknown; client?: { config?: { client?: unknown } } };

/** The dialect a raw date expression is written for: PostgreSQL by its knex client name, SQLite otherwise. */
function dialectOf(connection: Connection): DecisionReviewSqlDialect {
  const client = connection.client?.config?.client;
  return client === "pg" || client === "postgres" || client === "postgresql" ? "postgres" : "sqlite";
}

/**
 * The branch of the register's scope a Risk is in (D-40, D-44): released when its parent assessment
 * carries the complete release facts, under assessment when the parent is a draft or in review with
 * none. Every listed Risk is in exactly one.
 */
export type RiskRegisterStage = "released" | "under-assessment";

export type RiskRegisterItem = {
  documentId: string;
  riskNumber: string;
  riskStatement: string | null;
  inherentRating: string | null;
  residualRating: string | null;
  /** Phase 20 D-08: derived on read by the one rule (deriveTreatmentStatus); the stored column for an untracked Risk. */
  treatmentStatus: string | null;
  treatmentOwner: { documentId: string; displayName: string } | null;
  targetDate: string | null;
  /** Derived on read by the single rule (D-26; Phase 20 D-09): not-tracked without a tracked treatment. */
  treatmentDueState: TreatmentDueState;
  assessment: { documentId: string; assessmentNumber: string; title: string };
  stage: RiskRegisterStage;
  /** The recorded JDL treatment action (D-44); "accepted" is a released, open Risk with Accept, decided by the reader. */
  treatmentAction: typeof RISK_REGISTER_TREATMENT_ACTIONS[number] | null;
  /** D-41: released, open, and Accept; computed here so a closed Risk is never marked Accepted. Phase 20 D-17: and not a decision not confirmed. */
  accepted: boolean;
  /* Phase 20 (D-22, D-23): through the risk's request, and the risk's living state after release. */
  assessmentType: typeof RISK_REGISTER_ASSESSMENT_TYPES[number] | null;
  division: string | null;
  businessUnit: string | null;
  /** The effective progress of an applicable treatment (D-07), else null. */
  treatmentProgress: string | null;
  /** The governing resolve date of an applicable treatment (G-16), else null. */
  resolveDate: string | null;
  /** The decision review's date and state, or null when none applies (D-17). */
  decisionReview: { date: string | null; state: DecisionReviewState } | null;
  closedOn: string | null;
  /** The standing completing act: who decided and in which part (17.1 D-36), for the Accepted risks view. */
  decision: { decidedBy: { documentId: string; displayName: string }; authority: "risk-owner" | "executive-approver" } | null;
};

/** Phase 20 (D-17, D-23): the facts a page's rows read beyond the hydrated risk, from one query and one decision read. */
export type RiskRegisterRowFacts = Readonly<{
  completingReviewDate: string | null;
  hasDecisionRows: boolean;
  decision: RiskRegisterItem["decision"];
}>;

/**
 * The relations an export may add to a hydrated row (19-04; D-06): only the ones its chosen columns read. The list
 * never asks for them, so a list row is hydrated exactly as before.
 */
export const RISK_REGISTER_HYDRATE_RELATIONS = ["riskOwner", "riskType", "informationSystemImpacted", "informationAssetImpacted"] as const;
export type RiskRegisterHydrateRelation = typeof RISK_REGISTER_HYDRATE_RELATIONS[number];

/**
 * The count and the page read one parsed filter model and the list's `today`, the UTC calendar date the
 * dueState filter is evaluated on (G-16), so the total always equals the rows it pages.
 */
export type RiskRegisterRepository = {
  count: (filters: RiskRegisterFilters, today: string) => Promise<number>;
  selectPage: (input: { filters: RiskRegisterFilters; sort: RiskRegisterSort; offset: number; limit: number; today: string }) => Promise<string[]>;
  hydrate: (documentIds: readonly string[], options?: { relations?: readonly RiskRegisterHydrateRelation[] }) => Promise<RecordValue[]>;
  selectedLabels?: (filters: RiskRegisterFilters) => Promise<Record<string, { documentId: string; label: string }>>;
  /** Phase 20: the rows' decision facts by documentId; absent, every row reads none. */
  rowFacts?: (documentIds: readonly string[]) => Promise<Map<string, RiskRegisterRowFacts>>;
};

/** Phase 21 (21-12; D-15): one matched risk's stored positions, keyed by its row id for the keyset page. */
export type RiskHeatMapPositionRow = {
  id: number;
  inherentLikelihood: unknown;
  highestInherentConsequence: unknown;
  residualLikelihood: unknown;
  highestResidualConsequence: unknown;
};

/**
 * Phase 21 (21-12; F-B11): what the heat map reads, both through the register's one base query: the matched total, and the
 * positions of the matched risks a keyset page at a time (row id above `afterId`, ascending).
 */
export type RiskHeatMapRepository = {
  count: RiskRegisterRepository["count"];
  heatMapPositions: (input: { filters: RiskRegisterFilters; today: string; afterId: number; limit: number }) => Promise<RiskHeatMapPositionRow[]>;
};

export const MAX_RISK_DETAIL_CONTROL_IMPLEMENTATIONS = 1_000;
/** Phase 17.1: at most this many decision rows of one Risk are read (twenty rounds of twenty revisions each fit). */
export const MAX_RISK_DETAIL_DECISION_ROWS = 1_000;

export type RiskRegisterDetailRepository = {
  findRisk: (documentId: string) => Promise<RecordValue | null>;
  findControlImplementations: (riskDocumentId: string, limit: number) => Promise<RecordValue[]>;
  /** Phase 17.1 (D-52): the Risk's decision rows, oldest first, populated with RISK_DECISION_POPULATE. */
  findDecisionRows: (riskDocumentId: string, limit: number) => Promise<RecordValue[]>;
  /** Phase 20 (D-13 to D-16): a released risk's living state for the viewer; absent, the detail serves none. */
  findPostRelease?: (riskDocumentId: string, state: unknown) => Promise<AnalystPostRelease>;
};

export class RiskRegisterError extends Error {
  constructor(public readonly status: 400 | 403 | 404, message: string) {
    super(message);
    this.name = "RiskRegisterError";
  }
}

const RISK_DETAIL_SCALAR_FIELDS = [
  "issueStatement", "riskStatement", "riskCategory", "riskSubCategory", "riskCause", "potentialImpact", "dataClassification",
  "inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale", "residualLikelihood",
  "highestResidualConsequence", "residualRating", "residualRatingRationale", "controlEffectiveness", "riskVelocity",
  "identifiedDate", "targetDate", "closureDate", "isExempted", "exemptionReviewDate", "escalationDetails", "comments",
  "riskCommunicationDate", "treatmentAction", "treatmentPlan", "treatmentResolveDate", "treatmentStatus",
] as const;

/** A closed value, or null when it is absent or outside its published vocabulary (CR-101). */
function closedValue<const T extends readonly string[]>(value: unknown, vocabulary: T): T[number] | null {
  return vocabulary.find((candidate) => candidate === value) ?? null;
}

/*
 * CR-101: the detail's closed values and their published vocabularies (RiskDetail). A stored value outside its
 * vocabulary (legacy or directly written data) is served as not provided, as the register row serves it, so a
 * Risk the register lists under "Not rated" or "Not provided" always opens.
 */
const RISK_DETAIL_CLOSED_FIELDS: Readonly<Partial<Record<typeof RISK_DETAIL_SCALAR_FIELDS[number], readonly string[]>>> = {
  dataClassification: ["Public", "Internal", "Restricted", "Critical Infrastructure Sensitive"],
  inherentRating: RISK_REGISTER_RATINGS,
  residualRating: RISK_REGISTER_RATINGS,
  controlEffectiveness: RISK_REGISTER_EFFECTIVENESS_RATINGS,
  riskVelocity: ["Low", "Moderate", "High", "Very High"],
  treatmentAction: RISK_REGISTER_TREATMENT_ACTIONS,
  treatmentStatus: RISK_REGISTER_TREATMENT_STATUSES,
};
/** The JDL control statuses of a mitigation control (RiskDetailControlImplementation). */
const RISK_CONTROL_STATUSES = ["Existing", "Planned", "Implemented", "Retired"] as const;

type RiskDetailUser = { documentId: string; displayName: string };
type RiskDetailNamedRelation = { documentId: string; name: string };
type RiskDetail = RecordValue & { parentLock: "mutable" | "released"; withdrawal: RecordValue | null };

function detailUnavailable(): never {
  throw new RiskRegisterError(404, "CSRM Risk is not available.");
}

function projectDetailUser(value: unknown): RiskDetailUser | null {
  if (value === null || value === undefined) return null;
  if (!isRecord(value) || typeof value.documentId !== "string" || typeof value.displayName !== "string") detailUnavailable();
  return { documentId: value.documentId, displayName: value.displayName };
}

function projectNamedRelation(value: unknown): RiskDetailNamedRelation | null {
  if (value === null || value === undefined) return null;
  if (!isRecord(value) || typeof value.documentId !== "string" || typeof value.name !== "string") detailUnavailable();
  return { documentId: value.documentId, name: value.name };
}

function projectRiskType(value: unknown): RecordValue | null {
  const relation = projectNamedRelation(value);
  if (!relation) return null;
  if (!isRecord(value)) detailUnavailable();
  return { ...relation, description: typeof value.description === "string" ? value.description : null };
}

function projectDetailAssessment(value: unknown): RecordValue {
  if (!isRecord(value) || typeof value.documentId !== "string" || typeof value.assessmentNumber !== "string") detailUnavailable();
  const request = value.assessmentRequest;
  if (!isRecord(request) || typeof request.title !== "string") detailUnavailable();
  return { documentId: value.documentId, assessmentNumber: value.assessmentNumber, title: request.title };
}

/**
 * The populated parent's lock, or null when it is in neither branch of the register's scope: the one
 * reading of the parent facts that both the detail gate and each register row use, and the in-memory
 * twin of the mutableParent and releasedParent SQL below.
 */
function parentLockOf(value: unknown): "mutable" | "released" | null {
  if (!isRecord(value)) return null;
  const hasApprover = value.approvedBy !== null && value.approvedBy !== undefined;
  const hasApprovalDate = value.approvalDate !== null && value.approvalDate !== undefined;
  if (isReleased(value)) return "released";
  if ((value.assessmentStatus === "draft" || value.assessmentStatus === "in-review") && !hasApprover && !hasApprovalDate) return "mutable";
  return null;
}

function parentLock(value: unknown): "mutable" | "released" {
  return parentLockOf(value) ?? detailUnavailable();
}

/**
 * The one method applyDisclosableParent calls on the outer query. Both this
 * module's QueryBuilder and knex's own builder satisfy it, so the alert and
 * report repositories reuse the rule rather than copy it.
 */
export type DisclosableParentQuery = { whereExists: unknown };

/** The parent's approver link, which the release facts require and a mutable parent must not carry. */
function approverLink(approvedBy: QueryBuilder): void {
  approvedBy.from("csrm_assessments_approved_by_lnk as approval_link")
    .whereRaw("approval_link.csrm_assessment_id = assessment_parent.id")
    .select("approval_link.id");
}

/** Under assessment: a draft or in-review parent with no approval date and no approver. */
function mutableParent(parent: QueryBuilder): void {
  parent.whereRaw("assessment_parent.assessment_status IN (?, ?)", ["draft", "in-review"])
    .whereRaw("assessment_parent.approval_date IS NULL")
    .whereNotExists(approverLink);
}

/** Released: an approved parent with an approval date and an approver. */
function releasedParent(parent: QueryBuilder): void {
  parent.where("assessment_parent.assessment_status", "approved")
    .whereRaw("assessment_parent.approval_date IS NOT NULL")
    .whereExists(approverLink);
}

/** Adds one parent subquery whose parent row must satisfy `eligible`. The outer query aliases csrm_risks as `r`. */
function whereParent<T extends DisclosableParentQuery>(query: T, eligible: (parent: QueryBuilder) => void): T {
  (query.whereExists as (callback: (parent: QueryBuilder) => void) => unknown)((parent) => {
    parent.from("csrm_risks_assessment_lnk as risk_assessment")
      .leftJoin("csrm_assessments as assessment_parent", "risk_assessment.csrm_assessment_id", "assessment_parent.id")
      .whereRaw("risk_assessment.csrm_risk_id = r.id")
      .where(eligible)
      .select("risk_assessment.id");
  });
  return query;
}

/**
 * The released branch of the register's scope (D-40): the parent assessment is completely released
 * (approved, an approval date and an approver). The outer query must alias csrm_risks as `r`.
 */
export function applyReleasedParent<T extends DisclosableParentQuery>(query: T): T {
  return whereParent(query, releasedParent);
}

/**
 * The under-assessment branch of the register's scope (D-40): the parent assessment is mutable (draft
 * or in review, with no approval facts). The outer query must alias csrm_risks as `r`.
 */
export function applyUnderAssessmentParent<T extends DisclosableParentQuery>(query: T): T {
  return whereParent(query, mutableParent);
}

/**
 * Keep list disclosure identical to the fail-closed detail parent gate. A Risk
 * is disclosable when its parent assessment is mutable (draft or in review,
 * with no approval facts) or completely released (approved, an approval date
 * and an approver): exactly the union of applyUnderAssessmentParent and
 * applyReleasedParent, built from the same two branch bodies, so a stage filter
 * only ever narrows this scope and no Risk leaves the register. A parent with
 * part of the release facts is in neither branch. The outer query must alias
 * csrm_risks as `r`.
 */
export function applyDisclosableParent<T extends DisclosableParentQuery>(query: T): T {
  return whereParent(query, (eligible) => {
    eligible.where(mutableParent).orWhere(releasedParent);
  });
}

/**
 * The one method the active-risk helpers call on the outer query. Both this module's QueryBuilder and knex's own
 * builder satisfy it, so the insight repositories apply the rule beside applyDisclosableParent.
 */
export type ActiveRiskQuery = { whereRaw: unknown };

/**
 * Phase 16 D-13: the SQL form of the one active-risk rule (active-risk.ts), beside the disclosure predicate and
 * never folded into it, so the register's Withdrawn filter can still reach withdrawn rows. Every reader that lists,
 * counts or rates Risks from `csrm_risks as r` applies it. The outer query must alias csrm_risks as `r`.
 */
export function applyActiveRisk<T extends ActiveRiskQuery>(query: T): T {
  (query.whereRaw as (sql: string) => unknown)(activeRiskSql("r"));
  return query;
}

/**
 * Phase 16 D-08: withdrawn Risks only, the register's explicit Withdrawn filter and nothing else. The outer query
 * must alias csrm_risks as `r`.
 */
export function applyWithdrawnRisk<T extends ActiveRiskQuery>(query: T): T {
  (query.whereRaw as (sql: string) => unknown)(withdrawnRiskSql("r"));
  return query;
}

function projectControlImplementation(document: RecordValue): RecordValue {
  if (typeof document.documentId !== "string" || !isRecord(document.control)
    || typeof document.control.documentId !== "string" || typeof document.control.controlNumber !== "string"
    || typeof document.control.name !== "string") detailUnavailable();
  return {
    documentId: document.documentId,
    control: {
      documentId: document.control.documentId,
      controlNumber: document.control.controlNumber,
      name: document.control.name,
    },
    controlOwner: projectDetailUser(document.controlOwner),
    controlStatus: closedValue(document.controlStatus, RISK_CONTROL_STATUSES),
    effectivenessRating: closedValue(document.effectivenessRating, RISK_REGISTER_EFFECTIVENESS_RATINGS),
    evidence: document.evidence ?? null,
    implementationDueDate: document.implementationDueDate ?? null,
    implementedDate: document.implementedDate ?? null,
    reviewDate: document.reviewDate ?? null,
  };
}

/*
 * Phase 17.1 (D-52; 17.1-UI-SPEC §9; RegisterRiskDecision): a released Risk's decision block, the decision group the
 * released record shows: the authority its rating needs and every decision row, oldest first, as the analyst reads them.
 * Null for a Risk released before the acceptance flow (no decision it was released with) and for a Risk under
 * assessment, whose rows the register never reads, so the register discloses no decision before release.
 */
function projectRegisterDecision(document: RecordValue, rows: readonly RecordValue[]): RecordValue | null {
  if (parentLock(document.assessment) !== "released" || rows.length === 0) return null;
  if (!releasedDecisionOfRisk(rows.map(decisionRowFactsOf))) return null;
  // 22-07 (D-11): a released risk's authority is what its rating needs under the appetite in force, explicitly.
  return { authority: projectRiskAuthority(document.residualRating, riskAppetite()), decisions: rows.map((row) => projectRiskDecision(row)) };
}

function projectRiskRegisterDetail(document: RecordValue, implementations: RecordValue[], decisionRows: readonly RecordValue[] = []): RiskDetail {
  if (typeof document.documentId !== "string" || typeof document.riskNumber !== "string") detailUnavailable();
  const result: RiskDetail = {
    documentId: document.documentId,
    riskNumber: document.riskNumber,
    parentLock: parentLock(document.assessment),
    // Phase 16 D-45, D-03 item 9: who withdrew the Risk, when and why, exactly as the analyst detail serves it.
    withdrawal: projectRiskWithdrawal(document),
  };
  for (const field of RISK_DETAIL_SCALAR_FIELDS) {
    const vocabulary = RISK_DETAIL_CLOSED_FIELDS[field];
    result[field] = vocabulary ? closedValue(document[field], vocabulary) : document[field] ?? null;
  }
  result.riskType = projectRiskType(document.riskType);
  result.riskOwner = projectDetailUser(document.riskOwner);
  result.treatmentOwner = projectDetailUser(document.treatmentOwner);
  result.informationSystemImpacted = projectNamedRelation(document.informationSystemImpacted);
  result.informationAssetImpacted = projectNamedRelation(document.informationAssetImpacted);
  result.assessment = projectDetailAssessment(document.assessment);
  result.controlImplementations = implementations.map(projectControlImplementation);
  result.decision = projectRegisterDecision(document, decisionRows);
  // 22 verification gap 1 (P22-E3; D-14; 22-26's executiveApproverRatings): the residual ratings the appetite in force
  // makes the executive approver's exception and gives an executive approver, in scale order, so the residual review
  // sheet judges a rating chosen and not yet saved by the Admin's appetite, never by fixed ratings. A residual review is
  // after release, outside any acceptance round, so the appetite in force is the one its act applies.
  const appetite = riskAppetite();
  result.exceptionRatings = RISK_RATINGS.filter((rating) => isException(rating, appetite));
  result.executiveApproverRatings = RISK_RATINGS.filter((rating) => executiveApproverRequired(rating, appetite));
  return result;
}

export async function getRiskRegisterDetail(input: {
  repository: RiskRegisterDetailRepository;
  state: unknown;
  riskDocumentId: string;
}): Promise<RiskDetail> {
  assertRiskRegisterScope(input.state);
  if (input.riskDocumentId.length === 0) detailUnavailable();
  const risk = await input.repository.findRisk(input.riskDocumentId);
  if (!risk) detailUnavailable();
  const implementations = await input.repository.findControlImplementations(
    input.riskDocumentId,
    MAX_RISK_DETAIL_CONTROL_IMPLEMENTATIONS + 1,
  );
  if (implementations.length > MAX_RISK_DETAIL_CONTROL_IMPLEMENTATIONS) detailUnavailable();
  // Phase 17.1 (D-52): a released Risk's decision rows; an unreleased Risk's are never read here.
  const decisionRows = parentLockOf(risk.assessment) === "released"
    ? await input.repository.findDecisionRows(input.riskDocumentId, MAX_RISK_DETAIL_DECISION_ROWS + 1)
    : [];
  if (decisionRows.length > MAX_RISK_DETAIL_DECISION_ROWS) detailUnavailable();
  const detail = projectRiskRegisterDetail(risk, implementations, decisionRows);
  // Phase 20 (D-13 to D-16; 20-UI-SPEC §7): the living state after release; null fields for a risk under assessment.
  const postRelease = detail.parentLock === "released" && input.repository.findPostRelease
    ? await input.repository.findPostRelease(input.riskDocumentId, input.state)
    : NO_POST_RELEASE;
  return { ...detail, ...postRelease };
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function assertRiskRegisterScope(state: unknown): void {
  if (!isRecord(state)
    || !isRecord(state.csrmAuthorization)
    || state.csrmAuthorization.riskRegisterCollectionScope !== "all") {
    throw new RiskRegisterError(403, "CSRM Risk Register access is denied.");
  }
}

function projectUser(value: unknown): RiskRegisterItem["treatmentOwner"] {
  if (value === null || value === undefined) return null;
  if (!isRecord(value) || typeof value.documentId !== "string" || typeof value.displayName !== "string") {
    throw new RiskRegisterError(400, "CSRM Risk Register data is invalid.");
  }
  return { documentId: value.documentId, displayName: value.displayName };
}

function projectAssessment(value: unknown): RiskRegisterItem["assessment"] {
  if (!isRecord(value) || typeof value.documentId !== "string" || typeof value.assessmentNumber !== "string") {
    throw new RiskRegisterError(400, "CSRM Risk Register data is invalid.");
  }
  const request = value.assessmentRequest;
  if (!isRecord(request) || typeof request.title !== "string") {
    throw new RiskRegisterError(400, "CSRM Risk Register data is invalid.");
  }
  return { documentId: value.documentId, assessmentNumber: value.assessmentNumber, title: request.title };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * The recorded treatment action, or null when none is recorded (CR-101, WR-103). A stored value outside the JDL
 * enumeration (legacy or directly written data) is served as none recorded, as an off-vocabulary rating or
 * treatment status is, so the row stays inside the published contract and never fails its page.
 */
function projectTreatmentAction(value: unknown): RiskRegisterItem["treatmentAction"] {
  return closedValue(value, RISK_REGISTER_TREATMENT_ACTIONS);
}

/** The row's stage, read from its populated parent as the detail gate reads it; a parent in neither branch is never listed. */
function projectStage(value: unknown): RiskRegisterStage {
  const lock = parentLockOf(value);
  if (lock === null) throw new RiskRegisterError(400, "CSRM Risk Register data is invalid.");
  return lock === "released" ? "released" : "under-assessment";
}

/** A withdrawal time as stored: a string or a Date, else none. */
function withdrawnAtOf(value: unknown): string | Date | null {
  return typeof value === "string" || value instanceof Date ? value : null;
}

/**
 * One register row. `today` is the caller's UTC calendar date: the treatment
 * due state and the derived treatment status are evaluated on it and never on
 * a clock read here (D-02). The closure date, the progress, the resolve date and
 * the withdrawal are read to derive them (Phase 20 D-08, D-09) but are not
 * disclosed on the row.
 */
function dateOrNull(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

function linkedId(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" ? value.documentId : null;
}

/** The request's assessment type, or null when none or off its vocabulary. */
function projectAssessmentType(request: unknown): RiskRegisterItem["assessmentType"] {
  if (!isRecord(request)) return null;
  const value = RISK_REGISTER_ASSESSMENT_TYPES.find((type) => type !== "none" && type === request.assessmentType);
  return value ?? null;
}

/** The register row's decision review (D-17): the one rule, with the reviewer read from the risk's links. */
function projectRowDecisionReview(document: RecordValue, released: boolean, facts: RiskRegisterRowFacts | undefined, today: string): RiskRegisterItem["decisionReview"] {
  const date = decisionReviewDate({
    decisionReviewDate: dateOrNull(document.decisionReviewDate),
    completingActReviewDate: facts?.completingReviewDate ?? null,
    isExempted: document.isExempted === true,
    exemptionReviewDate: (document.exemptionReviewDate as string | Date | null | undefined) ?? null,
    hasDecisionRows: facts?.hasDecisionRows ?? false,
  });
  const reviewerMissing = isRiskRating(document.residualRating)
    ? decisionReviewers({ residualRating: document.residualRating, riskOwner: linkedId(document.riskOwner), executiveApprover: linkedId(document.executiveApprover), eligible: () => true }).missing
    : false;
  const state = decisionReviewState({
    released, closureDate: stringOrNull(document.closureDate), treatmentAction: stringOrNull(document.treatmentAction),
    isExempted: document.isExempted === true, reviewDate: date, outcome: stringOrNull(document.decisionReviewOutcome), reviewerMissing,
  }, today);
  return state === "not-applicable" ? null : { date, state };
}

export function projectRiskRegisterItem(document: RecordValue, today: string, rowFacts?: RiskRegisterRowFacts): RiskRegisterItem {
  if (typeof document.documentId !== "string" || typeof document.riskNumber !== "string") {
    throw new RiskRegisterError(400, "CSRM Risk Register data is invalid.");
  }
  const targetDate = stringOrNull(document.targetDate);
  const stage = projectStage(document.assessment);
  const treatmentAction = projectTreatmentAction(document.treatmentAction);
  const facts: TreatmentTrackingFacts = {
    released: stage === "released",
    treatmentAction,
    withdrawnAt: withdrawnAtOf(document.withdrawnAt),
    closureDate: stringOrNull(document.closureDate),
    treatmentProgress: stringOrNull(document.treatmentProgress),
    treatmentStatus: stringOrNull(document.treatmentStatus),
    treatmentResolveDate: stringOrNull(document.treatmentResolveDate),
    targetDate,
  };
  const treatmentStatus = deriveTreatmentStatus(facts, today);
  const applicable = isTreatmentApplicable(facts);
  const request = isRecord(document.assessment) ? document.assessment.assessmentRequest : null;
  return {
    documentId: document.documentId,
    riskNumber: document.riskNumber,
    riskStatement: stringOrNull(document.riskStatement),
    // Legacy values selected by the "none" filters have no published rating/status.
    inherentRating: RISK_REGISTER_RATINGS.find((rating) => rating === document.inherentRating) ?? null,
    residualRating: RISK_REGISTER_RATINGS.find((rating) => rating === document.residualRating) ?? null,
    treatmentStatus: RISK_REGISTER_TREATMENT_STATUSES.find((status) => status === treatmentStatus) ?? null,
    treatmentOwner: projectUser(document.treatmentOwner),
    targetDate,
    treatmentDueState: deriveTreatmentDueState(facts, today),
    assessment: projectAssessment(document.assessment),
    stage,
    treatmentAction,
    // "A released, open Risk": Phase 16 made open an active Risk with no closure date, so a withdrawn one is never accepted.
    // Phase 20 D-17: a decision not confirmed stops the risk counting as accepted.
    accepted: isActiveRisk(document) && stage === "released" && treatmentAction === "Accept" && !document.closureDate
      && document.decisionReviewOutcome !== "not-confirmed",
    assessmentType: projectAssessmentType(request),
    division: isRecord(request) ? stringOrNull(request.division) : null,
    businessUnit: isRecord(request) ? stringOrNull(request.businessUnit) : null,
    treatmentProgress: applicable ? effectiveTreatmentProgress(facts) : null,
    resolveDate: applicable ? governingTreatmentDate(facts) : null,
    decisionReview: projectRowDecisionReview(document, stage === "released", rowFacts, today),
    closedOn: dateOrNull(document.closureDate),
    decision: stage === "released" ? rowFacts?.decision ?? null : null,
  };
}

export async function listRiskRegister(input: {
  repository: RiskRegisterRepository;
  state: unknown;
  query: unknown;
  /** The UTC calendar date (YYYY-MM-DD) every row's treatment due state is evaluated on. */
  today: string;
}): Promise<{
  data: RiskRegisterItem[];
  meta: {
    pagination: { page: number; pageSize: number; pageCount: number; total: number };
    selectedLabels: Record<string, { documentId: string; label: string }>;
    scale: PublishedRiskScale;
  };
}> {
  assertRiskRegisterScope(input.state);
  const { today } = input;
  if (!isUtcDate(today)) throw new RiskRegisterError(400, "CSRM Risk Register date is invalid.");
  const parsed = parseRiskRegisterQuery(input.query);
  const [total, ids, selectedLabels] = await Promise.all([
    input.repository.count(parsed.filters, today),
    input.repository.selectPage({
      filters: parsed.filters,
      sort: parsed.sort,
      offset: (parsed.page - 1) * parsed.pageSize,
      limit: parsed.pageSize,
      today,
    }),
    input.repository.selectedLabels?.(parsed.filters) ?? {},
  ]);
  const [documents, rowFacts] = ids.length > 0
    ? await Promise.all([input.repository.hydrate(ids), input.repository.rowFacts?.(ids) ?? new Map<string, RiskRegisterRowFacts>()])
    : [[], new Map<string, RiskRegisterRowFacts>()];
  const byId = new Map(documents.map((document) => [document.documentId, document]));
  const ordered = ids.map((id) => byId.get(id)).filter((document): document is RecordValue => document !== undefined);
  if (ordered.length !== ids.length) throw new RiskRegisterError(400, "CSRM Risk Register data is invalid.");
  return {
    data: ordered.map((document) => projectRiskRegisterItem(document, today, rowFacts.get(document.documentId as string))),
    meta: {
      pagination: { page: parsed.page, pageSize: parsed.pageSize, pageCount: Math.ceil(total / parsed.pageSize), total },
      selectedLabels,
      // Phase 21 (21-12; F-W17; 17.1 D-58): the served scale, which the position filters' options and chips read.
      scale: publishedRiskScale(),
    },
  };
}

/**
 * Phase 21 (21-12; D-15, D-16; RiskHeatMap): the heat map of a register query: the matched total and the served scale,
 * and the inherent and residual counts when the map is available.
 */
export type RiskHeatMapCounts =
  | { available: true; total: number; scale: PublishedRiskScale; inherent: HeatMapSideCounts; residual: HeatMapSideCounts }
  | { available: false; total: number; scale: PublishedRiskScale };

/**
 * Phase 21 (21-12; D-03 item 4, D-15, D-16, D-26; F-B11): the one heat-map aggregate, below the scope check and the query
 * parse, for the route's read and for a report read whose granted state carries the insight scope instead of the
 * register's. It reads the register's own count first, and above the cap answers Not available with the total and no
 * position read; otherwise it reads the matched risks' positions in keyset pages of the register's own base query and
 * folds them through the one on-the-scale rule (21-02's foldHeatMap), so each cell equals the register's total for the
 * same query plus that cell's position filters. Withdrawn risks never count: the base query reads active risks, and
 * state=withdrawn, the only value that would list them, is the register's 400. When available, the total is the folded
 * risks' count, so every risk lands exactly once on each side, in a cell or off the scale.
 */
export async function riskHeatMapCounts(input: {
  repository: RiskHeatMapRepository;
  filters: RiskRegisterFilters;
  today: string;
  /** The cap, HEAT_MAP_RISK_CAP unless a test lowers it. */
  cap?: number;
}): Promise<RiskHeatMapCounts> {
  const { repository, filters, today } = input;
  if (!isUtcDate(today)) throw new RiskRegisterError(400, "CSRM Risk Register date is invalid.");
  if (filters.state === "withdrawn") throw new RiskRegisterQueryError();
  const cap = input.cap ?? HEAT_MAP_RISK_CAP;
  const scale = publishedRiskScale();
  const total = await repository.count(filters, today);
  if (total > cap) return { available: false, total, scale };
  const rows: HeatMapRow[] = [];
  let afterId = 0;
  for (;;) {
    const page = await repository.heatMapPositions({ filters, today, afterId, limit: TREND_ID_CHUNK });
    for (const row of page) {
      rows.push({
        inherentLikelihood: row.inherentLikelihood,
        highestInherentConsequence: row.highestInherentConsequence,
        residualLikelihood: row.residualLikelihood,
        highestResidualConsequence: row.highestResidualConsequence,
        // The base query reads active risks only.
        withdrawnAt: null,
      });
    }
    // More risks matched between the count and the pages than the map counts: Not available, never a partial map.
    if (rows.length > cap) return { available: false, total: rows.length, scale };
    if (page.length < TREND_ID_CHUNK) break;
    afterId = page[page.length - 1].id;
  }
  const counts = foldHeatMap(rows);
  return { available: true, total: rows.length, scale, inherent: counts.inherent, residual: counts.residual };
}

/**
 * Phase 21 (21-12; D-02, D-03 item 4; ruling 5): GET /api/v1/risk_heat_map. The register's collection scope, then the
 * register export's closed query (its filters and sort, the sort ignored; a page or page size refused), then the
 * aggregate. Every query refusal is the register's RiskRegisterQueryError, whose 400 names LIST_FILTER_INVALID.
 */
export async function riskHeatMap(input: {
  repository: RiskHeatMapRepository;
  state: unknown;
  query: unknown;
  /** The UTC calendar date (YYYY-MM-DD) the date-dependent filters are evaluated on. */
  today: string;
}): Promise<RiskHeatMapCounts> {
  assertRiskRegisterScope(input.state);
  const { filters } = parseRiskRegisterExportQuery(input.query);
  return riskHeatMapCounts({ repository: input.repository, filters, today: input.today });
}

/** D-32, X-4: `{assessment number} · {request title}`, or the number alone when its request has no title. */
function assessmentLabel(assessment: RecordValue): string {
  const number = assessment.assessmentNumber as string;
  const request = assessment.assessmentRequest;
  const title = isRecord(request) && typeof request.title === "string" ? request.title.trim() : "";
  return title ? `${number} · ${title}` : number;
}

function relationExists(query: QueryBuilder, table: string, targetTable: string, foreignColumn: string, documentId: string): void {
  query.from(`${table} as link`)
    .leftJoin(`${targetTable} as target`, `link.${foreignColumn}`, "target.id")
    .whereRaw("link.csrm_risk_id = r.id")
    .where("target.document_id", documentId)
    .select("link.id");
}

/** Four bound placeholders, for a NOT IN over one of the four-value vocabularies below. */
const FOUR_VALUES = "(?, ?, ?, ?)";

/** The mitigation controls of the outer Risk, joined to their implementation rows. */
function implementationsOfRisk(nested: QueryBuilder): QueryBuilder {
  return nested.from("csrm_control_implementations_risk_lnk as implementation_link")
    .leftJoin("csrm_control_implementations as implementation", "implementation_link.csrm_control_implementation_id", "implementation.id")
    .whereRaw("implementation_link.csrm_risk_id = r.id")
    .select("implementation_link.id");
}

/** The outer risk's request, through its assessment (D-22). */
function requestOfRisk(nested: QueryBuilder): QueryBuilder {
  return nested.from("csrm_risks_assessment_lnk as request_risk_link")
    .leftJoin("csrm_assessments_assessment_request_lnk as request_link", "request_risk_link.csrm_assessment_id", "request_link.csrm_assessment_id")
    .leftJoin("csrm_assessment_requests as risk_request", "request_link.csrm_assessment_request_id", "risk_request.id")
    .whereRaw("request_risk_link.csrm_risk_id = r.id")
    .select("request_risk_link.id");
}

/** Phase 20 (D-22): the request scope the register, the reports and the Home share. */
export type RiskRequestScope = Readonly<{ assessmentType?: typeof RISK_REGISTER_ASSESSMENT_TYPES[number]; division?: string; businessUnit?: string }>;

/** The one method applyRiskRequestScope calls on the outer query; this module's builder and knex's both satisfy it. */
export type RiskRequestScopeQuery = { whereExists: unknown; whereNotExists: unknown };

/**
 * Phase 20 (D-22): the request's type (`none`: unset or off the vocabulary), division and business unit (exact after
 * trim and case-fold), through the risk's assessment's request. Each only narrows. The outer query aliases csrm_risks
 * as `r`; every value binds. The register, the reports and the Home read it, so a figure equals its register list.
 */
export function applyRiskRequestScope<T extends RiskRequestScopeQuery>(query: T, scope: RiskRequestScope): T {
  const exists = (build: (nested: QueryBuilder) => void) => (query.whereExists as (callback: (nested: QueryBuilder) => void) => unknown)(build);
  if (scope.assessmentType === "none") {
    (query.whereNotExists as (callback: (nested: QueryBuilder) => void) => unknown)((nested) => {
      requestOfRisk(nested).whereRaw("risk_request.assessment_type IN (?, ?, ?)", ["Project", "BAU", "Other"]);
    });
  } else if (scope.assessmentType) {
    const type = scope.assessmentType;
    exists((nested) => { requestOfRisk(nested).where("risk_request.assessment_type", type); });
  }
  for (const [value, column] of [[scope.division, "risk_request.division"], [scope.businessUnit, "risk_request.business_unit"]] as const) {
    if (value) exists((nested) => { requestOfRisk(nested).whereRaw(`LOWER(TRIM(${column})) = ?`, [value.toLowerCase()]); });
  }
  return query;
}

/** Phase 21 (21-12): each position filter's column, a constant chosen by the parsed key. */
const POSITION_COLUMNS: Readonly<Record<keyof typeof RISK_REGISTER_POSITION_FILTERS, string>> = Object.freeze({
  inherentLikelihood: "r.inherent_likelihood",
  inherentConsequence: "r.highest_inherent_consequence",
  residualLikelihood: "r.residual_likelihood",
  residualConsequence: "r.highest_residual_consequence",
});

/**
 * Phase 21 (21-12; D-03 item 5, D-26; F-W2): the position filters in SQL, the twin of the heat map's one on-the-scale rule
 * (readScaleValue through scalePosition: trimmed, case-folded, a served label). A label lists the stored values that read
 * it; not-on-scale lists those that are missing (null or blank) or off the scale. Every label binds.
 */
function applyPositionFilters(query: QueryBuilder, filters: RiskRegisterFilters): void {
  const scale = publishedRiskScale();
  for (const [key, axis] of Object.entries(RISK_REGISTER_POSITION_FILTERS) as Array<[keyof typeof RISK_REGISTER_POSITION_FILTERS, "likelihood" | "consequence"]>) {
    const value = filters[key];
    if (value === undefined) continue;
    const column = POSITION_COLUMNS[key];
    if (value === NOT_ON_SCALE) {
      const labels = (axis === "likelihood" ? scale.likelihoods : scale.consequences).map((level) => level.label.toLowerCase());
      query.whereRaw(`(${column} IS NULL OR LOWER(TRIM(${column})) NOT IN (${labels.map(() => "?").join(", ")}))`, labels);
    } else {
      query.whereRaw(`LOWER(TRIM(${column})) = ?`, [value.toLowerCase()]);
    }
  }
}

/** The JDL control statuses, bound for `not-provided` (ruling 14). */
const CONTROL_STATUS_VALUES = ["Existing", "Planned", "Implemented", "Retired"] as const;

/**
 * A mitigation status on one implementation row (`implementation`): D-35's any (at least one, whatever its status), ruling
 * 14's not-provided (no recorded status, the control-effectiveness report's notProvided) or one JDL status.
 */
function applyImplementationStatus(implementation: QueryBuilder, status: Exclude<RiskRegisterFilters["mitigationStatus"], "none" | undefined>): QueryBuilder {
  if (status === "any") return implementation.whereRaw("implementation.id IS NOT NULL");
  if (status === "not-provided") {
    return implementation
      .whereRaw("implementation.id IS NOT NULL")
      .whereRaw(`(implementation.control_status IS NULL OR implementation.control_status NOT IN ${FOUR_VALUES})`, [...CONTROL_STATUS_VALUES]);
  }
  return implementation.where("implementation.control_status", status);
}

function applyFilters(query: QueryBuilder, filters: RiskRegisterFilters, today: string, dialect: DecisionReviewSqlDialect = "sqlite"): QueryBuilder {
  applyDisclosableParent(query);
  // D-40: a stage narrows the scope above to one of its two branches; the branch is chosen from the
  // parsed closed enum, so no request value reaches the SQL.
  if (filters.stage === "released") applyReleasedParent(query);
  else if (filters.stage === "under-assessment") applyUnderAssessmentParent(query);
  if (filters.q) {
    const escaped = `%${filters.q.toLocaleLowerCase("en-AU").replace(/[!%_]/g, "!$&")}%`;
    query.where((nested) => {
      nested.whereRaw("LOWER(r.risk_number) LIKE ? ESCAPE '!'", [escaped])
        .orWhereRaw("LOWER(r.risk_statement) LIKE ? ESCAPE '!'", [escaped]);
    });
  }
  /*
   * D-35, research Pitfall 11: "none" is a value null or off its vocabulary, exactly the reports' notProvided and
   * notRated, so a figure linking here equals its list. Each column is a constant chosen by the parsed key, and
   * the vocabulary binds as parameters.
   */
  // Phase 20 D-08: the derived status the row shows, by the one rule's SQL twin, on the list's today.
  if (filters.treatmentStatus) applyTreatmentStatusPredicate(query, filters.treatmentStatus, { today });
  // D-44: a bound value from the parsed closed enum (Accept or Treat); Phase 20 D-23: none, null or off the vocabulary.
  if (filters.treatmentAction === "none") query.whereRaw("(r.treatment_action IS NULL OR r.treatment_action NOT IN (?, ?))", ["Accept", "Treat"]);
  else if (filters.treatmentAction) query.where("r.treatment_action", filters.treatmentAction);
  // Phase 20 (D-22): the request's type, division and business unit; every filter only narrows the scope above.
  applyRiskRequestScope(query, filters);
  // Phase 20 (D-24): a control the risk's mitigation controls implement; EXISTS lists a risk once. With a mitigation
  // status as well (other than none), one implementation row carries both: this control in that status (20-review BA-01;
  // "Used in" counts a control's own implementations by status, never another control's on the same risk).
  const statusOnControl = Boolean(filters.control) && filters.mitigationStatus !== undefined && filters.mitigationStatus !== "none";
  if (filters.control) {
    const control = filters.control;
    query.whereExists((nested) => {
      const implemented = implementationsOfRisk(nested)
        .leftJoin("csrm_control_implementations_control_lnk as implemented_control_link", "implementation.id", "implemented_control_link.csrm_control_implementation_id")
        .leftJoin("csrm_controls as implemented_control", "implemented_control_link.csrm_control_id", "implemented_control.id")
        .where("implemented_control.document_id", control);
      if (statusOnControl) applyImplementationStatus(implemented, filters.mitigationStatus as Exclude<RiskRegisterFilters["mitigationStatus"], "none" | undefined>);
    });
  }
  // Phase 20 (D-23): the effective progress of an applicable treatment.
  if (filters.progress) query.whereRaw(`(${TREATMENT_APPLICABLE_SQL} AND ${TREATMENT_EFFECTIVE_PROGRESS_SQL} = ?)`, [filters.progress]);
  // Phase 20 (D-17, D-23): the decision review state, by the one rule's SQL twin, on the list's today.
  // Phase 21 (21-12; ruling 17): confirmed is the acceptances that stand, the row's accepted marker in SQL.
  if (filters.decisionReview === "confirmed") applyConfirmedAcceptancePredicate(query);
  else if (filters.decisionReview) applyDecisionReviewStatePredicate(query, filters.decisionReview, { today, dialect });
  for (const [rating, column] of [
    [filters.inherentRating, "r.inherent_rating"],
    [filters.residualRating, "r.residual_rating"],
  ] as const) {
    if (rating === "none") query.whereRaw(`(${column} IS NULL OR ${column} NOT IN ${FOUR_VALUES})`, [...RISK_REGISTER_RATINGS]);
    else if (rating) query.where(column, rating);
  }
  // Phase 21 (21-12; D-03 item 5, D-26): the positions, by the heat map's one rule.
  applyPositionFilters(query, filters);
  // Phase 21 (21-12; ruling 14): the JDL exemption the acceptance decision records, never appetite's reading of a rating.
  if (filters.exception === "yes") query.whereRaw("r.is_exempted = TRUE");
  if (filters.targetDateFrom) query.where("r.target_date", ">=", filters.targetDateFrom);
  if (filters.targetDateTo) query.where("r.target_date", "<=", filters.targetDateTo);
  // D-36: a Risk is closed exactly when a closure date is recorded. Both fragments
  // are constants chosen from the parsed closed enum; no request value reaches the SQL.
  if (filters.state === "open") query.whereRaw("r.closure_date IS NULL");
  else if (filters.state === "closed") query.whereRaw("r.closure_date IS NOT NULL");
  // D-35, D-38, G-16: the one due-state rule in SQL, on the list's today with the 14-day window, so each
  // row's treatmentDueState and this filter can never disagree. Phase 20 (D-09) switched its date there.
  if (filters.dueState) {
    applyTreatmentDueStatePredicate(query, filters.dueState, { today, windowDays: ALERT_DUE_SOON_WINDOW_DAYS });
  }
  const relations = [
    [filters.riskOwner, "csrm_risks_risk_owner_lnk", "idambox_users", "idambox_user_id"],
    [filters.treatmentOwner, "csrm_risks_treatment_owner_lnk", "idambox_users", "idambox_user_id"],
    [filters.assessment, "csrm_risks_assessment_lnk", "csrm_assessments", "csrm_assessment_id"],
    [filters.system, "csrm_risks_information_system_impacted_lnk", "csrm_information_systems", "csrm_information_system_id"],
    [filters.asset, "csrm_risks_information_asset_impacted_lnk", "csrm_information_assets", "csrm_information_asset_id"],
    [filters.riskType, "csrm_risks_risk_type_lnk", "csrm_risk_types", "csrm_risk_type_id"],
  ] as const;
  for (const [documentId, table, target, foreign] of relations) {
    if (documentId) query.whereExists((nested) => relationExists(nested, table, target, foreign, documentId));
  }
  // D-35, research Pitfall 21: no impacted Information System, read as the report reads risksWithoutSystem.
  if (filters.impactedSystem === "none") {
    query.whereNotExists((nested) => {
      nested.from("csrm_risks_information_system_impacted_lnk as system_link")
        .leftJoin("csrm_information_systems as impacted_system", "system_link.csrm_information_system_id", "impacted_system.id")
        .whereRaw("system_link.csrm_risk_id = r.id")
        .whereRaw("impacted_system.id IS NOT NULL")
        .select("system_link.id");
    });
  }
  if (filters.mitigationStatus === "none") {
    query.whereNotExists((nested) => {
      nested.from("csrm_control_implementations_risk_lnk as implementation_link")
        .whereRaw("implementation_link.csrm_risk_id = r.id")
        .select("implementation_link.id");
    });
  } else if (filters.mitigationStatus && !statusOnControl) {
    const status = filters.mitigationStatus;
    query.whereExists((nested) => { applyImplementationStatus(implementationsOfRisk(nested), status); });
  }
  // D-35: a mitigation control of this effectiveness; "none", one whose rating is null or off the JDL vocabulary.
  if (filters.mitigationEffectiveness === "none") {
    query.whereExists((nested) => {
      implementationsOfRisk(nested)
        .whereRaw("implementation.id IS NOT NULL")
        .whereRaw(`(implementation.effectiveness_rating IS NULL OR implementation.effectiveness_rating NOT IN ${FOUR_VALUES})`, [...RISK_REGISTER_EFFECTIVENESS_RATINGS]);
    });
  } else if (filters.mitigationEffectiveness) {
    const rating = filters.mitigationEffectiveness;
    query.whereExists((nested) => { implementationsOfRisk(nested).where("implementation.effectiveness_rating", rating); });
  }
  return query;
}

/*
 * Phase 16 D-08, D-13: the register's one base query. Withdrawn Risks leave its default view and its open and closed
 * values; only the explicit withdrawn value lists them. The count and the page both start here, so a total always
 * equals the rows it pages, and the branch is chosen from the parsed closed enum.
 */
function registerQuery(connection: Connection, filters: RiskRegisterFilters, today: string): QueryBuilder {
  const table = connection("csrm_risks as r");
  return applyFilters(filters.state === "withdrawn" ? applyWithdrawnRisk(table) : applyActiveRisk(table), filters, today, dialectOf(connection));
}

function orderedQuery(connection: Connection, filters: RiskRegisterFilters, sort: RiskRegisterSort, today: string): QueryBuilder {
  const query = registerQuery(connection, filters, today);
  const direction = sort.direction;
  if (sort.field === "treatmentOwner") {
    query.leftJoin("csrm_risks_treatment_owner_lnk as treatment_owner_link", "r.id", "treatment_owner_link.csrm_risk_id")
      .leftJoin("idambox_users as treatment_owner", "treatment_owner_link.idambox_user_id", "treatment_owner.id");
    query.orderByRaw("CASE WHEN treatment_owner.display_name IS NULL THEN 1 ELSE 0 END ASC")
      .orderBy("treatment_owner.display_name", direction);
  } else if (sort.field === "assessment") {
    query.leftJoin("csrm_risks_assessment_lnk as assessment_link", "r.id", "assessment_link.csrm_risk_id")
      .leftJoin("csrm_assessments as assessment", "assessment_link.csrm_assessment_id", "assessment.id")
      .orderBy("assessment.assessment_number", direction);
  } else if (sort.field === "inherentRating" || sort.field === "residualRating") {
    const column = sort.field === "inherentRating" ? "r.inherent_rating" : "r.residual_rating";
    /*
     * The severity ladder, Low to Critical, in the sort's direction. A Risk with no rating, or one
     * off the ladder, follows every rated Risk in both directions, as an undated Risk does in the
     * target-date sort, so a descending sort leads with Critical. The column comes from the closed
     * sort field and the direction from its parsed enum; both fragments are otherwise constant.
     */
    query.orderByRaw(`CASE WHEN ${column} IN ('Low', 'Moderate', 'High', 'Critical') THEN 0 ELSE 1 END ASC`)
      .orderByRaw(`CASE ${column} WHEN 'Low' THEN 1 WHEN 'Moderate' THEN 2 WHEN 'High' THEN 3 WHEN 'Critical' THEN 4 ELSE 5 END ${direction}`);
  } else if (sort.field === "targetDate") {
    query.orderByRaw("CASE WHEN r.target_date IS NULL THEN 1 ELSE 0 END ASC")
      .orderBy("r.target_date", direction);
  } else if (sort.field === "assessmentType") {
    // Phase 20 (D-22): the request's type; a risk whose request names none follows, in both directions.
    query.leftJoin("csrm_risks_assessment_lnk as type_assessment_link", "r.id", "type_assessment_link.csrm_risk_id")
      .leftJoin("csrm_assessments_assessment_request_lnk as type_request_link", "type_assessment_link.csrm_assessment_id", "type_request_link.csrm_assessment_id")
      .leftJoin("csrm_assessment_requests as type_request", "type_request_link.csrm_assessment_request_id", "type_request.id");
    query.orderByRaw("CASE WHEN type_request.assessment_type IN ('Project', 'BAU', 'Other') THEN 0 ELSE 1 END ASC")
      .orderBy("type_request.assessment_type", direction);
  } else if (sort.field === "resolveDate") {
    // Phase 20 (G-16, D-23): the governing date of an applicable treatment; empty last in both directions.
    const resolve = `(CASE WHEN ${TREATMENT_APPLICABLE_SQL} THEN ${TREATMENT_GOVERNING_DATE_SQL} END)`;
    query.orderByRaw(`CASE WHEN ${resolve} IS NULL THEN 1 ELSE 0 END ASC`).orderByRaw(`${resolve} ${direction === "desc" ? "DESC" : "ASC"}`);
  } else if (sort.field === "reviewBy") {
    // Phase 20 (D-17, D-23): the decision review date; empty last in both directions.
    const review = decisionReviewDateSql(dialectOf(connection));
    query.orderByRaw(`CASE WHEN ${review} IS NULL THEN 1 ELSE 0 END ASC`).orderByRaw(`${review} ${direction === "desc" ? "DESC" : "ASC"}`);
  } else if (sort.field === "treatmentStatus") {
    // Phase 20 D-08: the derived status the row shows, on the list's today; the direction is the parsed enum.
    query.orderByRaw(`${TREATMENT_DERIVED_STATUS_SQL} ${direction === "desc" ? "DESC" : "ASC"}`, [today]);
  } else {
    const columns = {
      riskNumber: "r.risk_number",
      riskStatement: "r.risk_statement",
    } as const;
    query.orderBy(columns[sort.field as keyof typeof columns], direction);
  }
  return query.orderBy("r.risk_number", "asc");
}

/** The populate entries of the relations an export's chosen columns read, each with only its display fields. */
function exportRelations(relations: readonly RiskRegisterHydrateRelation[]): RecordValue {
  const fields: Record<RiskRegisterHydrateRelation, RecordValue> = {
    riskOwner: { fields: ["documentId", "displayName"] },
    riskType: { fields: ["documentId", "name"] },
    informationSystemImpacted: { fields: ["documentId", "name"] },
    informationAssetImpacted: { fields: ["documentId", "name"] },
  };
  const populate: RecordValue = {};
  for (const relation of relations) {
    if (RISK_REGISTER_HYDRATE_RELATIONS.includes(relation)) populate[relation] = fields[relation];
  }
  return populate;
}

export function createStrapiRiskRegisterRepository(strapi: unknown): RiskRegisterRepository & RiskRegisterDetailRepository & RiskHeatMapRepository {
  if (!isRecord(strapi) || !isRecord(strapi.db) || typeof strapi.db.connection !== "function"
    || typeof strapi.documents !== "function") {
    throw new RiskRegisterError(400, "CSRM Risk Register repository is unavailable.");
  }
  const connection = strapi.db.connection as Connection;
  const documentsFor = strapi.documents as (uid: string) => {
    findOne?: (query: RecordValue) => Promise<RecordValue | null>;
    findMany: (query: RecordValue) => Promise<RecordValue[]>;
  };
  const documents = documentsFor("api::csrm-risk.csrm-risk");
  const controlImplementations = documentsFor("api::csrm-control-implementation.csrm-control-implementation");
  const decisionRows = documentsFor("api::csrm-risk-decision.csrm-risk-decision");
  return {
    async findRisk(documentId) {
      if (typeof documents.findOne !== "function") throw new RiskRegisterError(400, "CSRM Risk Register repository is unavailable.");
      return documents.findOne({
        documentId,
        populate: {
          riskType: true,
          riskOwner: true,
          treatmentOwner: true,
          informationSystemImpacted: true,
          informationAssetImpacted: true,
          assessment: { populate: { approvedBy: true, assessmentRequest: true } },
          // Phase 16 D-45: the withdrawing analyst, named in the detail's withdrawal block.
          withdrawnBy: { fields: ["documentId", "displayName"] },
        },
      });
    },
    async findPostRelease(riskDocumentId, state) {
      return readAnalystPostRelease({ strapi, state, riskDocumentId });
    },
    async findControlImplementations(riskDocumentId, limit) {
      return controlImplementations.findMany({
        filters: { risk: { documentId: { $eq: riskDocumentId } } },
        populate: { control: true, controlOwner: true },
        sort: ["createdAt:asc", "documentId:asc"],
        limit,
      });
    },
    async findDecisionRows(riskDocumentId, limit) {
      return decisionRows.findMany({
        filters: { risk: { documentId: { $eq: riskDocumentId } } },
        populate: RISK_DECISION_POPULATE,
        sort: ["recordedAt:asc", "id:asc"],
        limit,
      });
    },
    async count(filters, today) {
      const row = await registerQuery(connection, filters, today)
        .countDistinct({ total: "r.id" })
        .first();
      return Number(row?.total ?? 0);
    },
    // Phase 21 (21-12; F-B11): the register's own base query (applyActiveRisk, then applyFilters), four position columns.
    async heatMapPositions({ filters, today, afterId, limit }) {
      const rows = await applyFilters(applyActiveRisk(connection("csrm_risks as r")), filters, today, dialectOf(connection))
        .select("r.id")
        .select("r.inherent_likelihood")
        .select("r.highest_inherent_consequence")
        .select("r.residual_likelihood")
        .select("r.highest_residual_consequence")
        .where("r.id", ">", afterId)
        .orderBy("r.id", "asc")
        .limit(limit) as unknown as RecordValue[];
      return rows.map((row) => ({
        id: Number(row.id),
        inherentLikelihood: row.inherent_likelihood ?? null,
        highestInherentConsequence: row.highest_inherent_consequence ?? null,
        residualLikelihood: row.residual_likelihood ?? null,
        highestResidualConsequence: row.highest_residual_consequence ?? null,
      }));
    },
    async selectPage({ filters, sort, offset, limit, today }) {
      const rows = await orderedQuery(connection, filters, sort, today)
        .select("r.document_id")
        .offset(offset)
        .limit(limit) as unknown as RecordValue[];
      return rows.map((row) => row.document_id).filter((id): id is string => typeof id === "string");
    },
    async hydrate(documentIds, options) {
      const extra = exportRelations(options?.relations ?? []);
      return documents.findMany({
        filters: { documentId: { $in: [...documentIds] } },
        populate: {
          treatmentOwner: true,
          // The approver is read only to decide the row's stage; it is never disclosed on the row.
          assessment: { populate: { approvedBy: true, assessmentRequest: true } },
          // Phase 20 (D-17): read only to decide whether the decision review's reviewer is missing.
          riskOwner: { fields: ["documentId", "displayName"] },
          executiveApprover: { fields: ["documentId"] },
          ...extra,
        },
        limit: documentIds.length,
      });
    },
    async rowFacts(documentIds) {
      const result = new Map<string, RiskRegisterRowFacts>();
      if (documentIds.length === 0) return result;
      const completingDecision = "(SELECT drc.document_id FROM csrm_risk_decisions_risk_lnk AS drc_link"
        + " JOIN csrm_risk_decisions AS drc ON drc.id = drc_link.csrm_risk_decision_id"
        + " WHERE drc_link.csrm_risk_id = r.id AND drc.review_date IS NOT NULL ORDER BY drc.recorded_at DESC, drc.id DESC LIMIT 1)";
      const rows = await connection("csrm_risks as r")
        .select("r.document_id")
        .select(connection.raw(`${COMPLETING_ACT_REVIEW_DATE_SQL} AS completing_review_date`) as unknown as string)
        .select(connection.raw("(SELECT COUNT(*) FROM csrm_risk_decisions_risk_lnk AS drn_link WHERE drn_link.csrm_risk_id = r.id) AS decision_rows") as unknown as string)
        .select(connection.raw(`${completingDecision} AS decision_document_id`) as unknown as string)
        .whereRaw(`r.document_id IN (${documentIds.map(() => "?").join(", ")})`, [...documentIds]) as unknown as RecordValue[];
      const decisionIds = [...new Set(rows.map((row) => row.decision_document_id).filter((id): id is string => typeof id === "string"))];
      const decisions = decisionIds.length > 0
        ? await decisionRows.findMany({ filters: { documentId: { $in: decisionIds } }, fields: ["documentId", "part"], populate: { actor: { fields: ["documentId", "displayName"] } }, limit: decisionIds.length })
        : [];
      const byId = new Map(decisions.map((decision) => [decision.documentId, decision]));
      for (const row of rows) {
        if (typeof row.document_id !== "string") continue;
        const decision = typeof row.decision_document_id === "string" ? byId.get(row.decision_document_id) : undefined;
        const actor = decision && isRecord(decision.actor) && typeof decision.actor.documentId === "string" && typeof decision.actor.displayName === "string"
          ? { documentId: decision.actor.documentId, displayName: decision.actor.displayName } : null;
        const part = decision?.part === "risk-owner" || decision?.part === "executive-approver" ? decision.part : null;
        result.set(row.document_id, {
          completingReviewDate: dateOrNull(row.completing_review_date),
          hasDecisionRows: Number(row.decision_rows ?? 0) > 0,
          decision: actor && part ? { decidedBy: actor, authority: part } : null,
        });
      }
      return result;
    },
    async selectedLabels(filters) {
      const result: Record<string, { documentId: string; label: string }> = {};
      const requests = [
        ["riskOwner", filters.riskOwner, "api::idambox-user.idambox-user", "displayName"],
        ["treatmentOwner", filters.treatmentOwner, "api::idambox-user.idambox-user", "displayName"],
        ["assessment", filters.assessment, "api::csrm-assessment.csrm-assessment", "assessmentNumber"],
        ["system", filters.system, "api::csrm-information-system.csrm-information-system", "name"],
        ["asset", filters.asset, "api::csrm-information-asset.csrm-information-asset", "name"],
      ] as const;
      await Promise.all(requests.map(async ([key, documentId, uid, labelField]) => {
        if (!documentId) return;
        const rows = await documentsFor(uid).findMany({
          filters: { documentId: { $eq: documentId } },
          fields: ["documentId", labelField],
          // D-32: an assessment is named by its number and its request's title (X-4), as the picker names it.
          ...(key === "assessment" ? { populate: { assessmentRequest: { fields: ["title"] } } } : {}),
          limit: 1,
        });
        const row = rows[0];
        if (row?.documentId === documentId && typeof row[labelField] === "string") {
          result[key] = { documentId, label: key === "assessment" ? assessmentLabel(row) : row[labelField] as string };
        }
      }));
      return result;
    },
  };
}
