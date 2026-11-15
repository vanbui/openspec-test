import assert from "node:assert/strict";
import { test } from "node:test";
import { APPROVE_ACTION, approvalMessage, approvalOutcome, canApprove, canOffer, parseFeatures } from "../src/admin/lms/decisions";

test("features fail closed until the server returns an enabled action list", () => {
  for (const value of [undefined, null, {}, { data: { enabled: false, actions: [APPROVE_ACTION] } }, { data: { enabled: true, actions: [4] } }]) assert.equal(parseFeatures(value), null);
  assert.equal(canOffer(null, APPROVE_ACTION), false);
  assert.equal(canOffer(parseFeatures({ data: { enabled: true, actions: [] } }), APPROVE_ACTION), false);
  assert.equal(canOffer(parseFeatures({ data: { enabled: true, actions: [APPROVE_ACTION] } }), APPROVE_ACTION), true);
});
test("approval requires a pending saved enrolment and the server-reported permission", () => {
  const features = parseFeatures({ data: { enabled: true, actions: [APPROVE_ACTION] } });
  assert.equal(canApprove("api::lms-enrolment.lms-enrolment", "saved", "PENDING", features), true);
  for (const [model, id, status, enabled] of [
    ["api::csrm-risk.csrm-risk", "saved", "PENDING", features],
    ["api::lms-enrolment.lms-enrolment", undefined, "PENDING", features],
    ["api::lms-enrolment.lms-enrolment", "saved", "APPROVED", features],
    ["api::lms-enrolment.lms-enrolment", "saved", "PENDING", null],
  ] as const) assert.equal(canApprove(model, id, status, enabled), false);
});
test("approval outcomes distinguish success, conflict resolution and generic failure", () => {
  assert.equal(approvalOutcome(200), "success"); assert.equal(approvalOutcome(409), "resolution");
  for (const status of [0, 400, 401, 403, 404, 500, 503]) assert.equal(approvalOutcome(status), "failure");
  assert.match(approvalMessage("success"), /Student access/);
  assert.match(approvalMessage("resolution"), /administrator resolution/);
  assert.match(approvalMessage("failure"), /Check the enrolment/);
});
