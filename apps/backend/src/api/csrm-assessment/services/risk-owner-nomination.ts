/*
 * Risk owner nomination (Phase 17 D-16, D-17, D-19, D-20; docs/contract-gaps/phase-17-participant-read.md "Separation
 * of Duties").
 *
 * `nominateRiskOwners` names the owner of 1 to 200 Risks of one editable assessment in one transaction: "Set one owner
 * for every risk", a multi-select, a single Risk, and Undo, which sends the previous owners back as pairs (`ownerId`
 * null clears an owner, the Undo of a first nomination). Lock order (research §G): Phase 13's request lock first, then
 * the assessment serialisation and the one editable guard, never the reverse, so the request's assigned analyst is
 * read under the lock that reassignment takes.
 *
 * The batch is all or nothing, and every pair is checked before anything is written: a Risk that does not exist or
 * belongs to another assessment refuses the whole batch with 404 and names no id; a withdrawn Risk is 409
 * RISK_WITHDRAWN; an owner that is a registered source service, or no user, is the batch's 400; an ineligible person is
 * 409 OWNER_NOT_ELIGIBLE and the request's assigned analyst 409 OWNER_IS_ASSIGNED_ANALYST. A pair whose owner is
 * already the target is unchanged; each other pair updates `riskOwner` through Phase 16's inner Risk update and writes
 * one `nomination` history row, all rows of one call sharing one `batchId`. The accepted-edit transition runs once,
 * and only when a pair was applied (D-23).
 */
import { randomUUID } from "node:crypto";

import { isActiveRisk } from "../../../csrm/active-risk";
import { isEligiblePerson, type EligiblePersonUser } from "../../../csrm/people/eligible-person";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { updateRiskWithinMutation, type RiskWorkflowStrapi } from "../../csrm-risk/services/risk-workflow";
import { withRequestLock, type RequestLockStrapi } from "../../csrm-assessment-request/services/request-lock";
import {
  assertAssessmentEditable,
  AssessmentWorkflowError,
  loadRiskEditDescriptor,
  withMutableAssessmentMutation,
  type AssessmentActor,
} from "./assessment-workflow";

type RecordValue = Record<string, unknown>;

/** The most pairs one nomination names (D-17). */
export const NOMINATION_BATCH_MAX = 200;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RISK_UID = "api::csrm-risk.csrm-risk";
const USER_UID = "api::idambox-user.idambox-user";
const NOMINATION_INVALID = "CSRM risk owner nomination is invalid.";
const RISK_NOT_FOUND = "CSRM Risk was not found.";
const ID_MAX_LENGTH = 255;
const PAIR_KEYS = ["ownerId", "riskId"] as const;
const OWNER_NOT_ELIGIBLE = "CSRM owner is not an eligible person.";
const OWNER_IS_ASSIGNED_ANALYST = "CSRM risk owner cannot be the assigned Security Analyst of the request.";

/** One pair of the batch: the Risk and its new owner, or null to clear the owner. */
export type RiskOwnerPair = { riskId: string; ownerId: string | null };

export type RiskOwnerNominationResult = {
  applied: Array<{ riskId: string; previousOwnerId: string | null; ownerId: string | null }>;
  unchanged: Array<{ riskId: string }>;
};

export type RiskOwnerNominationStrapi = RiskWorkflowStrapi & RequestLockStrapi;

/* The reads the owner checks make: iam's registered-source read and the user with its role names. */
type OwnerReader = {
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

function relationDocumentId(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, NOMINATION_INVALID);
}

/**
 * The one eligibility rule of every person relation (D-16; 17-PLAN-CHECK decision 7): iam's registered-service
 * refusal first, with the path's own 400 and message, unchanged; then a user that does not exist is the same 400; then
 * a person who is not eligible under Phase 19.1's isEligiblePerson (inactive, or holding the Security Analyst Agent
 * role) is 409 OWNER_NOT_ELIGIBLE. Risk, treatment and control owners all pass it.
 */
export async function assertEligiblePersonOwner(input: { strapi: OwnerReader; ownerDocumentId: string; invalidMessage: string }): Promise<void> {
  if (await isRegisteredSourceServiceUser(input.strapi, input.ownerDocumentId)) throw new AssessmentWorkflowError(400, input.invalidMessage);
  const user = await input.strapi.documents(USER_UID).findOne({
    documentId: input.ownerDocumentId,
    fields: ["documentId", "accountStatus"],
    populate: { roles: { fields: ["name"] } },
  });
  if (!user) throw new AssessmentWorkflowError(400, input.invalidMessage);
  if (!isEligiblePerson(user as EligiblePersonUser)) throw new AssessmentWorkflowError(409, OWNER_NOT_ELIGIBLE, "OWNER_NOT_ELIGIBLE");
}

/**
 * A risk owner (D-16, D-20; B6): an eligible person under assertEligiblePersonOwner, and never the request's current
 * assigned analyst (G-11: the assessor does not own the risks they assess), 409 OWNER_IS_ASSIGNED_ANALYST. The caller
 * reads the assigned analyst under the request lock. Phase 17.1 (D-16; G-14): nor the Risk's executive approver, "a
 * different person from the risk owner", refused from the owner's side with 409 OWNER_NOT_ELIGIBLE; the caller passes
 * the approver the Risk keeps after the change.
 */
export async function assertEligibleRiskOwner(input: {
  strapi: OwnerReader;
  ownerDocumentId: string;
  assignedAnalystDocumentId: string | null;
  executiveApproverDocumentId?: string | null;
  invalidMessage: string;
}): Promise<void> {
  await assertEligiblePersonOwner(input);
  if (input.assignedAnalystDocumentId !== null && input.ownerDocumentId === input.assignedAnalystDocumentId) {
    throw new AssessmentWorkflowError(409, OWNER_IS_ASSIGNED_ANALYST, "OWNER_IS_ASSIGNED_ANALYST");
  }
  if (input.executiveApproverDocumentId && input.ownerDocumentId === input.executiveApproverDocumentId) {
    throw new AssessmentWorkflowError(409, OWNER_NOT_ELIGIBLE, "OWNER_NOT_ELIGIBLE");
  }
}

/** The request's current assigned analyst, or null when nobody holds it. */
export async function requestAssignedAnalyst(strapi: OwnerReader, requestDocumentId: string): Promise<string | null> {
  const request = await strapi.documents(REQUEST_UID).findOne({
    documentId: requestDocumentId,
    fields: ["documentId"],
    populate: { assignedAnalyst: { fields: ["documentId"] } },
  });
  return relationDocumentId(request?.assignedAnalyst);
}

/**
 * The closed batch body: exactly `{ owners: [{ riskId, ownerId }] }`, 1 to 200 pairs, each pair exactly those two keys,
 * ids of 1 to 255 characters (`ownerId` may be null), every `riskId` once. Anything else is the batch's 400.
 */
export function parseRiskOwnerNomination(body: unknown): RiskOwnerPair[] {
  if (!isRecord(body) || Object.keys(body).length !== 1 || !Array.isArray(body.owners)) invalid();
  const owners: unknown[] = body.owners;
  if (owners.length < 1 || owners.length > NOMINATION_BATCH_MAX) invalid();
  const seen = new Set<string>();
  return owners.map((pair) => {
    if (!isRecord(pair) || Object.keys(pair).sort().join(",") !== PAIR_KEYS.join(",")) invalid();
    if (!isId(pair.riskId) || (pair.ownerId !== null && !isId(pair.ownerId)) || seen.has(pair.riskId)) invalid();
    seen.add(pair.riskId);
    return { riskId: pair.riskId, ownerId: pair.ownerId as string | null };
  });
}

/* Every named owner may own a risk of this request: one eligibility rule, the batch's own 400 message. */
async function assertNamedOwners(strapi: RiskOwnerNominationStrapi, owners: readonly RiskOwnerPair[], assignedAnalystDocumentId: string | null): Promise<void> {
  const ownerIds = [...new Set(owners.map((pair) => pair.ownerId).filter((ownerId): ownerId is string => ownerId !== null))];
  for (const ownerDocumentId of ownerIds) {
    await assertEligibleRiskOwner({ strapi: strapi as unknown as OwnerReader, ownerDocumentId, assignedAnalystDocumentId, invalidMessage: NOMINATION_INVALID });
  }
}

/*
 * Every named Risk with its current owner, read inside the transaction. A missing Risk, or one of another assessment,
 * refuses the whole batch with the same 404 (T-17-12); a withdrawn Risk is read-only (Phase 16 D-07).
 */
async function loadBatchRisks(strapi: RiskOwnerNominationStrapi, assessmentDocumentId: string, owners: readonly RiskOwnerPair[]): Promise<Map<string, string | null>> {
  const rows = await strapi.documents(RISK_UID).findMany({
    filters: { documentId: { $in: owners.map((pair) => pair.riskId) } },
    fields: ["documentId", "withdrawnAt"],
    populate: { assessment: { fields: ["documentId"] }, riskOwner: { fields: ["documentId"] } },
    limit: owners.length,
  });
  const byId = new Map(rows.map((row) => [String(row.documentId), row] as const));
  const current = new Map<string, string | null>();
  for (const { riskId } of owners) {
    const row = byId.get(riskId);
    if (!row || relationDocumentId(row.assessment) !== assessmentDocumentId) throw new AssessmentWorkflowError(404, RISK_NOT_FOUND);
    current.set(riskId, relationDocumentId(row.riskOwner));
  }
  for (const { riskId } of owners) {
    if (!isActiveRisk(byId.get(riskId))) throw new AssessmentWorkflowError(409, "CSRM Risk has been withdrawn.", "RISK_WITHDRAWN");
  }
  return current;
}

/**
 * The request the assessment belongs to, read before the locks so the request lock can be taken first (also the
 * reinstatement's lock order, 17-REVIEW BA-01).
 */
export async function assessmentRequestId(strapi: Pick<RiskOwnerNominationStrapi, "documents">, assessmentDocumentId: string): Promise<string> {
  const assessment = await strapi.documents(ASSESSMENT_UID).findOne({
    documentId: assessmentDocumentId,
    fields: ["documentId"],
    populate: { assessmentRequest: { fields: ["documentId"] } },
  });
  if (!assessment) throw new AssessmentWorkflowError(404, "CSRM assessment was not found.");
  const requestDocumentId = relationDocumentId(assessment.assessmentRequest);
  if (!requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_RECORD_UNAVAILABLE");
  return requestDocumentId;
}

/**
 * Names the owners of the batch's Risks (D-17). Returns the pairs it applied, each with the owner it replaced, and
 * the ones that already had that owner, in the request's order.
 */
export async function nominateRiskOwners(input: {
  strapi: RiskOwnerNominationStrapi;
  assessmentDocumentId: string;
  /** The acting human Security Analyst (`ctx.state.idamboxUser`). */
  actor: AssessmentActor;
  owners: readonly RiskOwnerPair[];
}): Promise<RiskOwnerNominationResult> {
  if (!isId(input.assessmentDocumentId)) throw new AssessmentWorkflowError(400, NOMINATION_INVALID);
  if (input.owners.length < 1 || input.owners.length > NOMINATION_BATCH_MAX) invalid();
  const requestDocumentId = await assessmentRequestId(input.strapi, input.assessmentDocumentId);
  return withRequestLock(input.strapi, requestDocumentId, () => withMutableAssessmentMutation<RiskOwnerNominationResult>({
    // 18-REVIEW BB-03: the request lock is taken above, before the assessment queue.
    requestLock: "held",
    strapi: input.strapi,
    assessmentDocumentId: input.assessmentDocumentId,
    analystDocumentId: input.actor.documentId,
    transition: (result) => (result.applied.length > 0 ? "accepted-edit" : "none"),
    // Phase 17.1 (D-07; Phase 17 D-42): an owner change; the batch's first applied Risk names the batch.
    editDescriptor: (result) => loadRiskEditDescriptor(input.strapi, result.applied[0].riskId, "owner"),
    mutate: async ({ assessment, assessmentRequest }) => {
      // The one editable guard, for this actor, on the assessment read under both locks (17-06 and 17-09 extend it).
      assertAssessmentEditable({ assessment, actor: input.actor });
      if (assessmentRequest.documentId !== requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
      const current = await loadBatchRisks(input.strapi, input.assessmentDocumentId, input.owners);
      await assertNamedOwners(input.strapi, input.owners, await requestAssignedAnalyst(input.strapi as unknown as OwnerReader, requestDocumentId));
      const result: RiskOwnerNominationResult = { applied: [], unchanged: [] };
      const batchId = randomUUID();
      for (const { riskId, ownerId } of input.owners) {
        const previousOwnerId = current.get(riskId) ?? null;
        if (previousOwnerId === ownerId) {
          result.unchanged.push({ riskId });
          continue;
        }
        const updated = await updateRiskWithinMutation({
          strapi: input.strapi,
          assessment,
          actorDocumentId: input.actor.documentId,
          source: { kind: "nomination", batchId },
          riskDocumentId: riskId,
          fields: { riskOwner: ownerId },
          // The route is human Security Analyst only (HUMAN_ANALYST_ONLY_OPERATIONS); riskOwner is no AI field.
          humanAnalyst: true,
        });
        if (updated.changed) result.applied.push({ riskId, previousOwnerId, ownerId });
        else result.unchanged.push({ riskId });
      }
      return result;
    },
  }));
}
