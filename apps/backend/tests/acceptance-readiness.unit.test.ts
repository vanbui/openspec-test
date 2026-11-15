import assert from "node:assert/strict";
import test from "node:test";

import {
  RELEASE_AND_CLOSE_KEYS,
  SUBMISSION_ASSESSMENT_KEYS,
  SUBMISSION_RISK_KEYS,
  projectReleaseAndCloseReadiness,
  projectSubmissionReadiness,
  type SubmissionReadinessFacts,
  type SubmissionRiskFacts,
} from "../src/csrm/acceptance/readiness";
import type { DecisionRowFacts } from "../src/csrm/acceptance/decision-sequence";
import type { ReviewPolicy } from "../src/csrm/review-policy";

/*
 * Phase 17.1 (D-05, D-19, D-20, D-41; 17.1-01 "Readiness keys"; 17.1-UI-SPEC §2.1): submission readiness and
 * release-and-close readiness, in the published { scope, key, label, state, destination, riskNumber } shape. Every
 * key, label and destination below is a literal.
 */

function risk(fields: Partial<SubmissionRiskFacts> = {}): SubmissionRiskFacts {
  return {
    documentId: "risk-1",
    riskNumber: "RSK-0001",
    withdrawnAt: null,
    riskStatement: "An attacker with a phished password changes payroll bank details.",
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    inherentRating: "High",
    residualLikelihood: "Unlikely",
    highestResidualConsequence: "Minor",
    residualRating: "Low",
    riskOwnerEligible: true,
    treatmentAction: "Treat",
    treatmentPlan: "Enforce multi-factor authentication on the payroll console.",
    controlImplementations: [{ controlStatus: "Existing" }],
    executiveApproverEligible: false,
    aiValuesAwaitingReview: false,
    ...fields,
  };
}

function facts(fields: Partial<SubmissionReadinessFacts> = {}): SubmissionReadinessFacts {
  return {
    assigneeId: "ana",
    assessmentEditable: true,
    openResponseRoundNumber: null,
    openAcceptanceRoundNumber: null,
    aiJobRunning: false,
    summary: "Payroll console review.",
    overallRating: "Low",
    overallRiskRationale: "One Low risk after controls.",
    aiValuesAwaitingReview: false,
    openAiProposals: 0,
    undecidedResponses: 0,
    firstUndecidedRiskId: null,
    reviewState: "current",
    peerApprovalState: "not-required",
    risks: [risk()],
    ...fields,
  };
}

const RISK_ANCHOR = "risk-risk-1";

function outstanding(result: { requirements: Array<{ key: string; state: string }> }): string[] {
  return result.requirements.filter((requirement) => requirement.state === "outstanding").map((requirement) => requirement.key);
}

test("the keys are 17.1-01's, in order", () => {
  assert.deepEqual(SUBMISSION_ASSESSMENT_KEYS, [
    "assignedAnalyst", "assessmentEditable", "noResponseRoundOpen", "noAcceptanceRoundOpen", "noAiJobRunning", "summary", "overallRating",
    "overallRiskRationale", "risks", "aiProposalsReviewed", "aiProposalsDecided", "responsesDecided", "reviewCurrent", "peerApproval",
  ]);
  assert.deepEqual(SUBMISSION_RISK_KEYS, ["riskStatement", "inherentRating", "residualRating", "riskOwner", "recommendation", "executiveApprover"]);
  assert.deepEqual(RELEASE_AND_CLOSE_KEYS, { assessment: ["acceptanceRoundOpen"], risk: ["decision"] });
});

test("submission readiness with every fact met is ready, with the UI-SPEC labels in order", () => {
  const result = projectSubmissionReadiness(facts());
  assert.equal(result.ready, true);
  assert.deepEqual(result.requirements, [
    { scope: "assessment", key: "assignedAnalyst", label: "Request assigned to a Security Analyst", state: "met" },
    { scope: "assessment", key: "assessmentEditable", label: "Assessment can be changed", state: "met" },
    { scope: "assessment", key: "noResponseRoundOpen", label: "No response round open", state: "met", destination: "response-round" },
    { scope: "assessment", key: "noAcceptanceRoundOpen", label: "No acceptance round open", state: "met", destination: "acceptance-round" },
    { scope: "assessment", key: "noAiJobRunning", label: "No AI request running", state: "met", destination: "ai-proposals" },
    { scope: "assessment", key: "summary", label: "Summary", state: "met" },
    { scope: "assessment", key: "overallRating", label: "Overall rating", state: "met" },
    { scope: "assessment", key: "overallRiskRationale", label: "Overall rationale", state: "met" },
    { scope: "assessment", key: "risks", label: "At least one Risk", state: "met", destination: "identified-risks" },
    { scope: "assessment", key: "aiProposalsReviewed", label: "Review of AI proposals", state: "met", destination: "assessment-details" },
    { scope: "assessment", key: "aiProposalsDecided", label: "Decisions on AI proposals", state: "met", destination: "ai-proposals" },
    { scope: "assessment", key: "responsesDecided", label: "Responses decided", state: "met" },
    { scope: "risk", key: "riskStatement", label: "Risk statement", state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "inherentRating", label: "Inherent risk rating", state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "residualRating", label: "Residual risk rating", state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "riskOwner", label: "Eligible risk owner", state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "recommendation", label: "Recommended treatment", state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "assessment", key: "reviewCurrent", label: "Marked reviewed", state: "met", destination: "review-and-submit" },
  ]);
  assert.equal(JSON.stringify(result).includes("targetDate"), false, "targetDate is never required (D-20)");
});

test("each assessment fact flips its own key alone", () => {
  const cases: Array<[string, Partial<SubmissionReadinessFacts>]> = [
    ["assignedAnalyst", { assigneeId: null }],
    ["assessmentEditable", { assessmentEditable: false }],
    ["noResponseRoundOpen", { openResponseRoundNumber: 1 }],
    ["noAcceptanceRoundOpen", { openAcceptanceRoundNumber: 2 }],
    ["noAiJobRunning", { aiJobRunning: true }],
    ["summary", { summary: "   " }],
    ["overallRating", { overallRating: "Severe" }],
    ["overallRiskRationale", { overallRiskRationale: null }],
    ["aiProposalsReviewed", { aiValuesAwaitingReview: true }],
    ["aiProposalsDecided", { openAiProposals: 2 }],
    ["responsesDecided", { undecidedResponses: 1, firstUndecidedRiskId: "risk-1" }],
    ["reviewCurrent", { reviewState: "withdrawn" }],
  ];
  for (const [key, change] of cases) {
    const result = projectSubmissionReadiness(facts(change));
    assert.equal(result.ready, false, key);
    assert.deepEqual(outstanding(result), [key], key);
  }
  const noRisk = projectSubmissionReadiness(facts({ risks: [risk({ withdrawnAt: "2026-11-01T00:00:00.000Z" })] }));
  assert.deepEqual(outstanding(noRisk), ["risks"], "a withdrawn risk does not count and has no rows");
  assert.equal(noRisk.requirements.some((requirement) => requirement.scope === "risk"), false);
  const responses = projectSubmissionReadiness(facts({ undecidedResponses: 1, firstUndecidedRiskId: "risk-1" }));
  assert.equal(responses.requirements.find((requirement) => requirement.key === "responsesDecided")?.destination, "risk-risk-1-responses");
  const aiOnRisk = projectSubmissionReadiness(facts({ risks: [risk({ aiValuesAwaitingReview: true })] }));
  assert.deepEqual(outstanding(aiOnRisk), ["aiProposalsReviewed"]);
  assert.equal(aiOnRisk.requirements.find((requirement) => requirement.key === "aiProposalsReviewed")?.destination, RISK_ANCHOR);
});

test("each risk fact flips its own key alone, with the risk's number and anchor", () => {
  const cases: Array<[string, Partial<SubmissionRiskFacts>]> = [
    ["riskStatement", { riskStatement: "" }],
    ["inherentRating", { inherentLikelihood: null }],
    ["inherentRating", { inherentRating: "Extreme" }],
    ["residualRating", { highestResidualConsequence: undefined }],
    ["riskOwner", { riskOwnerEligible: false }],
    ["recommendation", { treatmentAction: null }],
  ];
  for (const [key, change] of cases) {
    const result = projectSubmissionReadiness(facts({ risks: [risk(change)] }));
    assert.deepEqual(outstanding(result), [key], `${key} ${JSON.stringify(change)}`);
    const row = result.requirements.find((requirement) => requirement.key === key);
    assert.equal(row?.riskNumber, "RSK-0001");
    assert.equal(row?.destination, RISK_ANCHOR);
  }
});

test("the recommendation: Treat with advice text satisfies it; missing advice or a planned control under Accept does not (D-20)", () => {
  assert.deepEqual(outstanding(projectSubmissionReadiness(facts({ risks: [risk({ treatmentAction: "Treat", treatmentPlan: "Do this." })] }))), []);
  assert.deepEqual(outstanding(projectSubmissionReadiness(facts({ risks: [risk({ treatmentPlan: "  " })] }))), ["recommendation"], "missing advice text");
  assert.deepEqual(outstanding(projectSubmissionReadiness(facts({ risks: [risk({ treatmentAction: "Accept", treatmentPlan: "Retained: low exposure." })] }))), [], "Accept with no planned control");
  const plannedControl = projectSubmissionReadiness(facts({ risks: [risk({ treatmentAction: "Accept", treatmentPlan: "Retained.", controlImplementations: [{ controlStatus: "Existing" }, { controlStatus: "Planned" }] })] }));
  assert.deepEqual(outstanding(plannedControl), ["recommendation"], "a recommended Accept on a risk with a Planned control implementation");
  assert.deepEqual(outstanding(projectSubmissionReadiness(facts({ risks: [risk({ treatmentAction: "Treat", controlImplementations: [{ controlStatus: "Planned" }] })] }))), [], "Treat with a planned control");
});

test("executiveApprover appears only on a High or Critical risk; peerApproval only when the policy requires it", () => {
  const low = projectSubmissionReadiness(facts());
  assert.equal(low.requirements.some((requirement) => requirement.key === "executiveApprover" || requirement.key === "peerApproval"), false);

  const high = projectSubmissionReadiness(facts({ overallRating: "High", risks: [risk({ residualLikelihood: "Possible", highestResidualConsequence: "Major", residualRating: "High" })] }));
  assert.deepEqual(outstanding(high), ["executiveApprover"]);
  assert.deepEqual(high.requirements.find((requirement) => requirement.key === "executiveApprover"),
    { scope: "risk", key: "executiveApprover", label: "Executive approver", state: "outstanding", riskNumber: "RSK-0001", destination: RISK_ANCHOR });
  assert.equal(high.requirements.some((requirement) => requirement.key === "peerApproval"), false, "High needs no peer approval under the default");

  const criticalRisk = risk({ residualLikelihood: "Likely", highestResidualConsequence: "Severe", residualRating: "Critical", executiveApproverEligible: true });
  const critical = projectSubmissionReadiness(facts({ overallRating: "Critical", risks: [criticalRisk], peerApprovalState: "asked" }));
  assert.deepEqual(outstanding(critical), ["peerApproval"]);
  const keys = critical.requirements.map((requirement) => requirement.key);
  assert.deepEqual(keys.slice(-2), ["reviewCurrent", "peerApproval"]);
  assert.deepEqual(critical.requirements[critical.requirements.length - 1], { scope: "assessment", key: "peerApproval", label: "Peer approval", state: "outstanding", destination: "review-and-submit" });
  assert.equal(projectSubmissionReadiness(facts({ overallRating: "Critical", risks: [criticalRisk], peerApprovalState: "approved" })).ready, true);

  const off: ReviewPolicy = { peerApproval: "off" };
  assert.equal(projectSubmissionReadiness(facts({ risks: [criticalRisk], peerApprovalState: "not-asked" }), { policy: off }).ready, true);
  const all: ReviewPolicy = { peerApproval: "all" };
  assert.deepEqual(outstanding(projectSubmissionReadiness(facts({ peerApprovalState: "not-asked" }), { policy: all })), ["peerApproval"]);
});

test("forReview omits reviewCurrent and peerApproval and is ready when everything else is met (D-05)", () => {
  const criticalRisk = risk({ residualLikelihood: "Likely", highestResidualConsequence: "Severe", residualRating: "Critical", executiveApproverEligible: true });
  const result = projectSubmissionReadiness(facts({ risks: [criticalRisk], reviewState: "not-reviewed", peerApprovalState: "not-asked" }), { forReview: true });
  assert.equal(result.ready, true);
  assert.equal(result.requirements.some((requirement) => requirement.key === "reviewCurrent" || requirement.key === "peerApproval"), false);
  assert.equal(projectSubmissionReadiness(facts({ summary: null, reviewState: "not-reviewed" }), { forReview: true }).ready, false);
});

const FP = "sha256:1111111111111111111111111111111111111111111111111111111111111111";
function decide(id: string): DecisionRowFacts {
  return {
    id, act: "decide", part: "risk-owner", actorId: "riley", choice: "Accept", revision: 1, supersedesId: null, approvesId: null, voidsIds: null,
    fingerprint: FP, fingerprintVersion: 1, roundNumber: 1, reviewDate: "2027-11-08", recordedAt: "2026-11-08T09:00:00.000Z",
  };
}

const releaseRisk = (fields: Record<string, unknown> = {}) => ({
  documentId: "risk-1", riskNumber: "RSK-0001", withdrawnAt: null, residualRating: "Low", rows: [decide("d1")],
  currentFingerprint: () => FP, ownerName: "Riley Chen", executiveApproverName: null, ...fields,
});

test("release-and-close readiness: the round open and every active risk with a valid decision (D-41)", () => {
  const ready = projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [releaseRisk()] });
  assert.deepEqual(ready, {
    ready: true,
    requirements: [
      { scope: "assessment", key: "acceptanceRoundOpen", label: "Acceptance round open", state: "met", destination: "acceptance-round" },
      { scope: "risk", key: "decision", label: "Valid decision", state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    ],
  });

  const noRound = projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: null, risks: [releaseRisk()] });
  assert.equal(noRound.ready, false);
  assert.deepEqual(outstanding(noRound), ["acceptanceRoundOpen"]);

  const awaitingOwner = projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [releaseRisk({ rows: [] })] });
  assert.equal(awaitingOwner.ready, false);
  assert.deepEqual(awaitingOwner.requirements[1], {
    scope: "risk", key: "decision", label: "Valid decision", state: "outstanding", riskNumber: "RSK-0001", destination: RISK_ANCHOR, waitingOn: ["Riley Chen"],
  });

  const awaitingExecutive = projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [releaseRisk({ residualRating: "High", executiveApproverName: "Morgan Lee" })] });
  assert.deepEqual(awaitingExecutive.requirements[1].waitingOn, ["Morgan Lee"]);

  const changedSince = projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [releaseRisk({ currentFingerprint: () => "sha256:changed" })] });
  assert.deepEqual(changedSince.requirements[1].waitingOn, ["Riley Chen"], "a fingerprint-changed decision is not valid");

  const withdrawn = projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [releaseRisk(), releaseRisk({ documentId: "risk-2", riskNumber: "RSK-0002", rows: [], withdrawnAt: "2026-11-01T00:00:00.000Z" })] });
  assert.equal(withdrawn.ready, true, "a withdrawn risk has no row");
  assert.equal(withdrawn.requirements.length, 2);

  assert.equal(projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [] }).ready, false, "no active risk is never ready");
});
