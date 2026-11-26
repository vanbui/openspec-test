import assert from "node:assert/strict";
import { test } from "node:test";
import type { Core } from "@strapi/strapi";
import { readPasswordSetupLifespanHours } from "../src/lms/enrolment/password-setup";
import { startLmsEnrolmentApprovalAction } from "../src/lms/enrolment/admin-routes";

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

test("an invalid lifespan stops registration when LMS is on and is not read when LMS is off", () => {
  const host = { service: () => ({ actionProvider: { registerMany: async () => undefined } }) } as unknown as Core.Strapi;
  const saved = { lms: process.env.IDAMBOX_APP_LMS_ENABLED, hours: process.env.LMS_PASSWORD_SETUP_LIFESPAN_HOURS };
  try {
    process.env.LMS_PASSWORD_SETUP_LIFESPAN_HOURS = "999";
    process.env.IDAMBOX_APP_LMS_ENABLED = "true";
    assert.throws(() => startLmsEnrolmentApprovalAction(host), { message: MESSAGE });
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    assert.doesNotThrow(() => startLmsEnrolmentApprovalAction(host));
  } finally {
    for (const [name, value] of [["IDAMBOX_APP_LMS_ENABLED", saved.lms], ["LMS_PASSWORD_SETUP_LIFESPAN_HOURS", saved.hours]] as const) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
