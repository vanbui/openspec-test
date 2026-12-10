import assert from "node:assert/strict";
import test, { afterEach, beforeEach } from "node:test";

import { defaultSettingValue, type ConfigurationSettingKey, type SettingValueByKey } from "../src/csrm/configuration/configuration-settings";
import { replaceStoredSetting, resetConfigurationStore } from "../src/csrm/configuration/configuration-store";
import { ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE, attachmentRetentionYears } from "../src/csrm/files/attachment-policy";
import { DEFAULT_REVIEW_POLICY, peerApprovalRequirement, reviewPolicy } from "../src/csrm/review-policy";
import {
  CONSEQUENCES,
  DEFAULT_RISK_APPETITE,
  DEFAULT_RISK_BANDS,
  LIKELIHOODS,
  RISK_RATINGS,
  RISK_SCALE_DESCRIPTIONS,
  acceptProposalAllowed,
  acceptanceAuthority,
  consequenceScore,
  deriveRating,
  executiveApproverRequired,
  isException,
  likelihoodScore,
  publishedRiskScale,
  reviewDateFor,
  reviewIntervalMonths,
  riskAppetite,
  riskBands,
  treatmentExpected,
  type RiskRating,
} from "../src/csrm/risk-scale";

/*
 * Phase 22 (22-06; D-10, D-13 to D-15, D-17; ruling 7; B-W3): every configuration point keeps its synchronous getter and
 * its explicit arguments, and its body returns the Admin's committed value (22-05's store) or the code default. Each case
 * starts from an empty store, as a fresh database reads, and leaves it empty.
 */
beforeEach(() => resetConfigurationStore());
afterEach(() => resetConfigurationStore());

function store<K extends ConfigurationSettingKey>(key: K, value: SettingValueByKey[K]): void {
  replaceStoredSetting({ key, value, version: 1, changedAt: "2026-12-06T00:00:00.000Z", changedBy: null });
}

function scaleWithBands(lowMax: number, moderateMax: number, highMax: number): SettingValueByKey["risk-scale"] {
  return { ...defaultSettingValue("risk-scale"), bands: { lowMax, moderateMax, highMax } };
}

/* The fourteen distinct products, written out so a changed scale fails here rather than being recomputed. */
const PRODUCTS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 25] as const;

const BUILT_BANDS = [
  { rating: "Low", minScore: 1, maxScore: 4 },
  { rating: "Moderate", minScore: 5, maxScore: 9 },
  { rating: "High", minScore: 10, maxScore: 16 },
  { rating: "Critical", minScore: 20, maxScore: 25 },
];

test("with no stored value every getter returns its code default, and the default bands build the built ones (D-10, D-13)", () => {
  assert.deepEqual(DEFAULT_RISK_BANDS, { lowMax: 4, moderateMax: 9, highMax: 16 }, "DEFAULT_BANDS_CHANGED");
  assert.equal(Object.isFrozen(DEFAULT_RISK_BANDS), true);
  assert.equal(riskBands(), DEFAULT_RISK_BANDS);
  assert.equal(riskAppetite(), DEFAULT_RISK_APPETITE);
  assert.equal(reviewPolicy(), DEFAULT_REVIEW_POLICY);
  assert.equal(attachmentRetentionYears(), ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE);
  assert.equal(attachmentRetentionYears(), 7);

  const scale = publishedRiskScale();
  assert.deepEqual(scale.bands, BUILT_BANDS, "PUBLISHED_DEFAULT_BANDS");
  assert.deepEqual(scale.likelihoods.map((entry) => entry.description), LIKELIHOODS.map((label) => RISK_SCALE_DESCRIPTIONS.likelihood[label]));
  assert.deepEqual(scale.consequences.map((entry) => entry.descriptions), CONSEQUENCES.map((label) => RISK_SCALE_DESCRIPTIONS.consequence[label]));
});

test("after the Admin's value is stored, each getter and the published scale return it (D-10, D-13, D-15, D-17)", () => {
  const scale = scaleWithBands(4, 8, 12);
  scale.likelihoodDescriptions.Likely = "Expected within the next year in our sector.";
  scale.consequenceDescriptions.Major.financial = "A loss above five million dollars.";
  store("risk-scale", scale);
  const appetite = defaultSettingValue("risk-appetite");
  appetite.bands.Moderate = { authority: "risk-owner", treatmentExpected: true, reviewIntervalMonths: 6 };
  appetite.bands.High = { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 3 };
  store("risk-appetite", appetite);
  store("review-policy", { schemaVersion: 1, peerApproval: "high" });
  store("record-retention", { schemaVersion: 1, years: 10 });

  assert.deepEqual(riskBands(), { lowMax: 4, moderateMax: 8, highMax: 12 });
  assert.deepEqual(reviewPolicy(), { peerApproval: "high" });
  assert.equal(attachmentRetentionYears(), 10);
  assert.equal(riskAppetite().Moderate.reviewIntervalMonths, 6);
  assert.equal(riskAppetite().Moderate.treatmentExpected, true);
  assert.equal(riskAppetite().High.reviewIntervalMonths, 3);

  const published = publishedRiskScale();
  assert.deepEqual(published.bands, [
    { rating: "Low", minScore: 1, maxScore: 4 },
    { rating: "Moderate", minScore: 5, maxScore: 8 },
    { rating: "High", minScore: 9, maxScore: 12 },
    { rating: "Critical", minScore: 15, maxScore: 25 },
  ]);
  assert.equal(published.likelihoods.find((entry) => entry.label === "Likely")?.description, "Expected within the next year in our sector.");
  assert.equal(published.likelihoods.find((entry) => entry.label === "Rare")?.description, RISK_SCALE_DESCRIPTIONS.likelihood.Rare);
  assert.equal(published.consequences.find((entry) => entry.label === "Major")?.descriptions.financial, "A loss above five million dollars.");
  assert.deepEqual(published.likelihoods.map((entry) => [entry.label, entry.score]), LIKELIHOODS.map((label) => [label, likelihoodScore(label)]));
  assert.deepEqual(published.consequences.map((entry) => [entry.label, entry.score]), CONSEQUENCES.map((label) => [label, consequenceScore(label)]));

  // Each function that takes an explicit argument ignores the store.
  assert.equal(deriveRating("Possible", "Moderate", DEFAULT_RISK_BANDS), "Moderate");
  assert.equal(reviewIntervalMonths("Moderate", DEFAULT_RISK_APPETITE), 12);
  assert.equal(treatmentExpected("Moderate", DEFAULT_RISK_APPETITE), false);
  assert.equal(acceptProposalAllowed("Moderate", DEFAULT_RISK_APPETITE), true);
  assert.equal(reviewDateFor("High", "2026-08-31", DEFAULT_RISK_APPETITE), "2027-02-28");
  assert.deepEqual(peerApprovalRequirement([{ riskNumber: "RSK-1", residualRating: "High" }], DEFAULT_REVIEW_POLICY), {
    required: false,
    reason: { threshold: "critical", riskNumbers: [] },
  });
  // And without the argument each reads the stored value.
  assert.equal(reviewIntervalMonths("Moderate"), 6);
  assert.equal(reviewDateFor("High", "2026-08-31"), "2026-11-30");
  assert.deepEqual(peerApprovalRequirement([{ riskNumber: "RSK-1", residualRating: "High" }]), {
    required: true,
    reason: { threshold: "high", riskNumbers: ["RSK-1"] },
  });
});

test("deriveRating takes the stored bands, and explicit bands over the store (D-13)", () => {
  assert.equal(deriveRating("Possible", "Moderate"), "Moderate");
  store("risk-scale", scaleWithBands(4, 8, 12));
  assert.equal(deriveRating("Possible", "Moderate"), "High");
  assert.equal(deriveRating("Possible", "Moderate", DEFAULT_RISK_BANDS), "Moderate");
  assert.equal(deriveRating("Likely", "Moderate"), "High");
  assert.equal(deriveRating("Possible", "Severe"), "Critical");
  resetConfigurationStore();
  assert.equal(deriveRating("Possible", "Moderate"), "Moderate");
});

/** Every triple the setting accepts: three increasing products, Critical holding at least 25. */
function validBoundTriples(): Array<[number, number, number]> {
  const triples: Array<[number, number, number]> = [];
  const candidates = PRODUCTS.filter((product) => product < 25);
  for (const lowMax of candidates) for (const moderateMax of candidates) for (const highMax of candidates) {
    if (lowMax < moderateMax && moderateMax < highMax) triples.push([lowMax, moderateMax, highMax]);
  }
  return triples;
}

test("under any stored bands every product from 1 to 25 maps to exactly one published band, which deriveRating agrees with (B-W3)", () => {
  const table: Array<[number, number, number]> = [[4, 9, 16], [4, 8, 12], [1, 2, 3], [2, 6, 12], [3, 5, 10], [5, 10, 20], [9, 12, 16], [12, 16, 20]];
  const triples = [...table, ...validBoundTriples()];
  assert.equal(validBoundTriples().length, 286, "EVERY_TRIPLE_ENUMERATED");
  for (const [lowMax, moderateMax, highMax] of triples) {
    store("risk-scale", scaleWithBands(lowMax, moderateMax, highMax));
    const label = `bands ${lowMax}, ${moderateMax}, ${highMax}`;
    const bands = publishedRiskScale().bands;
    assert.deepEqual(bands.map((band) => band.rating), RISK_RATINGS, `${label}: the four ratings in order`);
    assert.equal(bands[0].minScore, 1, `${label}: Low starts at 1`);
    assert.equal(bands[3].maxScore, 25, `${label}: Critical ends at 25`);
    for (const band of bands) {
      assert.ok(PRODUCTS.includes(band.minScore as never) && PRODUCTS.includes(band.maxScore as never), `${label}: ${band.rating} bounds are products`);
      assert.ok(band.minScore <= band.maxScore, `${label}: ${band.rating} is not empty`);
    }
    for (const likelihood of LIKELIHOODS) for (const consequence of CONSEQUENCES) {
      const product = likelihoodScore(likelihood) * consequenceScore(consequence);
      const holding = bands.filter((band) => band.minScore <= product && product <= band.maxScore);
      assert.equal(holding.length, 1, `${label}: product ${product} in ${holding.length} bands`);
      assert.equal(deriveRating(likelihood, consequence), holding[0].rating, `${label}: ${likelihood} x ${consequence}`);
    }
    for (const product of PRODUCTS) {
      assert.equal(bands.filter((band) => band.minScore <= product && product <= band.maxScore).length, 1, `${label}: product ${product}`);
    }
  }
});

test("the stored appetite derives exception and the executive approver from each authority and carries treatmentExpected (ruling 7; D-14)", () => {
  const appetite = defaultSettingValue("risk-appetite");
  appetite.bands.Moderate = { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 6 };
  appetite.bands.High = { authority: "executive-exception", treatmentExpected: true, reviewIntervalMonths: 3 };
  appetite.bands.Critical = { authority: "executive-exception", treatmentExpected: true, reviewIntervalMonths: 1 };
  store("risk-appetite", appetite);
  assert.deepEqual(riskAppetite(), {
    Low: { authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false },
    Moderate: { authority: "risk-owner-with-executive-approval", reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true, treatmentExpected: true },
    High: { authority: "executive-exception", reviewIntervalMonths: 3, exception: true, executiveApproverRequired: true, treatmentExpected: true },
    Critical: { authority: "executive-exception", reviewIntervalMonths: 1, exception: true, executiveApproverRequired: true, treatmentExpected: true },
  });
  assert.equal(riskAppetite(), riskAppetite(), "THE_SAME_STORED_VALUE_READS_AS_ONE_APPETITE");
  const rows = RISK_RATINGS.map((rating: RiskRating) => [rating, acceptanceAuthority(rating), isException(rating), executiveApproverRequired(rating), treatmentExpected(rating)]);
  assert.deepEqual(rows, [
    ["Low", "risk-owner", false, false, false],
    ["Moderate", "risk-owner-with-executive-approval", false, true, true],
    ["High", "executive-exception", true, true, true],
    ["Critical", "executive-exception", true, true, true],
  ]);
});

test("the default appetite expects treatment for High and Critical only (D-14)", () => {
  assert.deepEqual(RISK_RATINGS.map((rating) => treatmentExpected(rating)), [false, false, true, true]);
});

test("the AI may propose Accept only for Low or Moderate held by the risk owner with no treatment expected: a tightened appetite narrows it, a widened one never widens it (D-14; 12 D-11)", () => {
  assert.equal(acceptProposalAllowed("Low"), true);
  assert.equal(acceptProposalAllowed("Moderate"), true);
  assert.equal(acceptProposalAllowed("High"), false);
  assert.equal(acceptProposalAllowed("Critical"), false);

  const treated = defaultSettingValue("risk-appetite");
  treated.bands.Moderate = { authority: "risk-owner", treatmentExpected: true, reviewIntervalMonths: 12 };
  store("risk-appetite", treated);
  assert.equal(acceptProposalAllowed("Moderate"), false, "TREATMENT_EXPECTED_NARROWS");
  assert.equal(acceptProposalAllowed("Low"), true);

  const approved = defaultSettingValue("risk-appetite");
  approved.bands.Moderate = { authority: "risk-owner-with-executive-approval", treatmentExpected: false, reviewIntervalMonths: 12 };
  store("risk-appetite", approved);
  assert.equal(acceptProposalAllowed("Moderate"), false, "EXECUTIVE_APPROVAL_NARROWS");

  const widened = defaultSettingValue("risk-appetite");
  widened.bands.High = { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12 };
  widened.bands.Critical = { authority: "risk-owner", treatmentExpected: false, reviewIntervalMonths: 12 };
  store("risk-appetite", widened);
  assert.equal(acceptanceAuthority("High"), "risk-owner");
  assert.equal(acceptProposalAllowed("High"), false, "A_WIDENED_HIGH_NEVER_WIDENS_THE_AI");
  assert.equal(acceptProposalAllowed("Critical"), false, "A_WIDENED_CRITICAL_NEVER_WIDENS_THE_AI");
  assert.equal(acceptProposalAllowed("Moderate"), true);

  // An explicit appetite is read over the store.
  assert.equal(acceptProposalAllowed("Moderate", riskAppetite()), true);
  store("risk-appetite", treated);
  assert.equal(acceptProposalAllowed("Moderate", DEFAULT_RISK_APPETITE), true);
});
