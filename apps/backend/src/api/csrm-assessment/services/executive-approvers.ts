/*
 * Executive approvers (Phase 17.1 D-15 to D-17; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md
 * "Executive Approvers").
 *
 * A risk whose residual rating the risk appetite gives an executive approver (decision 8's High and Critical by default;
 * the Admin's appetite since Phase 22, D-14) names the executive approver who approves or decides it with the risk owner.
 * Any human Security Analyst on the request names one, per risk through `executiveApprover` on the risk update and
 * create (risk-workflow.ts), or for many risks in one batch. Every write path that can set it passes the one validation
 * here, assertEligibleExecutiveApprover, inside the caller's locked transaction: the risk must need one (its residual
 * rating, read through executiveApproverRequired, never a literal), else 409 EXECUTIVE_APPROVER_NOT_NEEDED; and the
 * person must be eligible under 17.1-02's executiveApproverEligibility (never the risk's owner, the request's assigned
 * analyst, the reviewer of record or the named peer approver; never inactive or the service identity), else 409
 * EXECUTIVE_APPROVER_NOT_ELIGIBLE with the risk and why. A person who is no user is `not-found`, the record's seventh
 * detail, which the predicate (it reads plain facts) cannot tell from an inactive one. The Requestor may be named.
 *
 * The batch, setExecutiveApprovers ("Set one executive approver for every risk that needs one"; D-03 item 3), names
 * or clears the executive approver of 1 to 200 Risks of one editable assessment in one transaction, in the form of
 * Phase 17's owner nomination: Phase 13's request lock first, then the assessment serialisation and the one editable
 * guard; every item is checked before anything is written (a Risk that does not exist or belongs to another assessment
 * is the batch's 404, a withdrawn one 409 RISK_WITHDRAWN, then the need and the person); an item whose Risk already has
 * that approver is unchanged; each other item updates `executiveApprover` through Phase 16's inner Risk update and
 * writes one `nomination` history row, all rows of one call sharing one `batchId`. The accepted-edit transition runs
 * once, and only when an item was applied, naming the first applied Risk (D-07, D-23). The result names each applied
 * item's previous approver, so the Undo sends them back.
 *
 * Phase 22 (22-07; D-11; ruling 10): the need is judged under the appetite the caller passes, namingAppetite's: the open
 * acceptance round's criteria snapshot when the assessment has one, the appetite in force otherwise. The one editable
 * guard already refuses naming while a round is open (409 ACCEPTANCE_ROUND_OPEN), so the snapshot branch is defence in
 * depth, and the need always matches the round's readiness.
 */
import { randomUUID } from "node:crypto";

import { executiveApproverEligibility, type EligibilityCandidate } from "../../../csrm/acceptance/eligibility";
import { isActiveRisk } from "../../../csrm/active-risk";
import { requireAppetite } from "../../../csrm/acceptance/decision-sequence";
import { criteriaAppetite, criteriaFor } from "../../../csrm/configuration/round-criteria";
import { executiveApproverRequired, riskAppetite, scaleLabel, type RiskAppetite } from "../../../csrm/risk-scale";
import { loadOpenAcceptanceRound } from "./acceptance-round-fact";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { updateRiskWithinMutation, type RiskWorkflowStrapi } from "../../csrm-risk/services/risk-workflow";
import { withRequestLock, type RequestLockStrapi } from "../../csrm-assessment-request/services/request-lock";
import { AssessmentWorkflowError, loadRiskEditDescriptor, withMutableAssessmentMutation, type AssessmentActor } from "./assessment-workflow";
import { assessmentRequestId } from "./risk-owner-nomination";

type RecordValue = Record<string, unknown>;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_UID = "api::csrm-risk.csrm-risk";
const USER_UID = "api::idambox-user.idambox-user";
const ID_ONLY = { fields: ["documentId"] } as const;
const NOT_ELIGIBLE = "CSRM executive approver is not an eligible person for this risk.";
const NOT_NEEDED = "CSRM Risk does not need an executive approver at its residual rating.";
const BATCH_INVALID = "CSRM executive approver naming is invalid.";
const RISK_NOT_FOUND = "CSRM Risk was not found.";
const ID_MAX_LENGTH = 255;
const ITEM_KEYS = ["approverId", "riskId"] as const;

/** The most items one batch names (record 2, "Bounds"). */
export const EXECUTIVE_APPROVER_BATCH_MAX = 200;

/** One item of the batch: the Risk and its executive approver, or null to clear it (the Undo of a first naming). */
export type ExecutiveApproverItem = { riskId: string; approverId: string | null };

export type ExecutiveApproverBatchResult = {
  applied: Array<{ riskId: string; previousApproverId: string | null; approverId: string | null }>;
  unchanged: Array<{ riskId: string }>;
};

export type ExecutiveApproverStrapi = RiskWorkflowStrapi & RequestLockStrapi;

/** The executive approver refusal details (`ExecutiveApproverRefusalErrorResponse`), the predicate's six and `not-found`. */
export type ExecutiveApproverRefusalEligibility =
  | "is-risk-owner" | "is-assigned-analyst" | "is-reviewer" | "is-peer-approver" | "inactive" | "service-identity" | "not-found";

/* The reads the validation makes: the assessment's facts, the person and iam's registered-source read. */
type ApproverReader = {
  documents: (uid: string) => {
    findOne: (query: RecordValue) => Promise<RecordValue | null>;
    findMany: (query: RecordValue) => Promise<RecordValue[]>;
  };
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH;
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, BATCH_INVALID);
}

function relationDocumentId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

/** The assessment's people an executive approver may not be (G-11), read inside the caller's transaction. */
export type ExecutiveApproverFacts = { assigneeId: string | null; reviewerId: string | null; peerApproverId: string | null };

export async function loadExecutiveApproverFacts(strapi: ApproverReader, assessmentDocumentId: string): Promise<ExecutiveApproverFacts> {
  const assessment = await strapi.documents(ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { reviewedBy: ID_ONLY, peerApprover: ID_ONLY, assessmentRequest: { fields: ["documentId"], populate: { assignedAnalyst: ID_ONLY } } },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const request = isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
  return {
    assigneeId: relationDocumentId(request?.assignedAnalyst),
    reviewerId: relationDocumentId(assessment.reviewedBy),
    peerApproverId: relationDocumentId(assessment.peerApprover),
  };
}

function notEligible(riskId: string, eligibility: ExecutiveApproverRefusalEligibility): never {
  throw new AssessmentWorkflowError(409, NOT_ELIGIBLE, "EXECUTIVE_APPROVER_NOT_ELIGIBLE", undefined, { riskId, eligibility });
}

/**
 * The appetite an executive approver's need is judged under on an assessment (22-07; D-11; ruling 10): the open
 * acceptance round's criteria snapshot when one is open, the appetite in force otherwise. Read inside the caller's
 * transaction, as the guard reads the open round.
 */
export async function namingAppetite(strapi: ApproverReader, assessmentDocumentId: string): Promise<RiskAppetite> {
  const open = await loadOpenAcceptanceRound(strapi as never, assessmentDocumentId);
  return open === null ? riskAppetite() : criteriaAppetite(criteriaFor(open));
}

/**
 * The one validation of a named executive approver (D-16, D-17), on every write path that can set one: the risk
 * update and create and the batch. `residualRating` is the risk's residual rating as the change leaves it; `riskOwnerId`
 * its owner as the change leaves it. `facts` may be passed by a caller that names many approvers on one assessment.
 * `appetite` is namingAppetite's for the assessment (22-07).
 */
export async function assertEligibleExecutiveApprover(input: {
  strapi: ApproverReader;
  assessmentDocumentId: string;
  riskDocumentId: string;
  approverDocumentId: string;
  riskOwnerDocumentId: string | null;
  residualRating: unknown;
  appetite: RiskAppetite;
  facts?: ExecutiveApproverFacts;
}): Promise<void> {
  const appetite = requireAppetite(input.appetite);
  // 18-REVIEW BS-02: the residual rating read through readScaleValue, as every approver rule reads it.
  const residualRating = scaleLabel("rating", input.residualRating);
  if (residualRating === null || !executiveApproverRequired(residualRating, appetite)) {
    throw new AssessmentWorkflowError(409, NOT_NEEDED, "EXECUTIVE_APPROVER_NOT_NEEDED");
  }
  const user = await input.strapi.documents(USER_UID).findOne({
    documentId: input.approverDocumentId,
    fields: ["documentId", "accountStatus"],
    populate: { roles: { fields: ["name"] } },
  });
  if (!user || user.documentId !== input.approverDocumentId) notEligible(input.riskDocumentId, "not-found");
  const candidate: EligibilityCandidate = {
    documentId: input.approverDocumentId,
    accountStatus: user.accountStatus,
    roles: Array.isArray(user.roles) ? user.roles as EligibilityCandidate["roles"] : [],
    registeredSourceService: await isRegisteredSourceServiceUser(input.strapi as never, input.approverDocumentId),
  } as EligibilityCandidate;
  const facts = input.facts ?? await loadExecutiveApproverFacts(input.strapi, input.assessmentDocumentId);
  const eligibility = executiveApproverEligibility({ candidate, riskOwnerId: input.riskOwnerDocumentId, facts });
  if (!eligibility.eligible) notEligible(input.riskDocumentId, eligibility.reason);
}

/**
 * ExecutiveApproverRefusalErrorResponse's details for an EXECUTIVE_APPROVER_NOT_ELIGIBLE refusal, or undefined for any
 * other error, so each controller answers the refusal in its own schema.
 */
export function executiveApproverRefusalDetails(error: unknown): { reason: "EXECUTIVE_APPROVER_NOT_ELIGIBLE"; riskId: string; eligibility: string } | undefined {
  if (!(error instanceof AssessmentWorkflowError) || error.reason !== "EXECUTIVE_APPROVER_NOT_ELIGIBLE" || !error.approverRefusal) return undefined;
  return { reason: "EXECUTIVE_APPROVER_NOT_ELIGIBLE", riskId: error.approverRefusal.riskId, eligibility: error.approverRefusal.eligibility };
}

/**
 * The closed batch body: exactly `{ items: [{ riskId, approverId }] }`, 1 to 200 items, each exactly those two keys,
 * ids of 1 to 255 characters (`approverId` may be null), every `riskId` once. Anything else is the batch's 400.
 */
export function parseExecutiveApproverBatch(body: unknown): ExecutiveApproverItem[] {
  if (!isRecord(body) || Object.keys(body).length !== 1 || !Array.isArray(body.items)) invalid();
  const items: unknown[] = body.items;
  if (items.length < 1 || items.length > EXECUTIVE_APPROVER_BATCH_MAX) invalid();
  const seen = new Set<string>();
  return items.map((item) => {
    if (!isRecord(item) || Object.keys(item).sort().join(",") !== ITEM_KEYS.join(",")) invalid();
    if (!isId(item.riskId) || (item.approverId !== null && !isId(item.approverId)) || seen.has(item.riskId)) invalid();
    seen.add(item.riskId);
    return { riskId: item.riskId, approverId: item.approverId as string | null };
  });
}

type BatchRisk = { approverId: string | null; ownerId: string | null; residualRating: unknown };

/*
 * Every named Risk with its current approver, owner and residual rating, read inside the transaction. A missing Risk,
 * or one of another assessment, refuses the whole batch with the same 404 and names no id; a withdrawn Risk is
 * read-only (Phase 16 D-07).
 */
async function loadBatchRisks(strapi: ExecutiveApproverStrapi, assessmentDocumentId: string, items: readonly ExecutiveApproverItem[]): Promise<Map<string, BatchRisk>> {
  const rows = await strapi.documents(RISK_UID).findMany({
    filters: { documentId: { $in: items.map((item) => item.riskId) } },
    fields: ["documentId", "withdrawnAt", "residualRating"],
    populate: { assessment: ID_ONLY, riskOwner: ID_ONLY, executiveApprover: ID_ONLY },
    limit: items.length,
  });
  const byId = new Map(rows.map((row) => [String(row.documentId), row] as const));
  const current = new Map<string, BatchRisk>();
  for (const { riskId } of items) {
    const row = byId.get(riskId);
    if (!row || relationDocumentId(row.assessment) !== assessmentDocumentId) throw new AssessmentWorkflowError(404, RISK_NOT_FOUND);
    current.set(riskId, { approverId: relationDocumentId(row.executiveApprover), ownerId: relationDocumentId(row.riskOwner), residualRating: row.residualRating });
  }
  for (const { riskId } of items) {
    if (!isActiveRisk(byId.get(riskId))) throw new AssessmentWorkflowError(409, "CSRM Risk has been withdrawn.", "RISK_WITHDRAWN");
  }
  return current;
}

/**
 * Names, or clears, the executive approvers of the batch's Risks (D-15). Returns the items it applied, each with the
 * approver it replaced, and the ones that already had that approver, in the request's order.
 */
export async function setExecutiveApprovers(input: {
  strapi: ExecutiveApproverStrapi;
  assessmentDocumentId: string;
  /** The acting human Security Analyst (`ctx.state.idamboxUser`). */
  actor: AssessmentActor;
  items: readonly ExecutiveApproverItem[];
}): Promise<ExecutiveApproverBatchResult> {
  if (!isId(input.assessmentDocumentId)) invalid();
  if (input.items.length < 1 || input.items.length > EXECUTIVE_APPROVER_BATCH_MAX) invalid();
  const requestDocumentId = await assessmentRequestId(input.strapi, input.assessmentDocumentId);
  return withRequestLock(input.strapi, requestDocumentId, () => withMutableAssessmentMutation<ExecutiveApproverBatchResult>({
    // 18-REVIEW BB-03: the request lock is taken above, before the assessment queue.
    requestLock: "held",
    strapi: input.strapi,
    assessmentDocumentId: input.assessmentDocumentId,
    analystDocumentId: input.actor.documentId,
    transition: (result) => (result.applied.length > 0 ? "accepted-edit" : "none"),
    // Phase 17.1 (D-07): an executive approver change; the batch's first applied Risk names the batch.
    editDescriptor: (result) => loadRiskEditDescriptor(input.strapi, result.applied[0].riskId, "executive-approver"),
    // The wrapper ran the one editable guard for this actor on the assessment read under both locks.
    mutate: async ({ assessmentRequest, assessment }) => {
      if (assessmentRequest.documentId !== requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
      const current = await loadBatchRisks(input.strapi, input.assessmentDocumentId, input.items);
      // Every item is checked before anything is written, with the assessment's people and the appetite read once.
      const facts = await loadExecutiveApproverFacts(input.strapi, input.assessmentDocumentId);
      const appetite = await namingAppetite(input.strapi, input.assessmentDocumentId);
      for (const { riskId, approverId } of input.items) {
        const risk = current.get(riskId) as BatchRisk;
        if (approverId === null || approverId === risk.approverId) continue;
        await assertEligibleExecutiveApprover({
          strapi: input.strapi, assessmentDocumentId: input.assessmentDocumentId, riskDocumentId: riskId, approverDocumentId: approverId,
          riskOwnerDocumentId: risk.ownerId, residualRating: risk.residualRating, appetite, facts,
        });
      }
      const result: ExecutiveApproverBatchResult = { applied: [], unchanged: [] };
      const batchId = randomUUID();
      for (const { riskId, approverId } of input.items) {
        const previousApproverId = (current.get(riskId) as BatchRisk).approverId;
        if (previousApproverId === approverId) {
          result.unchanged.push({ riskId });
          continue;
        }
        const updated = await updateRiskWithinMutation({
          strapi: input.strapi,
          assessment,
          actorDocumentId: input.actor.documentId,
          // Naming an approver is a nomination (17-05's source, with the batch id).
          source: { kind: "nomination", batchId },
          riskDocumentId: riskId,
          fields: { executiveApprover: approverId },
          // The route is human Security Analyst only (HUMAN_ANALYST_ONLY_OPERATIONS); executiveApprover is no AI field.
          humanAnalyst: true,
        });
        if (updated.changed) result.applied.push({ riskId, previousApproverId, approverId });
        else result.unchanged.push({ riskId });
      }
      return result;
    },
  }));
}
