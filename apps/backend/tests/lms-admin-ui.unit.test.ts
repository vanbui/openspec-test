import assert from "node:assert/strict";
import { test } from "node:test";
import { APPROVE_ACTION, approvalDialogState, approvalMessage, approvalOutcome, approvalSuccessMessage, canApprove, canOffer, canResendPasswordSetup, failureMessage, failureStatus, parseFeatures, parsePasswordSetup, resendMessage } from "../src/admin/lms/decisions";
import { fetchError } from "./helpers/admin-fetch-error";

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

test("failure status and message come from the real FetchError shape", () => {
  const conflict = fetchError(409, "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED: resolve the identity first.");
  assert.equal(failureStatus(conflict), 409);
  assert.equal(failureMessage(conflict), "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED: resolve the identity first.");
  assert.equal(approvalOutcome(failureStatus(conflict) ?? 0), "resolution");
  for (const status of [400, 401, 403, 404, 500, 503]) assert.equal(approvalOutcome(failureStatus(fetchError(status)) ?? 0), "failure");
  assert.equal(failureMessage(fetchError(400)), undefined);
  assert.equal(failureMessage(fetchError(400, "   ")), undefined);
  // Fallback only when the error carries no status of its own.
  assert.equal(failureStatus({ response: { status: 409 } }), 409);
  assert.equal(failureStatus(Object.assign(new Error("x"), { status: 503, response: { status: 409 } })), 503);
  for (const value of [null, undefined, "409", 409, {}, { status: "409" }, { status: 99 }, { status: 600 }, { status: 409.5 }, { response: { status: Number.NaN } }]) {
    assert.equal(failureStatus(value), undefined);
  }
  for (const value of [null, {}, { response: { data: { error: { message: 7 } } } }]) assert.equal(failureMessage(value), undefined);
});

test("the approval dialog opens only from idle and closing never leaves saving or an outcome", () => {
  assert.equal(approvalDialogState("idle", true), "confirm");
  assert.equal(approvalDialogState("confirm", false), "idle");
  for (const state of ["saving", "success", "resolution", "failure"] as const) {
    assert.equal(approvalDialogState(state, false), state);
    assert.equal(approvalDialogState(state, true), state);
  }
});

test("approval and resend messages follow the password-setup outcome (amendment 1)", () => {
  assert.equal(approvalSuccessMessage("sent"), "Approved. A password setup email was sent.");
  assert.equal(approvalSuccessMessage("failed"), "Approved, but the password setup email could not be sent. Use Resend password email.");
  assert.equal(approvalSuccessMessage("not-configured"), "Enrolment approved. No password setup email is sent in this environment.");
  assert.equal(approvalSuccessMessage(undefined), approvalMessage("success"));
  assert.equal(resendMessage("sent"), "A password setup email was sent.");
  assert.equal(resendMessage("failed"), "The password setup email could not be sent. Try again in a minute.");
  assert.equal(resendMessage("not-configured"), "No password setup email is sent in this environment.");
  for (const outcome of ["sent", "failed", "not-configured"] as const) assert.equal(parsePasswordSetup({ data: { passwordSetup: outcome } }), outcome);
  for (const value of [null, {}, { data: {} }, { data: { passwordSetup: "other" } }]) assert.equal(parsePasswordSetup(value), undefined);
  const conflict = fetchError(409, "A password setup email was sent less than a minute ago. Try again shortly.");
  assert.equal(failureMessage(conflict), "A password setup email was sent less than a minute ago. Try again shortly.");
});

test("resend is offered only for an approved saved enrolment with the server-reported approve action", () => {
  const features = parseFeatures({ data: { enabled: true, actions: [APPROVE_ACTION] } });
  const model = "api::lms-enrolment.lms-enrolment", id = "a".repeat(24);
  assert.equal(canResendPasswordSetup(model, id, "APPROVED", features), true);
  for (const [m, d, status, f] of [[model, id, "PENDING", features], [model, id, "REJECTED", features], [model, undefined, "APPROVED", features],
    ["api::other.other", id, "APPROVED", features], [model, id, "APPROVED", null], [model, id, "APPROVED", parseFeatures({ data: { enabled: true, actions: [] } })]] as const) {
    assert.equal(canResendPasswordSetup(m, d, status, f), false);
  }
});
