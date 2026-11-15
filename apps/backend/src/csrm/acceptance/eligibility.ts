import { isEligiblePerson, SECURITY_ANALYST_AGENT_ROLE_NAME } from "../people/eligible-person";
import { hasHumanAnalystOperation } from "../../policies/csrm-authorization";
import { listAnalystReviewRequests } from "../../api/csrm-assessment-request/operations";
import type { EligibilityUser } from "../../api/csrm-assessment-request/services/request-assignment-policy";

/*
 * Phase 17.1 (D-13, D-16, D-56; research "Peer Approval", "Executive Approvers", Pitfalls 9 and 21): who may approve,
 * as the one module every caller imports: the eligible-colleague read, naming and approving a peer approver, naming an
 * executive approver per risk or in the batch, and Phase 18's bulk naming. Each predicate is checked at naming and
 * again at the moment of use. Both compose the shared predicates rather than restating them: Phase 19.1's
 * isEligiblePerson (active, never the service identity) and, for a peer approver, Phase 13's human-analyst grant test
 * (the analyst review grant held through the human Security Analyst role). Callers pass plain facts; nothing here reads
 * a record.
 */

/** A candidate as both predicates read it: Phase 13's EligibilityUser, with iam's source-service binding when known. */
export type EligibilityCandidate = EligibilityUser & { registeredSourceService?: boolean };

type IdSet = ReadonlySet<string> | readonly string[];

function holds(ids: IdSet, id: string): boolean {
  return ids instanceof Set ? ids.has(id) : (ids as readonly string[]).includes(id);
}

/** The peer approver refusals, in the order they are checked; `own-request` maps to Phase 13's `OWN_REQUEST`. */
export const PEER_APPROVER_INELIGIBILITY_REASONS = Object.freeze([
  "own-request", "assigned", "reviewer", "participant", "not-analyst", "inactive", "service-identity",
] as const);
export type PeerApproverIneligibilityReason = (typeof PEER_APPROVER_INELIGIBILITY_REASONS)[number];

/** The executive approver refusal details (`EXECUTIVE_APPROVER_NOT_ELIGIBLE`'s `details.eligibility`), in check order. */
export const EXECUTIVE_APPROVER_ELIGIBILITY_DETAILS = Object.freeze([
  "is-risk-owner", "is-assigned-analyst", "is-reviewer", "is-peer-approver", "inactive", "service-identity",
] as const);
export type ExecutiveApproverEligibilityDetail = (typeof EXECUTIVE_APPROVER_ELIGIBILITY_DETAILS)[number];

export type Eligibility<Reason extends string> = { eligible: true } | { eligible: false; reason: Reason };

function isServiceIdentity(candidate: EligibilityCandidate): boolean {
  return candidate.registeredSourceService === true
    || (Array.isArray(candidate.roles) && candidate.roles.some((role) => role?.name === SECURITY_ANALYST_AGENT_ROLE_NAME));
}

/* Why isEligiblePerson refuses, or null when it holds. A refusal it gives for any other cause reads as inactive. */
function personRefusal(candidate: EligibilityCandidate): "inactive" | "service-identity" | null {
  if (isEligiblePerson(candidate)) return null;
  if (candidate.accountStatus !== "active" || !Array.isArray(candidate.roles)) return "inactive";
  return isServiceIdentity(candidate) ? "service-identity" : "inactive";
}

/**
 * An eligible peer approver (D-13): an active IdamBox User holding the human Security Analyst role with its grants,
 * not the service identity, and not the request's requestor (checked first, `OWN_REQUEST`), its assigned analyst, the
 * reviewer of record, or a risk owner or executive approver on the assessment (G-11).
 */
export function peerApproverEligibility(input: {
  candidate: EligibilityCandidate | null | undefined;
  facts: { requestorId: string | null; assigneeId: string | null; reviewerId: string | null; riskOwnerIds: IdSet; executiveApproverIds: IdSet };
}): Eligibility<PeerApproverIneligibilityReason> {
  const { candidate, facts } = input;
  if (!candidate || typeof candidate.documentId !== "string" || candidate.documentId.length === 0) return { eligible: false, reason: "not-analyst" };
  const id = candidate.documentId;
  if (id === facts.requestorId) return { eligible: false, reason: "own-request" };
  if (id === facts.assigneeId) return { eligible: false, reason: "assigned" };
  if (id === facts.reviewerId) return { eligible: false, reason: "reviewer" };
  if (holds(facts.riskOwnerIds, id) || holds(facts.executiveApproverIds, id)) return { eligible: false, reason: "participant" };
  if (!Array.isArray(candidate.roles) || !hasHumanAnalystOperation(candidate.roles, listAnalystReviewRequests)) return { eligible: false, reason: "not-analyst" };
  const refusal = personRefusal(candidate);
  return refusal ? { eligible: false, reason: refusal } : { eligible: true };
}

/**
 * An eligible executive approver for one risk (D-16): an eligible person under Phase 19.1's predicate who is not the
 * risk's owner, the request's assigned analyst, the reviewer of record or the named peer approver (G-11, G-14). The
 * request's Requestor may be named.
 */
export function executiveApproverEligibility(input: {
  candidate: EligibilityCandidate | null | undefined;
  riskOwnerId: string | null;
  facts: { assigneeId: string | null; reviewerId: string | null; peerApproverId: string | null };
}): Eligibility<ExecutiveApproverEligibilityDetail> {
  const { candidate, facts } = input;
  if (!candidate || typeof candidate.documentId !== "string" || candidate.documentId.length === 0) return { eligible: false, reason: "inactive" };
  const id = candidate.documentId;
  if (id === input.riskOwnerId) return { eligible: false, reason: "is-risk-owner" };
  if (id === facts.assigneeId) return { eligible: false, reason: "is-assigned-analyst" };
  if (id === facts.reviewerId) return { eligible: false, reason: "is-reviewer" };
  if (id === facts.peerApproverId) return { eligible: false, reason: "is-peer-approver" };
  const refusal = personRefusal(candidate);
  return refusal ? { eligible: false, reason: refusal } : { eligible: true };
}
