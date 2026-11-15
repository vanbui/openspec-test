import assert from "node:assert/strict";
import test from "node:test";

import {
  EXECUTIVE_APPROVER_ELIGIBILITY_DETAILS,
  PEER_APPROVER_INELIGIBILITY_REASONS,
  executiveApproverEligibility,
  peerApproverEligibility,
  type EligibilityCandidate,
} from "../src/csrm/acceptance/eligibility";

/*
 * Phase 17.1 (D-13, D-16, D-56; research "Peer Approval", "Executive Approvers", Pitfalls 9 and 21): who may approve,
 * each exclusion a literal row, refused in a fixed order. The candidate is Phase 13's EligibilityUser: roles populated
 * to their functions' FunctionApis, so the human-analyst grant test is the real one.
 */

const ANALYST_REVIEW_GRANT = "GET:/api/v1/assessment_requests";

function role(name: string, urls: string[] = [ANALYST_REVIEW_GRANT]) {
  return { name, functions: [{ functionApis: urls.map((url) => ({ url })) }] };
}

function analyst(documentId: string, extra: Partial<EligibilityCandidate> = {}): EligibilityCandidate {
  return { documentId, accountStatus: "active", roles: [role("Security Analyst")], ...extra };
}

const peerFacts = {
  requestorId: "jane",
  assigneeId: "ana",
  reviewerId: "rob",
  riskOwnerIds: ["riley", "olga"],
  executiveApproverIds: new Set(["morgan"]),
};

test("the reason vocabularies are pinned in refusal order", () => {
  assert.deepEqual(PEER_APPROVER_INELIGIBILITY_REASONS, ["own-request", "assigned", "reviewer", "participant", "not-analyst", "inactive", "service-identity"]);
  assert.deepEqual(EXECUTIVE_APPROVER_ELIGIBILITY_DETAILS, ["is-risk-owner", "is-assigned-analyst", "is-reviewer", "is-peer-approver", "inactive", "service-identity"]);
});

test("peerApproverEligibility refuses D-13's people in order, own-request first, and passes a second analyst", () => {
  assert.deepEqual(peerApproverEligibility({ candidate: analyst("carla"), facts: peerFacts }), { eligible: true });
  const cases: Array<[string, EligibilityCandidate | null, string]> = [
    ["the requestor, an analyst (G-1, OWN_REQUEST)", analyst("jane"), "own-request"],
    ["the requestor who is also the reviewer", analyst("jane"), "own-request"],
    ["the assigned analyst", analyst("ana"), "assigned"],
    ["the reviewer of record", analyst("rob"), "reviewer"],
    ["a risk owner (G-11)", analyst("riley"), "participant"],
    ["an executive approver (G-11)", analyst("morgan"), "participant"],
    ["the Requestor birthright only", { documentId: "pat", accountStatus: "active", roles: [] }, "not-analyst"],
    ["the human role without the analyst grant", { documentId: "hugo", accountStatus: "active", roles: [role("Security Analyst", [])] }, "not-analyst"],
    ["the Security Analyst Agent only", { documentId: "bot", accountStatus: "active", roles: [role("Security Analyst Agent")] }, "not-analyst"],
    ["an inactive analyst", analyst("ina", { accountStatus: "inactive" }), "inactive"],
    ["the agent role beside the human role", { documentId: "bot2", accountStatus: "active", roles: [role("Security Analyst"), role("Security Analyst Agent")] }, "service-identity"],
    ["a registered source service", analyst("svc", { registeredSourceService: true }), "service-identity"],
    ["an unknown user", null, "not-analyst"],
  ];
  const facts = { ...peerFacts, reviewerId: "jane" };
  for (const [label, candidate, reason] of cases) {
    const result = peerApproverEligibility({ candidate, facts: label.includes("also the reviewer") ? facts : peerFacts });
    assert.deepEqual(result, { eligible: false, reason }, label);
  }
  assert.deepEqual(peerApproverEligibility({ candidate: analyst("ana"), facts: { ...peerFacts, reviewerId: "ana" } }), { eligible: false, reason: "assigned" }, "assigned before reviewer");
  assert.deepEqual(peerApproverEligibility({ candidate: analyst("rob", { accountStatus: "inactive" }), facts: peerFacts }), { eligible: false, reason: "reviewer" }, "reviewer before inactive");
  assert.deepEqual(peerApproverEligibility({ candidate: analyst("carla"), facts: { ...peerFacts, assigneeId: null, reviewerId: null } }), { eligible: true });
});

const executiveFacts = { assigneeId: "ana", reviewerId: "rob", peerApproverId: "carla" };

test("executiveApproverEligibility refuses D-16's people and composes isEligiblePerson; the Requestor may be named", () => {
  const person = (documentId: string, extra: Partial<EligibilityCandidate> = {}): EligibilityCandidate => ({ documentId, accountStatus: "active", roles: [], ...extra });
  assert.deepEqual(executiveApproverEligibility({ candidate: person("jane"), riskOwnerId: "riley", facts: executiveFacts }), { eligible: true }, "the request's Requestor");
  assert.deepEqual(executiveApproverEligibility({ candidate: person("morgan"), riskOwnerId: "riley", facts: executiveFacts }), { eligible: true });
  const cases: Array<[string, EligibilityCandidate | null, string]> = [
    ["the risk's owner", person("riley"), "is-risk-owner"],
    ["the assigned analyst", analyst("ana"), "is-assigned-analyst"],
    ["the reviewer of record", analyst("rob"), "is-reviewer"],
    ["the named peer approver", analyst("carla"), "is-peer-approver"],
    ["an inactive person", person("ina", { accountStatus: "inactive" }), "inactive"],
    ["roles not read", { documentId: "unread", accountStatus: "active", roles: null as never }, "inactive"],
    ["the Security Analyst Agent", person("bot", { roles: [role("Security Analyst Agent")] }), "service-identity"],
    ["a registered source service", person("svc", { registeredSourceService: true }), "service-identity"],
    ["an unknown user", null, "inactive"],
  ];
  for (const [label, candidate, reason] of cases) {
    assert.deepEqual(executiveApproverEligibility({ candidate, riskOwnerId: "riley", facts: executiveFacts }), { eligible: false, reason }, label);
  }
  assert.deepEqual(executiveApproverEligibility({ candidate: analyst("ana"), riskOwnerId: "ana", facts: executiveFacts }), { eligible: false, reason: "is-risk-owner" }, "risk owner checked first");
  assert.deepEqual(executiveApproverEligibility({ candidate: person("carla"), riskOwnerId: "riley", facts: { ...executiveFacts, peerApproverId: null } }), { eligible: true });
});
