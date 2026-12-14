import assert from "node:assert/strict";
import test from "node:test";
import {
  parseRiskDecisionEvents,
  parseRiskProposal,
  RISK_PROPOSAL_ADJUSTMENT_CODES,
  RISK_PROPOSAL_OPERATIONS,
  RISK_PROPOSAL_SCHEMA_VERSION,
  RISK_SUGGESTIONS_MAX,
  type RiskProposalAllowedSets,
} from "../src/csrm/ai/risk-proposals/risk-proposal-envelope";
import { foldItemStates } from "../src/csrm/ai/proposal-items";
import { defaultSettingValue } from "../src/csrm/configuration/configuration-settings";
import { replaceStoredSetting, resetConfigurationStore } from "../src/csrm/configuration/configuration-store";

/*
 * Phase 16 D-39 to D-41 and the approved Phase 16 amendment to docs/contract-gaps/phase-12-ai-run-record-and-provenance.md,
 * "Risk proposal envelope v1", with its Phase 17 amendment (the residual-reassessment operation): the
 * three risk operations store this closed envelope once, and their decisions are Phase 15's decision event v2 with Risk
 * payloads. No item state is stored: state is the fold.
 */
const STATEMENT_FIELDS = ["issueStatement", "riskStatement", "riskCause", "potentialImpact", "inherentRatingRationale", "residualRatingRationale", "treatmentPlan"] as const;

function draftRisk(index: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    proposalKey: `risk-${index}`,
    riskTypeName: "Privileged Access",
    issueStatement: "Administrators in an offshore support centre hold standing access to the payroll platform.",
    riskStatement: "Offshore administrators with standing privileged access could read or change payroll data without detection.",
    riskCategory: "Cyber security",
    riskSubCategory: "Privileged access",
    riskCause: "Shared administrator accounts are used by the offshore support team without session recording.",
    potentialImpact: "Payroll data could be disclosed or altered, harming employees and the organisation.",
    informationSystem: "system-payroll",
    informationAsset: "asset-payroll-records",
    dataClassification: "Restricted",
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    inherentRating: "High",
    inherentRatingRationale: "Standing privileged access to payroll data is a material exposure.",
    residualLikelihood: "Possible",
    highestResidualConsequence: "Major",
    residualRating: "High",
    residualRatingRationale: "Exposure remains until access is reviewed and sessions are recorded.",
    treatmentAction: "Treat",
    treatmentPlan: "Replace shared accounts with named privileged accounts and record every session.",
    sources: Object.fromEntries(STATEMENT_FIELDS.map((field) => [field, field === "potentialImpact" ? [] : ["answer.privileged-access"]])),
    uncitedClaims: [],
    suggestedControls: [{ controlNumber: "CTL-0007", control: "control-7", rationale: "Applicable to privileged access risks." }],
    adjustments: [],
    ...overrides,
  };
}

const suggestions = {
  schemaVersion: 1,
  operation: "risk-suggestions",
  outcome: "items",
  items: [
    { key: "s-1", kind: "risk", proposed: draftRisk(1), similarTo: null },
    {
      key: "s-2",
      kind: "risk",
      proposed: draftRisk(2, {
        riskTypeName: null,
        riskStatement: "Payroll files exported by hand could be altered before upload to the bank.",
        informationAsset: null,
        dataClassification: null,
        suggestedControls: [],
      }),
      similarTo: { kind: "withdrawn", riskDocumentId: "risk-9", score: 0.62 },
    },
  ],
  adjustments: [
    { code: "near-duplicate-active", wireIndex: 2, detail: "A proposed risk repeated an active risk and was left out." },
    { code: "suggestions-capped", count: 3, detail: "Three further proposed risks were left out to keep the run to eight." },
  ],
};

const rewrite = {
  schemaVersion: 1,
  operation: "risk-rewrite",
  outcome: "items",
  items: [
    {
      key: "u-risk-statement",
      kind: "change",
      riskDocumentId: "risk-1",
      fields: ["riskStatement"],
      base: { riskStatement: "Offshore administrators can reach payroll data." },
      proposed: { riskStatement: "Offshore administrators with standing access could change payroll data without detection." },
      sources: ["answer.privileged-access"],
      uncited: ["Session recording is not in place."],
    },
    {
      key: "u-residual-rating",
      kind: "change",
      riskDocumentId: "risk-1",
      fields: ["residualLikelihood", "highestResidualConsequence", "residualRating"],
      base: { residualLikelihood: "Possible", highestResidualConsequence: "Major", residualRating: "High" },
      proposed: { residualLikelihood: "Unlikely", highestResidualConsequence: "Moderate", residualRating: "Moderate" },
    },
    {
      key: "u-treatment",
      kind: "change",
      riskDocumentId: "risk-1",
      fields: ["treatmentAction", "treatmentPlan"],
      base: { treatmentAction: "Treat", treatmentPlan: "Apply the suggested controls." },
      proposed: { treatmentAction: "Accept", treatmentPlan: "Accept the moderate residual risk and review it in six months." },
      aiAccept: true,
    },
  ],
  adjustments: [],
};

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

test("the envelope's closed lists are the amendment's", () => {
  assert.equal(RISK_PROPOSAL_SCHEMA_VERSION, 1);
  assert.deepEqual([...RISK_PROPOSAL_OPERATIONS], ["risk-suggestions", "risk-rewrite", "residual-reassessment"]);
  assert.equal(RISK_SUGGESTIONS_MAX, 8);
  assert.deepEqual([...RISK_PROPOSAL_ADJUSTMENT_CODES], [
    "near-duplicate-active",
    "near-duplicate-withdrawn",
    "near-duplicate-rejected",
    "near-duplicate-proposed",
    "invalid-item",
    "over-limit",
    "accept-not-permitted",
    "accept-with-planned-control",
    "sources-dropped",
    "suggestions-dropped",
    "suggestions-capped",
    "outside-focus",
    "no-change",
    "residual-above-inherent-dropped",
  ]);
  assert.equal(RISK_PROPOSAL_ADJUSTMENT_CODES.length, 14);
});

test("a suggestions envelope round-trips deep-equal, frozen", () => {
  const parsed = parseRiskProposal(json(suggestions));
  assert.ok(parsed, "THE_SUGGESTIONS_ENVELOPE_DID_NOT_PARSE");
  assert.deepEqual(parsed, suggestions);
  assert.ok(Object.isFrozen(parsed) && Object.isFrozen(parsed.items) && Object.isFrozen(parsed.items[0]));
});

test("a rewrite envelope round-trips deep-equal, with its three units and the AI Accept flag", () => {
  const parsed = parseRiskProposal(json(rewrite));
  assert.ok(parsed, "THE_REWRITE_ENVELOPE_DID_NOT_PARSE");
  assert.deepEqual(parsed, rewrite);
});

test("a no-change outcome holds no item, and items need the items outcome", () => {
  const noChange = { schemaVersion: 1, operation: "risk-rewrite", outcome: "no-change", items: [], adjustments: [{ code: "no-change", detail: "The rewrite proposed the values the risk already holds." }] };
  assert.deepEqual(parseRiskProposal(json(noChange)), noChange);
  assert.equal(parseRiskProposal({ ...json(rewrite), outcome: "no-change" }), null);
  assert.equal(parseRiskProposal({ ...json(noChange), outcome: "items" }), null);
});

test("the parser returns null on anything else and never throws", () => {
  const malformed: unknown[] = [];
  const withItem = (envelope: typeof suggestions | typeof rewrite, index: number, change: Record<string, unknown>) => {
    const copy = json(envelope) as { items: Record<string, unknown>[] };
    copy.items[index] = { ...copy.items[index], ...change };
    return copy;
  };
  malformed.push(withItem(suggestions, 1, { key: "s-9" }));
  malformed.push(withItem(suggestions, 1, { key: "s-1" }));
  malformed.push(withItem(rewrite, 1, { fields: ["residualLikelihood", "residualRating"] }));
  malformed.push(withItem(rewrite, 1, { fields: ["highestResidualConsequence", "residualLikelihood", "residualRating"] }));
  malformed.push(withItem(rewrite, 1, { base: { residualLikelihood: "Possible", highestResidualConsequence: "Major" } }));
  malformed.push(withItem(rewrite, 0, { key: "u-risk-owner" }));
  malformed.push(withItem(rewrite, 0, { riskDocumentId: "risk-2" }));
  malformed.push(withItem(rewrite, 0, { extra: true }));
  malformed.push(withItem(rewrite, 1, { aiAccept: true }));
  malformed.push(withItem(rewrite, 2, { aiAccept: false }));
  malformed.push(withItem(suggestions, 0, { proposed: draftRisk(1, { extra: "x" }) }));
  malformed.push(withItem(suggestions, 0, { proposed: draftRisk(2) }));
  malformed.push(withItem(suggestions, 1, { similarTo: { kind: "sameRun", riskDocumentId: "risk-9", score: 0.62 } }));
  malformed.push(withItem(suggestions, 1, { similarTo: { kind: "withdrawn", runId: "run-1", itemKey: "s-1", score: 0.62 } }));
  malformed.push(withItem(suggestions, 1, { similarTo: { kind: "withdrawn", riskDocumentId: "risk-9", score: 1.5 } }));
  malformed.push({ ...json(suggestions), adjustments: [{ code: "near-duplicate", detail: "Not one of the fourteen." }] });
  malformed.push({ ...json(suggestions), adjustments: Array.from({ length: 61 }, () => ({ code: "invalid-item", detail: "x" })) });
  malformed.push({ ...json(suggestions), items: [...json(suggestions).items, ...Array.from({ length: 7 }, (_, index) => ({ key: `s-${index + 3}`, kind: "risk", proposed: draftRisk(index + 3), similarTo: null }))] });
  malformed.push({ ...json(suggestions), schemaVersion: 2 });
  malformed.push({ ...json(suggestions), itemStates: {} });
  malformed.push({ ...json(suggestions), operation: "assessment-draft" });
  malformed.push({ ...json(rewrite), operation: "risk-suggestions" });
  malformed.push({ ...json(rewrite), items: [...json(rewrite).items, { ...json(rewrite).items[2], key: "u-treatment-plan", fields: ["treatmentPlan"], base: { treatmentPlan: "x" }, proposed: { treatmentPlan: "y" }, aiAccept: undefined }] });
  malformed.push(null, undefined, "proposal", 7, []);
  for (const value of malformed) {
    assert.doesNotThrow(() => parseRiskProposal(value));
    assert.equal(parseRiskProposal(value), null, JSON.stringify(value)?.slice(0, 160));
  }
  const hostile = { ...json(rewrite), get items(): never { throw new Error("boom"); } };
  assert.equal(parseRiskProposal(hostile), null);
});

/*
 * Phase 22 review (22-REVIEW-BACKEND HI-01): a rating is checked against the bands in force, and a suggested Accept
 * against the appetite in force, when a proposal is stored (the adapter's allowed sets, or `ratings: "in-force"`). A
 * stored proposal is read as it was stored: its ratings and its Accept were checked then, and the Admin's later change
 * of the bands or the appetite must not make it unreadable. A decision derives and checks them again (field-units.ts).
 */
test("a rating that does not derive is refused when a proposal is stored, and a stored proposal reads as stored (22 review HI-01)", () => {
  const offScaleUnit = json(rewrite) as { items: Record<string, unknown>[] };
  offScaleUnit.items[1] = { ...offScaleUnit.items[1], proposed: { residualLikelihood: "Unlikely", highestResidualConsequence: "Moderate", residualRating: "High" } };
  const offScaleRisk = json(suggestions) as { items: Record<string, unknown>[] };
  offScaleRisk.items[0] = { ...offScaleRisk.items[0], proposed: draftRisk(1, { inherentRating: "Low" }) };
  for (const value of [offScaleUnit, offScaleRisk]) {
    assert.equal(parseRiskProposal(value, undefined, { ratings: "in-force" }), null, "REFUSED_WHEN_STORED");
    assert.ok(parseRiskProposal(value), "READ_AS_STORED");
  }
  const notARating = json(rewrite) as { items: Record<string, unknown>[] };
  notARating.items[1] = { ...notARating.items[1], proposed: { residualLikelihood: "Unlikely", highestResidualConsequence: "Moderate", residualRating: "Severe" } };
  assert.equal(parseRiskProposal(notARating), null, "A_STORED_RATING_MUST_STILL_BE_A_RATING");
});

test("after the Admin changes the bands and the appetite, a stored proposal still reads, while a new one is checked under them (22 review HI-01)", (t) => {
  t.after(() => resetConfigurationStore());
  const accepting = json(suggestions) as { items: Record<string, unknown>[] };
  accepting.items[1] = { ...accepting.items[1], proposed: draftRisk(2, { riskTypeName: null, informationAsset: null, dataClassification: null, residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate", treatmentAction: "Accept", suggestedControls: [] }) };
  assert.ok(parseRiskProposal(accepting, undefined, { ratings: "in-force" }), "VALID_UNDER_DECISION_8");
  const scale = defaultSettingValue("risk-scale");
  replaceStoredSetting({ key: "risk-scale", value: { ...scale, bands: { lowMax: 4, moderateMax: 8, highMax: 12 } }, version: 1, changedAt: "2026-12-13T00:00:00.000Z", changedBy: null });
  // Likely x Major (16) was High and is now Critical; Possible x Moderate (9) was Moderate and is now High.
  for (const value of [json(suggestions), accepting, json(rewrite)]) assert.ok(parseRiskProposal(value), "A_STORED_PROPOSAL_STOPPED_READING_AFTER_A_BAND_CHANGE");
  assert.equal(parseRiskProposal(json(suggestions), undefined, { ratings: "in-force" }), null, "A_NEW_PROPOSAL_IS_CHECKED_UNDER_THE_NEW_BANDS");
  resetConfigurationStore();
  const appetite = defaultSettingValue("risk-appetite");
  appetite.bands.Moderate = { ...appetite.bands.Moderate, treatmentExpected: true };
  replaceStoredSetting({ key: "risk-appetite", value: appetite, version: 1, changedAt: "2026-12-13T00:00:00.000Z", changedBy: null });
  assert.ok(parseRiskProposal(accepting), "A_STORED_ACCEPT_STOPPED_READING_AFTER_AN_APPETITE_CHANGE");
  assert.equal(parseRiskProposal(accepting, undefined, { ratings: "in-force" }), null, "A_NEW_ACCEPT_IS_CHECKED_UNDER_THE_NEW_APPETITE");
});

test("with the context's allowed sets, every record a proposal names must be one the context offered", () => {
  const allowed: RiskProposalAllowedSets = {
    context: {
      riskTypes: { "Privileged Access": "type-privileged-access" },
      systems: { "system-1": "system-payroll" },
      assets: { "asset-1": { documentId: "asset-payroll-records", name: "Payroll records", classification: "Restricted" } },
      sourceKeys: ["answer.privileged-access"],
      controlCandidates: { "CTL-0007": { documentId: "control-7", name: "Privileged access review" } },
    },
    riskDocumentId: "risk-1",
  };
  assert.ok(parseRiskProposal(json(suggestions), allowed));
  assert.ok(parseRiskProposal(json(rewrite), allowed));
  const unknownSystem = json(suggestions);
  (unknownSystem.items[0].proposed as Record<string, unknown>).informationSystem = "system-elsewhere";
  assert.equal(parseRiskProposal(unknownSystem, allowed), null);
  assert.ok(parseRiskProposal(unknownSystem), "WITHOUT_ALLOWED_SETS_THE_SHAPE_ALONE_IS_CHECKED");
  assert.equal(parseRiskProposal(json(rewrite), { ...allowed, riskDocumentId: "risk-2" }), null);
  const unknownSource = json(rewrite);
  unknownSource.items[0].sources = ["answer.not-offered"];
  assert.equal(parseRiskProposal(unknownSource, allowed), null);
});

/*
 * Phase 17 D-49 and D-50 (the Phase 17 amendment, "The envelope's residual branch"): a `residual-reassessment` run holds
 * unit items only, `u-residual-rating` and `u-residual-rating-rationale`, each at most once per Risk, on at most 50
 * Risks, each a target of the run. One run may hold several Risks, and the fold and the decision target name an item by
 * its key alone, so each residual item key carries its Risk's place in the run after the unit key (`-aa` the first Risk,
 * `-ab` the second): `unitKey` keeps the unit. Only the rationale unit of this operation carries `plannedControlsCounted`.
 */
const residualRating = (riskDocumentId: string, suffix: string, proposed = { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low" }) => ({
  key: `u-residual-rating-${suffix}`,
  kind: "change",
  riskDocumentId,
  fields: ["residualLikelihood", "highestResidualConsequence", "residualRating"],
  base: { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low" },
  proposed,
});
const residualRationale = (riskDocumentId: string, suffix: string, extra: Record<string, unknown> = {}) => ({
  key: `u-residual-rating-rationale-${suffix}`,
  kind: "change",
  riskDocumentId,
  fields: ["residualRatingRationale"],
  base: { residualRatingRationale: null },
  proposed: { residualRatingRationale: "Counting the planned control P17-CTL-001 Payment files are signed before release as in place, the likelihood falls one step." },
  ...extra,
});
const PLANNED = [{ controlImplementationId: "implementation-1", label: "P17-CTL-001 · Payment files are signed before release" }];
/* 17-16 (the execution amendment of 2026-11-07): every control the rationale cites, with the stored status or null. */
const CITED = [
  { ...PLANNED[0], status: "Planned" },
  { controlImplementationId: "implementation-2", label: "P17-CTL-002 · A second approver releases every payment file", status: "Existing" },
  { controlImplementationId: "implementation-3", label: "P17-CTL-003", status: null },
];
const residual = {
  schemaVersion: 1,
  operation: "residual-reassessment",
  outcome: "items",
  items: [
    residualRating("risk-1", "aa"),
    residualRationale("risk-1", "aa", { plannedControlsCounted: PLANNED, citedControls: CITED }),
    residualRating("risk-2", "ab", { residualLikelihood: "Unlikely", highestResidualConsequence: "Moderate", residualRating: "Moderate" }),
    residualRationale("risk-2", "ab", { uncited: ["The likelihood stays as it is."] }),
  ],
  adjustments: [
    { code: "residual-above-inherent-dropped", wireIndex: 2, detail: "A proposed residual rating scored above the risk's inherent rating and was left out." },
    { code: "sources-dropped", count: 1, detail: "1 cited control was not one of the risk's mitigation controls and was left out." },
  ],
};

test("a residual-reassessment envelope holds both residual units on each of its target risks, the rationale's planned controls with them, and round-trips deep-equal", () => {
  const parsed = parseRiskProposal(json(residual));
  assert.ok(parsed, "THE_RESIDUAL_ENVELOPE_DID_NOT_PARSE");
  assert.deepEqual(parsed, residual);
  assert.ok(Object.isFrozen(parsed.items[1]));
  const targets = { riskDocumentIds: ["risk-1", "risk-2"] } as unknown as RiskProposalAllowedSets;
  assert.ok(parseRiskProposal(json(residual), targets), "THE_RUN_TARGETS_BOTH_RISKS");
  assert.equal(parseRiskProposal(json(residual), { riskDocumentIds: ["risk-1"] } as unknown as RiskProposalAllowedSets), null, "A_RISK_OUTSIDE_THE_RUN_TARGETS");
  const one = { ...json(residual), items: json(residual).items.slice(0, 1) };
  assert.ok(parseRiskProposal(one), "ONE_UNIT_ALONE_PARSES");
  const fifty = { ...json(residual), adjustments: [], items: Array.from({ length: 50 }, (_, index) => residualRating(`risk-${index + 1}`, `${String.fromCharCode(97 + Math.floor(index / 26))}${String.fromCharCode(97 + (index % 26))}`)) };
  assert.ok(parseRiskProposal(fifty), "FIFTY_RISKS_PARSE");
});

test("a residual rationale stored before 17-16, without citedControls, still parses at schemaVersion 1 (17-16)", () => {
  const earlier = json(residual) as { items: Record<string, unknown>[] };
  const { citedControls: _cited, ...withoutCited } = earlier.items[1];
  earlier.items[1] = withoutCited;
  const parsed = parseRiskProposal(earlier);
  assert.ok(parsed, "AN_EARLIER_RATIONALE_DID_NOT_PARSE");
  assert.equal("citedControls" in (parsed.items[1] as Record<string, unknown>), false);
  assert.deepEqual((parseRiskProposal(json(residual))?.items[1] as { citedControls?: unknown }).citedControls, CITED, "THE_CITED_CONTROLS_ROUND_TRIP");
});

test("a residual-reassessment envelope with any other unit, a unit twice on one risk, more than 50 risks or misplaced planned controls is refused", () => {
  const malformed: unknown[] = [];
  const withItems = (items: unknown[]) => ({ ...json(residual), items });
  const [rating1, rationale1, rating2, rationale2] = json(residual).items as Record<string, unknown>[];
  malformed.push(withItems([{ ...rating1, key: "u-risk-statement-aa", fields: ["riskStatement"], base: { riskStatement: "a" }, proposed: { riskStatement: "b" } }]));
  malformed.push(withItems([{ ...rating1, key: "u-inherent-rating-aa", fields: ["inherentLikelihood", "highestInherentConsequence", "inherentRating"], base: { inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High" }, proposed: { inherentLikelihood: "Possible", highestInherentConsequence: "Major", inherentRating: "High" } }]));
  malformed.push(withItems([{ ...rating1, key: "u-residual-rating" }]));
  malformed.push(withItems([rating1, rating1]));
  malformed.push(withItems([rating1, { ...rating2, riskDocumentId: "risk-1" }]));
  malformed.push(withItems([rating1, { ...rating1, key: "u-residual-rating-ab" }]));
  malformed.push(withItems([rating2]));
  malformed.push(withItems(Array.from({ length: 51 }, (_, index) => residualRating(`risk-${index + 1}`, `${String.fromCharCode(97 + Math.floor(index / 26))}${String.fromCharCode(97 + (index % 26))}`))));
  malformed.push(withItems([{ ...rating1, plannedControlsCounted: PLANNED }]));
  malformed.push(withItems([rating1, { ...rationale1, plannedControlsCounted: [{ controlImplementationId: "implementation-1" }] }]));
  malformed.push(withItems([rating1, { ...rationale1, plannedControlsCounted: [{ ...PLANNED[0], extra: true }] }]));
  malformed.push(withItems([rating1, { ...rationale1, plannedControlsCounted: Array.from({ length: 101 }, () => PLANNED[0]) }]));
  // 17-16: citedControls on the rationale unit only, closed entries, a closed status or null, at most 100.
  malformed.push(withItems([{ ...rating1, citedControls: CITED }]));
  malformed.push(withItems([rating1, { ...rationale1, citedControls: [{ controlImplementationId: "implementation-1", label: "P17-CTL-001" }] }]));
  malformed.push(withItems([rating1, { ...rationale1, citedControls: [{ ...CITED[0], status: "Proposed" }] }]));
  malformed.push(withItems([rating1, { ...rationale1, citedControls: [{ ...CITED[0], extra: true }] }]));
  malformed.push(withItems([rating1, { ...rationale1, citedControls: Array.from({ length: 101 }, () => CITED[0]) }]));
  malformed.push(withItems([rating1, { ...rationale1, sources: ["answer.privileged-access"] }]));
  malformed.push(withItems([rating1, { ...rationale1, proposed: { residualRatingRationale: "x" }, key: "u-residual-rating-rationale-ab" }, rating2, rationale2]));
  const rewriteWithPlanned = json(rewrite) as { items: Record<string, unknown>[] };
  rewriteWithPlanned.items.push({ key: "u-residual-rating-rationale", kind: "change", riskDocumentId: "risk-1", fields: ["residualRatingRationale"], base: { residualRatingRationale: null }, proposed: { residualRatingRationale: "Lower." }, plannedControlsCounted: PLANNED });
  malformed.push(rewriteWithPlanned);
  const rewriteWithCited = json(rewrite) as { items: Record<string, unknown>[] };
  rewriteWithCited.items.push({ key: "u-residual-rating-rationale", kind: "change", riskDocumentId: "risk-1", fields: ["residualRatingRationale"], base: { residualRatingRationale: null }, proposed: { residualRatingRationale: "Lower." }, citedControls: CITED });
  malformed.push(rewriteWithCited);
  const rewriteWithResidualKey = json(rewrite) as { items: Record<string, unknown>[] };
  rewriteWithResidualKey.items[1] = { ...rewriteWithResidualKey.items[1], key: "u-residual-rating-aa" };
  malformed.push(rewriteWithResidualKey);
  for (const value of malformed) {
    assert.doesNotThrow(() => parseRiskProposal(value));
    assert.equal(parseRiskProposal(value), null, JSON.stringify(value)?.slice(0, 200));
  }
});

test("residual item keys take decision events and fold by their own key", () => {
  const events = parseRiskDecisionEvents([
    { schemaVersion: 2, at: "2026-11-07T08:00:00.000Z", by: "analyst-1", item: "u-residual-rating-ab", action: "rejected" },
    {
      schemaVersion: 2, at: "2026-11-07T08:00:00.000Z", by: "analyst-1", item: "u-residual-rating-aa", action: "accepted",
      before: { riskDocumentId: "risk-1", values: { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low" }, fieldFacts: { residualLikelihood: null, highestResidualConsequence: null, residualRating: null } },
      applied: { riskDocumentId: "risk-1", values: { residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRating: "Low" } },
    },
  ]);
  assert.ok(events, "RESIDUAL_DECISIONS_DID_NOT_PARSE");
  const states = foldItemStates(["u-residual-rating-aa", "u-residual-rating-rationale-aa", "u-residual-rating-ab"], events);
  assert.deepEqual(states && [...states], [["u-residual-rating-aa", "accepted"], ["u-residual-rating-rationale-aa", "open"], ["u-residual-rating-ab", "rejected"]]);
});

const AT = "2026-10-15T08:00:00.000Z";
const before = {
  riskDocumentId: "risk-1",
  values: { riskStatement: "Offshore administrators can reach payroll data." },
  fieldFacts: { riskStatement: { state: "proposed", sources: ["answer.privileged-access"] } },
};
const applied = { riskDocumentId: "risk-1", values: { riskStatement: "Offshore administrators with standing access could change payroll data without detection." } };

test("risk decision events parse: an accept with its before and applied, a restore and a rejection with its reason", () => {
  const events = parseRiskDecisionEvents([
    { schemaVersion: 2, at: AT, by: "analyst-1", item: "u-risk-statement", action: "accepted", before, applied },
    { schemaVersion: 2, at: AT, by: "analyst-1", item: "u-risk-statement", action: "restored", applied: { riskDocumentId: "risk-1", values: before.values } },
    { schemaVersion: 2, at: AT, by: "analyst-1", item: "u-risk-statement", action: "rejected", reason: "The original wording is clearer." },
    { schemaVersion: 2, at: AT, by: "analyst-1", item: "s-1", action: "accepted", applied: { riskDocumentId: "risk-new" } },
  ]);
  assert.ok(events, "RISK_DECISIONS_DID_NOT_PARSE");
  assert.deepEqual(events[0].before, before);
  assert.deepEqual(events[3].applied, { riskDocumentId: "risk-new" });
  const states = foldItemStates(["s-1", "u-risk-statement"], events);
  assert.equal(states?.get("u-risk-statement"), "rejected");
  assert.equal(states?.get("s-1"), "accepted");
  assert.deepEqual(parseRiskDecisionEvents([{ schemaVersion: 2, at: AT, by: "analyst-1", item: "u-risk-statement", action: "accepted", before: { ...before, fieldFacts: { riskStatement: null } }, applied }])?.[0].before, { ...before, fieldFacts: { riskStatement: null } });
});

test("a risk decision payload that does not parse damages the log", () => {
  const accepted = (payload: Record<string, unknown>) => [{ schemaVersion: 2, at: AT, by: "analyst-1", item: "u-risk-statement", action: "accepted", ...payload }];
  const { riskDocumentId: _riskDocumentId, ...withoutRisk } = before;
  const malformed: unknown[] = [
    accepted({ before: withoutRisk, applied }),
    accepted({ before: { ...before, values: { riskOwner: "user-1" }, fieldFacts: { riskOwner: null } }, applied }),
    accepted({ before: { ...before, fieldFacts: {} }, applied }),
    accepted({ before: { ...before, fieldFacts: { riskStatement: { state: "unknown" } } }, applied }),
    accepted({ before, applied: { values: applied.values } }),
    accepted({ before, applied: { ...applied, extra: 1 } }),
    [{ schemaVersion: 1, at: AT, by: "analyst-1", item: "u-risk-statement", action: "accepted" }],
  ];
  for (const value of malformed) assert.equal(parseRiskDecisionEvents(value), null, JSON.stringify(value).slice(0, 160));
  assert.deepEqual(parseRiskDecisionEvents(null), []);
});
