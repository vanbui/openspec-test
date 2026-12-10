import assert from "node:assert/strict";
import test from "node:test";

import {
  RELEASE_AND_CLOSE_KEYS,
  SUBMISSION_ASSESSMENT_KEYS,
  SUBMISSION_RISK_KEYS,
  projectReleaseAndCloseReadiness,
  projectSubmissionReadiness as projectSubmissionReadinessUnder,
  type SubmissionReadinessFacts,
  type SubmissionRiskFacts,
} from "../src/csrm/acceptance/readiness";
import type { DecisionRowFacts } from "../src/csrm/acceptance/decision-sequence";
import { defaultSettingValue } from "../src/csrm/configuration/configuration-settings";
import { replaceStoredSetting, resetConfigurationStore } from "../src/csrm/configuration/configuration-store";
import { DEFAULT_REVIEW_POLICY, type ReviewPolicy } from "../src/csrm/review-policy";
import { DEFAULT_RISK_APPETITE, DEFAULT_RISK_BANDS, riskAppetite, riskAppetiteFrom, type RiskAppetite, type RiskBands } from "../src/csrm/risk-scale";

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
    executiveApproverNamed: false,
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
    openContestPoints: [],
    ...fields,
  } as SubmissionReadinessFacts;
}

const RISK_ANCHOR = "risk-risk-1";

/*
 * Phase 22 (22-07; D-11; ruling 10): submission readiness takes the appetite, the review policy and the bands from its
 * caller (the round's snapshot at submission, the configuration in force on the analyst read). The cases below that
 * are not about the configuration read decision 8's, passed explicitly; a case may override any of the three.
 */
type SubmissionOptions = { forReview?: boolean; policy?: ReviewPolicy; appetite?: RiskAppetite; bands?: RiskBands };
function projectSubmissionReadiness(input: SubmissionReadinessFacts, options: SubmissionOptions = {}) {
  return projectSubmissionReadinessUnder(input, { appetite: DEFAULT_RISK_APPETITE, policy: DEFAULT_REVIEW_POLICY, bands: DEFAULT_RISK_BANDS, ...options });
}

function outstanding(result: { requirements: Array<{ key: string; state: string }> }): string[] {
  return result.requirements.filter((requirement) => requirement.state === "outstanding").map((requirement) => requirement.key);
}

test("the keys are 17.1-01's, in order", () => {
  assert.deepEqual(SUBMISSION_ASSESSMENT_KEYS, [
    "assignedAnalyst", "assessmentEditable", "noResponseRoundOpen", "noAcceptanceRoundOpen", "noAiJobRunning", "summary", "overallRating",
    "overallRiskRationale", "risks", "aiProposalsReviewed", "aiProposalsDecided", "responsesDecided", "contestPointsAnswered", "reviewCurrent",
    "peerApproval",
  ]);
  // Phase 18 (F-W6; D-21): ratingsFollowScale after residualRating.
  // Phase 22 (22-07; D-11): executiveApproverNotNeeded last.
  assert.deepEqual(SUBMISSION_RISK_KEYS, ["riskStatement", "inherentRating", "residualRating", "ratingsFollowScale", "riskOwner", "recommendation", "executiveApprover", "executiveApproverNotNeeded"]);
  assert.deepEqual(RELEASE_AND_CLOSE_KEYS, { assessment: ["acceptanceRoundOpen", "noContestPointOpen"], risk: ["decision"] });
});

test("submission readiness with every fact met is ready, with the UI-SPEC labels in order", () => {
  const result = projectSubmissionReadiness(facts());
  assert.equal(result.ready, true);
  assert.deepEqual(result.requirements, [
    { scope: "assessment", key: "assignedAnalyst", label: "Request assigned to a Security Analyst", follows: null, state: "met" },
    { scope: "assessment", key: "assessmentEditable", label: "Assessment can be changed", follows: null, state: "met" },
    { scope: "assessment", key: "noResponseRoundOpen", label: "No response round open", follows: null, state: "met", destination: "response-round" },
    { scope: "assessment", key: "noAcceptanceRoundOpen", label: "No acceptance round open", follows: null, state: "met", destination: "acceptance-round" },
    { scope: "assessment", key: "noAiJobRunning", label: "No AI request running", follows: null, state: "met", destination: "ai-proposals" },
    { scope: "assessment", key: "summary", label: "Summary", follows: null, state: "met" },
    { scope: "assessment", key: "overallRating", label: "Overall rating", follows: null, state: "met" },
    { scope: "assessment", key: "overallRiskRationale", label: "Overall rationale", follows: null, state: "met" },
    { scope: "assessment", key: "risks", label: "At least one Risk", follows: null, state: "met", destination: "identified-risks" },
    { scope: "assessment", key: "aiProposalsReviewed", label: "Review of AI proposals", follows: null, state: "met", destination: "assessment-details" },
    { scope: "assessment", key: "aiProposalsDecided", label: "Decisions on AI proposals", follows: null, state: "met", destination: "ai-proposals" },
    { scope: "assessment", key: "responsesDecided", label: "Responses decided", follows: null, state: "met" },
    { scope: "risk", key: "riskStatement", label: "Risk statement", follows: null, state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "inherentRating", label: "Inherent risk rating", follows: null, state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "residualRating", label: "Residual risk rating", follows: null, state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "ratingsFollowScale", label: "Ratings follow the scale", follows: "rating-bands", state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "riskOwner", label: "Eligible risk owner", follows: null, state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "risk", key: "recommendation", label: "Recommended treatment", follows: null, state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    { scope: "assessment", key: "contestPointsAnswered", label: "Every contest point answered", follows: null, state: "met", destination: "contest-points" },
    { scope: "assessment", key: "reviewCurrent", label: "Marked reviewed", follows: null, state: "met", destination: "review-and-submit" },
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
    // Phase 18 (D-21): a rating off the scale is also not following the scale.
    const expected = change.inherentRating === "Extreme" ? [key, "ratingsFollowScale"] : [key];
    assert.deepEqual(outstanding(result), expected, `${key} ${JSON.stringify(change)}`);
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
    { scope: "risk", key: "executiveApprover", label: "Executive approver", follows: "risk-appetite", state: "outstanding", riskNumber: "RSK-0001", destination: RISK_ANCHOR });
  assert.equal(high.requirements.some((requirement) => requirement.key === "peerApproval"), false, "High needs no peer approval under the default");

  const criticalRisk = risk({ residualLikelihood: "Likely", highestResidualConsequence: "Severe", residualRating: "Critical", executiveApproverEligible: true });
  const critical = projectSubmissionReadiness(facts({ overallRating: "Critical", risks: [criticalRisk], peerApprovalState: "asked" }));
  assert.deepEqual(outstanding(critical), ["peerApproval"]);
  const keys = critical.requirements.map((requirement) => requirement.key);
  assert.deepEqual(keys.slice(-2), ["reviewCurrent", "peerApproval"]);
  assert.deepEqual(critical.requirements[critical.requirements.length - 1], { scope: "assessment", key: "peerApproval", label: "Peer approval", follows: "peer-review", state: "outstanding", destination: "review-and-submit" });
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

/*
 * Phase 17.2 (D-12; 17.2-06): one predicate, "no contest point of the assessment is open", in submission readiness as
 * `contestPointsAnswered`, right before `reviewCurrent`, so Mark reviewed (forReview, without the last two items) waits
 * for it too. An answered point that was not resolved never blocks; the item is met, and so never in the outstanding
 * list, while no point is open (F-I6).
 */
type ContestFact = { number: number; status: "open" | "answered" | "resolved" | "withdrawn"; targetLabel: string | null };
const withPoints = (points: ContestFact[], fields: Partial<SubmissionReadinessFacts> = {}): SubmissionReadinessFacts =>
  ({ ...facts(fields), openContestPoints: points }) as SubmissionReadinessFacts;
const contestItemOf = (result: { requirements: unknown[] }) =>
  result.requirements.find((requirement) => (requirement as { key?: unknown }).key === "contestPointsAnswered");

test("an open contest point holds back submission and Mark reviewed, listed with its number and target right before reviewCurrent (D-12)", () => {
  const open: ContestFact = { number: 1, status: "open", targetLabel: "R-002 · Treatment plan" };
  const result = projectSubmissionReadiness(withPoints([open]));
  assert.equal(result.ready, false);
  assert.deepEqual(outstanding(result), ["contestPointsAnswered"]);
  assert.deepEqual(contestItemOf(result), {
    scope: "assessment", key: "contestPointsAnswered", label: "Every contest point answered", follows: null, state: "outstanding", destination: "contest-points",
    contestPoints: [{ number: 1, targetLabel: "R-002 · Treatment plan" }],
  });
  const keys = result.requirements.map((requirement) => requirement.key);
  assert.equal(keys.indexOf("contestPointsAnswered") + 1, keys.indexOf("reviewCurrent"), "CONTEST_ITEM_RIGHT_BEFORE_REVIEW_CURRENT");

  // Mark reviewed reads the projection without its last two items, and still waits for the point.
  const forReview = projectSubmissionReadiness(withPoints([open], { reviewState: "not-reviewed" }), { forReview: true });
  assert.equal(forReview.ready, false, "MARK_REVIEWED_WAITS_FOR_THE_POINT");
  assert.deepEqual(outstanding(forReview), ["contestPointsAnswered"]);

  // Several open points, listed by number; answered, resolved and withdrawn ones are never listed.
  const several = projectSubmissionReadiness(withPoints([
    { number: 3, status: "open", targetLabel: "Summary" }, { number: 2, status: "answered", targetLabel: "Overall rating" },
    open, { number: 4, status: "resolved", targetLabel: "R-001" }, { number: 5, status: "withdrawn", targetLabel: "R-003" },
  ]));
  assert.deepEqual((contestItemOf(several) as { contestPoints?: unknown }).contestPoints,
    [{ number: 1, targetLabel: "R-002 · Treatment plan" }, { number: 3, targetLabel: "Summary" }], "OPEN_POINTS_BY_NUMBER");
});

test("an answered point never blocks, and with no point open the contest item is met and out of the outstanding list (D-12; F-I6)", () => {
  for (const status of ["answered", "resolved", "withdrawn"] as const) {
    const result = projectSubmissionReadiness(withPoints([{ number: 1, status, targetLabel: "R-002 · Treatment plan" }]));
    assert.equal(result.ready, true, `A_${status.toUpperCase()}_POINT_BLOCKS`);
    assert.deepEqual(contestItemOf(result), { scope: "assessment", key: "contestPointsAnswered", label: "Every contest point answered", follows: null, state: "met", destination: "contest-points" });
  }
  const none = projectSubmissionReadiness(withPoints([]));
  assert.equal(none.ready, true);
  assert.deepEqual(contestItemOf(none), { scope: "assessment", key: "contestPointsAnswered", label: "Every contest point answered", follows: null, state: "met", destination: "contest-points" });
  // An assessment whose only unmet item is the review reads exactly that, as the release e2e helpers expect.
  const onlyReview = projectSubmissionReadiness(withPoints([{ number: 1, status: "answered", targetLabel: "Summary" }], { reviewState: "withdrawn" }));
  assert.deepEqual(onlyReview.requirements.filter((requirement) => requirement.state === "outstanding").map((requirement) => requirement.label), ["Marked reviewed"]);
});

test("17.2-02 decision 12: an open point whose stored snapshot gave no target label still blocks, and is left out of the list rather than failing the read", () => {
  const unreadable: ContestFact = { number: 2, status: "open", targetLabel: null };
  const mixed = projectSubmissionReadiness(withPoints([{ number: 1, status: "open", targetLabel: "Summary" }, unreadable]));
  assert.equal(mixed.ready, false, "AN_UNREADABLE_POINT_STILL_BLOCKS");
  assert.deepEqual((contestItemOf(mixed) as { contestPoints?: unknown }).contestPoints, [{ number: 1, targetLabel: "Summary" }], "ONLY_THE_LABELLED_POINT_LISTED");
  const alone = projectSubmissionReadiness(withPoints([unreadable, { ...unreadable, number: 3, targetLabel: "  " }]));
  assert.equal(alone.ready, false, "UNREADABLE_POINTS_STILL_BLOCK");
  assert.deepEqual(contestItemOf(alone), { scope: "assessment", key: "contestPointsAnswered", label: "Every contest point answered", follows: null, state: "outstanding", destination: "contest-points" });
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

/* Release-and-close facts (D-41) with Phase 17.2's required points (D-12): none unless a case names them. */
type ReleaseFacts = Parameters<typeof projectReleaseAndCloseReadiness>[0];
const release = (fields: { openAcceptanceRoundNumber: number | null; risks: ReleaseFacts["risks"]; openContestPoints?: ContestFact[] }) =>
  projectReleaseAndCloseReadiness({ openContestPoints: [], ...fields } as ReleaseFacts, { appetite: DEFAULT_RISK_APPETITE });

test("release-and-close readiness: the round open and every active risk with a valid decision (D-41)", () => {
  const ready = release({ openAcceptanceRoundNumber: 1, risks: [releaseRisk()] });
  assert.deepEqual(ready, {
    ready: true,
    requirements: [
      { scope: "assessment", key: "acceptanceRoundOpen", label: "Acceptance round open", follows: null, state: "met", destination: "acceptance-round" },
      { scope: "assessment", key: "noContestPointOpen", label: "No contest point open", follows: null, state: "met", destination: "contest-points" },
      { scope: "risk", key: "decision", label: "Valid decision", follows: null, state: "met", riskNumber: "RSK-0001", destination: RISK_ANCHOR },
    ],
  });

  const noRound = release({ openAcceptanceRoundNumber: null, risks: [releaseRisk()] });
  assert.equal(noRound.ready, false);
  assert.deepEqual(outstanding(noRound), ["acceptanceRoundOpen"]);

  const awaitingOwner = release({ openAcceptanceRoundNumber: 1, risks: [releaseRisk({ rows: [] })] });
  assert.equal(awaitingOwner.ready, false);
  assert.deepEqual(awaitingOwner.requirements[2], {
    scope: "risk", key: "decision", label: "Valid decision", follows: null, state: "outstanding", riskNumber: "RSK-0001", destination: RISK_ANCHOR, waitingOn: ["Riley Chen"],
  });

  const awaitingExecutive = release({ openAcceptanceRoundNumber: 1, risks: [releaseRisk({ residualRating: "High", executiveApproverName: "Morgan Lee" })] });
  assert.deepEqual(awaitingExecutive.requirements[2].waitingOn, ["Morgan Lee"]);

  const changedSince = release({ openAcceptanceRoundNumber: 1, risks: [releaseRisk({ currentFingerprint: () => "sha256:changed" })] });
  assert.deepEqual(changedSince.requirements[2].waitingOn, ["Riley Chen"], "a fingerprint-changed decision is not valid");

  const withdrawn = release({ openAcceptanceRoundNumber: 1, risks: [releaseRisk(), releaseRisk({ documentId: "risk-2", riskNumber: "RSK-0002", rows: [], withdrawnAt: "2026-11-01T00:00:00.000Z" })] });
  assert.equal(withdrawn.ready, true, "a withdrawn risk has no row");
  assert.equal(withdrawn.requirements.length, 3);

  assert.equal(release({ openAcceptanceRoundNumber: 1, risks: [] }).ready, false, "no active risk is never ready");
});

test("release-and-close readiness lists noContestPointOpen outstanding with the open points, met once every point is answered, resolved or withdrawn (D-12)", () => {
  const open = release({ openAcceptanceRoundNumber: 2, risks: [releaseRisk()], openContestPoints: [
    { number: 3, status: "open", targetLabel: "Overall rating" }, { number: 1, status: "answered", targetLabel: "R-002 · Treatment plan" },
  ] });
  assert.equal(open.ready, false, "AN_OPEN_POINT_BLOCKS_RELEASE");
  assert.deepEqual(outstanding(open), ["noContestPointOpen"]);
  assert.deepEqual(open.requirements[1], {
    scope: "assessment", key: "noContestPointOpen", label: "No contest point open", follows: null, state: "outstanding", destination: "contest-points",
    contestPoints: [{ number: 3, targetLabel: "Overall rating" }],
  });
  for (const status of ["answered", "resolved", "withdrawn"] as const) {
    const closed = release({ openAcceptanceRoundNumber: 2, risks: [releaseRisk()], openContestPoints: [{ number: 3, status, targetLabel: "Overall rating" }] });
    assert.equal(closed.ready, true, `A_${status.toUpperCase()}_POINT_BLOCKS_RELEASE`);
    assert.equal(closed.requirements[1].state, "met");
  }
  // 17.2-02 decision 12: an unreadable label still blocks, and is left out of the list.
  const unreadable = release({ openAcceptanceRoundNumber: 2, risks: [releaseRisk()], openContestPoints: [{ number: 4, status: "open", targetLabel: null }] });
  assert.equal(unreadable.ready, false, "AN_UNREADABLE_POINT_BLOCKS_RELEASE");
  assert.deepEqual(unreadable.requirements[1], { scope: "assessment", key: "noContestPointOpen", label: "No contest point open", follows: null, state: "outstanding", destination: "contest-points" });
});

test("Phase 18 (F-W6; D-21): ratingsFollowScale is outstanding for a value off the scale or an unexplained override, and a released assessment is not evaluated", () => {
  const legacy = projectSubmissionReadiness(facts({ risks: [risk({ highestResidualConsequence: "Low" })] }));
  // A consequence off the scale also leaves the residual rating incomplete (17.1's own key).
  assert.deepEqual(outstanding(legacy), ["residualRating", "ratingsFollowScale"]);
  const row = legacy.requirements.find((requirement) => requirement.key === "ratingsFollowScale");
  assert.deepEqual(row, { scope: "risk", key: "ratingsFollowScale", label: "Ratings follow the scale", follows: "rating-bands", state: "outstanding", riskNumber: "RSK-0001", destination: RISK_ANCHOR });
  assert.deepEqual(outstanding(projectSubmissionReadiness(facts({ risks: [risk({ highestResidualConsequence: "Major", residualRating: "Moderate" })] }))), [], "fixing the consequence and its rating clears it");
  // Unlikely × Minor derives Low; a stored Moderate departs from it (and needs no executive approver).
  const unexplained = projectSubmissionReadiness(facts({ risks: [risk({ residualRating: "Moderate" })] }));
  assert.deepEqual(outstanding(unexplained), ["ratingsFollowScale"], "a stored rating that departs from the derived one with no reason");
  const explained = projectSubmissionReadiness(facts({ risks: [risk({ residualRating: "Moderate", residualRatingOverrideReason: "Board-level exposure" })] }));
  assert.deepEqual(outstanding(explained), [], "an override with its reason follows the scale");
  const released = projectSubmissionReadiness(facts({ assessmentEditable: false, risks: [risk({ highestResidualConsequence: "Low" })] }));
  assert.equal(released.requirements.some((requirement) => requirement.key === "ratingsFollowScale"), false, "a released assessment's risks are evaluated");
  const withdrawn = projectSubmissionReadiness(facts({ risks: [risk(), risk({ documentId: "risk-2", riskNumber: "RSK-0002", highestResidualConsequence: "Low", withdrawnAt: "2026-10-20T00:00:00.000Z" })] }));
  assert.deepEqual(outstanding(withdrawn), [], "a withdrawn risk is evaluated");
});

test("18-REVIEW BS-02: a stored case or space variant reads through readScaleValue, so the rating items, ratingsFollowScale and the approver need agree", () => {
  const variant = risk({
    inherentLikelihood: "likely", highestInherentConsequence: " Major", inherentRating: "high",
    residualLikelihood: "likely", highestResidualConsequence: "Major", residualRating: "high",
  });
  const result = projectSubmissionReadiness(facts({ overallRating: "High", risks: [variant] }));
  assert.deepEqual(outstanding(result), ["executiveApprover"], "THE_RATING_ITEMS_DISAGREE_WITH_RATINGS_FOLLOW_THE_SCALE");
  const met = projectSubmissionReadiness(facts({ overallRating: "High", risks: [{ ...variant, executiveApproverEligible: true }] }));
  assert.equal(met.ready, true, "A_NAMED_APPROVER_DID_NOT_MEET_THE_VARIANT_RISK");
});

/*
 * Phase 22 (22-07; D-11; ruling 10; G-B11): both readinesses evaluate under the configuration passed. The Admin's change
 * sits in the store throughout (Moderate needs an executive approver, High is the risk owner's alone), so a readiness that
 * read the store would answer differently.
 */
function changeTheStore(t: { after: (fn: () => void) => void }): void {
  t.after(() => resetConfigurationStore());
  const stored = defaultSettingValue("risk-appetite");
  stored.bands.Moderate = { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 6 };
  stored.bands.High = { authority: "risk-owner", treatmentExpected: true, reviewIntervalMonths: 6 };
  stored.bands.Critical = { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 3 };
  replaceStoredSetting({ key: "risk-appetite", value: stored, version: 1, changedAt: "2026-12-06T00:00:00.000Z", changedBy: null });
  const policy = defaultSettingValue("review-policy");
  policy.peerApproval = "all";
  replaceStoredSetting({ key: "review-policy", value: policy, version: 1, changedAt: "2026-12-06T00:00:00.000Z", changedBy: null });
  const scale = defaultSettingValue("risk-scale");
  scale.bands = { lowMax: 4, moderateMax: 8, highMax: 12 };
  replaceStoredSetting({ key: "risk-scale", value: scale, version: 1, changedAt: "2026-12-06T00:00:00.000Z", changedBy: null });
  assert.equal(riskAppetite().Moderate.executiveApproverRequired, true, "THE_STORE_HOLDS_THE_CHANGE");
}

test("submission readiness reads the executive approver, peer approval and scale rules from the configuration passed, never the store (D-11; ruling 10)", (t) => {
  changeTheStore(t);
  // Possible x Moderate (9): Moderate under decision 8's bands, High under { 4, 8, 12 }.
  const moderate = facts({ overallRating: "Moderate", risks: [risk({ residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate" })] });
  const underDefaults = projectSubmissionReadiness(moderate);
  assert.deepEqual(outstanding(underDefaults), [], "DECISION_8_ASKS_NOTHING_MORE");
  assert.equal(underDefaults.requirements.some((requirement) => requirement.key === "executiveApprover" || requirement.key === "peerApproval"), false, "NO_APPROVER_AND_NO_PEER_UNDER_DECISION_8");
  const underChange = projectSubmissionReadiness(moderate, { appetite: riskAppetite(), policy: { peerApproval: "all" }, bands: { lowMax: 4, moderateMax: 8, highMax: 12 } });
  assert.deepEqual(outstanding(underChange), ["ratingsFollowScale", "executiveApprover", "peerApproval"], "THE_CHANGE_ASKS_ALL_THREE_WHEN_PASSED");
  // The three are required: a call without them would read the store.
  // @ts-expect-error the configuration is required.
  assert.throws(() => projectSubmissionReadinessUnder(moderate), TypeError);
  // @ts-expect-error the policy is required.
  assert.throws(() => projectSubmissionReadinessUnder(moderate, { appetite: DEFAULT_RISK_APPETITE, bands: DEFAULT_RISK_BANDS }), TypeError);
  // @ts-expect-error the bands are required.
  assert.throws(() => projectSubmissionReadinessUnder(moderate, { appetite: DEFAULT_RISK_APPETITE, policy: DEFAULT_REVIEW_POLICY }), TypeError);
});

test("release-and-close readiness derives each risk's state under the appetite passed (the open round's snapshot), and the appetite is required (D-11; ruling 10)", (t) => {
  changeTheStore(t);
  const high = releaseRisk({ residualRating: "High", executiveApproverName: "Morgan Lee" });
  const snapshot = release({ openAcceptanceRoundNumber: 1, risks: [high] });
  assert.deepEqual([snapshot.ready, snapshot.requirements[2].waitingOn], [false, ["Morgan Lee"]], "THE_SNAPSHOT_WAITS_ON_THE_APPROVAL");
  const ownerAlone = riskAppetiteFrom({ ...defaultSettingValue("risk-appetite").bands, High: { authority: "risk-owner", treatmentExpected: true, reviewIntervalMonths: 6 } });
  const passed = projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [high], openContestPoints: [] }, { appetite: ownerAlone });
  assert.equal(passed.ready, true, "THE_OWNER'S_DECISION_COMPLETES_UNDER_THE_APPETITE_PASSED");
  // @ts-expect-error the appetite is required.
  assert.throws(() => projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [high], openContestPoints: [] }), TypeError);
  // @ts-expect-error the appetite is required.
  assert.throws(() => projectReleaseAndCloseReadiness({ openAcceptanceRoundNumber: 1, risks: [high], openContestPoints: [] }, {}), TypeError);
});

/*
 * Phase 22 (22-07 Task 3; D-11; 22-UI-SPEC §6.7): readiness says what a configuration change makes outstanding. Every
 * requirement names the setting it follows (`risk-appetite`, `rating-bands`, `peer-review`, or null), and a risk that
 * names an executive approver its rating no longer needs under the appetite passed is outstanding until it is cleared.
 */
test("a risk naming an executive approver its rating does not need is outstanding executiveApproverNotNeeded, following the risk appetite (D-11; §6.7)", () => {
  const named = risk({ executiveApproverNamed: true, executiveApproverEligible: true });
  const result = projectSubmissionReadiness(facts({ risks: [named] }));
  assert.deepEqual(result.requirements.find((requirement) => requirement.key === "executiveApproverNotNeeded"), {
    scope: "risk", key: "executiveApproverNotNeeded", label: "No executive approver needed", follows: "risk-appetite", state: "outstanding", riskNumber: "RSK-0001", destination: RISK_ANCHOR,
  });
  assert.deepEqual(outstanding(result), ["executiveApproverNotNeeded"], "ONLY_THE_UNNEEDED_APPROVER");
  // Cleared, the item is gone; on a rating that needs one, the named approver is the executiveApprover item's.
  assert.equal(projectSubmissionReadiness(facts()).requirements.some((requirement) => requirement.key === "executiveApproverNotNeeded"), false, "CLEARED");
  const high = projectSubmissionReadiness(facts({ overallRating: "High", risks: [risk({ residualLikelihood: "Possible", highestResidualConsequence: "Major", residualRating: "High", executiveApproverNamed: true, executiveApproverEligible: true })] }));
  assert.equal(high.requirements.some((requirement) => requirement.key === "executiveApproverNotNeeded"), false, "NEEDED_ON_HIGH");
  assert.equal(high.requirements.find((requirement) => requirement.key === "executiveApprover")?.follows, "risk-appetite", "THE_APPROVER_FOLLOWS_THE_APPETITE");
  // A released assessment's risks keep what they were released with.
  assert.equal(projectSubmissionReadiness(facts({ assessmentEditable: false, risks: [named] })).requirements.some((requirement) => requirement.key === "executiveApproverNotNeeded"), false, "RELEASED");
  // Under an appetite that gives Low an executive approver, the same risk's approver is needed.
  const widened = riskAppetiteFrom({ ...defaultSettingValue("risk-appetite").bands, Low: { authority: "risk-owner-with-executive-approval", treatmentExpected: false, reviewIntervalMonths: 12 },
    Moderate: { authority: "risk-owner-with-executive-approval", treatmentExpected: false, reviewIntervalMonths: 12 } });
  assert.deepEqual(outstanding(projectSubmissionReadiness(facts({ risks: [named] }), { appetite: widened })), [], "NEEDED_UNDER_THE_APPETITE_PASSED");
});

test("every requirement names the setting it follows: the approver items the risk appetite, ratingsFollowScale the rating bands, peerApproval the peer review setting, every other null (D-11; §6.7)", () => {
  const critical = risk({ residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical", inherentLikelihood: "Almost certain", highestInherentConsequence: "Severe", inherentRating: "Critical" });
  const submission = projectSubmissionReadiness(facts({ overallRating: "Critical", risks: [critical], peerApprovalState: "asked" }));
  const expected: Record<string, string | null> = { executiveApprover: "risk-appetite", ratingsFollowScale: "rating-bands", peerApproval: "peer-review" };
  assert.ok(submission.requirements.some((requirement) => requirement.key === "peerApproval"), "PEER_APPROVAL_LISTED");
  for (const requirement of submission.requirements) assert.equal(requirement.follows, expected[requirement.key] ?? null, `SUBMISSION_${requirement.key}`);
  const releaseReadiness = release({ openAcceptanceRoundNumber: 1, risks: [releaseRisk()] });
  for (const requirement of releaseReadiness.requirements) assert.equal(requirement.follows, null, `RELEASE_${requirement.key}`);
});
