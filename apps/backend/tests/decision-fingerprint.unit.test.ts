import assert from "node:assert/strict";
import test from "node:test";

import {
  DECISION_FINGERPRINT_VERSION,
  DECISION_SCOPE_V1,
  DECISION_SCOPE_V2,
  REVIEW_FINGERPRINT_VERSION,
  REVIEW_SCOPE_V1,
  REVIEW_SCOPE_V2,
  canonicalJson,
  currentDecisionFingerprintOf,
  decisionFingerprint,
  decisionSnapshot,
  reviewFingerprints,
  reviewFingerprintsMatching,
} from "../src/csrm/decision-fingerprint";
import { changedSections } from "../src/csrm/acceptance/review-currency";
import { projectControlImplementationSummary, projectParticipantRisk } from "../src/api/csrm-assessment/services/assessment-scope";

/*
 * Phase 17.1 (D-37; research "Fingerprints and Voids", Pitfall 6): the decision scope is exactly what a decider reads,
 * canonical and versioned, so an unchanged risk never looks changed and a hidden field never voids a decision. The
 * golden value is pinned: a change to it is a change of version.
 */

const GOLDEN_DECISION_FINGERPRINT = "sha256:e264d58648087ebf54de2adea2833aea6502d0cb9ec8f24e37ce2d7649b043cd";

const riley = { documentId: "user-riley", displayName: "Riley Chen" };
const morgan = { documentId: "user-morgan", displayName: "Morgan Lee" };
const mfa = { documentId: "control-mfa", controlNumber: "C-9", name: "Multi-factor authentication", framework: "ISO/IEC 27001" };
const logging = { documentId: "control-log", controlNumber: "C-4", name: "Security logging", framework: "ISO/IEC 27001" };

function populatedImplementations(): Record<string, unknown>[] {
  return [
    {
      id: 42, documentId: "ci-b", control: mfa, controlOwner: riley, controlStatus: "Planned", effectivenessRating: "Not Assessed",
      evidence: null, implementationDueDate: "2027-01-31", implementedDate: null, reviewDate: null,
      createdAt: "2026-10-01T09:00:00.000Z", updatedAt: "2026-10-02T09:00:00.000Z",
    },
    {
      id: 41, documentId: "ci-a", control: logging, controlOwner: morgan, controlStatus: "Existing", effectivenessRating: "Effective",
      evidence: "SIEM forwarding verified.", implementationDueDate: null, implementedDate: "2025-06-30", reviewDate: "2026-06-30",
      createdAt: "2026-10-01T09:00:00.000Z", updatedAt: "2026-10-02T09:00:00.000Z",
    },
  ];
}

/** One risk as the Document Service returns it with its relations populated. */
function populatedRisk(): Record<string, unknown> {
  return {
    id: 7,
    documentId: "risk-1",
    riskNumber: "RSK-0001",
    issueStatement: "Payroll administrators sign in with a password alone.",
    riskStatement: "An attacker with a phished password changes payroll bank details.",
    riskCause: "No second factor on the payroll console.",
    potentialImpact: "Diverted salary payments.",
    informationSystemImpacted: { documentId: "system-payroll", name: "Payroll" },
    informationAssetImpacted: { documentId: "asset-ledger", name: "Payroll ledger" },
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    inherentRating: "High",
    inherentRatingRationale: "Phishing is common and payments are irreversible.",
    residualLikelihood: "Possible",
    highestResidualConsequence: "Major",
    residualRating: "High",
    residualRatingRationale: "Logging detects changes within a day.",
    treatmentAction: "Treat",
    treatmentPlan: "Enforce multi-factor authentication on the payroll console.",
    treatmentStatus: null,
    treatmentOwner: riley,
    treatmentResolveDate: "2027-03-31",
    riskOwner: riley,
    executiveApprover: morgan,
    targetDate: "2027-06-30",
    controlImplementations: populatedImplementations(),
    // Everything below is outside the decision scope.
    comments: "Analyst note: confirm with HR.",
    escalationDetails: "None yet.",
    dataClassification: "Restricted",
    aiProvenance: { schemaVersion: 1, fields: {} },
    acceptanceState: "awaiting-owner",
    withdrawnAt: null,
    withdrawalReason: null,
    isExempted: false,
    exemptionReviewDate: null,
    assessment: { documentId: "assessment-1", summary: "Payroll console review." },
    createdAt: "2026-10-01T09:00:00.000Z",
    updatedAt: "2026-10-03T09:00:00.000Z",
  };
}

/** The same risk read another way: keys reordered, relations as documentIds, nulls absent, implementations reversed. */
function bareRisk(): Record<string, unknown> {
  const risk = populatedRisk();
  const bare: Record<string, unknown> = {};
  for (const key of Object.keys(risk).reverse()) {
    const value = risk[key];
    if (value === null) continue;
    bare[key] = value;
  }
  bare.riskOwner = "user-riley";
  bare.treatmentOwner = "user-riley";
  bare.executiveApprover = "user-morgan";
  bare.informationSystemImpacted = "system-payroll";
  bare.informationAssetImpacted = "asset-ledger";
  bare.controlImplementations = populatedImplementations().reverse().map((implementation) => {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(implementation).reverse()) {
      const value = implementation[key];
      if (value === null) continue;
      out[key] = value;
    }
    out.control = (implementation.control as { documentId: string }).documentId;
    out.controlOwner = (implementation.controlOwner as { documentId: string }).documentId;
    return out;
  });
  return bare;
}

test("the v1 scope lists are pinned and frozen", () => {
  assert.deepEqual(DECISION_SCOPE_V1.risk, [
    "documentId", "executiveApprover", "highestInherentConsequence", "highestResidualConsequence", "informationAssetImpacted",
    "informationSystemImpacted", "inherentLikelihood", "inherentRating", "inherentRatingRationale", "issueStatement", "potentialImpact",
    "residualLikelihood", "residualRating", "residualRatingRationale", "riskCause", "riskNumber", "riskOwner", "riskStatement", "targetDate",
    "treatmentAction", "treatmentOwner", "treatmentPlan", "treatmentResolveDate", "treatmentStatus",
  ]);
  assert.deepEqual(DECISION_SCOPE_V1.controlImplementation, [
    "control", "controlOwner", "controlStatus", "controlSummary", "documentId", "effectivenessRating", "evidence", "implementationDueDate",
    "implementedDate", "reviewDate",
  ]);
  assert.equal(Object.isFrozen(DECISION_SCOPE_V1), true);
  assert.equal(Object.isFrozen(DECISION_SCOPE_V1.risk), true);
  assert.equal(Object.isFrozen(DECISION_SCOPE_V1.controlImplementation), true);
  assert.equal(Object.isFrozen(REVIEW_SCOPE_V1), true);
  const reviewRiskFields: readonly string[] = REVIEW_SCOPE_V1.risk;
  assert.equal(reviewRiskFields.includes("comments"), true);
  assert.equal(reviewRiskFields.includes("isExempted"), false, "exemption facts are written only by release (D-44)");
});

const REASONS = ["inherentRatingOverrideReason", "residualRatingOverrideReason"];

test("Phase 18 (ruling 7; F-W9): both scopes take version 2, each v1 plus the two override reasons, and v1 stays frozen", () => {
  assert.equal(DECISION_FINGERPRINT_VERSION, 2);
  assert.equal(REVIEW_FINGERPRINT_VERSION, 2);
  assert.deepEqual([...DECISION_SCOPE_V2.risk].sort(), [...DECISION_SCOPE_V1.risk, ...REASONS].sort());
  assert.deepEqual(DECISION_SCOPE_V2.controlImplementation, DECISION_SCOPE_V1.controlImplementation);
  assert.deepEqual([...REVIEW_SCOPE_V2.risk].sort(), [...REVIEW_SCOPE_V1.risk, ...REASONS].sort());
  assert.deepEqual(REVIEW_SCOPE_V2.assessment, REVIEW_SCOPE_V1.assessment);
  assert.deepEqual(REVIEW_SCOPE_V2.controlImplementation, REVIEW_SCOPE_V1.controlImplementation);
  for (const scope of [DECISION_SCOPE_V2, DECISION_SCOPE_V2.risk, REVIEW_SCOPE_V2, REVIEW_SCOPE_V2.risk]) assert.equal(Object.isFrozen(scope), true);
});

test("the v2 decision scope equals the participant projection's fields plus owner, approver and recommendation (B1)", () => {
  const participant = Object.keys(projectParticipantRisk(populatedRisk(), { beingPrepared: false })).filter((key) => key !== "beingPrepared");
  const derived = [...new Set([...participant, "riskOwner", "executiveApprover", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate"])].sort();
  assert.deepEqual([...DECISION_SCOPE_V2.risk].sort(), derived, "a projection change needs a new DECISION_FINGERPRINT_VERSION");
  const implementation = Object.keys(projectControlImplementationSummary(populatedImplementations()[0])).sort();
  assert.deepEqual([...DECISION_SCOPE_V2.controlImplementation].sort(), implementation, "a projection change needs a new DECISION_FINGERPRINT_VERSION");
});

test("a decision stored at version 1 compares equal on an unchanged risk, and a reason change moves only the version-2 fingerprint (17.1 D-37)", () => {
  const risk = populatedRisk();
  const storedV1 = decisionFingerprint(risk, 1);
  const current = currentDecisionFingerprintOf(risk);
  assert.equal(current(1), storedV1, "a version-1 act on an unchanged risk is voided by the version change");
  assert.notEqual(current(2), storedV1);
  assert.equal(current(3), "", "an unknown version never matches");
  const reasoned = { ...risk, residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" };
  assert.notEqual(decisionFingerprint(reasoned, 2), decisionFingerprint({ ...reasoned, residualRatingOverrideReason: "Another reason" }, 2), "a reason edit changes the version-2 fingerprint");
  assert.equal(decisionFingerprint(reasoned, 1), decisionFingerprint({ ...reasoned, residualRatingOverrideReason: "Another reason" }, 1), "version 1 never reads a reason");
  assert.deepEqual(Object.keys(decisionSnapshot(risk, 1)).filter((key) => REASONS.includes(key)), [], "a version-1 snapshot holds no reason");
  assert.deepEqual(Object.keys(decisionSnapshot(risk)).filter((key) => REASONS.includes(key)).sort(), REASONS, "a new snapshot holds both reasons");
});

test("a review taken with version-1 sections reads unchanged for an untouched risk; after a version-2 review a reason-only edit reads changed (F-W9)", () => {
  const assessment = { documentId: "assessment-1", summary: "Payroll console review." };
  const second = { ...populatedRisk(), documentId: "risk-2", riskNumber: "RSK-0002", controlImplementations: [] };
  const risks = [populatedRisk(), second];
  const storedV1 = reviewFingerprints({ assessment, risks }, 1);
  assert.deepEqual(changedSections({ latestReviewed: storedV1, current: reviewFingerprintsMatching(storedV1, { assessment, risks }) }),
    { assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] }, "a review before Phase 18 reads every risk as changed");
  const commented = [{ ...populatedRisk(), comments: "A new analyst note." }, second];
  assert.deepEqual(changedSections({ latestReviewed: storedV1, current: reviewFingerprintsMatching(storedV1, { assessment, risks: commented }) }).changedRiskNumbers, ["RSK-0001"]);
  const storedV2 = reviewFingerprints({ assessment, risks });
  assert.deepEqual(storedV2, reviewFingerprints({ assessment, risks }, 2), "new reviews are written at version 2");
  const reasonOnly = [{ ...populatedRisk(), inherentRatingOverrideReason: "Payments are irreversible." }, second];
  assert.deepEqual(changedSections({ latestReviewed: storedV2, current: reviewFingerprintsMatching(storedV2, { assessment, risks: reasonOnly }) }).changedRiskNumbers, ["RSK-0001"], "a reason-only edit after a version-2 review reads unchanged");
  assert.deepEqual(changedSections({ latestReviewed: storedV2, current: reviewFingerprintsMatching(storedV2, { assessment, risks }) }).changedRiskNumbers, []);
  assert.throws(() => reviewFingerprints({ assessment, risks }, 3), RangeError);
});

test("canonicalJson sorts keys, writes absent as null and keeps array order", () => {
  assert.equal(canonicalJson({ b: 1, a: [{ d: null, c: undefined }, "x"] }), '{"a":[{"c":null,"d":null},"x"],"b":1}');
  assert.equal(canonicalJson(undefined), "null");
});

test("one risk read two ways has one fingerprint, matching the pinned golden value", () => {
  const fingerprint = decisionFingerprint(populatedRisk());
  assert.match(fingerprint, /^sha256:[0-9a-f]{64}$/);
  assert.equal(decisionFingerprint(bareRisk()), fingerprint, "key order, null versus absent, populated versus documentId, implementation order");
  assert.deepEqual(decisionSnapshot(bareRisk()), decisionSnapshot(populatedRisk()));
  // Phase 18 (ruling 7): the golden value is version 1's, still computable; version 2 is the default.
  assert.equal(decisionFingerprint(populatedRisk(), 1), GOLDEN_DECISION_FINGERPRINT);
  assert.equal(decisionFingerprint(bareRisk(), 1), GOLDEN_DECISION_FINGERPRINT);
  assert.equal(decisionFingerprint(populatedRisk(), 2), fingerprint);
  assert.notEqual(fingerprint, GOLDEN_DECISION_FINGERPRINT);
  assert.throws(() => decisionFingerprint(populatedRisk(), 3), RangeError);
});

test("the snapshot holds relations as documentIds and dates as YYYY-MM-DD", () => {
  const risk = populatedRisk();
  risk.targetDate = "2027-06-30T00:00:00.000Z";
  const snapshot = decisionSnapshot(risk);
  assert.equal(snapshot.riskOwner, "user-riley");
  assert.equal(snapshot.executiveApprover, "user-morgan");
  assert.equal(snapshot.informationSystemImpacted, "system-payroll");
  assert.equal(snapshot.targetDate, "2027-06-30");
  const implementations = snapshot.controlImplementations as Array<Record<string, unknown>>;
  assert.deepEqual(implementations.map((item) => item.documentId), ["ci-a", "ci-b"]);
  assert.equal(implementations[1].control, "control-mfa");
  assert.equal(implementations[1].controlSummary, "control-mfa", "the control's summary is the same relation");
  assert.equal(decisionFingerprint(risk), decisionFingerprint(populatedRisk()));
});

test("a disclosed field, the owner, the executive approver or the recommendation changes the fingerprint", () => {
  const base = decisionFingerprint(populatedRisk());
  const edits: Array<[string, (risk: Record<string, unknown>) => void]> = [
    ["riskStatement", (risk) => { risk.riskStatement = "A different statement."; }],
    ["residualRating", (risk) => { risk.residualRating = "Critical"; }],
    ["issueStatement", (risk) => { risk.issueStatement = "Changed issue."; }],
    ["residualRatingRationale", (risk) => { risk.residualRatingRationale = "Changed rationale."; }],
    ["a control implementation's status", (risk) => { (risk.controlImplementations as Array<Record<string, unknown>>)[0].controlStatus = "Implemented"; }],
    ["a control implementation added", (risk) => { (risk.controlImplementations as unknown[]).push({ documentId: "ci-c", control: "control-x", controlStatus: "Existing" }); }],
    ["riskOwner", (risk) => { risk.riskOwner = morgan; }],
    ["executiveApprover", (risk) => { risk.executiveApprover = { documentId: "user-sam", displayName: "Sam Reyes" }; }],
    ["treatmentAction", (risk) => { risk.treatmentAction = "Accept"; }],
    ["treatmentPlan", (risk) => { risk.treatmentPlan = "Another plan."; }],
    ["treatmentOwner", (risk) => { risk.treatmentOwner = morgan; }],
    ["treatmentResolveDate", (risk) => { risk.treatmentResolveDate = "2027-04-30"; }],
  ];
  for (const [label, edit] of edits) {
    const risk = populatedRisk();
    edit(risk);
    assert.notEqual(decisionFingerprint(risk), base, label);
  }
});

test("analyst-only, server-owned, timestamp and assessment-level fields never change the decision fingerprint", () => {
  const base = decisionFingerprint(populatedRisk());
  const edits: Array<[string, (risk: Record<string, unknown>) => void]> = [
    ["comments", (risk) => { risk.comments = "Changed note."; }],
    ["escalationDetails", (risk) => { risk.escalationDetails = "Escalated."; }],
    ["dataClassification", (risk) => { risk.dataClassification = "Public"; }],
    ["aiProvenance", (risk) => { risk.aiProvenance = { schemaVersion: 1, fields: { riskStatement: { state: "proposed" } } }; }],
    ["review facts", (risk) => { risk.reviewedAt = "2026-11-01T09:00:00.000Z"; }],
    ["acceptanceState", (risk) => { risk.acceptanceState = "decided"; }],
    ["withdrawal facts", (risk) => { risk.withdrawnAt = "2026-11-01T09:00:00.000Z"; risk.withdrawalReason = "Duplicate."; }],
    ["exemption facts", (risk) => { risk.isExempted = true; risk.exemptionReviewDate = "2027-01-31T00:00:00.000Z"; }],
    ["updatedAt", (risk) => { risk.updatedAt = "2026-12-01T09:00:00.000Z"; }],
    ["an implementation's updatedAt", (risk) => { (risk.controlImplementations as Array<Record<string, unknown>>)[0].updatedAt = "2026-12-01T09:00:00.000Z"; }],
    ["an assessment-level field", (risk) => { risk.assessment = { documentId: "assessment-1", summary: "Rewritten summary.", overallRating: "Critical" }; }],
    ["a renamed control in Administration", (risk) => { (risk.controlImplementations as Array<Record<string, unknown>>)[0].control = { ...mfa, name: "MFA" }; }],
  ];
  for (const [label, edit] of edits) {
    const risk = populatedRisk();
    edit(risk);
    assert.equal(decisionFingerprint(risk), base, label);
  }
});

test("reviewFingerprints covers analyst-only fields per risk, and leaves withdrawn risks out (D-08)", () => {
  const assessment = { documentId: "assessment-1", summary: "Payroll console review.", overallRating: "High", overallRiskRationale: "One High risk.", updatedAt: "2026-11-01T00:00:00.000Z" };
  const second = { ...populatedRisk(), documentId: "risk-2", riskNumber: "RSK-0002", controlImplementations: [] };
  const withdrawn = { ...populatedRisk(), documentId: "risk-3", riskNumber: "RSK-0003", withdrawnAt: "2026-10-20T00:00:00.000Z" };
  const before = reviewFingerprints({ assessment, risks: [populatedRisk(), second, withdrawn] });
  assert.match(before.assessment, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(before.risks.map((risk) => [risk.riskId, risk.riskNumber]), [["risk-1", "RSK-0001"], ["risk-2", "RSK-0002"]]);
  for (const risk of before.risks) assert.match(risk.fingerprint, /^sha256:[0-9a-f]{64}$/);

  const commented = { ...populatedRisk(), comments: "A new analyst note." };
  const after = reviewFingerprints({ assessment, risks: [commented, second, withdrawn] });
  assert.equal(after.assessment, before.assessment);
  assert.notEqual(after.risks[0].fingerprint, before.risks[0].fingerprint, "comments are in the review scope");
  assert.equal(after.risks[1].fingerprint, before.risks[1].fingerprint, "no other risk moves");

  const edited = reviewFingerprints({ assessment: { ...assessment, summary: "Edited." }, risks: [populatedRisk(), second] });
  assert.notEqual(edited.assessment, before.assessment);
  assert.deepEqual(edited.risks, before.risks);
  const touched = reviewFingerprints({ assessment: { ...assessment, updatedAt: "2026-12-01T00:00:00.000Z" }, risks: [populatedRisk(), second] });
  assert.equal(touched.assessment, before.assessment, "a timestamp is not a review-scope field");
});
