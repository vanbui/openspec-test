import assert from "node:assert/strict";
import test from "node:test";

import { insideLmsEventAppend, validateLmsEvent } from "../src/lms/audit/event-log";
import { LMS_DATABASE_KEYS } from "../src/lms/model/database-invariants";
import { assertEventSubjectPair, refuseImportPreviewWrite, assertEnrolmentUnapproved, assertEventLogWrite, assertLearnerProfileFields } from "../src/lms/model/people";
import { LmsDomainError } from "../src/lms/model/rules";

const code = (expected: string) => (error: unknown) => error instanceof LmsDomainError && error.code === expected;

test("points below 0 or not an integer are refused", () => {
  for (const points of [-1, 1.5, "3", null]) assert.throws(() => assertLearnerProfileFields({ points }), code("LMS_FIELD_INVALID"), String(points));
  for (const points of [0, 12]) assertLearnerProfileFields({ points });
});

test("profile enumerations accept only the record's values", () => {
  assertLearnerProfileFields({ gender: "NON_BINARY", daySchoolLevel: "Y12", enrolmentSource: "ENROL" });
  assertLearnerProfileFields({ gender: null, daySchoolLevel: null });
  for (const data of [{ gender: "male" }, { daySchoolLevel: "Y13" }, { daySchoolLevel: "Y0" }, { enrolmentSource: "manual" }, { enrolmentSource: null }]) {
    assert.throws(() => assertLearnerProfileFields(data), code("LMS_FIELD_INVALID"), JSON.stringify(data));
  }
});

test("an enrolment that leaves PENDING or links a provisioned user is refused", () => {
  assertEnrolmentUnapproved({}, []);
  assertEnrolmentUnapproved({ enrolmentStatus: "PENDING" }, []);
  for (const status of ["APPROVED", "REJECTED", "pending", null]) {
    assert.throws(() => assertEnrolmentUnapproved({ enrolmentStatus: status }, []), code("LMS_ENROLMENT_TRANSITION_FORBIDDEN"), String(status));
  }
  assert.throws(() => assertEnrolmentUnapproved({}, ["user1"]), code("LMS_ENROLMENT_TRANSITION_FORBIDDEN"));
});

test("the event log admits only a trusted create", () => {
  assertEventLogWrite("create", true);
  assert.throws(() => assertEventLogWrite("create", false), code("LMS_EVENT_LOG_APPEND_ONLY"));
  for (const action of ["update", "delete", "clone", "publish", "createMany"]) {
    assert.throws(() => assertEventLogWrite(action, true), code("LMS_EVENT_LOG_APPEND_ONLY"), action);
  }
});

test("no caller is inside the trusted append context", () => {
  assert.equal(insideLmsEventAppend(), false);
});

test("event validation normalises the record's shape", () => {
  const valid = validateLmsEvent({ eventType: "e", occurredAt: new Date("2026-06-01T09:00:00Z"), userDocumentId: "u1", sourceType: "s", dedupeKey: "k", payload: { a: 1 } });
  assert.equal(valid.occurredAt, "2026-06-01T09:00:00.000Z");
  assert.equal(valid.schemaVersion, 1);
  assert.equal(valid.actorDocumentId, null);
  assert.deepEqual(valid.payload, { a: 1 });
  assert.throws(() => validateLmsEvent({ eventType: "e", occurredAt: "x", userDocumentId: "u1", sourceType: "s", dedupeKey: "k", payload: {} }), code("LMS_FIELD_INVALID"));
});

test("the invariant registry declares the profile link key and the event dedupe key", () => {
  const byName = new Map(LMS_DATABASE_KEYS.map((key) => [key.name, key]));
  assert.deepEqual(byName.get("lms_learner_profiles_user_uq"), { uid: "api::lms-learner-profile.lms-learner-profile", attributes: ["idamboxUser"], name: "lms_learner_profiles_user_uq", link: true });
  assert.deepEqual(byName.get("lms_event_logs_dedupe_key_uq"), { uid: "api::lms-event-log.lms-event-log", attributes: ["dedupeKey"], name: "lms_event_logs_dedupe_key_uq" });
});


test("audit subject is nullable only as a pair; preview has no general write authority", () => {
  assertEventSubjectPair({userId: null, userDocumentId: null});
  assertEventSubjectPair({userId: 1, userDocumentId: "learner"});
  for (const data of [{userId: 1, userDocumentId: null}, {userId: null, userDocumentId: "learner"}]) assert.throws(() => assertEventSubjectPair(data), code("LMS_FIELD_INVALID"));
  assert.throws(refuseImportPreviewWrite, code("LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN"));
  const event = {eventType: "CLASS_CREATED", occurredAt: new Date(), userDocumentId: null, sourceType: "class", dedupeKey: "class:key", payload: {targetLabel: "Class"}};
  assert.throws(() => validateLmsEvent(event), code("LMS_FIELD_INVALID"));
  const valid = {...event, schemaVersion: 2, actorDocumentId: "actor", actorRole: "LMS Administrator", targetType: "class", targetDocumentId: "c".repeat(24)};
  assert.equal(validateLmsEvent(valid).userDocumentId, null);
  for (const extra of [{actorDocumentId: null}, {targetType: "arbitrary"}, {payload: {targetLabel: "x".repeat(201)}}, {correlationId: "bad"}]) assert.throws(() => validateLmsEvent({...valid, ...extra}), code("LMS_FIELD_INVALID"));
});
