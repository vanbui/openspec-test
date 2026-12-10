import assert from "node:assert/strict";
import test from "node:test";

import { mapDecisionToRiskFields, nextReviewDateAtRelease } from "../src/csrm/acceptance/release-mapping";
import { defaultSettingValue } from "../src/csrm/configuration/configuration-settings";
import { replaceStoredSetting, resetConfigurationStore } from "../src/csrm/configuration/configuration-store";
import { DEFAULT_RISK_APPETITE, riskAppetite, type RiskAppetite } from "../src/csrm/risk-scale";

/*
 * Phase 17.1 (D-36, D-43, D-44; G-13; research "Review dates and the time zone", Pitfall 5): what release and close
 * writes to each active risk from its valid decision, and the assessment's next review date. Literals only.
 */

const accept = {
  choice: "Accept" as const,
  rationale: "Exposure is small and monitored; treatment is not practicable this year.",
  treatmentPlan: null,
  treatmentOwnerId: null,
  treatmentResolveDate: null,
  reviewDate: "2027-11-08",
};

const treat = {
  choice: "Treat" as const,
  rationale: null,
  treatmentPlan: "Enforce multi-factor authentication on the payroll console.",
  treatmentOwnerId: "user-riley",
  treatmentResolveDate: "2027-03-31",
  reviewDate: "2027-11-08",
};

test("Accept on Moderate: the rationale as the plan, the treatment fields cleared, no exemption (D-43)", () => {
  assert.deepEqual(mapDecisionToRiskFields({ decision: accept, rating: "Moderate", appetite: DEFAULT_RISK_APPETITE }), {
    treatmentAction: "Accept",
    treatmentPlan: "Exposure is small and monitored; treatment is not practicable this year.",
    treatmentOwner: null,
    treatmentResolveDate: null,
    treatmentStatus: null,
    isExempted: false,
    exemptionReviewDate: null,
  });
});

test("Treat on Low: plan, owner and resolve date from the decision, starting Not Started", () => {
  assert.deepEqual(mapDecisionToRiskFields({ decision: treat, rating: "Low", appetite: DEFAULT_RISK_APPETITE }), {
    treatmentAction: "Treat",
    treatmentPlan: "Enforce multi-factor authentication on the payroll console.",
    treatmentOwner: "user-riley",
    treatmentResolveDate: "2027-03-31",
    treatmentStatus: "Not Started",
    isExempted: false,
    exemptionReviewDate: null,
  });
});

test("Critical, either choice, is a time-limited exception at the review date's UTC midnight (D-36, D-43; Pitfall 5)", () => {
  assert.deepEqual(mapDecisionToRiskFields({ decision: { ...treat, reviewDate: "2027-01-31" }, rating: "Critical", appetite: DEFAULT_RISK_APPETITE }), {
    treatmentAction: "Treat",
    treatmentPlan: "Enforce multi-factor authentication on the payroll console.",
    treatmentOwner: "user-riley",
    treatmentResolveDate: "2027-03-31",
    treatmentStatus: "Not Started",
    isExempted: true,
    exemptionReviewDate: "2027-01-31T00:00:00.000Z",
  });
  const accepted = mapDecisionToRiskFields({ decision: { ...accept, reviewDate: "2027-02-28" }, rating: "Critical", appetite: DEFAULT_RISK_APPETITE });
  assert.equal(accepted.isExempted, true);
  assert.equal(accepted.exemptionReviewDate, "2027-02-28T00:00:00.000Z");
  assert.equal(mapDecisionToRiskFields({ decision: treat, rating: "High", appetite: DEFAULT_RISK_APPETITE }).isExempted, false);
});

test("the exception rule comes from the appetite passed last", () => {
  const highException: RiskAppetite = { ...DEFAULT_RISK_APPETITE, High: { ...DEFAULT_RISK_APPETITE.High, exception: true } };
  assert.equal(mapDecisionToRiskFields({ decision: { ...treat, reviewDate: "2027-05-08" }, rating: "High", appetite: highException }).exemptionReviewDate, "2027-05-08T00:00:00.000Z");
});

/*
 * Phase 22 (22-07; D-11; ruling 10; G-B11): release writes the exception flag of the closing round's criteria snapshot.
 * The appetite is required, so a mapping can never fall back to the Admin's later change, which sits in the store here.
 */
test("the exception flag follows the appetite passed (the closing round's snapshot), never the store's, and the appetite is required (D-11; ruling 10)", (t) => {
  t.after(() => resetConfigurationStore());
  const stored = defaultSettingValue("risk-appetite");
  stored.bands.Critical = { authority: "risk-owner-with-executive-approval", treatmentExpected: true, reviewIntervalMonths: 3 };
  replaceStoredSetting({ key: "risk-appetite", value: stored, version: 1, changedAt: "2026-12-06T00:00:00.000Z", changedBy: null });
  assert.equal(riskAppetite().Critical.exception, false, "THE_STORE_HOLDS_THE_CHANGE");
  const snapshot = mapDecisionToRiskFields({ decision: { ...accept, reviewDate: "2027-02-28" }, rating: "Critical", appetite: DEFAULT_RISK_APPETITE });
  assert.deepEqual([snapshot.isExempted, snapshot.exemptionReviewDate], [true, "2027-02-28T00:00:00.000Z"], "THE_SNAPSHOT_GOVERNS");
  const current = mapDecisionToRiskFields({ decision: { ...accept, reviewDate: "2027-02-28" }, rating: "Critical", appetite: riskAppetite() });
  assert.deepEqual([current.isExempted, current.exemptionReviewDate], [false, null], "THE_CURRENT_APPETITE_WHEN_PASSED");
  // @ts-expect-error the appetite is required: a mapping without it would read the store.
  assert.throws(() => mapDecisionToRiskFields({ decision: accept, rating: "Critical" }), TypeError);
});

test("a decision missing what its choice needs is refused, never written partially", () => {
  assert.throws(() => mapDecisionToRiskFields({ decision: { ...accept, rationale: "  " }, rating: "Low", appetite: DEFAULT_RISK_APPETITE }), RangeError);
  assert.throws(() => mapDecisionToRiskFields({ decision: { ...treat, treatmentPlan: null }, rating: "Low", appetite: DEFAULT_RISK_APPETITE }), RangeError);
  assert.throws(() => mapDecisionToRiskFields({ decision: { ...treat, treatmentOwnerId: null }, rating: "Low", appetite: DEFAULT_RISK_APPETITE }), RangeError);
  assert.throws(() => mapDecisionToRiskFields({ decision: { ...treat, treatmentResolveDate: "2027-02-30" }, rating: "Low", appetite: DEFAULT_RISK_APPETITE }), RangeError);
  assert.throws(() => mapDecisionToRiskFields({ decision: { ...treat, reviewDate: null }, rating: "Critical", appetite: DEFAULT_RISK_APPETITE }), RangeError);
});

test("nextReviewDateAtRelease is the earlier of the analyst's date and the earliest review date (G-13)", () => {
  assert.equal(nextReviewDateAtRelease({ analystNextReviewDate: "2027-03-01", reviewDates: ["2027-10-01", "2027-04-01"] }), "2027-03-01");
  assert.equal(nextReviewDateAtRelease({ analystNextReviewDate: null, reviewDates: ["2027-10-01", "2027-04-01"] }), "2027-04-01");
  assert.equal(nextReviewDateAtRelease({ analystNextReviewDate: "2027-12-31", reviewDates: ["2027-10-01", "2027-04-01"] }), "2027-04-01");
  assert.equal(nextReviewDateAtRelease({ analystNextReviewDate: "2027-03-01", reviewDates: [] }), "2027-03-01");
  assert.equal(nextReviewDateAtRelease({ analystNextReviewDate: null, reviewDates: [] }), null);
});
