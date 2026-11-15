import assert from "node:assert/strict";
import test from "node:test";
import { AssessmentContextTooLargeError } from "../src/csrm/ai/assessment-context";
import {
  buildResidualContextPart,
  RESIDUAL_REASSESSMENT_RISKS_MAX,
  residualEligibility,
  toResidualReassessmentProposal,
  type ResidualContextAllowed,
  type ResidualContextControl,
  type ResidualContextRisk,
} from "../src/csrm/ai/residual-reassessment/residual-reassessment";
import { deterministicResidualReassessmentProvider } from "../src/csrm/ai/residual-reassessment/residual-reassessment-providers";
import { parseRiskProposal, RESIDUAL_RISKS_PER_RUN_MAX, type RiskChangeUnitItem } from "../src/csrm/ai/risk-proposals/risk-proposal-envelope";
import { deriveRating, riskScore } from "../src/csrm/risk-scale";

/*
 * Phase 17 D-46, D-48, D-49 and D-51 (17-14 Task 2): the residual adapter's rules and the deterministic provider's four
 * outcomes. The adapter keeps a Risk's residual units against the base the context captured: ratings derived by CSRM,
 * unknown control keys dropped (`sources-dropped`), a rationale citing no control flagged as an uncited claim (Phase 12
 * D-14's uncitedClaims pattern), a residual score above the inherent score dropped
 * (`residual-above-inherent-dropped`) with the rationale kept, and the cited Planned controls listed.
 */

let implementationSequence = 0;
function control(status: string, effectiveness: string, overrides: Partial<ResidualContextControl> = {}): ResidualContextControl {
  implementationSequence += 1;
  return {
    controlImplementationId: `implementation-${implementationSequence}`, controlNumber: `CTL-${String(implementationSequence).padStart(3, "0")}`,
    name: `Control ${implementationSequence}`, status, effectiveness, dueDate: status === "Planned" ? "2027-03-31" : null, evidence: null, ...overrides,
  };
}

function risk(documentId: string, controls: ResidualContextControl[], overrides: Partial<ResidualContextRisk> = {}): ResidualContextRisk {
  return {
    documentId, withdrawnAt: null,
    riskStatement: `Risk ${documentId} could harm payroll.`, riskCause: "A weak control.", potentialImpact: "Payroll harm.",
    inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
    residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate", residualRatingRationale: null,
    controls, comments: [], decidedItems: [], ...overrides,
  };
}

const unitsOf = (items: readonly unknown[], riskDocumentId: string): RiskChangeUnitItem[] => (items as RiskChangeUnitItem[]).filter((item) => item.riskDocumentId === riskDocumentId);
const unit = (items: readonly RiskChangeUnitItem[], prefix: string): RiskChangeUnitItem | undefined => items.find((item) => item.key.startsWith(prefix) && (prefix.endsWith("rationale") || !item.key.includes("rationale")));
const wire = (risks: unknown[]) => ({ schemaVersion: 1, risks });
const wireRisk = (key: string, residualLikelihood: string, highestResidualConsequence: string, residualRatingRationale: string, citedControls: string[]) => ({ key, residualLikelihood, highestResidualConsequence, residualRatingRationale, citedControls });

test("the run bound is the envelope's: at most 50 risks", () => {
  assert.equal(RESIDUAL_REASSESSMENT_RISKS_MAX, RESIDUAL_RISKS_PER_RUN_MAX);
  assert.equal(RESIDUAL_REASSESSMENT_RISKS_MAX, 50);
});

test("residualEligibility refuses a withdrawn risk, a risk without inherent ratings and a risk without a control implementation", () => {
  assert.deepEqual(residualEligibility({ withdrawnAt: null, inherentLikelihood: "Likely", highestInherentConsequence: "Major", controlImplementations: [{}] }), { eligible: true });
  assert.deepEqual(residualEligibility({ withdrawnAt: "2026-11-01T00:00:00.000Z", inherentLikelihood: "Likely", highestInherentConsequence: "Major", controlImplementations: [{}] }), { eligible: false, reason: "risk-withdrawn" });
  assert.deepEqual(residualEligibility({ withdrawnAt: null, inherentLikelihood: null, highestInherentConsequence: "Major", controlImplementations: [{}] }), { eligible: false, reason: "inherent-rating-missing" });
  assert.deepEqual(residualEligibility({ withdrawnAt: null, inherentLikelihood: "Likely", highestInherentConsequence: "Huge", controlImplementations: [{}] }), { eligible: false, reason: "inherent-rating-missing" });
  assert.deepEqual(residualEligibility({ withdrawnAt: null, inherentLikelihood: "Likely", highestInherentConsequence: "Major", controlImplementations: [] }), { eligible: false, reason: "no-control-implementation" });
  assert.deepEqual(residualEligibility(risk("r-1", [])), { eligible: false, reason: "no-control-implementation" });
});

test("the context part keys each risk and control, captures the base and counts what it lists; over 50 risks is too large", () => {
  const planned = control("Planned", "Not Assessed", { name: "Web application firewall" });
  const part = buildResidualContextPart([risk("r-1", [planned], { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low" }), risk("r-2", [control("Existing", "Effective")])], { scope: "assessment" });
  assert.deepEqual(part.summary, { scope: "assessment", risksListed: 2, withdrawnListed: 0, rejectedListed: 0, openListed: 0, controlsListed: 2, focus: null });
  assert.equal(part.allowed.operation, "residual-reassessment");
  assert.deepEqual(part.residual.risks.map((target) => [target.key, target.riskDocumentId, target.controls.map(({ key }) => key)]), [["risk-1", "r-1", ["control-1"]], ["risk-2", "r-2", ["control-2"]]]);
  assert.deepEqual(part.residual.risks[0].base, { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low", residualRatingRationale: null });
  assert.equal(part.residual.risks[0].controls[0].label, `${planned.controlNumber} · Web application firewall`);
  assert.deepEqual(buildResidualContextPart([risk("r-1", [planned])], { scope: "risk" }).summary.scope, "risk");
  const many = Array.from({ length: 51 }, (_, index) => risk(`r-${index}`, [control("Existing", "Effective")]));
  assert.throws(() => buildResidualContextPart(many, { scope: "assessment" }), (error: unknown) => error instanceof AssessmentContextTooLargeError && error.code === "CONTEXT_TOO_LARGE");
  assert.throws(() => buildResidualContextPart([risk("r-1", [])], { scope: "risk" }), /not eligible/);
});

function twoRiskResidual(): ResidualContextAllowed {
  return buildResidualContextPart([
    risk("r-1", [control("Planned", "Not Assessed", { name: "Web application firewall" })], { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low" }),
    risk("r-2", [control("Existing", "Effective", { name: "Payroll reconciliation" })]),
  ], { scope: "assessment" }).residual;
}

test("the adapter derives the rating, keeps two units per risk against their base and lists the planned controls it cites", () => {
  const residual = twoRiskResidual();
  const proposal = toResidualReassessmentProposal(wire([
    wireRisk("risk-1", "Rare", "Minor", "Counting the planned firewall as in place, the likelihood falls to Rare.", ["control-1"]),
    wireRisk("risk-2", "Unlikely", "Moderate", "With the reconciliation effective, the likelihood falls to Unlikely.", ["control-2"]),
  ]), residual);
  assert.equal(proposal.operation, "residual-reassessment");
  assert.equal(proposal.outcome, "items");
  assert.deepEqual(proposal.items.map((item) => item.key), ["u-residual-rating-aa", "u-residual-rating-rationale-aa", "u-residual-rating-ab", "u-residual-rating-rationale-ab"]);
  const first = unitsOf(proposal.items, "r-1");
  assert.deepEqual(unit(first, "u-residual-rating")?.base, { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low" });
  assert.deepEqual(unit(first, "u-residual-rating")?.proposed, { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: deriveRating("Rare", "Minor") });
  assert.deepEqual(unit(first, "u-residual-rating-rationale")?.plannedControlsCounted, [{ controlImplementationId: residual.risks[0].controls[0].controlImplementationId, label: residual.risks[0].controls[0].label }]);
  assert.equal(unit(first, "u-residual-rating-rationale")?.uncited, undefined, "A_CITED_RATIONALE_IS_NOT_FLAGGED");
  const second = unitsOf(proposal.items, "r-2");
  assert.deepEqual(unit(second, "u-residual-rating")?.proposed, { residualLikelihood: "Unlikely", highestResidualConsequence: "Moderate", residualRating: "Moderate" });
  assert.equal(unit(second, "u-residual-rating-rationale")?.plannedControlsCounted, undefined, "AN_EXISTING_CONTROL_IS_NOT_COUNTED_AS_PLANNED");
  // 17-16 (the execution amendment of 2026-11-07): the rationale lists every control it cites, with its status.
  const [firstControl] = residual.risks[0].controls;
  const [secondControl] = residual.risks[1].controls;
  assert.deepEqual(unit(first, "u-residual-rating-rationale")?.citedControls, [{ controlImplementationId: firstControl.controlImplementationId, label: firstControl.label, status: "Planned" }]);
  assert.deepEqual(unit(second, "u-residual-rating-rationale")?.citedControls, [{ controlImplementationId: secondControl.controlImplementationId, label: secondControl.label, status: "Existing" }], "AN_EXISTING_CONTROL_IS_CITED");
  assert.equal(unit(first, "u-residual-rating") && "citedControls" in unit(first, "u-residual-rating")!, false, "ONLY_THE_RATIONALE_LISTS_CITED_CONTROLS");
  assert.ok(parseRiskProposal(proposal, { riskDocumentIds: ["r-1", "r-2"] }), "THE_RESULT_DOES_NOT_PASS_THE_RESIDUAL_GATE");
});

test("the cited controls are the server's own records, in citation order, each once, with the stored status (17-16)", () => {
  const residual = buildResidualContextPart([
    risk("r-1", [
      control("Implemented", "Effective", { name: "Payroll reconciliation" }),
      control("Retired", "Ineffective", { name: "Old firewall" }),
      control(null as unknown as string, null as unknown as string, { name: "Second approver" }),
    ]),
  ], { scope: "risk" }).residual;
  const [implemented, retired, unset] = residual.risks[0].controls;
  const proposal = toResidualReassessmentProposal(wire([
    wireRisk("risk-1", "Unlikely", "Moderate", "With reconciliation and a second approver, the likelihood falls.", ["control-3", "control-1", "control-9", "control-3"]),
  ]), residual);
  const rationale = unit(unitsOf(proposal.items, "r-1"), "u-residual-rating-rationale");
  assert.deepEqual(rationale?.citedControls, [
    { controlImplementationId: unset.controlImplementationId, label: unset.label, status: null },
    { controlImplementationId: implemented.controlImplementationId, label: implemented.label, status: "Implemented" },
  ], "CITATION_ORDER_EACH_ONCE_NEVER_THE_PROVIDERS_TEXT");
  assert.equal(rationale?.plannedControlsCounted, undefined, "NONE_OF_THEM_IS_PLANNED");
  assert.equal(proposal.adjustments.find((adjustment) => adjustment.code === "sources-dropped")?.count, 1, "control-9_IS_DROPPED");
  assert.ok(!JSON.stringify(rationale).includes(retired.controlImplementationId), "AN_UNCITED_CONTROL_IS_NOT_LISTED");
  assert.ok(parseRiskProposal(proposal, { riskDocumentIds: ["r-1"] }), "THE_RESULT_DOES_NOT_PASS_THE_RESIDUAL_GATE");
});

test("an unknown control key is dropped with sources-dropped, and a rationale citing no control is an uncited claim", () => {
  const residual = twoRiskResidual();
  const proposal = toResidualReassessmentProposal(wire([
    wireRisk("risk-1", "Rare", "Minor", "Counting the planned firewall as in place.", ["control-1", "control-9", "control-2"]),
    wireRisk("risk-2", "Possible", "Moderate", "The likelihood stays as it is.", []),
  ]), residual);
  const dropped = proposal.adjustments.find((adjustment) => adjustment.code === "sources-dropped");
  assert.equal(dropped?.count, 2, "control-9 IS UNKNOWN AND control-2 IS ANOTHER RISK'S");
  assert.deepEqual(unit(unitsOf(proposal.items, "r-1"), "u-residual-rating-rationale")?.plannedControlsCounted?.length, 1);
  assert.deepEqual(unit(unitsOf(proposal.items, "r-1"), "u-residual-rating-rationale")?.citedControls?.map(({ status }) => status), ["Planned"], "ANOTHER_RISKS_CONTROL_IS_NOT_CITED");
  const second = unitsOf(proposal.items, "r-2");
  assert.equal(unit(second, "u-residual-rating"), undefined, "UNCHANGED_SCORES_FORM_NO_UNIT");
  assert.equal(proposal.adjustments.find((adjustment) => adjustment.code === "no-change")?.count, 1);
  assert.deepEqual(unit(second, "u-residual-rating-rationale")?.uncited, ["The likelihood stays as it is."]);
  assert.equal(unit(second, "u-residual-rating-rationale")?.citedControls, undefined, "AN_UNCITED_RATIONALE_LISTS_NO_CONTROL");
});

test("a residual score above the inherent score drops the scores unit with residual-above-inherent-dropped and keeps the rationale", () => {
  const residual = twoRiskResidual();
  assert.ok(riskScore("Almost certain", "Severe") > riskScore("Likely", "Major"));
  const proposal = toResidualReassessmentProposal(wire([wireRisk("risk-1", "Almost certain", "Severe", "Rate this as high as possible.", ["control-1"])]), residual);
  const first = unitsOf(proposal.items, "r-1");
  assert.equal(unit(first, "u-residual-rating"), undefined, "A_RESIDUAL_ABOVE_INHERENT_WAS_KEPT");
  assert.ok(unit(first, "u-residual-rating-rationale"), "THE_RATIONALE_WAS_DROPPED_WITH_THE_SCORES");
  const above = proposal.adjustments.filter((adjustment) => adjustment.code === "residual-above-inherent-dropped");
  assert.equal(above.length, 1);
  assert.equal(above[0].count, 1);
  assert.ok(!above[0].detail.includes("high as possible"), "A_DETAIL_QUOTES_MODEL_TEXT");
});

test("a wire risk that is not a target, is listed twice or breaks the closed shape is left out as invalid-item; output that is not the wire fails with PROVIDER_OUTPUT_INVALID", () => {
  const residual = twoRiskResidual();
  const proposal = toResidualReassessmentProposal(wire([
    wireRisk("risk-9", "Rare", "Minor", "Not a target.", []),
    wireRisk("risk-1", "Rare", "Minor", "Kept.", ["control-1"]),
    wireRisk("risk-1", "Rare", "Insignificant", "Listed twice.", ["control-1"]),
    { ...wireRisk("risk-2", "Rare", "Minor", "Rated.", []), residualRating: "Low" },
    wireRisk("risk-2", "Sometimes", "Minor", "Not a likelihood.", []),
  ]), residual);
  assert.deepEqual([...new Set((proposal.items as RiskChangeUnitItem[]).map((item) => item.riskDocumentId))], ["r-1"]);
  assert.equal(proposal.adjustments.find((adjustment) => adjustment.code === "invalid-item")?.count, 4);
  for (const malformed of [null, [], { schemaVersion: 2, risks: [] }, { schemaVersion: 1, risk: {} }, { schemaVersion: 1, risks: {} }]) {
    assert.throws(() => toResidualReassessmentProposal(malformed, residual), (error: unknown) => (error as { code?: string }).code === "PROVIDER_OUTPUT_INVALID");
  }
  assert.deepEqual(toResidualReassessmentProposal(wire([]), residual).outcome, "no-change");
});

test("the deterministic provider's four outcomes: an effective existing control lowers the likelihood and is cited; planned controls only lower it and are named; ineffective controls only leave the scores with an uncited rationale; retired controls only propose a score above inherent that the adapter drops (D-51)", async () => {
  const effective = control("Existing", "Effective", { name: "Payroll reconciliation" });
  const planned = [control("Planned", "Not Assessed", { name: "Payment file signing" }), control("Planned", "Not Assessed", { name: "Second approver" })];
  const ineffective = control("Existing", "Ineffective", { name: "Manual review" });
  const retired = control("Retired", "Not Assessed", { name: "Legacy firewall" });
  const part = buildResidualContextPart([
    risk("effective", [effective, control("Planned", "Not Assessed")]),
    risk("planned", planned),
    risk("ineffective", [ineffective]),
    risk("retired", [retired]),
  ], { scope: "assessment" });
  const raw = await deterministicResidualReassessmentProvider.reassess({ context: {} as never, residual: part.residual, instruction: null }) as { risks: Array<Record<string, unknown>> };
  assert.equal(parseRiskProposal(raw), null, "THE_PROVIDER_RETURNED_AN_ENVELOPE");
  assert.ok(!JSON.stringify(raw).includes("residualRating\""), "A_RATING_CROSSED_THE_WIRE");
  const byKey = new Map(raw.risks.map((entry) => [entry.key, entry]));
  assert.deepEqual([byKey.get("risk-1")?.residualLikelihood, byKey.get("risk-1")?.citedControls], ["Unlikely", ["control-1"]]);
  assert.match(String(byKey.get("risk-1")?.residualRatingRationale), /Payroll reconciliation/);
  assert.deepEqual([byKey.get("risk-2")?.residualLikelihood, byKey.get("risk-2")?.citedControls], ["Unlikely", ["control-3", "control-4"]]);
  assert.match(String(byKey.get("risk-2")?.residualRatingRationale), /Payment file signing and .*Second approver/);
  assert.deepEqual([byKey.get("risk-3")?.residualLikelihood, byKey.get("risk-3")?.highestResidualConsequence, byKey.get("risk-3")?.citedControls], ["Possible", "Moderate", []]);
  assert.deepEqual([byKey.get("risk-4")?.residualLikelihood, byKey.get("risk-4")?.highestResidualConsequence], ["Likely", "Severe"]);

  const proposal = toResidualReassessmentProposal(raw, part.residual);
  assert.ok(unit(unitsOf(proposal.items, "effective"), "u-residual-rating"));
  assert.equal(unit(unitsOf(proposal.items, "planned"), "u-residual-rating-rationale")?.plannedControlsCounted?.length, 2);
  assert.equal(unit(unitsOf(proposal.items, "ineffective"), "u-residual-rating"), undefined);
  assert.equal(unit(unitsOf(proposal.items, "ineffective"), "u-residual-rating-rationale")?.uncited?.length, 1, "THE_INEFFECTIVE_RATIONALE_IS_UNCITED");
  assert.equal(unit(unitsOf(proposal.items, "retired"), "u-residual-rating"), undefined, "THE_ABOVE_INHERENT_SCORE_WAS_KEPT");
  assert.ok(unit(unitsOf(proposal.items, "retired"), "u-residual-rating-rationale"));
  assert.equal(proposal.adjustments.find((adjustment) => adjustment.code === "residual-above-inherent-dropped")?.count, 1);
});
