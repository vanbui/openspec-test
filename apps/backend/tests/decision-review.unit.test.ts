import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  DECISION_REVIEW_STATES,
  decisionReviewApplicableSql,
  decisionReviewDate,
  decisionReviewOpensOn,
  decisionReviewers,
  decisionReviewState,
  isDecisionReviewApplicable,
  nextDecisionReviewDate,
  type DecisionReviewFacts,
} from "../src/csrm/treatment/decision-review";
import { addUtcDays, addUtcMonths } from "../src/csrm/insights/utc-date";
import { RISK_RATINGS, reviewIntervalMonths } from "../src/csrm/risk-scale";
import { reminderLeadDays } from "../src/csrm/reminders/reminder-policy";

/*
 * 20-02 Task 2 (D-17; record 1, "Decision Reviews"): a review date read from its three sources, the review state in
 * its fixed order, the reviewer by the current residual rating through 17.1 D-58's configuration point, and the next
 * date by the appetite's interval.
 */

const TODAY = "2026-10-01";
const LEAD = 7;

function facts(overrides: Partial<DecisionReviewFacts> = {}): DecisionReviewFacts {
  return {
    released: true,
    closureDate: null,
    treatmentAction: "Accept",
    isExempted: false,
    reviewDate: "2026-12-01",
    outcome: null,
    reviewerMissing: false,
    ...overrides,
  };
}

test("the state vocabulary is record 1's, in the order the rule checks it", () => {
  assert.deepEqual([...DECISION_REVIEW_STATES], ["not-applicable", "not-confirmed", "reviewer-missing", "overdue", "due", "due-soon", "later"]);
});

test("review date: the column wins", () => {
  assert.equal(decisionReviewDate({
    decisionReviewDate: "2027-01-15", completingActReviewDate: "2026-12-01", isExempted: true,
    exemptionReviewDate: "2027-03-11T13:00:00.000Z", hasDecisionRows: false,
  }), "2027-01-15");
});

test("review date: else the latest completing act's date", () => {
  assert.equal(decisionReviewDate({
    decisionReviewDate: null, completingActReviewDate: "2026-12-01", isExempted: true,
    exemptionReviewDate: "2027-03-11T13:00:00.000Z", hasDecisionRows: true,
  }), "2026-12-01");
});

test("review date: else a v1 exception's exemptionReviewDate, read as its UTC date", () => {
  assert.equal(decisionReviewDate({
    decisionReviewDate: null, completingActReviewDate: null, isExempted: true,
    exemptionReviewDate: "2027-03-11T13:00:00.000Z", hasDecisionRows: false,
  }), "2027-03-11");
  assert.equal(decisionReviewDate({
    decisionReviewDate: null, completingActReviewDate: null, isExempted: true,
    exemptionReviewDate: new Date("2027-03-11T23:59:59.000Z"), hasDecisionRows: false,
  }), "2027-03-11");
});

test("review date: else null (no exception, decision rows without a date, or no exemption date)", () => {
  assert.equal(decisionReviewDate({ decisionReviewDate: null, completingActReviewDate: null, isExempted: false, exemptionReviewDate: "2027-03-11T13:00:00.000Z", hasDecisionRows: false }), null);
  assert.equal(decisionReviewDate({ decisionReviewDate: null, completingActReviewDate: null, isExempted: true, exemptionReviewDate: "2027-03-11T13:00:00.000Z", hasDecisionRows: true }), null);
  assert.equal(decisionReviewDate({ decisionReviewDate: null, completingActReviewDate: null, isExempted: true, exemptionReviewDate: null, hasDecisionRows: false }), null);
  assert.equal(decisionReviewDate({ decisionReviewDate: null, completingActReviewDate: null, isExempted: true, exemptionReviewDate: "not a date", hasDecisionRows: false }), null);
});

test("applicability: released, open, Accept or exempted, with a date", () => {
  assert.equal(isDecisionReviewApplicable({ released: true, closureDate: null, treatmentAction: "Accept", isExempted: false, reviewDate: "2026-12-01" }), true);
  assert.equal(isDecisionReviewApplicable({ released: true, closureDate: null, treatmentAction: "Treat", isExempted: true, reviewDate: "2026-12-01" }), true);
  assert.equal(isDecisionReviewApplicable({ released: true, closureDate: null, treatmentAction: "Treat", isExempted: false, reviewDate: "2026-12-01" }), false);
  assert.equal(isDecisionReviewApplicable({ released: true, closureDate: "2026-09-01", treatmentAction: "Accept", isExempted: false, reviewDate: "2026-12-01" }), false);
  assert.equal(isDecisionReviewApplicable({ released: false, closureDate: null, treatmentAction: "Accept", isExempted: false, reviewDate: "2026-12-01" }), false);
  assert.equal(isDecisionReviewApplicable({ released: true, closureDate: null, treatmentAction: "Accept", isExempted: false, reviewDate: null }), false);
});

test("state at today 2026-10-01 with a lead of 7: due-soon, due, overdue and later by the date", () => {
  assert.equal(decisionReviewState(facts({ reviewDate: "2026-10-08" }), TODAY, LEAD), "due-soon");
  assert.equal(decisionReviewState(facts({ reviewDate: "2026-10-02" }), TODAY, LEAD), "due-soon");
  assert.equal(decisionReviewState(facts({ reviewDate: "2026-10-01" }), TODAY, LEAD), "due");
  assert.equal(decisionReviewState(facts({ reviewDate: "2026-09-30" }), TODAY, LEAD), "overdue");
  assert.equal(decisionReviewState(facts({ reviewDate: "2026-10-09" }), TODAY, LEAD), "later");
});

test("state: not-confirmed comes before any date state, and reviewer-missing after it", () => {
  assert.equal(decisionReviewState(facts({ reviewDate: "2026-09-01", outcome: "not-confirmed" }), TODAY, LEAD), "not-confirmed");
  assert.equal(decisionReviewState(facts({ reviewDate: "2027-09-01", outcome: "not-confirmed", reviewerMissing: true }), TODAY, LEAD), "not-confirmed");
  assert.equal(decisionReviewState(facts({ reviewDate: "2027-09-01", reviewerMissing: true }), TODAY, LEAD), "reviewer-missing");
  assert.equal(decisionReviewState(facts({ reviewDate: "2026-09-01", outcome: "confirmed" }), TODAY, LEAD), "overdue");
});

test("state: a High risk with no eligible approver reads reviewer-missing", () => {
  const reviewers = decisionReviewers({ residualRating: "High", riskOwner: "user-alice", executiveApprover: null, eligible: () => true });
  assert.equal(decisionReviewState(facts({ reviewerMissing: reviewers.missing }), TODAY, LEAD), "reviewer-missing");
});

test("state: a closed risk or a Treat risk without an exception is not-applicable", () => {
  assert.equal(decisionReviewState(facts({ closureDate: "2026-09-20", outcome: "not-confirmed" }), TODAY, LEAD), "not-applicable");
  assert.equal(decisionReviewState(facts({ treatmentAction: "Treat" }), TODAY, LEAD), "not-applicable");
  assert.equal(decisionReviewState(facts({ treatmentAction: "Treat", isExempted: true }), TODAY, LEAD), "later");
  assert.equal(decisionReviewState(facts({ reviewDate: null }), TODAY, LEAD), "not-applicable");
});

test("state: the lead defaults to the reminder policy's, and today must be a UTC date", () => {
  const opens = addUtcDays("2026-12-01", -reminderLeadDays());
  assert.equal(decisionReviewState(facts(), opens), "due-soon");
  assert.equal(decisionReviewState(facts(), addUtcDays(opens, -1)), "later");
  assert.throws(() => decisionReviewState(facts(), "2026-10-1", LEAD), RangeError);
  assert.throws(() => decisionReviewState(facts(), TODAY, -1), RangeError);
});

test("reviewers: Moderate needs the risk owner, and a named eligible approver may stand for them", () => {
  const eligible = (id: string) => id !== "user-gone";
  assert.deepEqual(
    decisionReviewers({ residualRating: "Moderate", riskOwner: "user-alice", executiveApprover: "user-bob", eligible }),
    { required: "risk-owner", allowed: ["user-alice", "user-bob"], missing: false },
  );
  assert.deepEqual(
    decisionReviewers({ residualRating: "Low", riskOwner: "user-alice", executiveApprover: null, eligible }),
    { required: "risk-owner", allowed: ["user-alice"], missing: false },
  );
  assert.deepEqual(
    decisionReviewers({ residualRating: "Moderate", riskOwner: "user-alice", executiveApprover: "user-gone", eligible }),
    { required: "risk-owner", allowed: ["user-alice"], missing: false },
  );
});

/*
 * 20-review WT-02 (pilot ruling 6): the web keeps its own copy of this rule (treatment-domain.ts's decisionReviewerOf),
 * so both sides read one fixture. Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend.
 */
const REVIEWER_PARITY = JSON.parse(readFileSync(path.resolve(__dirname, "../../../tests/fixtures/decision-reviewer-parity.json"), "utf8")) as {
  cases: Array<{ rating: string; reviewerPart: "risk-owner" | "executive-approver" }>;
};

test("WT-02: every rating's reviewer equals the shared fixture the web's decisionReviewerOf reads (pilot ruling 6)", () => {
  assert.deepEqual(REVIEWER_PARITY.cases.map((entry) => entry.rating), [...RISK_RATINGS], "PARITY_FIXTURE_NOT_EVERY_RATING");
  for (const entry of REVIEWER_PARITY.cases) {
    const reviewers = decisionReviewers({ residualRating: entry.rating as (typeof RISK_RATINGS)[number], riskOwner: "user-alice", executiveApprover: "user-bob", eligible: () => true });
    assert.equal(reviewers.required, entry.reviewerPart, `REVIEWER_PART_${entry.rating}`);
    assert.equal(reviewers.allowed[0], entry.reviewerPart === "risk-owner" ? "user-alice" : "user-bob", `REVIEWER_FIRST_${entry.rating}`);
  }
});

test("reviewers: High needs the executive approver alone", () => {
  assert.deepEqual(
    decisionReviewers({ residualRating: "High", riskOwner: "user-alice", executiveApprover: "user-bob", eligible: () => true }),
    { required: "executive-approver", allowed: ["user-bob"], missing: false },
  );
  assert.deepEqual(
    decisionReviewers({ residualRating: "Critical", riskOwner: "user-alice", executiveApprover: "user-bob", eligible: () => true }),
    { required: "executive-approver", allowed: ["user-bob"], missing: false },
  );
});

test("reviewers: High with an inactive approver, or none named, is missing", () => {
  assert.deepEqual(
    decisionReviewers({ residualRating: "High", riskOwner: "user-alice", executiveApprover: "user-bob", eligible: (id) => id !== "user-bob" }),
    { required: "executive-approver", allowed: [], missing: true },
  );
  assert.deepEqual(
    decisionReviewers({ residualRating: "Critical", riskOwner: "user-alice", executiveApprover: null, eligible: () => true }),
    { required: "executive-approver", allowed: [], missing: true },
  );
  assert.deepEqual(
    decisionReviewers({ residualRating: "Low", riskOwner: null, executiveApprover: null, eligible: () => true }),
    { required: "risk-owner", allowed: [], missing: true },
  );
});

test("reviewers: one person named twice is listed once", () => {
  assert.deepEqual(
    decisionReviewers({ residualRating: "Low", riskOwner: "user-alice", executiveApprover: "user-alice", eligible: () => true }).allowed,
    ["user-alice"],
  );
});

test("next date: today plus the appetite's interval for the current rating", () => {
  const seen = new Set<string>();
  for (const rating of RISK_RATINGS) {
    const next = nextDecisionReviewDate(TODAY, rating);
    assert.equal(next, addUtcMonths(TODAY, reviewIntervalMonths(rating)), rating);
    seen.add(`${rating}:${next}`);
  }
  assert.notEqual(nextDecisionReviewDate(TODAY, "Moderate"), nextDecisionReviewDate(TODAY, "High"));
  assert.notEqual(nextDecisionReviewDate(TODAY, "High"), nextDecisionReviewDate(TODAY, "Critical"));
  assert.equal(seen.size, RISK_RATINGS.length);
  assert.throws(() => nextDecisionReviewDate("2026-10-1", "Low"), RangeError);
});

test("the review opens the lead's days before its date", () => {
  assert.equal(decisionReviewOpensOn("2026-10-08", LEAD), "2026-10-01");
  assert.equal(decisionReviewOpensOn("2026-10-08", 0), "2026-10-08");
  assert.equal(decisionReviewOpensOn("2026-10-08"), addUtcDays("2026-10-08", -reminderLeadDays()));
});

test("applicability: a risk withdrawn before its assessment's release has no review (BT-05)", () => {
  const facts = { released: true, closureDate: null, treatmentAction: "Accept", isExempted: false, reviewDate: "2026-12-01" };
  assert.equal(isDecisionReviewApplicable(facts), true);
  assert.equal(isDecisionReviewApplicable({ ...facts, withdrawn: false }), true);
  assert.equal(isDecisionReviewApplicable({ ...facts, withdrawn: true }), false);
  assert.match(decisionReviewApplicableSql("sqlite"), /r\.withdrawn_at IS NULL/u);
});
