import assert from "node:assert/strict";
import test from "node:test";

import {
  ASSESSMENT_TARGET_FIELDS,
  CONTEST_TARGET_EXCLUSIONS,
  CONTEST_TARGET_IDENTIFIERS,
  CONTEST_TARGET_KINDS,
  CONTROL_IMPLEMENTATION_TARGET_COVERS,
  RISK_TARGET_FIELDS,
  contestTargetKey,
  contestTargetLabel,
  parseContestTarget,
  type ContestTarget,
} from "../src/csrm/contest-targets";
import {
  CONTEST_FIELD_SET_VERSION,
  CONTEST_SNAPSHOT_SCHEMA_VERSION,
  cutContestSnapshot,
  parseContestSnapshot,
  type ParticipantContestProjection,
} from "../src/csrm/contest-snapshot";
import { DECISION_SCOPE_V1, DECISION_SCOPE_V2, REVIEW_SCOPE_V1 } from "../src/csrm/decision-fingerprint";
import {
  projectControlImplementationSummary,
  projectParticipantAssessmentDetail,
  projectParticipantRisk,
} from "../src/api/csrm-assessment/services/assessment-scope";

/*
 * Phase 17.2 (D-04; research §1, §2 and Pitfall 1; docs/contract-gaps/phase-17.2-contest-points.md "Targets and
 * Snapshots"): what can be contested is one vocabulary tied to the participant read by set equality, and a snapshot is
 * cut from the raiser's participant projection output, so it never holds more than the raiser saw.
 */

type RecordValue = Record<string, unknown>;

const riley = { documentId: "user-riley", displayName: "Riley Chen" };
const morgan = { documentId: "user-morgan", displayName: "Morgan Lee" };
const signing = { documentId: "control-sign", controlNumber: "C-12", name: "Payment file signing", framework: "ISO/IEC 27001" };
const logging = { documentId: "control-log", controlNumber: "C-4", name: "Security logging", framework: "ISO/IEC 27001" };

/** One risk row as the Document Service returns it, analyst-only working facts included. */
function sourceRisk(overrides: RecordValue = {}): RecordValue {
  return {
    id: 7,
    documentId: "r1",
    riskNumber: "R-002",
    issueStatement: "Payment files leave the payroll system unsigned.",
    riskStatement: "A tampered payment file pays the wrong accounts.",
    riskCause: "No signing step between payroll and the bank.",
    potentialImpact: "Diverted salary payments.",
    informationSystemImpacted: { documentId: "system-payroll", name: "Payroll" },
    informationAssetImpacted: { documentId: "asset-files", name: "Payment files" },
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    inherentRating: "High",
    inherentRatingRationale: "Files sit on a shared drive before upload.",
    residualLikelihood: "Possible",
    highestResidualConsequence: "Major",
    residualRating: "High",
    residualRatingRationale: "Bank-side checks catch some changes.",
    treatmentAction: "Treat",
    treatmentPlan: "IT signs files",
    treatmentStatus: null,
    treatmentOwner: riley,
    treatmentResolveDate: "2027-03-31",
    riskOwner: riley,
    executiveApprover: morgan,
    targetDate: "2027-06-30T00:00:00.000Z",
    // Analyst working facts: a participant never reads them.
    comments: "Analyst note: confirm with Treasury.",
    escalationDetails: "Escalated to the CFO.",
    dataClassification: "Restricted",
    riskCategory: "Financial",
    ...overrides,
  };
}

/* What projectParticipantRiskWithDecision adds to projectParticipantRisk for a decider: the approver and the recommendation. */
function participantRisk(source: RecordValue, beingPrepared = false): RecordValue {
  const item = projectParticipantRisk(source, { beingPrepared });
  if (beingPrepared) return { ...item, recommendation: null, executiveApprover: null };
  return {
    ...item,
    recommendation: {
      treatmentAction: source.treatmentAction,
      advice: source.treatmentPlan,
      suggestedTreatmentOwner: source.treatmentOwner,
      suggestedResolveDate: source.treatmentResolveDate,
    },
    executiveApprover: source.executiveApprover ?? null,
    acceptanceState: "awaiting-owner",
    decisions: [],
    viewerActs: [],
  };
}

function sourceImplementations(): RecordValue[] {
  return [
    {
      id: 41, documentId: "ci1", control: signing, controlOwner: riley, controlStatus: "Planned", effectivenessRating: "Not Assessed",
      evidence: null, implementationDueDate: "2027-01-31", implementedDate: null, reviewDate: null,
    },
    {
      id: 42, documentId: "ci2", control: logging, controlOwner: morgan, controlStatus: "Existing", effectivenessRating: "Effective",
      evidence: "SIEM forwarding verified.", implementationDueDate: null, implementedDate: "2025-06-30", reviewDate: "2026-06-30",
    },
  ];
}

function sourceAssessment(): RecordValue {
  return {
    documentId: "a1",
    assessmentNumber: "RA-0042",
    assessmentStatus: "in-review",
    assessmentDate: "2026-10-01",
    generatedDate: "2026-10-01",
    nextReviewDate: "2027-10-01",
    approvalDate: null,
    summary: "Payroll payment files are exposed between systems.",
    overallRating: "High",
    overallControlEffectiveness: "Partially Effective",
    recommendationsSummary: "Sign every payment file.",
    overallRiskRationale: "One high residual risk.",
    aiProvenance: null,
    assessmentRequest: { documentId: "req-1", requestNumber: "REQ-0007", title: "Payroll bank upload", requestStatus: "in-progress" },
    reviewedBy: null,
    approvedBy: null,
    // Analyst-only: never in the participant detail.
    generatedBy: { documentId: "user-ana", displayName: "Ana Analyst" },
    reviewLog: { schemaVersion: 1, entries: [] },
  };
}

function participantAssessment(): RecordValue {
  return projectParticipantAssessmentDetail({
    document: sourceAssessment(),
    participation: { parts: ["risk-owner"], ownRiskIds: ["r1"], approverRiskIds: [], mayReadNow: true, legacy: false },
    stage: "awaiting-acceptance",
  } as never);
}

function projection(overrides: Partial<ParticipantContestProjection> = {}): ParticipantContestProjection {
  return {
    assessment: participantAssessment(),
    risks: [participantRisk(sourceRisk())],
    controlImplementationsByRisk: { r1: sourceImplementations().map(projectControlImplementationSummary) },
    ...overrides,
  };
}

function setOf(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

function exclusionKeys(scope: "assessment" | "risk" | "control-implementation"): string[] {
  return CONTEST_TARGET_EXCLUSIONS.filter((exclusion) => exclusion.scope === scope).map((exclusion) => exclusion.key);
}

function riskCovers(): string[] {
  return RISK_TARGET_FIELDS.flatMap((field) => [...field.covers]);
}

function fieldKeys(snapshot: { fields: readonly { key: string }[] }): string[] {
  return snapshot.fields.map((field) => field.key);
}

function cutOk(target: ContestTarget, input: ParticipantContestProjection = projection()) {
  const result = cutContestSnapshot({ target, projection: input });
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok) throw new Error("unreachable");
  return result.snapshot;
}

test("the target kinds are exactly G-15's four", () => {
  assert.deepEqual([...CONTEST_TARGET_KINDS], ["assessment-field", "risk", "risk-field", "control-implementation"]);
  assert.equal(Object.isFrozen(CONTEST_TARGET_KINDS), true);
  assert.equal(Object.isFrozen(RISK_TARGET_FIELDS), true);
  assert.equal(Object.isFrozen(ASSESSMENT_TARGET_FIELDS), true);
});

test("the risk vocabulary's covers, exclusions and identifiers equal DECISION_SCOPE_V2's risk list exactly (ruling 7)", () => {
  const vocabulary = setOf([...riskCovers(), ...exclusionKeys("risk"), ...CONTEST_TARGET_IDENTIFIERS.risk]);
  assert.deepEqual(vocabulary, setOf(DECISION_SCOPE_V2.risk), "a projection change forces a deliberate vocabulary change");
  // Phase 18 (ruling 7; F-B12): the rating targets cover their stage's override reason; no new target or label.
  assert.deepEqual(RISK_TARGET_FIELDS.find((field) => field.key === "inherentRating")?.covers, ["inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale", "inherentRatingOverrideReason"]);
  assert.deepEqual(RISK_TARGET_FIELDS.find((field) => field.key === "residualRating")?.covers, ["residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale", "residualRatingOverrideReason"]);
  assert.equal(RISK_TARGET_FIELDS.length, 15);
  // No covered key is counted twice, and no covered key is also excluded.
  assert.equal(riskCovers().length, new Set(riskCovers()).size);
  for (const key of exclusionKeys("risk")) assert.equal(riskCovers().includes(key), false, key);
});

test("the risk vocabulary equals what a participant reads of a risk: the projection plus the approver and the recommendation", () => {
  const projected = Object.keys(projectParticipantRisk(sourceRisk(), { beingPrepared: false })).filter((key) => key !== "beingPrepared");
  // The decision block names the executive approver; the recommendation carries the suggested resolve date.
  const participantReads = setOf([...projected, "executiveApprover", "treatmentResolveDate"]);
  const vocabulary = setOf([...riskCovers(), ...exclusionKeys("risk"), ...CONTEST_TARGET_IDENTIFIERS.risk]);
  assert.deepEqual(vocabulary, participantReads);
});

test("the control-implementation covers and identifiers equal the projection and DECISION_SCOPE_V2's list exactly", () => {
  const projected = setOf(Object.keys(projectControlImplementationSummary(sourceImplementations()[0])));
  const vocabulary = setOf([...CONTROL_IMPLEMENTATION_TARGET_COVERS, ...exclusionKeys("control-implementation"), ...CONTEST_TARGET_IDENTIFIERS.controlImplementation]);
  assert.deepEqual(vocabulary, projected);
  assert.deepEqual(vocabulary, setOf(DECISION_SCOPE_V2.controlImplementation));
  assert.deepEqual(setOf(DECISION_SCOPE_V1.controlImplementation), setOf(DECISION_SCOPE_V2.controlImplementation));
  assert.equal(CONTROL_IMPLEMENTATION_TARGET_COVERS.length, 8);
});

test("the assessment vocabulary covers exactly the review scope's assessment fields, and its exclusions name the rest of the participant detail", () => {
  const covers = ASSESSMENT_TARGET_FIELDS.flatMap((field) => [...field.covers]);
  assert.deepEqual(setOf(covers), setOf(REVIEW_SCOPE_V1.assessment));
  const detail = setOf(Object.keys(participantAssessment()));
  assert.deepEqual(setOf([...covers, ...exclusionKeys("assessment"), ...CONTEST_TARGET_IDENTIFIERS.assessment]), detail);
});

test("treatmentStatus is an exclusion and never a target; the residual target reads 'Residual rating'", () => {
  const treatmentStatus = CONTEST_TARGET_EXCLUSIONS.find((exclusion) => exclusion.key === "treatmentStatus");
  assert.ok(treatmentStatus);
  assert.equal(treatmentStatus.scope, "risk");
  assert.equal(treatmentStatus.why, "written only at release (17.1 D-43)");
  assert.equal(riskCovers().includes("treatmentStatus"), false);
  assert.equal(RISK_TARGET_FIELDS.some((field) => field.key === "treatmentStatus"), false);
  const residual = RISK_TARGET_FIELDS.find((field) => field.key === "residualRating");
  assert.ok(residual);
  assert.equal(residual.label, "Residual rating");
  // Phase 18 (ruling 7; F-B12): the residual rating target also covers its override reason.
  assert.deepEqual([...residual.covers], ["residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale", "residualRatingOverrideReason"]);
  const overall = ASSESSMENT_TARGET_FIELDS.find((field) => field.key === "overallRating");
  assert.ok(overall);
  assert.deepEqual([...overall.covers], ["overallRating", "overallRiskRationale"]);
});

test("analyst-only facts are never in the vocabulary", () => {
  const everything = [...riskCovers(), ...exclusionKeys("risk"), ...ASSESSMENT_TARGET_FIELDS.flatMap((field) => [...field.covers])];
  for (const key of ["comments", "escalationDetails", "dataClassification", "riskCategory", "generatedBy", "reviewLog"]) {
    assert.equal(everything.includes(key), false, key);
  }
});

test("parseContestTarget accepts each kind's shape and names each refusal", () => {
  assert.deepEqual(parseContestTarget({ kind: "risk-field", field: "treatmentPlan", riskId: "r1" }), {
    ok: true, target: { kind: "risk-field", field: "treatmentPlan", riskId: "r1" },
  });
  assert.deepEqual(parseContestTarget({ kind: "assessment-field", field: "overallRating" }), {
    ok: true, target: { kind: "assessment-field", field: "overallRating" },
  });
  assert.deepEqual(parseContestTarget({ kind: "risk", riskId: "r1" }), { ok: true, target: { kind: "risk", riskId: "r1" } });
  assert.deepEqual(parseContestTarget({ kind: "risk", riskId: "r1", field: null }), { ok: true, target: { kind: "risk", riskId: "r1" } });
  assert.deepEqual(parseContestTarget({ kind: "control-implementation", riskId: "r1", controlImplementationId: "ci1" }), {
    ok: true, target: { kind: "control-implementation", riskId: "r1", controlImplementationId: "ci1" },
  });
  assert.deepEqual(parseContestTarget({ kind: "risk-field", field: "comments", riskId: "r1" }), { ok: false, reason: "unknown-field" });
  assert.deepEqual(parseContestTarget({ kind: "risk-field", field: "treatmentStatus", riskId: "r1" }), { ok: false, reason: "unknown-field" });
  assert.deepEqual(parseContestTarget({ kind: "risk-field", riskId: "r1" }), { ok: false, reason: "unknown-field" });
  assert.deepEqual(parseContestTarget({ kind: "assessment-field", field: "overallRating", riskId: "r1" }), { ok: false, reason: "unexpected-field" });
  assert.deepEqual(parseContestTarget({ kind: "risk", riskId: "r1", field: "treatmentPlan" }), { ok: false, reason: "unexpected-field" });
  assert.deepEqual(parseContestTarget({ kind: "risk", riskId: "r1", extra: true }), { ok: false, reason: "unexpected-field" });
  assert.deepEqual(parseContestTarget({ kind: "control-implementation", riskId: "r1" }), { ok: false, reason: "missing-control-implementation" });
  assert.deepEqual(parseContestTarget({ kind: "risk-field", field: "treatmentPlan" }), { ok: false, reason: "missing-risk" });
  assert.deepEqual(parseContestTarget({ kind: "risk", riskId: "" }), { ok: false, reason: "missing-risk" });
  assert.deepEqual(parseContestTarget({ kind: "decision" }), { ok: false, reason: "unknown-kind" });
  assert.deepEqual(parseContestTarget("risk"), { ok: false, reason: "unknown-kind" });
  assert.deepEqual(parseContestTarget(null), { ok: false, reason: "unknown-kind" });
});

test("contestTargetKey and contestTargetLabel name each target as the reader saw it", () => {
  const plan: ContestTarget = { kind: "risk-field", field: "treatmentPlan", riskId: "r1" };
  assert.equal(contestTargetKey(plan), "risk:r1:treatmentPlan");
  assert.equal(contestTargetLabel(plan, { riskNumber: "R-002" }), "R-002 · Treatment plan");
  const overall: ContestTarget = { kind: "assessment-field", field: "overallRating" };
  assert.equal(contestTargetKey(overall), "assessment:overallRating");
  assert.equal(contestTargetLabel(overall, {}), "Assessment details · Overall rating");
  const control: ContestTarget = { kind: "control-implementation", riskId: "r1", controlImplementationId: "ci1" };
  assert.equal(contestTargetKey(control), "control:ci1");
  assert.equal(contestTargetLabel(control, { riskNumber: "R-002", controlName: "Payment file signing" }), "R-002 · Payment file signing");
  const whole: ContestTarget = { kind: "risk", riskId: "r1" };
  assert.equal(contestTargetKey(whole), "risk:r1");
  assert.equal(contestTargetLabel(whole, { riskNumber: "R-002" }), "R-002");
});

test("the overallRating target snapshots the rating and its rationale from the participant detail", () => {
  const snapshot = cutOk({ kind: "assessment-field", field: "overallRating" });
  assert.equal(snapshot.schemaVersion, CONTEST_SNAPSHOT_SCHEMA_VERSION);
  assert.equal(snapshot.fieldSetVersion, CONTEST_FIELD_SET_VERSION);
  assert.deepEqual(snapshot.target, {
    kind: "assessment-field", field: "overallRating", label: "Assessment details · Overall rating", assessmentId: "a1",
    riskId: null, riskNumber: null, controlImplementationId: null, controlNumber: null, controlName: null,
  });
  assert.deepEqual(snapshot.fields, [
    { key: "overallRating", value: "High" },
    { key: "overallRiskRationale", value: "One high residual risk." },
  ]);
  assert.equal(snapshot.controlImplementations, undefined);
});

test("a risk-field target snapshots its covered keys; people, systems and dates take the snapshot's forms", () => {
  const plan = cutOk({ kind: "risk-field", field: "treatmentPlan", riskId: "r1" });
  assert.equal(plan.target.label, "R-002 · Treatment plan");
  assert.equal(plan.target.riskNumber, "R-002");
  assert.deepEqual(plan.fields, [{ key: "treatmentPlan", value: "IT signs files" }]);
  assert.deepEqual(cutOk({ kind: "risk-field", field: "riskOwner", riskId: "r1" }).fields, [
    { key: "riskOwner", value: { documentId: "user-riley", label: "Riley Chen" } },
  ]);
  assert.deepEqual(cutOk({ kind: "risk-field", field: "informationSystemImpacted", riskId: "r1" }).fields, [
    { key: "informationSystemImpacted", value: { documentId: "system-payroll", label: "Payroll" } },
  ]);
  assert.deepEqual(cutOk({ kind: "risk-field", field: "targetDate", riskId: "r1" }).fields, [{ key: "targetDate", value: "2027-06-30" }]);
  // The resolve date a participant reads is the recommendation's.
  assert.deepEqual(cutOk({ kind: "risk-field", field: "treatmentResolveDate", riskId: "r1" }).fields, [{ key: "treatmentResolveDate", value: "2027-03-31" }]);
  assert.deepEqual(fieldKeys(cutOk({ kind: "risk-field", field: "inherentRating", riskId: "r1" })), [
    "inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale", "inherentRatingOverrideReason",
  ]);
});

test("the whole-risk target snapshots every risk-field target's covered keys plus its control implementations", () => {
  const snapshot = cutOk({ kind: "risk", riskId: "r1" });
  assert.equal(snapshot.target.label, "R-002");
  assert.equal(snapshot.target.field, null);
  assert.deepEqual(fieldKeys(snapshot), riskCovers());
  assert.ok(snapshot.controlImplementations);
  assert.deepEqual(snapshot.controlImplementations.map((implementation) => implementation.id), ["ci1", "ci2"]);
  const first = snapshot.controlImplementations[0];
  assert.equal(first.controlNumber, "C-12");
  assert.equal(first.controlName, "Payment file signing");
  assert.deepEqual(first.fields.map((field) => field.key), [...CONTROL_IMPLEMENTATION_TARGET_COVERS]);
  assert.deepEqual(first.fields.find((field) => field.key === "controlOwner")?.value, { documentId: "user-riley", label: "Riley Chen" });
  assert.deepEqual(first.fields.find((field) => field.key === "control")?.value, { documentId: "control-sign", label: "Payment file signing" });
  assert.equal(first.fields.find((field) => field.key === "implementationDueDate")?.value, "2027-01-31");
});

test("a control-implementation target snapshots what the projection discloses of it", () => {
  const snapshot = cutOk({ kind: "control-implementation", riskId: "r1", controlImplementationId: "ci1" });
  assert.equal(snapshot.target.label, "R-002 · Payment file signing");
  assert.equal(snapshot.target.controlImplementationId, "ci1");
  assert.equal(snapshot.target.controlNumber, "C-12");
  assert.equal(snapshot.target.controlName, "Payment file signing");
  assert.deepEqual(fieldKeys(snapshot), [...CONTROL_IMPLEMENTATION_TARGET_COVERS]);
  assert.equal(snapshot.fields.find((field) => field.key === "controlStatus")?.value, "Planned");
});

test("a risk absent from the projection, or masked as being prepared, is not readable", () => {
  const withdrawn = projection({ risks: [] });
  assert.deepEqual(cutContestSnapshot({ target: { kind: "risk-field", field: "treatmentPlan", riskId: "r1" }, projection: withdrawn }), {
    ok: false, reason: "not-readable",
  });
  assert.deepEqual(cutContestSnapshot({ target: { kind: "risk", riskId: "r1" }, projection: withdrawn }), { ok: false, reason: "not-readable" });
  const prepared = projection({ risks: [participantRisk(sourceRisk(), true)] });
  assert.deepEqual(cutContestSnapshot({ target: { kind: "risk", riskId: "r1" }, projection: prepared }), { ok: false, reason: "not-readable" });
  assert.deepEqual(cutContestSnapshot({ target: { kind: "control-implementation", riskId: "r1", controlImplementationId: "ci9" }, projection: projection() }), {
    ok: false, reason: "not-readable",
  });
  assert.deepEqual(cutContestSnapshot({ target: { kind: "control-implementation", riskId: "r2", controlImplementationId: "ci1" }, projection: projection() }), {
    ok: false, reason: "not-readable",
  });
});

test("executiveApprover on a risk without one is refused as no-executive-approver", () => {
  const noApprover = projection({ risks: [participantRisk(sourceRisk({ executiveApprover: null }))] });
  assert.deepEqual(cutContestSnapshot({ target: { kind: "risk-field", field: "executiveApprover", riskId: "r1" }, projection: noApprover }), {
    ok: false, reason: "no-executive-approver",
  });
  assert.deepEqual(cutOk({ kind: "risk-field", field: "executiveApprover", riskId: "r1" }).fields, [
    { key: "executiveApprover", value: { documentId: "user-morgan", label: "Morgan Lee" } },
  ]);
});

test("a snapshot never holds a key the projection does not disclose, even when the projection object carries one", () => {
  // The projector drops the analyst-only facts of the source row.
  const projected = participantRisk(sourceRisk());
  assert.equal("comments" in projected, false);
  // A projection that carried them anyway (a widened populate) still yields a snapshot without them.
  const leaky = projection({ risks: [{ ...projected, comments: "Analyst note: confirm with Treasury.", escalationDetails: "Escalated to the CFO." }] });
  const snapshot = cutOk({ kind: "risk", riskId: "r1" }, leaky);
  const serialised = JSON.stringify(snapshot);
  for (const key of ["comments", "escalationDetails", "dataClassification", "riskCategory", "treatmentStatus"]) {
    assert.equal(serialised.includes(`"${key}"`), false, key);
  }
  assert.equal(serialised.includes("Analyst note"), false);
  assert.equal(serialised.includes("CFO"), false);
});

test("parseContestSnapshot reads its own envelope back and fails safe to null on anything else", () => {
  const snapshot = cutOk({ kind: "risk", riskId: "r1" });
  assert.deepEqual(parseContestSnapshot(JSON.parse(JSON.stringify(snapshot))), snapshot);
  const field = cutOk({ kind: "risk-field", field: "treatmentPlan", riskId: "r1" });
  assert.deepEqual(parseContestSnapshot(JSON.parse(JSON.stringify(field))), field);
  assert.equal(parseContestSnapshot({ schemaVersion: 2 }), null);
  assert.equal(parseContestSnapshot({ ...snapshot, schemaVersion: 2 }), null);
  assert.equal(parseContestSnapshot({ ...snapshot, fieldSetVersion: 9 }), null);
  assert.equal(parseContestSnapshot({ ...snapshot, target: { ...snapshot.target, kind: "decision" } }), null);
  assert.equal(parseContestSnapshot({ ...snapshot, fields: [{ key: "treatmentPlan", value: { nested: true } }] }), null);
  assert.equal(parseContestSnapshot({ ...snapshot, extra: 1 }), null);
  assert.equal(parseContestSnapshot("snapshot"), null);
  assert.equal(parseContestSnapshot(null), null);
  assert.equal(parseContestSnapshot([]), null);
});
