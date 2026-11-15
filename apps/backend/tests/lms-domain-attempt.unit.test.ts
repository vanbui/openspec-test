import assert from "node:assert/strict";
import test from "node:test";

import { answerKey, studentTestKey } from "../src/lms/model/attempt";
import { LMS_DATABASE_KEYS } from "../src/lms/model/database-invariants";
import { LmsDomainError } from "../src/lms/model/rules";

const invalid = (error: unknown) => error instanceof LmsDomainError && error.code === "LMS_FIELD_INVALID";

test("pair keys are deterministic", () => {
  assert.equal(studentTestKey("student1", "test1"), "student1:test1");
  assert.equal(studentTestKey("student1", "test1"), studentTestKey("student1", "test1"));
  assert.notEqual(studentTestKey("student1", "test1"), studentTestKey("test1", "student1"));
  assert.equal(answerKey("attempt1", "question1"), "attempt1:question1");
});

test("pair keys reject empty or malformed documentIds", () => {
  for (const [left, right] of [["", "t"], ["s", ""], ["a:b", "t"], ["s", "t t"], ["s".repeat(121), "t"], [undefined, "t"], [1, "t"]]) {
    assert.throws(() => studentTestKey(left as string, right as string), invalid, `${left}/${right}`);
    assert.throws(() => answerKey(left as string, right as string), invalid, `${left}/${right}`);
  }
});

test("the invariant registry declares the four attempt-family keys with the record's index names", () => {
  const byName = new Map(LMS_DATABASE_KEYS.map((key) => [key.name, key]));
  for (const [name, uid, attribute] of [
    ["lms_online_test_attempts_student_test_key_uq", "api::lms-online-test-attempt.lms-online-test-attempt", "studentTestKey"],
    ["lms_online_test_answers_answer_key_uq", "api::lms-online-test-answer.lms-online-test-answer", "answerKey"],
    ["lms_online_test_assignments_student_test_key_uq", "api::lms-online-test-assignment.lms-online-test-assignment", "studentTestKey"],
    ["lms_exam_attempt_tokens_token_hash_uq", "api::lms-exam-attempt-token.lms-exam-attempt-token", "tokenHash"],
  ] as const) {
    assert.deepEqual(byName.get(name), { uid, attributes: [attribute], name });
    assert.ok(Buffer.byteLength(name) <= 63);
  }
});
