import assert from "node:assert/strict";
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";

import { getAssessmentHistory } from "../src/api/csrm-assessment/services/assessment-history";
import { seedAssessmentNavigationLifecycle } from "../src/bootstrap/seed-assessment-navigation-lifecycle";
import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { seedTreatmentReminders, TREATMENT_REMINDER_FIXTURE } from "../src/bootstrap/seed-treatment-reminders";
import { readCsrmEmailConfig } from "../src/csrm/email/email-config";
import { createEmailSender } from "../src/csrm/email/email-sender";
import { addUtcDays, utcToday } from "../src/csrm/insights/utc-date";
import { runReminders } from "../src/csrm/reminders/reminder-run";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * Phase 20 (20-14 Task 3; D-30; SC5; F-W11; ruling 10; F-B17): the time-relative reminder fixtures. Behind the CSRM UAT
 * fixtures gate they are reconciled to the UTC today at every start: a treatment due in three days, one overdue by two,
 * one due in thirty, an accepted risk whose review is due in three, an acceptance round waiting on Maya for eight days,
 * and ruling 10's released assessment with a closed response round and a completed acceptance round. A later start
 * re-dates them without a duplicate record, and the run then reminds the right people about them, and about the history
 * assessment nothing at all.
 */

type Document = { documentId: string; [key: string]: unknown };
type DocumentService = {
  count: (input?: Record<string, unknown>) => Promise<number>;
  findMany: (input: Record<string, unknown>) => Promise<Document[]>;
};
type RunningStrapi = { documents: (uid: string) => DocumentService; destroy: () => Promise<void> };

const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "treatment-reminders-seed-tests");
const databaseFilename = path.join(databaseDir, `treatment-reminders-seed-${process.pid}.sqlite`);
const ENABLED = { NODE_ENV: "development", CSRM_ENVIRONMENT: "development", CSRM_DEV_IDENTITY: "true", IDAMBOX_SEED_CSRM: "true" } as const;
const originalEnvironment = new Map(
  ["NODE_ENV", "CSRM_ENVIRONMENT", "CSRM_DEV_IDENTITY", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CORE", "DATABASE_CLIENT", "DATABASE_FILENAME", "STRAPI_ADMIN_AUTO_OPEN", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION", "CSRM_REMINDER_SCHEDULE"]
    .map((name) => [name, process.env[name]] as const),
);
const UID = {
  request: "api::csrm-assessment-request.csrm-assessment-request",
  assessment: "api::csrm-assessment.csrm-assessment",
  risk: "api::csrm-risk.csrm-risk",
  round: "api::csrm-assessment-round.csrm-assessment-round",
  response: "api::csrm-round-response.csrm-round-response",
  decision: "api::csrm-risk-decision.csrm-risk-decision",
  notification: "api::csrm-notification.csrm-notification",
  delivery: "api::csrm-reminder-delivery.csrm-reminder-delivery",
  user: "api::idambox-user.idambox-user",
} as const;
const F = TREATMENT_REMINDER_FIXTURE;
const REQUESTS = [F.trackingRequestNumber, F.waitingRequestNumber, F.historyRequestNumber];
const ASSESSMENTS = [F.trackingAssessmentNumber, F.waitingAssessmentNumber, F.historyAssessmentNumber];
const RISKS = [F.dueRiskNumber, F.overdueRiskNumber, F.laterRiskNumber, F.reviewRiskNumber, F.waitingRiskNumber, F.historyRiskNumber];
const DAY = 86_400_000;
// A fixed instant inside a UTC day, so "today" is unambiguous and a day later is the next UTC date.
const NOW = new Date(`${utcToday(new Date())}T09:00:00.000Z`);

let strapi: RunningStrapi;

async function withEnvironment<T>(values: Readonly<Record<string, string | undefined>>, action: () => Promise<T>): Promise<T> {
  const previous = new Map(Object.keys(values).map((name) => [name, process.env[name]]));
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    return await action();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const seedAt = (now: Date) => withEnvironment(ENABLED, () => seedTreatmentReminders(strapi as never, now));
const find = (uid: string, filters: Record<string, unknown>, populate?: Record<string, unknown>) =>
  strapi.documents(uid).findMany({ filters, ...(populate ? { populate } : {}), limit: 1_000 });

async function one(uid: string, filters: Record<string, unknown>, populate?: Record<string, unknown>): Promise<Document> {
  const rows = await find(uid, filters, populate);
  assert.equal(rows.length, 1, `EXPECTED_ONE_${uid}_${JSON.stringify(filters)}`);
  return rows[0];
}

const risk = (riskNumber: string) => one(UID.risk, { riskNumber: { $eq: riskNumber } });
const dateOf = (value: unknown) => (typeof value === "string" ? value.slice(0, 10) : value instanceof Date ? value.toISOString().slice(0, 10) : null);

async function userByEmail(email: string): Promise<string> {
  return (await one(UID.user, { email: { $eqi: email } })).documentId;
}

async function counts() {
  return {
    requests: await strapi.documents(UID.request).count({ filters: { requestNumber: { $in: REQUESTS } } }),
    assessments: await strapi.documents(UID.assessment).count({ filters: { assessmentNumber: { $in: ASSESSMENTS } } }),
    risks: await strapi.documents(UID.risk).count({ filters: { riskNumber: { $in: RISKS } } }),
    rounds: await strapi.documents(UID.round).count({ filters: { assessment: { assessmentNumber: { $in: ASSESSMENTS } } } }),
    responses: await strapi.documents(UID.response).count({ filters: { assessment: { assessmentNumber: { $in: ASSESSMENTS } } } }),
    decisions: await strapi.documents(UID.decision).count({ filters: { assessment: { assessmentNumber: { $in: ASSESSMENTS } } } }),
  };
}

async function remindersTo(kind: string, recipient: string, subject: Record<string, unknown>): Promise<Document[]> {
  return find(UID.notification, { kind: { $eq: kind }, recipient: { documentId: { $eq: recipient } }, ...subject });
}

before(async () => {
  await mkdir(databaseDir, { recursive: true });
  await rm(databaseFilename, { force: true });
  await rm(path.join(databaseDir, ".tmp"), { recursive: true, force: true });
  process.env.APP_KEYS = "treatment-reminders-seed-test-1,treatment-reminders-seed-test-2";
  process.env.ADMIN_JWT_SECRET = "treatment-reminders-seed-admin";
  process.env.API_TOKEN_SALT = "treatment-reminders-seed-api";
  process.env.TRANSFER_TOKEN_SALT = "treatment-reminders-seed-transfer";
  process.env.ENCRYPTION_KEY = "treatment-reminders-seed-encryption";
  process.env.JWT_SECRET = "treatment-reminders-seed-jwt";
  process.env.DATABASE_CLIENT = "sqlite";
  process.env.DATABASE_FILENAME = path.relative(appDir, databaseFilename);
  process.env.IDAMBOX_SEED_CSRM = "false";
  process.env.IDAMBOX_SEED_CORE = "false";
  process.env.STRAPI_DISABLE_UPDATE_NOTIFICATION = "true";
  // Tests never reach Keycloak, whatever the developer .env enables; the daily job stays off (ruling 7).
  process.env.IDAMBOX_KEYCLOAK_PROVISIONING = "false";
  process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = "false";
  process.env.STRAPI_ADMIN_AUTO_OPEN = "false";
  process.env.CSRM_REMINDER_SCHEDULE = "off";

  const strapiPackage = require("@strapi/strapi") as {
    compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
    createStrapi: (options: { appDir: string; distDir: string }) => RunningStrapi & { load: () => Promise<RunningStrapi> };
  };
  const compiled = await compileBackendOnce(appDir, strapiPackage.compileStrapi);
  strapi = await strapiPackage.createStrapi(compiled).load();
  (strapi as unknown as { cron?: { destroy?: () => void } }).cron?.destroy?.();

  // The CSRM sample data and the fixture people (Maya, the Second Security Analyst, Morgan Lee) the fixture names.
  await withEnvironment(ENABLED, async () => {
    await seedCsrmData(strapi as never);
    await seedAssessmentNavigationLifecycle(strapi as never);
  });
});

after(async () => {
  if (strapi) await strapi.destroy();
  await rm(databaseFilename, { force: true });
  for (const [name, value] of originalEnvironment) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test("behind a closed gate the fixture writes nothing (D-30)", async () => {
  for (const values of [
    { ...ENABLED, IDAMBOX_SEED_CSRM: "false" },
    { ...ENABLED, IDAMBOX_SEED_CSRM: undefined },
    { ...ENABLED, CSRM_DEV_IDENTITY: "false" },
    { ...ENABLED, NODE_ENV: "production" },
  ]) {
    await withEnvironment(values, () => seedTreatmentReminders(strapi as never, NOW));
  }
  assert.deepEqual(await counts(), { requests: 0, assessments: 0, risks: 0, rounds: 0, responses: 0, decisions: 0 }, "A_CLOSED_GATE_WROTE_THE_FIXTURE");
});

test("the fixture is dated from today, and a later start re-dates it without a duplicate (D-30; F-W11; ruling 10)", async () => {
  await seedAt(NOW);
  const today = utcToday(NOW);
  assert.equal(dateOf((await risk(F.dueRiskNumber)).treatmentResolveDate), addUtcDays(today, 3), "DUE3_NOT_IN_THREE_DAYS");
  assert.equal(dateOf((await risk(F.overdueRiskNumber)).treatmentResolveDate), addUtcDays(today, -2), "OVERDUE2_NOT_TWO_DAYS_AGO");
  assert.equal(dateOf((await risk(F.laterRiskNumber)).treatmentResolveDate), addUtcDays(today, 30), "LATER30_NOT_IN_THIRTY_DAYS");
  assert.equal(dateOf((await risk(F.reviewRiskNumber)).decisionReviewDate), addUtcDays(today, 3), "REVIEW3_NOT_IN_THREE_DAYS");
  assert.equal(dateOf((await risk(F.historyRiskNumber)).decisionReviewDate), addUtcDays(today, 365), "HISTORY_REVIEW_NOT_A_YEAR_OUT");

  const waitingRound = await one(UID.round, { assessment: { assessmentNumber: { $eq: F.waitingAssessmentNumber } }, kind: { $eq: "acceptance" } });
  assert.equal(new Date(String(waitingRound.openedAt)).getTime(), NOW.getTime() - 8 * DAY, "WAITING_ROUND_NOT_OPENED_EIGHT_DAYS_AGO");
  assert.equal(waitingRound.closedAt ?? null, null, "WAITING_ROUND_NOT_OPEN");

  const history = await one(UID.assessment, { assessmentNumber: { $eq: F.historyAssessmentNumber } }, { assessmentRequest: { fields: ["title", "requestNumber"] } });
  assert.equal(history.assessmentStatus, "approved", "HISTORY_NOT_RELEASED");
  assert.equal((history.assessmentRequest as Document).title, F.historyRequestTitle);
  const historyRounds = await find(UID.round, { assessment: { documentId: { $eq: history.documentId } } });
  assert.deepEqual(historyRounds.map((round) => [round.kind, round.number, round.outcome, round.closedAt !== null]).sort(), [["acceptance", 1, "completed", true], ["response", 1, "closed", true]], "HISTORY_ROUNDS_NOT_CLOSED");

  const first = await counts();
  assert.deepEqual(first, { requests: 3, assessments: 3, risks: 6, rounds: 3, responses: 1, decisions: 1 }, "FIXTURE_RECORDS");
  const later = new Date(NOW.getTime() + DAY);
  await seedAt(later);
  assert.deepEqual(await counts(), first, "A_LATER_START_DUPLICATED_A_RECORD");
  assert.equal(dateOf((await risk(F.dueRiskNumber)).treatmentResolveDate), addUtcDays(utcToday(later), 3), "DUE3_NOT_RE_DATED");
  const reopened = await one(UID.round, { documentId: { $eq: waitingRound.documentId } });
  assert.equal(new Date(String(reopened.openedAt)).getTime(), later.getTime() - 8 * DAY, "WAITING_ROUND_NOT_RE_DATED");
  await seedAt(NOW);
});

test("the run reminds Morgan Lee, escalates to the Second Security Analyst and Maya, reminds Maya of the review and the waiting decision, and says nothing of the history assessment (SC5; NOTIFY-02)", async () => {
  const [maya, morgan, second] = await Promise.all([
    userByEmail("maya.requestor@idambox.com"), userByEmail("morgan.lee@idambox.com"), userByEmail("sam.analyst@idambox.com"),
  ]);
  // 20-15 (SC5; NOTIFY-02 criterion 2): a capture mailbox of this test's own, so the waiting decision is also emailed.
  const sender = createEmailSender(strapi, { config: readCsrmEmailConfig({ NODE_ENV: "development", CSRM_WEB_PUBLIC_ORIGIN: "http://127.0.0.1:3000" }, { developmentIdentity: true, appRoot: databaseDir }) });
  const result = await runReminders(strapi, { now: NOW, trigger: "test" });
  assert.equal(result.failures, 0, "THE_RUN_FAILED_A_SUBJECT");
  await sender.drain();
  const mailDir = String(sender.config.captureDir);
  const mail = await Promise.all((await readdir(mailDir)).filter((name) => name.endsWith(".json")).map(async (name) => JSON.parse(await readFile(path.join(mailDir, name), "utf8")) as Record<string, unknown>));
  const waiting = mail.filter((file) => file.to === "maya.requestor@idambox.com" && file.subject === `CSRM: decision waiting - ${F.waitingAssessmentNumber}`);
  assert.equal(waiting.length, 1, "MAYA_NOT_EMAILED_THE_WAITING_DECISION");
  assert.ok(String(waiting[0].text).startsWith("A decision in CSRM has waited for you for 8 days."), "THE_WAITING_LINE");
  assert.ok(mail.every((file) => !String(file.text).includes(F.historyRiskNumber)), "THE_HISTORY_RISK_WAS_EMAILED");
  const onRisk = (riskNumber: string) => ({ risk: { riskNumber: { $eq: riskNumber } } });

  assert.equal((await risk(F.overdueRiskNumber)).treatmentStatus, "Overdue", "OVERDUE2_NOT_MARKED_OVERDUE");
  assert.equal((await remindersTo("treatment-due-soon", morgan, onRisk(F.dueRiskNumber))).length, 1, "MORGAN_NOT_TOLD_DUE_SOON");
  assert.equal((await remindersTo("treatment-overdue", morgan, onRisk(F.overdueRiskNumber))).length, 1, "MORGAN_NOT_TOLD_OVERDUE");
  assert.equal((await remindersTo("treatment-overdue-escalated", second, onRisk(F.overdueRiskNumber))).length, 1, "NO_ESCALATION_TO_THE_SECOND_ANALYST");
  assert.equal((await remindersTo("treatment-overdue-escalated", maya, onRisk(F.overdueRiskNumber))).length, 1, "NO_ESCALATION_TO_MAYA");
  assert.equal((await find(UID.notification, { ...onRisk(F.laterRiskNumber) })).length, 0, "LATER30_REMINDED");
  assert.equal((await remindersTo("decision-review-due", maya, onRisk(F.reviewRiskNumber))).length, 1, "MAYA_NOT_TOLD_THE_REVIEW_LEAD");
  assert.equal((await remindersTo("decision-waiting", maya, { assessment: { assessmentNumber: { $eq: F.waitingAssessmentNumber } } })).length, 1, "MAYA_NOT_TOLD_THE_WAITING_DECISION");

  assert.equal((await find(UID.notification, { ...onRisk(F.historyRiskNumber) })).length, 0, "THE_HISTORY_RISK_WAS_REMINDED");
  assert.equal((await find(UID.notification, { assessment: { assessmentNumber: { $eq: F.historyAssessmentNumber } } })).length, 0, "THE_HISTORY_ASSESSMENT_WAS_REMINDED");
  assert.equal((await find(UID.delivery, { risk: { riskNumber: { $eq: F.historyRiskNumber } } })).length, 0, "THE_HISTORY_RISK_HAS_A_DELIVERY");

  const again = await runReminders(strapi, { now: NOW, trigger: "test" });
  assert.equal(again.remindersWritten, 0, "A_SECOND_RUN_WROTE_A_REMINDER");
});

test("Maya's participant history of ASM-E2E-P20-HISTORY-001 lists both rounds and their events (ruling 10; F-B17)", async () => {
  const maya = await userByEmail("maya.requestor@idambox.com");
  const assessment = await one(UID.assessment, { assessmentNumber: { $eq: F.historyAssessmentNumber } });
  const view = await getAssessmentHistory({
    strapi: strapi as never, assessmentDocumentId: assessment.documentId, caller: { documentId: maya, identity: null } as never,
    query: { rounds: "all", show: "everything" }, now: () => NOW,
  });
  const rounds = view.windows.filter((window) => window.kind === "round").map((window) => `${window.round.kind}:${window.round.number}:${window.round.outcome}`).sort();
  assert.deepEqual(rounds, ["acceptance:1:completed", "response:1:closed"], "HISTORY_ROUNDS");
  const kinds = new Set(view.windows.flatMap((window) => window.events.map((event) => event.kind)));
  for (const kind of ["response-round-opened", "response-submitted", "response-round-closed", "acceptance-round-opened", "decision-recorded", "acceptance-round-completed"]) {
    assert.ok(kinds.has(kind as never), `HISTORY_LACKS_${kind}`);
  }
});

/*
 * 20-review BA-09 (seed-plan: fixtures come back to a known state at each start): every field Phase 20 lets change after
 * release (RELEASE_TRACKED_RISK_FIELDS) is reset by the next start, so a fixture closed, completed, re-rated or reviewed in
 * a development session starts open and as written, with no stale closure, evidence or review facts.
 */
test("BA-09: a later start resets every post-release field a development session changed on the reminder fixtures", async () => {
  await seedAt(NOW);
  const bob = await userByEmail("bob.doe@idambox.com");
  const due = await risk(F.dueRiskNumber);
  const review = await risk(F.reviewRiskNumber);
  const risks = strapi.documents(UID.risk) as unknown as { update: (input: Record<string, unknown>) => Promise<unknown> };
  const session = {
    closureDate: dateOf(new Date(NOW.getTime() - DAY).toISOString()), closedBy: bob, closureReason: "Closed in a session",
    treatmentEvidence: "Evidence from a session", treatmentCompletedAt: NOW.toISOString(), treatmentCompletedBy: bob,
    residualLikelihood: "Rare", highestResidualConsequence: "Minor", residualRatingOverrideReason: "A session override",
    residualRatingRationale: "A session rationale", controlEffectiveness: "Effective", isExempted: true,
    exemptionReviewDate: new Date(NOW.getTime() + 90 * DAY).toISOString(), decisionReviewOutcome: "not-confirmed",
  };
  await risks.update({ documentId: due.documentId, data: session });
  await risks.update({ documentId: review.documentId, data: { ...session, decisionReviewDate: dateOf(new Date(NOW.getTime() + 200 * DAY).toISOString()) } });
  await seedAt(NOW);
  for (const number of [F.dueRiskNumber, F.reviewRiskNumber]) {
    const reset = await one(UID.risk, { riskNumber: { $eq: number } }, { closedBy: { fields: ["documentId"] }, treatmentCompletedBy: { fields: ["documentId"] } });
    const left = Object.fromEntries(["closureDate", "closedBy", "closureReason", "treatmentEvidence", "treatmentCompletedAt", "treatmentCompletedBy", "residualLikelihood",
      "highestResidualConsequence", "residualRatingOverrideReason", "residualRatingRationale", "controlEffectiveness", "exemptionReviewDate", "decisionReviewOutcome"]
      .map((field) => [field, reset[field] ?? null]).filter(([, value]) => value !== null));
    assert.deepEqual(left, {}, `SESSION_FACTS_SURVIVE_${number}`);
    assert.equal(reset.isExempted ?? false, false, `EXEMPTION_SURVIVES_${number}`);
  }
  assert.equal(dateOf((await risk(F.reviewRiskNumber)).decisionReviewDate), addUtcDays(utcToday(NOW), 3), "REVIEW_DATE_NOT_RESET");
});
