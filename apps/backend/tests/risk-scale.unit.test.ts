import assert from "node:assert/strict";
import test from "node:test";

import {
  LIKELIHOODS, CONSEQUENCES, RISK_RATINGS, deriveRating, highestRating, acceptProposalAllowed, isLikelihood, isConsequence, isRiskRating, compareRiskRatings,
  DEFAULT_RISK_APPETITE, riskAppetite, acceptanceAuthority, reviewIntervalMonths, isException, executiveApproverRequired, reviewDateFor,
  type RiskAppetite,
} from "../src/csrm/risk-scale";

/*
 * IN-201 (decision 8): the scale's words and their order are pinned, and every cell of the 5 x 5 grid is written out
 * rather than recomputed from the arrays under test, so a reordered or renamed scale fails here.
 */
test("the scale vocabularies are pinned in order", () => {
  assert.deepEqual(LIKELIHOODS, ["Rare", "Unlikely", "Possible", "Likely", "Almost certain"], "LIKELIHOOD_SCALE_CHANGED");
  assert.deepEqual(CONSEQUENCES, ["Insignificant", "Minor", "Moderate", "Major", "Severe"], "CONSEQUENCE_SCALE_CHANGED");
  assert.deepEqual(RISK_RATINGS, ["Low", "Moderate", "High", "Critical"], "RATING_BANDS_CHANGED");
});

test("the 5 x 5 scale derives every named cell", () => {
  // Rows are likelihoods; columns are Insignificant, Minor, Moderate, Major and Severe.
  const grid: Record<string, readonly string[]> = {
    "Rare": ["Low", "Low", "Low", "Low", "Moderate"],
    "Unlikely": ["Low", "Low", "Moderate", "Moderate", "High"],
    "Possible": ["Low", "Moderate", "Moderate", "High", "High"],
    "Likely": ["Low", "Moderate", "High", "High", "Critical"],
    "Almost certain": ["Moderate", "High", "High", "Critical", "Critical"],
  };
  const consequences = ["Insignificant", "Minor", "Moderate", "Major", "Severe"] as const;
  for (const [likelihood, row] of Object.entries(grid)) {
    for (const [index, consequence] of consequences.entries()) {
      assert.equal(deriveRating(likelihood as never, consequence), row[index], `${likelihood} × ${consequence}`);
    }
  }
  assert.equal(deriveRating("Possible", "Major"), "High");
  assert.equal(deriveRating("Unlikely", "Minor"), "Low");
  assert.equal(deriveRating("Almost certain", "Severe"), "Critical");
});

test("rating order and Accept policy use the same scale", () => {
  assert.equal(highestRating([]), null);
  assert.equal(highestRating(["Low", "High", "Moderate"]), "High");
  assert.equal(compareRiskRatings("Low", "Critical") < 0, true);
  for (const rating of ["Low", "Moderate", "High", "Critical"] as const) {
    assert.equal(isRiskRating(rating), true);
    assert.equal(acceptProposalAllowed(rating), rating === "Low" || rating === "Moderate");
  }
  assert.equal(isLikelihood("High"), false);
  assert.equal(isConsequence("High"), false);
});

/*
 * Phase 17.1 (D-26, D-36, D-58): decision 8's appetite is one configuration point. Every expected value below is
 * written out, never derived from DEFAULT_RISK_APPETITE, so a changed default fails here.
 */
test("the default appetite is decision 8's table, frozen, behind the getter (D-26, D-58)", () => {
  assert.deepEqual(DEFAULT_RISK_APPETITE, {
    Low: { authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false },
    Moderate: { authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false },
    High: { authority: "risk-owner-with-executive-approval", reviewIntervalMonths: 6, exception: false, executiveApproverRequired: true, treatmentExpected: true },
    Critical: { authority: "executive-exception", reviewIntervalMonths: 3, exception: true, executiveApproverRequired: true, treatmentExpected: true },
  }, "APPETITE_DEFAULT_CHANGED");
  assert.equal(Object.isFrozen(DEFAULT_RISK_APPETITE), true);
  for (const rating of ["Low", "Moderate", "High", "Critical"] as const) assert.equal(Object.isFrozen(DEFAULT_RISK_APPETITE[rating]), true, rating);
  assert.equal(riskAppetite(), DEFAULT_RISK_APPETITE);

  const rows = (["Low", "Moderate", "High", "Critical"] as const).map((rating) => [
    rating, acceptanceAuthority(rating), reviewIntervalMonths(rating), isException(rating), executiveApproverRequired(rating),
  ]);
  assert.deepEqual(rows, [
    ["Low", "risk-owner", 12, false, false],
    ["Moderate", "risk-owner", 12, false, false],
    ["High", "risk-owner-with-executive-approval", 6, false, true],
    ["Critical", "executive-exception", 3, true, true],
  ]);
});

test("reviewDateFor adds the rating's interval in UTC calendar months, clamping a missing month end (D-36; Pitfall 5)", () => {
  assert.equal(reviewDateFor("High", "2026-08-31"), "2027-02-28");
  assert.equal(reviewDateFor("Critical", "2026-11-30"), "2027-02-28");
  assert.equal(reviewDateFor("Low", "2028-02-29"), "2029-02-28");
  assert.equal(reviewDateFor("Moderate", "2026-10-01"), "2027-10-01");
  assert.equal(reviewDateFor("Critical", "2027-11-30"), "2028-02-29", "a leap February keeps its 29th");
  assert.throws(() => reviewDateFor("Low", "2026-02-30"), RangeError);
});

test("a custom appetite passed last changes every answer, and never the AI's Accept rule (the Phase 22 seam)", () => {
  const widened: RiskAppetite = {
    ...DEFAULT_RISK_APPETITE,
    High: { authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: false },
    Moderate: { authority: "risk-owner", reviewIntervalMonths: 9, exception: false, executiveApproverRequired: false, treatmentExpected: false },
  };
  assert.equal(acceptanceAuthority("High", widened), "risk-owner");
  assert.equal(executiveApproverRequired("High", widened), false);
  assert.equal(reviewIntervalMonths("Moderate", widened), 9);
  assert.equal(reviewDateFor("High", "2026-08-31", widened), "2027-08-31");
  assert.equal(reviewDateFor("Moderate", "2026-05-31", widened), "2027-02-28");
  assert.equal(isException("Critical", widened), true);
  // Phase 22 (D-14): acceptProposalAllowed reads the appetite passed last, but only to narrow decision 8's Low or
  // Moderate limit: widening the owner's authority never lets the AI propose Accept for High or Critical.
  assert.equal(acceptProposalAllowed.length, 1, "THE_APPETITE_STAYS_OPTIONAL");
  assert.equal(acceptProposalAllowed("High", widened), false);
  assert.equal(acceptProposalAllowed("Critical", widened), false);
  assert.equal(acceptProposalAllowed("Moderate", widened), true);
  const tightened: RiskAppetite = {
    ...DEFAULT_RISK_APPETITE,
    Moderate: { authority: "risk-owner", reviewIntervalMonths: 12, exception: false, executiveApproverRequired: false, treatmentExpected: true },
  };
  assert.equal(acceptProposalAllowed("Moderate", tightened), false, "A_TIGHTENED_APPETITE_NARROWS_THE_AI");
  assert.equal(acceptProposalAllowed("Low", tightened), true);
});
