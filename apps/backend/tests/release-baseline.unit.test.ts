import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { buildReleaseBaselineChanges, RELEASE_BASELINE_CONTROL_FIELDS } from "../src/csrm/risk-history-changes";
import { writeReleasedRiskFields } from "../src/csrm/treatment/release-baseline-overlay";
import {
  overlayReleaseBaseline,
  overlayReleaseBaselineControls,
  RELEASE_TRACKED_CONTROL_FIELDS,
  RELEASE_TRACKED_RISK_FIELDS,
} from "../src/csrm/treatment/release-baseline";

/*
 * 20-05 Task 1 (D-05, D-06; research §R9): the baseline's field lists and the pure overlay every released read uses.
 * The lists are every post-release writer's allowlist, so they must name exactly D-05's changeable fields, each a real
 * attribute, and none of the fields frozen at release.
 */

type Json = Record<string, unknown>;

const backendRoot = path.resolve(__dirname, "../../..");
const schemaAttributes = (relative: string): Json => (JSON.parse(readFileSync(path.join(backendRoot, relative), "utf8")) as { attributes: Json }).attributes;
const RISK_ATTRIBUTES = schemaAttributes("src/api/csrm-risk/content-types/csrm-risk/schema.json");
const CONTROL_ATTRIBUTES = schemaAttributes("src/api/csrm-control-implementation/content-types/csrm-control-implementation/schema.json");

/* D-05's changeable fields, in its order: the treatment, the residual review, closure, the exception and decision review facts, and the server-written status. */
const D05_RISK_FIELDS = [
  "treatmentProgress", "treatmentEvidence", "treatmentCompletedAt", "treatmentCompletedBy", "treatmentResolveDate", "treatmentPlan", "treatmentOwner",
  "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingOverrideReason", "residualRatingRationale", "controlEffectiveness",
  "closureDate", "closedBy", "closureReason",
  "isExempted", "exemptionReviewDate", "decisionReviewDate", "decisionReviewOutcome",
  "treatmentStatus",
];

/* Frozen at release (D-05): statements, cause, impact, category, classification, system and asset, Risk Type, inherent ratings, the risk owner, the executive approver. */
const FROZEN_RISK_FIELDS = [
  "riskStatement", "issueStatement", "riskCause", "potentialImpact", "riskCategory", "riskSubCategory", "dataClassification",
  "informationSystemImpacted", "informationAssetImpacted", "riskType", "inherentLikelihood", "highestInherentConsequence", "inherentRating",
  "inherentRatingRationale", "inherentRatingOverrideReason", "riskOwner", "executiveApprover", "treatmentAction", "riskNumber",
];

test("the tracked risk fields are exactly D-05's changeable fields, each a Risk attribute, none frozen at release", () => {
  assert.deepEqual([...RELEASE_TRACKED_RISK_FIELDS].sort(), [...D05_RISK_FIELDS].sort(), "TRACKED_FIELDS_NOT_D05");
  assert.equal(new Set(RELEASE_TRACKED_RISK_FIELDS).size, RELEASE_TRACKED_RISK_FIELDS.length, "TRACKED_FIELD_TWICE");
  for (const field of RELEASE_TRACKED_RISK_FIELDS) assert.ok(field in RISK_ATTRIBUTES, `NOT_A_RISK_ATTRIBUTE ${field}`);
  for (const field of FROZEN_RISK_FIELDS) {
    assert.ok(field in RISK_ATTRIBUTES, `FROZEN_FIELD_GONE ${field}`);
    assert.equal((RELEASE_TRACKED_RISK_FIELDS as readonly string[]).includes(field), false, `FROZEN_FIELD_TRACKED ${field}`);
  }
});

test("the tracked control fields are the baseline's delivery facts, each a control implementation attribute (D-16)", () => {
  assert.deepEqual([...RELEASE_TRACKED_CONTROL_FIELDS], [...RELEASE_BASELINE_CONTROL_FIELDS], "CONTROL_FIELDS_NOT_THE_BASELINE");
  for (const field of RELEASE_TRACKED_CONTROL_FIELDS) assert.ok(field in CONTROL_ATTRIBUTES, `NOT_A_CONTROL_ATTRIBUTE ${field}`);
  for (const frozen of ["control", "controlOwner", "implementationDueDate", "risk"]) {
    assert.equal((RELEASE_TRACKED_CONTROL_FIELDS as readonly string[]).includes(frozen), false, `FROZEN_CONTROL_FIELD_TRACKED ${frozen}`);
  }
});

const RELEASED: Json = {
  documentId: "risk-1",
  riskStatement: "Payroll data leaves the tenant",
  inherentRating: "High",
  residualRating: "Moderate",
  residualRatingOverrideReason: null,
  treatmentPlan: "",
  treatmentResolveDate: "2027-01-31",
  treatmentStatus: "Not Started",
  treatmentProgress: null,
  treatmentOwner: { id: 7, documentId: "jane", displayName: "Jane Requestor", email: "jane@example.test" },
  closureDate: null,
  controlImplementations: [
    { id: 1, documentId: "ci-1", controlStatus: "Planned", implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: null, implementationDueDate: "2027-01-01" },
    { id: 2, documentId: "ci-2", controlStatus: "Implemented", implementedDate: "2026-10-01", effectivenessRating: "Effective", evidence: "Pen test", reviewDate: null },
  ],
};

function baselineOf(risk: Json) {
  return buildReleaseBaselineChanges({
    risk,
    controlImplementations: risk.controlImplementations as Json[],
    fields: RELEASE_TRACKED_RISK_FIELDS,
  });
}

test("overlayReleaseBaseline puts back a changed residual rating, resolve date, status and control status, and leaves every unchanged field in its live form", () => {
  const baseline = baselineOf(RELEASED);
  const live: Json = structuredClone(RELEASED);
  live.residualRating = "Low";
  live.residualRatingOverrideReason = "Tested backups";
  live.treatmentResolveDate = "2027-03-31";
  live.treatmentStatus = "Overdue";
  live.treatmentProgress = "In Progress";
  live.closureDate = "2026-12-01";
  (live.controlImplementations as Json[])[0].controlStatus = "Implemented";
  (live.controlImplementations as Json[])[0].implementedDate = "2026-11-20";

  const overlaid = overlayReleaseBaseline(live, baseline);
  assert.deepEqual(overlaid, RELEASED, "OVERLAY_NOT_THE_RELEASED_RISK");
  assert.equal(live.residualRating, "Low", "OVERLAY_CHANGED_ITS_INPUT");
  // An unchanged field keeps the form the store returned: the empty plan stays an empty string, not null.
  assert.equal(overlaid.treatmentPlan, "", "UNCHANGED_FIELD_NORMALISED");
  assert.equal(overlaid.treatmentOwner, live.treatmentOwner, "UNCHANGED_RELATION_REPLACED");
});

test("a field the read did not load stays absent, and a risk with no baseline is returned as it is", () => {
  const baseline = baselineOf(RELEASED);
  const narrow: Json = { documentId: "risk-1", residualRating: "Low" };
  assert.deepEqual(overlayReleaseBaseline(narrow, baseline), { documentId: "risk-1", residualRating: "Moderate" }, "NARROW_READ_GAINED_FIELDS");
  assert.equal(overlayReleaseBaseline(narrow, undefined), narrow, "NO_BASELINE_NOT_A_NO_OP");
});

test("a changed treatment owner reads as the released person: the loaded record when the read has it, else the name recorded at release", () => {
  const baseline = baselineOf(RELEASED);
  const live: Json = { ...structuredClone(RELEASED), treatmentOwner: { id: 9, documentId: "maya", displayName: "Maya" } };
  const recorded = overlayReleaseBaseline(live, baseline);
  assert.deepEqual(recorded.treatmentOwner, { documentId: "jane", displayName: "Jane Requestor" }, "RECORDED_NAME_NOT_USED");
  const jane = { id: 7, documentId: "jane", displayName: "Jane Requestor", email: "jane@example.test" };
  const loaded = overlayReleaseBaseline(live, baseline, (documentId) => (documentId === "jane" ? jane : undefined));
  assert.deepEqual(loaded.treatmentOwner, jane, "LOADED_PERSON_NOT_USED");
  const cleared = overlayReleaseBaseline({ documentId: "risk-1", treatmentOwner: { documentId: "maya" } }, baselineOf({ ...RELEASED, treatmentOwner: null }));
  assert.equal(cleared.treatmentOwner, null, "RELEASED_EMPTY_OWNER_NOT_RESTORED");
});

test("control implementations overlay by documentId; one the baseline does not hold is left as it is", () => {
  const baseline = baselineOf(RELEASED);
  const live = structuredClone(RELEASED.controlImplementations) as Json[];
  live[1].effectivenessRating = "Partially Effective";
  live.push({ id: 3, documentId: "ci-3", controlStatus: "Planned" });
  const overlaid = overlayReleaseBaselineControls(live, baseline);
  assert.deepEqual(overlaid.slice(0, 2), RELEASED.controlImplementations, "CONTROLS_NOT_RELEASED");
  assert.equal(overlaid[2], live[2], "UNKNOWN_CONTROL_TOUCHED");
});

/*
 * BT-20 (Phase 20 code review): RELEASE_TRACKED_RISK_FIELDS is every post-release writer's allowlist (D-06), so every
 * writer of a released risk writes through the one guarded writer, never the risk document's update directly: a field
 * added to an act later fails at once instead of escaping the baseline.
 */
test("BT-20: every post-release risk writer writes the risk through the one allowlisted writer (D-06)", () => {
  const writers = [
    "src/csrm/treatment/treatment-acts.ts",
    "src/csrm/treatment/analyst-acts.ts",
    "src/csrm/treatment/decision-review-act.ts",
    "src/csrm/reminders/reminder-run.ts",
  ];
  for (const file of writers) {
    const source = readFileSync(path.join(backendRoot, file), "utf8");
    const direct = source.split("\n").filter((line) => /RISK_UID\)[^;]*\.update\(/u.test(line) || /\brisks\.update\(/u.test(line));
    assert.deepEqual(direct, [], `DIRECT_RISK_WRITE ${file}`);
  }
});

test("BT-20: the one writer writes tracked fields and refuses any other before writing anything (D-06)", async () => {
  const writes: unknown[] = [];
  const strapi = { documents: (uid: string) => ({ update: async (query: unknown) => { writes.push({ uid, query }); return {}; } }) };
  await writeReleasedRiskFields(strapi, "risk-1", { treatmentStatus: "Overdue", closureReason: "Done" });
  assert.deepEqual(writes, [{ uid: "api::csrm-risk.csrm-risk", query: { documentId: "risk-1", data: { treatmentStatus: "Overdue", closureReason: "Done" } } }]);
  await assert.rejects(writeReleasedRiskFields(strapi, "risk-1", { treatmentStatus: "Overdue", riskStatement: "Changed" }), /untracked field: riskStatement/u);
  assert.equal(writes.length, 1, "UNTRACKED_WRITE_REACHED_THE_STORE");
});
