import assert from "node:assert/strict";
import { test } from "node:test";
import { claimPasswordSetupAttempt, passwordSetupAttemptAvailable, setPasswordSetupClockForTests, readPasswordSetupLifespanHours } from "../src/lms/enrolment/password-setup";

const MESSAGE = "LMS_PASSWORD_SETUP_LIFESPAN_HOURS must be an integer from 1 to 168.";

test("the password-setup lifespan is 72 hours by default and 1 to 168 hours otherwise, refused by name only", () => {
  assert.equal(readPasswordSetupLifespanHours({}), 72);
  assert.equal(readPasswordSetupLifespanHours({ LMS_PASSWORD_SETUP_LIFESPAN_HOURS: "1" }), 1);
  assert.equal(readPasswordSetupLifespanHours({ LMS_PASSWORD_SETUP_LIFESPAN_HOURS: "168" }), 168);
  for (const value of ["0", "169", "1.5", " 72", "abc", "", "072", "-1"]) {
    // The fixed message names the setting and never carries the configured value.
    assert.throws(() => readPasswordSetupLifespanHours({ LMS_PASSWORD_SETUP_LIFESPAN_HOURS: value }), { message: MESSAGE }, value);
  }
});

test("availability does not reserve a send; the committed attempt expires at one minute", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  let now = 1_000;
  try {
    setPasswordSetupClockForTests(() => now);
    assert.equal(passwordSetupAttemptAvailable("test-enrolment"), true);
    assert.equal(passwordSetupAttemptAvailable("test-enrolment"), true);
    assert.equal(claimPasswordSetupAttempt("test-enrolment"), true);
    assert.equal(passwordSetupAttemptAvailable("test-enrolment"), false);
    assert.equal(claimPasswordSetupAttempt("test-enrolment"), false);
    now += 59_999; assert.equal(passwordSetupAttemptAvailable("test-enrolment"), false);
    now++; assert.equal(passwordSetupAttemptAvailable("test-enrolment"), true);
  } finally {
    setPasswordSetupClockForTests(null);
    if (previous === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous;
  }
});
