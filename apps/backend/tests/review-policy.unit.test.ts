import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_REVIEW_POLICY, REVIEW_POLICY_THRESHOLDS, peerApprovalRequirement, reviewPolicy, type ReviewPolicy } from "../src/csrm/review-policy";

/*
 * Phase 17.1 (D-11; decision 17): the peer-review threshold is one configuration point, read through reviewPolicy()
 * and peerApprovalRequirement, never inlined. Expected values are literals.
 */

const critical: ReviewPolicy = { peerApproval: "critical" };
const high: ReviewPolicy = { peerApproval: "high" };
const all: ReviewPolicy = { peerApproval: "all" };
const off: ReviewPolicy = { peerApproval: "off" };

const lowAndCritical = [
  { riskNumber: "RSK-0001", residualRating: "Low" },
  { riskNumber: "RSK-0002", residualRating: "Critical" },
] as const;
const highOnly = [{ riskNumber: "RSK-0003", residualRating: "High" }] as const;
const lowOnly = [{ riskNumber: "RSK-0004", residualRating: "Low" }] as const;

test("the thresholds and the default are pinned, frozen and behind the getter", () => {
  assert.deepEqual(REVIEW_POLICY_THRESHOLDS, ["critical", "high", "all", "off"]);
  assert.deepEqual(DEFAULT_REVIEW_POLICY, { peerApproval: "critical" });
  assert.equal(DEFAULT_REVIEW_POLICY.peerApproval, "critical");
  assert.equal(Object.isFrozen(DEFAULT_REVIEW_POLICY), true);
  assert.equal(reviewPolicy(), DEFAULT_REVIEW_POLICY);
});

test("critical (the default) requires peer approval when any active residual rating is Critical", () => {
  assert.deepEqual(peerApprovalRequirement(lowAndCritical), { required: true, reason: { threshold: "critical", riskNumbers: ["RSK-0002"] } });
  assert.deepEqual(peerApprovalRequirement(lowAndCritical, critical), { required: true, reason: { threshold: "critical", riskNumbers: ["RSK-0002"] } });
  assert.deepEqual(peerApprovalRequirement(highOnly), { required: false, reason: { threshold: "critical", riskNumbers: [] } });
  assert.deepEqual(peerApprovalRequirement([]), { required: false, reason: { threshold: "critical", riskNumbers: [] } });
});

test("high means High or Critical; all means any active risk; off never", () => {
  assert.deepEqual(peerApprovalRequirement(highOnly, high), { required: true, reason: { threshold: "high", riskNumbers: ["RSK-0003"] } });
  assert.deepEqual(peerApprovalRequirement(lowAndCritical, high), { required: true, reason: { threshold: "high", riskNumbers: ["RSK-0002"] } });
  assert.deepEqual(peerApprovalRequirement(lowOnly, high), { required: false, reason: { threshold: "high", riskNumbers: [] } });
  assert.deepEqual(peerApprovalRequirement(lowOnly, all), { required: true, reason: { threshold: "all", riskNumbers: ["RSK-0004"] } });
  assert.deepEqual(peerApprovalRequirement([{ riskNumber: "RSK-0005", residualRating: null }], all), { required: true, reason: { threshold: "all", riskNumbers: ["RSK-0005"] } });
  assert.deepEqual(peerApprovalRequirement([], all), { required: false, reason: { threshold: "all", riskNumbers: [] } });
  for (const risks of [lowAndCritical, highOnly, lowOnly]) {
    assert.deepEqual(peerApprovalRequirement(risks, off), { required: false, reason: { threshold: "off", riskNumbers: [] } });
  }
});

test("an unknown threshold is refused loudly rather than read as off", () => {
  assert.throws(() => peerApprovalRequirement(lowAndCritical, { peerApproval: "sometimes" } as unknown as ReviewPolicy), RangeError);
});

test("18-REVIEW BS-02: a stored residual rating reads through readScaleValue, so a case or space variant of Critical requires peer approval", () => {
  const variant = [{ riskNumber: "RSK-0009", residualRating: " critical" }];
  assert.deepEqual(peerApprovalRequirement(variant), { required: true, reason: { threshold: "critical", riskNumbers: ["RSK-0009"] } }, "A_CRITICAL_VARIANT_NEEDS_NO_PEER_APPROVAL");
  assert.equal(peerApprovalRequirement([{ riskNumber: "RSK-0010", residualRating: "high" }], { peerApproval: "high" }).required, true, "A_HIGH_VARIANT_NEEDS_NO_PEER_APPROVAL");
  assert.equal(peerApprovalRequirement([{ riskNumber: "RSK-0011", residualRating: "Extreme" }], { peerApproval: "high" }).required, false, "AN_OFF_SCALE_RATING_MET_HIGH");
});
