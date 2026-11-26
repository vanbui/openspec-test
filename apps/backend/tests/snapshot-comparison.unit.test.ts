import assert from "node:assert/strict";
import test from "node:test";

import {
  FIELD_SETS,
  FINGERPRINT_TO_FIELD_SET,
  compareSnapshot,
  normaliseDecisionSnapshot,
  type FieldSet,
} from "../src/csrm/snapshot-comparison";
import { CONTEST_FIELD_SET_VERSION, cutContestSnapshot, parseContestSnapshot, type ContestSnapshot, type ParticipantContestProjection } from "../src/csrm/contest-snapshot";
import { coveredKeys, type ContestTarget } from "../src/csrm/contest-targets";
import { DECISION_FINGERPRINT_VERSION, DECISION_SCOPE_V1, DECISION_SCOPE_V2, REVIEW_SCOPE_V1, decisionSnapshot } from "../src/csrm/decision-fingerprint";

/*
 * Phase 17.2 (D-14; research §2 and A3; docs/contract-gaps/phase-17.2-contest-points.md "Comparisons and History"): one
 * comparison of a stored snapshot (a contest point's, or a 17.1 decision snapshot normalised through its field set)
 * with the participant-visible content now, across field-set versions. The web formats values but never diffs.
 */

type RecordValue = Record<string, unknown>;

const riley = { documentId: "user-riley", displayName: "Riley Chen" };
const morgan = { documentId: "user-morgan", displayName: "Morgan Lee" };

function implementation(documentId: string, control: { documentId: string; controlNumber: string; name: string }, overrides: RecordValue = {}): RecordValue {
  return {
    documentId,
    control: control.documentId,
    controlSummary: { ...control, framework: "ISO/IEC 27001" },
    controlOwner: riley,
    controlStatus: "Planned",
    effectivenessRating: "Not Assessed",
    evidence: null,
    implementationDueDate: "2027-01-31",
    implementedDate: null,
    reviewDate: null,
    ...overrides,
  };
}

const SIGNING = { documentId: "control-sign", controlNumber: "C-12", name: "Payment file signing" };
const LOGGING = { documentId: "control-log", controlNumber: "C-4", name: "Security logging" };
const BACKUP = { documentId: "control-backup", controlNumber: "C-7", name: "Offline backups" };

/** A participant risk as projectParticipantRiskWithDecision serves it (the fields the vocabulary reads). */
function risk(overrides: RecordValue = {}): RecordValue {
  return {
    documentId: "r1",
    riskNumber: "R-002",
    beingPrepared: false,
    issueStatement: "Payment files leave the payroll system unsigned.",
    riskStatement: "A tampered payment file pays the wrong accounts.",
    riskCause: "No signing step.",
    potentialImpact: "Diverted salary payments.",
    informationSystemImpacted: { documentId: "system-payroll", name: "Payroll" },
    informationAssetImpacted: null,
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    inherentRating: "High",
    inherentRatingRationale: "Shared drive.",
    residualLikelihood: "Possible",
    highestResidualConsequence: "Major",
    residualRating: "High",
    residualRatingRationale: "Bank-side checks.",
    treatmentAction: "Treat",
    treatmentPlan: "IT signs files",
    treatmentStatus: null,
    treatmentOwner: riley,
    riskOwner: riley,
    executiveApprover: morgan,
    targetDate: "2027-06-30",
    recommendation: { treatmentAction: "Treat", advice: "IT signs files", suggestedTreatmentOwner: riley, suggestedResolveDate: "2027-03-31" },
    ...overrides,
  };
}

function projection(riskOverrides: RecordValue = {}, implementations: RecordValue[] = [implementation("ci1", SIGNING), implementation("ci2", LOGGING)]): ParticipantContestProjection {
  return {
    assessment: { documentId: "a1", summary: "Payroll files.", overallRating: "High", overallRiskRationale: "One high risk." },
    risks: [risk(riskOverrides)],
    controlImplementationsByRisk: { r1: implementations },
  };
}

function cut(target: ContestTarget, input: ParticipantContestProjection): ContestSnapshot {
  const result = cutContestSnapshot({ target, projection: input });
  if (!result.ok) throw new Error(`cut refused: ${result.reason}`);
  return result.snapshot;
}

const TREATMENT_PLAN: ContestTarget = { kind: "risk-field", field: "treatmentPlan", riskId: "r1" };
const WHOLE_RISK: ContestTarget = { kind: "risk", riskId: "r1" };

/* The base's covered risk keys (PHASE_18_BASE), which field set 1 freezes. */
const BASE_RISK_KEYS = [
  "issueStatement", "riskStatement", "riskCause", "potentialImpact", "informationSystemImpacted", "informationAssetImpacted",
  "inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale",
  "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale",
  "riskOwner", "executiveApprover", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "targetDate",
];
const REASONS = ["inherentRatingOverrideReason", "residualRatingOverrideReason"];

test("FIELD_SETS[1] is frozen at the base's covered keys and FIELD_SETS[2] is the widened vocabulary, each tied to its decision scope (ruling 7; F-B12)", () => {
  assert.equal(CONTEST_FIELD_SET_VERSION, 2);
  assert.deepEqual([...FIELD_SETS[1].risk].sort(), [...BASE_RISK_KEYS].sort());
  assert.deepEqual([...FIELD_SETS[2].assessment], [...coveredKeys("assessment")]);
  assert.deepEqual([...FIELD_SETS[2].risk], [...coveredKeys("risk")]);
  assert.deepEqual([...FIELD_SETS[2].controlImplementation], [...coveredKeys("control-implementation")]);
  assert.deepEqual([...FIELD_SETS[2].risk].sort(), [...BASE_RISK_KEYS, ...REASONS].sort());
  assert.deepEqual(FIELD_SETS[1].assessment, FIELD_SETS[2].assessment);
  assert.deepEqual(FIELD_SETS[1].controlImplementation, FIELD_SETS[2].controlImplementation);
  assert.deepEqual([...FIELD_SETS[1].assessment].sort(), [...REVIEW_SCOPE_V1.assessment].sort());
  // Each decision scope is its field set plus the identifiers and the one exclusion.
  assert.deepEqual([...FIELD_SETS[1].risk, "documentId", "riskNumber", "treatmentStatus"].sort(), [...DECISION_SCOPE_V1.risk].sort());
  assert.deepEqual([...FIELD_SETS[2].risk, "documentId", "riskNumber", "treatmentStatus"].sort(), [...DECISION_SCOPE_V2.risk].sort());
  assert.deepEqual([...FIELD_SETS[1].controlImplementation, "documentId", "controlSummary"].sort(), [...DECISION_SCOPE_V1.controlImplementation].sort());
  assert.deepEqual(FINGERPRINT_TO_FIELD_SET, { 1: 1, 2: 2 });
  assert.equal(FINGERPRINT_TO_FIELD_SET[DECISION_FINGERPRINT_VERSION], CONTEST_FIELD_SET_VERSION);
  for (const version of [1, 2]) assert.equal(Object.isFrozen(FIELD_SETS[version].risk), true);
});

test("a stored version-1 point parses with its version kept and compares under field set 1, with no row for a reason (ruling 7)", () => {
  const now = cut(WHOLE_RISK, projection({ residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" }));
  assert.equal(now.fieldSetVersion, 2, "a point raised now is cut at field set 2");
  assert.equal(now.fields.find((field) => field.key === "residualRatingOverrideReason")?.value, "Board-level exposure");
  const v1Fields = cut(WHOLE_RISK, projection()).fields.filter((field) => !REASONS.includes(field.key));
  const stored = parseContestSnapshot(JSON.parse(JSON.stringify({ ...cut(WHOLE_RISK, projection()), fieldSetVersion: 1, fields: v1Fields })));
  assert.ok(stored, "a stored version-1 point no longer parses");
  assert.equal(stored.fieldSetVersion, 1, "the parser rewrote the stored version");
  const comparison = compareSnapshot({ before: stored, now });
  assert.equal(comparison.fields.some((field) => REASONS.includes(field.key)), false, "a version-1 point shows a row for a reason");
  assert.equal(comparison.fields.some((field) => field.state === "not-recorded"), false);
  assert.deepEqual(comparison.fields.filter((field) => field.state === "changed").map((field) => field.key), ["residualRating"]);
  assert.equal(parseContestSnapshot({ ...now, fieldSetVersion: 9 }), null, "an unknown field set still refuses");
  const residual = cut({ kind: "risk-field", field: "residualRating", riskId: "r1" }, projection({ residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" }));
  assert.equal(residual.fieldSetVersion, 2);
  assert.deepEqual(residual.fields.map((field) => field.key), ["residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale", "residualRatingOverrideReason"]);
});

test("a version-1 decision snapshot normalises to field set 1 and a version-2 one to field set 2 (ruling 7)", () => {
  const v1 = normaliseDecisionSnapshot({ snapshot: storedDecisionSnapshot(), fingerprintVersion: 1, assessmentId: "a1", labels: LABELS });
  assert.ok(v1);
  assert.equal(v1.fieldSetVersion, 1);
  assert.deepEqual(v1.fields.map((field) => field.key), [...FIELD_SETS[1].risk]);
  const v2 = normaliseDecisionSnapshot({ snapshot: storedDecisionSnapshot(2), fingerprintVersion: 2, assessmentId: "a1", labels: LABELS });
  assert.ok(v2);
  assert.equal(v2.fieldSetVersion, 2);
  assert.deepEqual(v2.fields.map((field) => field.key), [...FIELD_SETS[2].risk]);
  const comparison = compareSnapshot({ before: v1, now: cut(WHOLE_RISK, projection({ riskOwner: { documentId: "user-riley", displayName: "Riley Chen-Ng" } })) });
  assert.equal(comparison.fields.some((field) => REASONS.includes(field.key)), false, "a version-1 decision shows a row for a reason");
});

test("a changed treatment plan is one changed field with both values; the same text now is nothing changed", () => {
  const before = cut(TREATMENT_PLAN, projection());
  const changed = compareSnapshot({ before, now: cut(TREATMENT_PLAN, projection({ treatmentPlan: "Payroll Operations signs files with the bank's tool" })) });
  assert.deepEqual(changed.fields, [
    { key: "treatmentPlan", state: "changed", before: "IT signs files", after: "Payroll Operations signs files with the bank's tool" },
  ]);
  assert.deepEqual(changed.controlImplementations, []);
  assert.equal(changed.nothingChanged, false);
  const same = compareSnapshot({ before, now: cut(TREATMENT_PLAN, projection()) });
  assert.deepEqual(same.fields, [{ key: "treatmentPlan", state: "unchanged", before: "IT signs files", after: "IT signs files" }]);
  assert.equal(same.nothingChanged, true);
});

test("control implementations are matched by id: removed, added and changed with the changed field", () => {
  const before = cut(WHOLE_RISK, projection());
  const now = cut(WHOLE_RISK, projection({}, [
    implementation("ci1", SIGNING, { controlStatus: "Implemented" }),
    implementation("ci3", BACKUP),
  ]));
  const comparison = compareSnapshot({ before, now });
  assert.equal(comparison.fields.every((field) => field.state === "unchanged"), true);
  const byId = new Map(comparison.controlImplementations.map((entry) => [entry.id, entry]));
  assert.deepEqual([...byId.keys()].sort(), ["ci1", "ci2", "ci3"]);
  const changed = byId.get("ci1");
  assert.ok(changed);
  assert.equal(changed.state, "changed");
  assert.equal(changed.controlName, "Payment file signing");
  assert.deepEqual(changed.fields.filter((field) => field.state !== "unchanged"), [
    { key: "controlStatus", state: "changed", before: "Planned", after: "Implemented" },
  ]);
  assert.equal(byId.get("ci2")?.state, "removed");
  assert.equal(byId.get("ci2")?.controlNumber, "C-4");
  assert.equal(byId.get("ci3")?.state, "added");
  assert.equal(byId.get("ci3")?.controlName, "Offline backups");
  assert.equal(comparison.nothingChanged, false);
});

test("a key the current field set adds is not-recorded; a key it drops is omitted", () => {
  const before = cut(TREATMENT_PLAN, projection());
  const widened: Record<number, FieldSet> = {
    ...FIELD_SETS,
    2: { ...FIELD_SETS[1], risk: [...FIELD_SETS[1].risk, "treatmentPlanReference"] },
  };
  const nowWidened: ContestSnapshot = {
    ...before,
    fieldSetVersion: 2,
    fields: [...before.fields, { key: "treatmentPlanReference", value: "TP-9" }],
  };
  const added = compareSnapshot({ before, now: nowWidened, currentFieldSetVersion: 2, fieldSets: widened });
  assert.deepEqual(added.fields, [
    { key: "treatmentPlan", state: "unchanged", before: "IT signs files", after: "IT signs files" },
    { key: "treatmentPlanReference", state: "not-recorded", before: null, after: "TP-9" },
  ]);
  assert.equal(added.nothingChanged, false);

  const narrowed: Record<number, FieldSet> = {
    ...FIELD_SETS,
    3: { ...FIELD_SETS[1], risk: FIELD_SETS[1].risk.filter((key) => key !== "inherentRatingRationale") },
  };
  const wholeBefore = cut(WHOLE_RISK, projection());
  const dropped = compareSnapshot({ before: wholeBefore, now: { ...cut(WHOLE_RISK, projection()), fieldSetVersion: 3 }, currentFieldSetVersion: 3, fieldSets: narrowed });
  assert.equal(dropped.fields.some((field) => field.key === "inherentRatingRationale"), false, "a narrowed projection never re-discloses a field");
  assert.equal(JSON.stringify(dropped).includes("Shared drive."), false);
  assert.equal(dropped.fields.length, FIELD_SETS[1].risk.length - 1);
  assert.equal(dropped.nothingChanged, true);
});

test("people compare by documentId: a relabelled person is unchanged and shows both labels", () => {
  const before = cut({ kind: "risk-field", field: "riskOwner", riskId: "r1" }, projection());
  const relabelled = compareSnapshot({ before, now: cut({ kind: "risk-field", field: "riskOwner", riskId: "r1" }, projection({ riskOwner: { documentId: "user-riley", displayName: "Riley Chen-Ng" } })) });
  assert.deepEqual(relabelled.fields, [{
    key: "riskOwner", state: "unchanged",
    before: { documentId: "user-riley", label: "Riley Chen" }, after: { documentId: "user-riley", label: "Riley Chen-Ng" },
  }]);
  assert.equal(relabelled.nothingChanged, true);
});

/** A 17.1 decision row's stored snapshot: decisionSnapshot's canonical form, relations as documentIds. */
/* A decision row's stored snapshot at `version` (version 1 for a decision taken before Phase 18). */
function storedDecisionSnapshot(version = 1): RecordValue {
  return decisionSnapshot({
    documentId: "r1",
    riskNumber: "R-002",
    issueStatement: "Payment files leave the payroll system unsigned.",
    riskStatement: "A tampered payment file pays the wrong accounts.",
    riskCause: "No signing step.",
    potentialImpact: "Diverted salary payments.",
    informationSystemImpacted: { documentId: "system-payroll", name: "Payroll" },
    informationAssetImpacted: null,
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    inherentRating: "High",
    inherentRatingRationale: "Shared drive.",
    residualLikelihood: "Possible",
    highestResidualConsequence: "Major",
    residualRating: "High",
    residualRatingRationale: "Bank-side checks.",
    treatmentAction: "Treat",
    treatmentPlan: "IT signs files",
    treatmentStatus: null,
    treatmentOwner: "user-riley",
    treatmentResolveDate: "2027-03-31T00:00:00.000Z",
    riskOwner: "user-riley",
    executiveApprover: "user-morgan",
    targetDate: "2027-06-30",
    controlImplementations: [
      { documentId: "ci1", control: "control-sign", controlOwner: "user-riley", controlStatus: "Planned", effectivenessRating: "Not Assessed", evidence: null, implementationDueDate: "2027-01-31", implementedDate: null, reviewDate: null },
      { documentId: "ci2", control: "control-log", controlOwner: "user-riley", controlStatus: "Planned", effectivenessRating: "Not Assessed", evidence: null, implementationDueDate: "2027-01-31", implementedDate: null, reviewDate: null },
    ],
  }, version);
}

const LABELS = {
  names: { "user-riley": "Riley Chen-Ng", "user-morgan": "Morgan Lee", "user-sam": "Sam Ortiz", "system-payroll": "Payroll" },
  controls: {
    "control-sign": { controlNumber: "C-12", controlName: "Payment file signing" },
    "control-log": { controlNumber: "C-4", controlName: "Security logging" },
  },
};

test("normaliseDecisionSnapshot maps a 17.1 snapshot to the envelope through its field set, labels from the batch", () => {
  const before = normaliseDecisionSnapshot({ snapshot: storedDecisionSnapshot(), fingerprintVersion: 1, assessmentId: "a1", labels: LABELS });
  assert.ok(before);
  assert.equal(before.fieldSetVersion, 1);
  assert.deepEqual(before.target, {
    kind: "risk", field: null, label: "R-002", assessmentId: "a1", riskId: "r1", riskNumber: "R-002",
    controlImplementationId: null, controlNumber: null, controlName: null,
  });
  assert.deepEqual(before.fields.map((field) => field.key), [...FIELD_SETS[1].risk]);
  assert.deepEqual(before.fields.find((field) => field.key === "riskOwner")?.value, { documentId: "user-riley", label: "Riley Chen-Ng" });
  assert.equal(before.fields.find((field) => field.key === "treatmentResolveDate")?.value, "2027-03-31");
  assert.equal(before.fields.some((field) => field.key === "treatmentStatus"), false);
  assert.ok(before.controlImplementations);
  assert.deepEqual(before.controlImplementations.map((entry) => [entry.id, entry.controlNumber, entry.controlName]), [
    ["ci1", "C-12", "Payment file signing"], ["ci2", "C-4", "Security logging"],
  ]);
  assert.equal(normaliseDecisionSnapshot({ snapshot: storedDecisionSnapshot(), fingerprintVersion: 9, assessmentId: "a1", labels: LABELS }), null);
  assert.equal(normaliseDecisionSnapshot({ snapshot: { riskNumber: "R-002" }, fingerprintVersion: 1, assessmentId: "a1", labels: LABELS }), null);
});

test("a decision snapshot compared with the risk now: the same person unchanged, another person changed with both labels", () => {
  const before = normaliseDecisionSnapshot({ snapshot: storedDecisionSnapshot(), fingerprintVersion: 1, assessmentId: "a1", labels: LABELS });
  assert.ok(before);
  const now = cut(WHOLE_RISK, projection({
    riskOwner: { documentId: "user-riley", displayName: "Riley Chen-Ng" },
    treatmentOwner: { documentId: "user-sam", displayName: "Sam Ortiz" },
  }, [implementation("ci1", SIGNING), implementation("ci2", LOGGING)]));
  const comparison = compareSnapshot({ before, now });
  const changed = comparison.fields.filter((field) => field.state !== "unchanged");
  assert.deepEqual(changed, [{
    key: "treatmentOwner", state: "changed",
    before: { documentId: "user-riley", label: "Riley Chen-Ng" }, after: { documentId: "user-sam", label: "Sam Ortiz" },
  }]);
  assert.equal(comparison.fields.find((field) => field.key === "riskOwner")?.state, "unchanged");
  assert.deepEqual(comparison.controlImplementations.map((entry) => entry.state), ["unchanged", "unchanged"]);
  assert.equal(comparison.nothingChanged, false);
});
