import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { scenarioNames } from "../scripts/lms-uat-fixtures/report";

test("development fixtures drive guarded services, resume completed states and refuse foreign work", { timeout: 600_000 }, async (t) => {
  const backend = path.resolve(__dirname, "../../..");
  const load = <T>(relative: string) => require(path.join(backend, "dist", relative)) as T;
  // Administration mode belongs to this isolated process; no server, seed bootstrap or worker starts.
  load<typeof import("../src/bootstrap/boot-mode")>("src/bootstrap/boot-mode.js").markAdministrationBoot();
  const runtime = await bootLmsDomainRuntime("uat_fixtures", { dialect: "sqlite", environment: {
    NODE_ENV: "development", IDAMBOX_SEED_LMS: "true", IDAMBOX_MAIL_PROVIDER: "stub",
    STRAPI_TELEMETRY_DISABLED: "true",
  } });
  const savedEnvironment = { ...process.env };
  // The runner's gates read the process environment; admit exactly the local development configuration.
  Object.assign(process.env, { NODE_ENV: "development", IDAMBOX_SEED_LMS: "true", IDAMBOX_APP_LMS_ENABLED: "true", DATABASE_CLIENT: "sqlite",
    IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false", STRAPI_TELEMETRY_DISABLED: "true", IDAMBOX_MAIL_PROVIDER: "stub",
    CSRM_ENVIRONMENT: "development", CSRM_DEV_IDENTITY: "true" });
  try {
    const host = runtime.strapi;
    for (const [file, method] of [
      ["seed-lms-data", "seedLmsData"], ["seed-lms-reference-data", "seedLmsReferenceData"], ["seed-lms-development-data", "seedLmsDevelopmentData"],
    ]) await load<Record<string, (host: Core.Strapi) => Promise<void>>>(`src/bootstrap/${file}.js`)[method](host);
    await host.documents("api::lms-writing-ai-settings.lms-writing-ai-settings").create({ data: {
      feedbackPrompt: "Feedback for {writingType}, Year {level}.", correctionPrompt: "Correct Year {level} {writingType} writing.", rubricPrompt: "Score against {rubricCriteria}.",
    } });
    // The test supplies a real existing non-super administrative operator; the runner creates none.
    const role = await host.db.query("admin::role").create({ data: { name: "Fixture operator", code: "fixture-operator" } });
    for (const action of ["admin::lms.test-assignment.manage", "admin::lms.module-exam-link.send"]) {
      await host.db.query("admin::permission").create({ data: { action, role: role.id, properties: {}, conditions: [] } });
    }
    const actionProvider = host.service("admin::permission").actionProvider as { has: (action: string) => boolean };
    for (const action of ["admin::lms.test-assignment.manage", "admin::lms.module-exam-link.send"]) assert.ok(actionProvider.has(action), `${action} is a registered action`);
    const admin = await host.db.query("admin::user").create({ data: { firstname: "Fixture", lastname: "Operator", email: "fixture-operator@example.invalid", isActive: true, roles: [role.id] } });
    const { runFixtures } = load<typeof import("../scripts/lms-uat-fixtures/runner")>("scripts/lms-uat-fixtures/runner.js");
    const { preflightScenario } = load<typeof import("../scripts/lms-uat-fixtures/scenarios")>("scripts/lms-uat-fixtures/scenarios.js");
    const query = (uid: string) => host.db.query(uid as never);
    const snapshot = async () => {
      const result: Record<string, unknown> = {};
      for (const uid of ["api::lms-module.lms-module", "api::lms-writing-homework.lms-writing-homework", "api::lms-writing-submission.lms-writing-submission",
        "api::lms-enrolment.lms-enrolment", "api::lms-exam-attempt-token.lms-exam-attempt-token", "api::lms-event-log.lms-event-log"]) {
        result[uid] = await query(uid).findMany({ populate: true, orderBy: { id: "asc" } });
      }
      return result;
    };
    await t.test("missing or unprivileged administrators refuse without scenario writes", async () => {
      const before = await snapshot();
      const denied = await runFixtures(host, { adminId: admin.id + 10000, scenarios: ["published-writing"] });
      assert.equal(denied.scenarios[0].status, "blocked");
      const emptyRole = await host.db.query("admin::role").create({ data: { name: "No permissions", code: "fixture-no-permissions" } });
      const other = await host.db.query("admin::user").create({ data: { firstname: "Other", lastname: "Operator", email: "fixture-other@example.invalid", isActive: true, roles: [emptyRole.id] } });
      const refused = await runFixtures(host, { adminId: other.id, scenarios: ["exam-link"] });
      assert.ok(refused.scenarios.every(record => record.code === "FIXTURE_ADMIN_PERMISSION_REQUIRED"), JSON.stringify(refused.scenarios));
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("rejection committed before interrupted contact resumes without a second decision", async () => {
      const contacts = load<typeof import("../src/lms/enrolment/contacts")>("src/lms/enrolment/contacts.js");
      const original = contacts.recordFamilyContact;
      contacts.recordFamilyContact = async () => { throw new Error("contact interrupted"); };
      try {
        const interrupted = await runFixtures(host, { adminId: admin.id, scenarios: ["rejected-enrolment"] });
        assert.equal(interrupted.exitCode, 1);
        const row = await query("api::lms-enrolment.lms-enrolment").findOne({ where: { contactEmail: "lms-uat-rejected-v1@example.invalid" } });
        assert.equal(row.enrolmentStatus, "REJECTED"); assert.equal(row.pendingContacts.length, 1);
      } finally { contacts.recordFamilyContact = original; }
      const resumed = await runFixtures(host, { adminId: admin.id, scenarios: ["rejected-enrolment"] });
      assert.equal(resumed.exitCode, 0, JSON.stringify(resumed));
      const before = await snapshot();
      assert.deepEqual(await runFixtures(host, { adminId: admin.id, scenarios: ["rejected-enrolment"] }), resumed);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("all six scenarios report real transitions including rejection and family contact", async () => {
      const first = await runFixtures(host, { adminId: admin.id, scenarios: scenarioNames });
      assert.equal(first.exitCode, 0, JSON.stringify(first.scenarios));
      assert.deepEqual(first.scenarios.map(record => [record.scenario, record.status]), scenarioNames.map(scenario => [scenario, "verified"]), JSON.stringify(first.scenarios));
      const rejected = first.scenarios.find(record => record.scenario === "rejected-enrolment")!;
      assert.equal(rejected.code, "FIXTURE_STATE_VERIFIED");
      assert.equal(rejected.ids?.length, 1);
      const row = await query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: rejected.ids![0] }, populate: ["provisionedUser"] });
      assert.equal(row.enrolmentStatus, "REJECTED"); assert.equal(row.lifecycleStatus, "REJECTED");
      assert.equal(row.provisionedUser, null); assert.deepEqual(row.pendingContacts, []);
      for (const eventType of ["ENROLMENT_REJECTED", "FAMILY_CONTACT_RECORDED"]) assert.equal(await query("api::lms-event-log.lms-event-log").count({ where: { targetDocumentId: row.documentId, eventType } }), 1);
      const approved = await query("api::lms-enrolment.lms-enrolment").findOne({ where: { contactEmail: "lms-uat-approved-v1@example.invalid" }, populate: ["provisionedUser", "lmsClass"] });
      assert.equal(approved.enrolmentStatus, "APPROVED"); assert.equal(approved.lifecycleStatus, "WAITLIST");
      assert.ok(approved.provisionedUser); assert.equal(approved.lmsClass, null); assert.equal(approved.pendingContacts.length, 1);
      const before = await snapshot();
      for (let i = 0; i < 2; i++) {
        const rerun = await runFixtures(host, { adminId: admin.id, scenarios: scenarioNames });
        assert.deepEqual(rerun.scenarios.map(record => record.status), ["verified", "verified", "verified", "verified", "verified", "issued-link-unrecoverable"]);
        assert.deepEqual(await snapshot(), before, "completed reruns do not write or regenerate a token");
      }
    });
    await t.test("enrolment fixtures require the seeded Administrator's current grants even on replay", async () => {
      const role = await query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { slug: "lms" } }, populate: ["functions"] });
      const functions = role.functions.map((fn: { documentId: string }) => fn.documentId);
      await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: [] } } as never);
      try {
        const before = await snapshot();
        const refused = await runFixtures(host, { adminId: admin.id, scenarios: ["approved-enrolment", "rejected-enrolment"] });
        assert.equal(refused.exitCode, 1);
        assert.deepEqual(refused.scenarios.map(record => record.code), ["FIXTURE_ACTOR_ADMISSION_REFUSED", "FIXTURE_ACTOR_ADMISSION_REFUSED"]);
        assert.deepEqual(await snapshot(), before);
      } finally { await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions } } as never); }
    });
    await t.test("foreign and inactive actors and namespace conflicts fail before transitions", async () => {
      const student = await query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } });
      await host.documents("api::idambox-user.idambox-user").update({ documentId: student.documentId, data: { accountStatus: "inactive" } });
      const before = await snapshot();
      const inactive = await runFixtures(host, { adminId: admin.id, scenarios: ["published-writing"] });
      assert.equal(inactive.scenarios[0].code, "FIXTURE_SEEDED_ACTOR_REQUIRED"); assert.deepEqual(await snapshot(), before);
      await host.documents("api::idambox-user.idambox-user").update({ documentId: student.documentId, data: { accountStatus: "active" } });
      const module = await query("api::lms-module.lms-module").findOne({ where: { title: "lms-uat-fixtures:v1:published-writing" } });
      await host.documents("api::lms-module.lms-module").update({ documentId: module.documentId, data: { description: "User work" } });
      const conflictBefore = await snapshot();
      const conflict = await runFixtures(host, { adminId: admin.id, scenarios: ["published-writing", "reset-writing"] });
      assert.equal(conflict.scenarios[0].status, "conflict"); assert.equal(conflict.scenarios[1].code, "FIXTURE_SELECTION_CONFLICT");
      assert.deepEqual(await snapshot(), conflictBefore);
      await assert.rejects(preflightScenario(host, "published-writing", admin.id), /FIXTURE_OWNERSHIP_CONFLICT/);
    });
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in savedEnvironment)) delete process.env[key];
    Object.assign(process.env, savedEnvironment);
    await runtime.close();
  }
});
