import { randomUUID } from "node:crypto";
import { lifecycleFixture } from "./lms-admin-lifecycle-fixture";
import { placementFixture } from "./lms-placement-fixture";
import { seedMemberships } from "./lms-membership-fixture";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import nodePath from "node:path";
import { createLocalPrivateObjectTransport, createPrivateFileStorage } from "../../src/platform/files/storage-port";
import { PRIVATE_READ_MAX_BYTES } from "../../src/platform/files/send-stored-file";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./lms-endpoint-runtime";
import { seedWritingAdvisoryState } from "./lms-writing-advisory-seed";
import { JOB, writingFeedbackFixtures } from "./lms-writing-feedback-runtime";

const CLASS = "api::lms-class.lms-class";
const USER = "api::idambox-user.idambox-user";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
type Row = { documentId: string; [key: string]: unknown };
export const reviewedSentinels = ["Reviewed journey feedback", "Reviewed journey correction"];
export const advisorySentinel = "Private journey advisory";

/** Assert raw server payloads recursively, including nested collections and future fields. */
export function assertStudentRelease(value: unknown, released: boolean): void {
  const walk = (item: unknown) => {
    if (Array.isArray(item)) { item.forEach(walk); return; }
    if (!item || typeof item !== "object") return;
    for (const [key, child] of Object.entries(item)) {
      assert.equal(/^ai/i.test(key), false, `Private field ${key}`);
      assert.equal(["published", "publishedBy", "student"].includes(key), false, `Private field ${key}`);
      if (!released) assert.equal(["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt", "releasedAt"].includes(key), false, `Unreleased field ${key}`);
      walk(child);
    }
  };
  walk(value);
  const text = JSON.stringify(value);
  assert.equal(text.includes(advisorySentinel), false);
  if (!released) for (const secret of reviewedSentinels) assert.equal(text.includes(secret), false);
}

/** Only seed writes use document storage; release/reset go through the real admitted Tutor endpoints. */
export async function seedWritingJourney(runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>>) {
  const { strapi } = runtime;
  const find = async (uid: string, where: Record<string, unknown>) => {
    const value = await strapi.db.query(uid as UID.ContentType).findOne({ where }); assert.ok(value); return value as Row;
  };
  const one = await find(USER, { email: "lms.student.one@idambox.com" });
  const tutor = await find(USER, { email: "lms.tutor@idambox.com" });
  const classA = await find(CLASS, { className: "LMS Development Class A" });
  const classB = await find(CLASS, { className: "LMS Development Class B" });
  const module = await strapi.documents("api::lms-module.lms-module").create({ data: { title: "Journey writing", moduleType: "LESSON", orderIndex: 97, lmsClass: classA.documentId } });
  const criterion = await strapi.documents("api::lms-criterion.lms-criterion").create({ data: { name: "Reasoning", tiers: [{ points: 0, description: "Starting" }, { points: 3, description: "Developed" }] } });
  const homework = await strapi.documents("api::lms-writing-homework.lms-writing-homework").create({ data: { title: "Journey homework", promptText: "Explain your reasoning.", module: module.documentId, criteria: [criterion.documentId] } });
  const submission = await strapi.documents(SUBMISSION).create({ data: { student: one.documentId, writingHomework: homework.documentId, submissionText: "Own journey writing.", published: false, submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
  // Advisory state is only writable by the feedback service; seed it below the guards.
  await seedWritingAdvisoryState(strapi, submission.documentId, { aiDraftFeedback: advisorySentinel, aiDraftCorrection: advisorySentinel });
  // A person cannot be both Student and Tutor of one class, so the Tutor's own writing lives in a separate class.
  const linked = await strapi.documents(CLASS).findOne({ documentId: classA.documentId, populate: ["subjectLevel", "academicPeriod"] }) as unknown as { subjectLevel: Row; academicPeriod: Row };
  const tutorClass = await strapi.documents(CLASS).create({ data: { className: "Journey Tutor enrolment class", subjectLevel: linked.subjectLevel.documentId, academicPeriod: linked.academicPeriod.documentId } });
  const tutorModule = await strapi.documents("api::lms-module.lms-module").create({ data: { title: "Journey Tutor writing", moduleType: "LESSON", orderIndex: 98, lmsClass: tutorClass.documentId } });
  const tutorHomework = await strapi.documents("api::lms-writing-homework.lms-writing-homework").create({ data: { title: "Journey Tutor homework", promptText: "Explain your own reasoning.", module: tutorModule.documentId } });
  const tutorOwn = await strapi.documents(SUBMISSION).create({ data: { student: tutor.documentId, writingHomework: tutorHomework.documentId, submissionText: "Own enrolled Tutor writing.", published: false, submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
  await seedWritingAdvisoryState(strapi, tutorOwn.documentId, { aiDraftFeedback: advisorySentinel });
  const subject = await runtime.subjectFor("lms.student.one@idambox.com");
  // Browser jobs include multi-width gates; expiration scenarios use their own explicit tokens.
  const journeyClaims = { exp: Math.floor(Date.now() / 1000) + 3600 };
  const credentials = {
    student: await runtime.token(subject, "lms", journeyClaims), foreign: await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms", journeyClaims),
    tutor: await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms", journeyClaims),
    foreignTutor: await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms", journeyClaims),
    csrm: await runtime.token(subject, "csrm", journeyClaims),
    adminOne: await runtime.token(await runtime.subjectFor("lms.admin.one@idambox.com"), "lms", journeyClaims),
    adminTwo: await runtime.token(await runtime.subjectFor("lms.admin.two@idambox.com"), "lms", journeyClaims),
  };
  let leads = 0;
  let guardianEmail = "";
  /** 21-07: pending applicants at Class A's campus, term and subject level, created as the public form would (no lifecycle writes). */
  let lifecycleVerify: (() => Promise<void>) | undefined;
  let finishTrialSessions: (() => Promise<void>) | undefined;
  const prepareAdminEnrolments = async (mode: "decisions" | "lifecycle" = "decisions") => {
    // The development classes carry no campus, so the journey adds its own campus and class in Class A's term and subject level.
    const term = await strapi.documents(CLASS).findOne({ documentId: classA.documentId, populate: ["subjectLevel", "academicPeriod"] }) as unknown as { subjectLevel: Row; academicPeriod: Row };
    const campus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: `Journey campus ${leads + 1}`, code: `JRNY${leads + 1}` } as never });
    const admitted = await strapi.documents(CLASS).create({ data: { className: `Journey Admin class ${leads + 1}`, campus: campus.documentId,
      subjectLevel: term.subjectLevel.documentId, academicPeriod: term.academicPeriod.documentId } as never });
    const placed = { className: String(admitted.className), campus: campus as unknown as Row, subjectLevel: term.subjectLevel, academicPeriod: term.academicPeriod };
    // The public form's trusted applicant boundary (PENDING/APPLICANT, campus only); never a lifecycle write.
    const leadWrite = require(nodePath.join(strapi.dirs.dist.root, "src/lms/enrolment/lead-write.js")) as typeof import("../../src/lms/enrolment/lead-write");
    const lead = async (firstName: string, extra: Record<string, unknown> = {}) => await strapi.db.transaction(() => leadWrite.createApplicant(strapi, {
      firstName, lastName: `Journey ${++leads}`, contactEmail: `journey-admin-${leads}-${Date.now()}@example.test`, contactPhone: "0400 000 111", dateOfBirth: "1990-01-01",
      enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", campus: placed.campus.documentId, ...extra,
    })) as { documentId: string };
    const secondCampus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "Journey second campus", code: "JRNYSECOND" } as never });
    const secondClass = await strapi.documents(CLASS).create({ data: { className: "Journey second campus class", campus: secondCampus.documentId,
      subjectLevel: term.subjectLevel.documentId, academicPeriod: term.academicPeriod.documentId } as never });
    const second = await lead("Second", { campus: secondCampus.documentId });
    const self = await lead("Self", { contactEmail: "lms.admin.two@idambox.com" });
    const stale = await lead("Stale"), retry = await lead("Retry");
    const familyService = require(nodePath.join(strapi.dirs.dist.root, "src/lms/enrolment/family.js")) as typeof import("../../src/lms/enrolment/family");
    guardianEmail = `journey-guardian-${Date.now()}@example.test`;
    await familyService.createFamilyEnrolment(strapi, {
      guardian: { firstName: "Journey", lastName: "Guardian", email: guardianEmail, phone: "0400 000 111", relationship: "PARENT" },
      campus: campus.documentId, privacyNoticeVersion: "journey-v1",
      children: ["Morgan", "Taylor", "NoEmail"].map((firstName, index) => ({ firstName, lastName: "Journey Family", dateOfBirth: "2015-01-01", yearLevel: "Y5",
        ...(index < 2 ? { email: `journey-child-${index}-${Date.now()}@example.test` } : {}), consents: { AI_MARKING: true, MEDIA: false, COMMUNICATION: true } })),
    });
    const children = await strapi.db.query("api::lms-enrolment.lms-enrolment").findMany({ where: { guardianEmail }, orderBy: { firstName: "asc" } });
    const approve = await lead("Avery"), reject = await lead("Riley");
    const learners = { approve: `Avery Journey ${leads - 1}`, reject: `Riley Journey ${leads}` };
    const lifecycle = mode === "lifecycle" ? await prepareLifecycle({ lead, classId: admitted.documentId, secondClassId: secondClass.documentId,
      campusId: campus.documentId, subjectLevelId: term.subjectLevel.documentId, periodId: term.academicPeriod.documentId }) : undefined;
    return { lifecycle, approveId: approve.documentId, rejectId: reject.documentId, className: placed.className, classId: admitted.documentId, campusId: campus.documentId,
      secondId: second.documentId, secondCampusId: secondCampus.documentId, secondClassId: secondClass.documentId, secondClassName: String(secondClass.className),
      selfId: self.documentId, staleId: stale.documentId, retryId: retry.documentId, foreignId: classA.documentId,
      familyIds: children.filter(child => child.childHasOwnEmail).map(child => child.documentId), noEmailId: children.find(child => !child.childHasOwnEmail)!.documentId,
      academicPeriodId: term.academicPeriod.documentId, subjectLevelId: term.subjectLevel.documentId, learners };

  };
  /** 21-16 Task 1: ordinary applicants and approvals, plus authoring-only test fixtures. */
  const placementCapabilities = new Map<string, string>();
  const prepareAdminPlacement = async () => {
    // Test-only transport captures a real composed capability; it remains explicitly simulated delivery.
    const mail = require(nodePath.join(strapi.dirs.dist.root, "src/platform/mailer/service.js")) as typeof import("../../src/platform/mailer/service");
    mail.createMailer = () => ({ send: async message => {
      const capability = /\/exam\/([A-Za-z0-9_-]{43})/.exec(message.text ?? "")?.[1];
      if (capability) placementCapabilities.set(String(message.to), capability);
      return { ok: true, provider: "stub" };
    } });
    const base = await prepareAdminEnrolments();
    const LEAD = "api::lms-enrolment.lms-enrolment";
    const leadWrite = require(nodePath.join(strapi.dirs.dist.root, "src/lms/enrolment/lead-write.js")) as typeof import("../../src/lms/enrolment/lead-write");
    const create = (uid: string, data: Record<string, unknown>) => strapi.documents(uid as UID.ContentType).create({ data } as never) as unknown as Promise<{ documentId: string }>;
    const approve = async (id: string) => {
      const lead = await strapi.db.query(LEAD).findOne({ where: { documentId: id } }); assert.ok(lead);
      const response = await runtime.request(`/api/v1/lms/admin/enrolments/${id}/approve`, { method: "POST",
        headers: { authorization: `Bearer ${credentials.adminOne}`, "content-type": "application/json" },
        body: JSON.stringify({ data: { expectedUpdatedAt: new Date(lead.updatedAt).toISOString(), requestId: randomUUID(),
          destination: "WAITLIST", academicPeriodId: base.academicPeriodId, subjectLevelId: base.subjectLevelId, reason: "Prepare placement review." } }) });
      assert.equal(response.status, 200, await response.clone().text());
    };
    await approve(base.approveId); await approve(base.secondId); await approve(base.staleId); await approve(base.retryId); await approve(base.rejectId);
    const selfIds: string[] = [];
    for (const email of ["lms.admin.one@idambox.com", "lms.admin.two@idambox.com"]) {
      const lead = await strapi.db.transaction(() => leadWrite.createApplicant(strapi, { firstName: "Self placement", lastName: "Journey",
        contactEmail: email, dateOfBirth: "1990-01-01", enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", campus: base.campusId })) as { documentId: string };
      selfIds.push(lead.documentId);
    }
    const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", extensions: new Set([".png"]),
      files: () => strapi.db.query("plugin::upload.file"), providerName: () => "local",
      transport: () => createLocalPrivateObjectTransport(process.env.IDAMBOX_PRIVATE_LOCAL_DIR!, { expectedApplication: "lms", kind: "local" }, PRIVATE_READ_MAX_BYTES) });
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==", "base64");
    const stored = await storage.put(png, { ext: ".png", mime: "image/png" });
    const image = await strapi.db.query("plugin::upload.file").findOne({ where: { id: stored.fileId } }); assert.ok(image);
    const testIds: string[] = [];
    for (let index = 0; index < 26; index++) {
      const test = await create("api::lms-online-test.lms-online-test", { title: `Portal placement ${String(index).padStart(2, "0")}`,
        testType: "ENTRANCE", deliveryMode: "ONLINE", durationSeconds: 1800, subjectLevel: base.subjectLevelId });
      await create("api::lms-online-test-question.lms-online-test-question", { onlineTest: test.documentId, body: "Choose one.", answerMode: "SINGLE",
        options: [{ text: "One", isCorrect: true, image: stored.fileId }, { text: "Two", isCorrect: false }], points: 1, order: 1 });
      testIds.push(test.documentId);
    }
    const offline = await create("api::lms-online-test.lms-online-test", { title: "OFFLINE must stay absent", testType: "ENTRANCE", deliveryMode: "OFFLINE", subjectLevel: base.subjectLevelId });
    // A MODULE test belongs to exactly one module and has no subject level (LMS_REQUIRED_RELATION).
    const moduleTest = await create("api::lms-online-test.lms-online-test", { title: "MODULE must stay absent", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId });
    return { fileId: image.documentId, classIds: [base.classId, base.secondClassId], placementEnrolmentIds: [base.approveId, base.secondId, base.staleId, base.retryId, base.rejectId], selfIds, testIds,
      offlineId: offline.documentId, moduleId: moduleTest.documentId, subjectLevelId: base.subjectLevelId, foreignId: base.foreignId };
  };
  // Extends the same disposable Admin harness. All ordinary transitions use actual signed HTTP requests.
  const prepareLifecycle = async (base: { lead: (name: string, extra?: Record<string, unknown>) => Promise<{ documentId: string }>;
    classId: string; secondClassId: string; campusId: string; subjectLevelId: string; periodId: string }) => {
    const LEAD = "api::lms-enrolment.lms-enrolment";
    const EVENT = "api::lms-event-log.lms-event-log";
    const read = async (id: string) => {
      const row = await strapi.db.query(LEAD).findOne({ where: { documentId: id }, populate: ["provisionedUser", "lmsClass", "trialSession", "placementAssignment", "predecessor"] });
      assert.ok(row); return row;
    };
    const post = async (id: string, action: string, extra: Record<string, unknown> = {}) => {
      const row = await read(id);
      const response = await runtime.request(`/api/v1/lms/admin/enrolments/${id}/${action}`, { method: "POST",
        headers: { authorization: `Bearer ${credentials.adminOne}`, "content-type": "application/json" },
        body: JSON.stringify({ data: { expectedUpdatedAt: new Date(row.updatedAt).toISOString(), requestId: randomUUID(), reason: "Family reviewed this journey setup.", ...extra } }) });
      assert.equal(response.status, 200, await response.clone().text());
      return (await response.json() as { data: unknown }).data;
    };
    const waitlist = async (name: string) => {
      const row = await base.lead(name);
      await post(row.documentId, "approve", { destination: "WAITLIST", academicPeriodId: base.periodId, subjectLevelId: base.subjectLevelId });
      return read(row.documentId);
    };
    const create = (uid: string, data: Record<string, unknown>) => strapi.documents(uid as UID.ContentType).create({ data } as never) as unknown as Promise<{ id: number; documentId: string }>;
    const sourcePeriod = await strapi.db.query("api::lms-academic-period.lms-academic-period").findOne({ where: { documentId: base.periodId } });
    assert.ok(sourcePeriod);
    // The period name is derived by the model; reuse the later term if an earlier journey already created it.
    const laterKey = { year: Number(sourcePeriod.year) + 1, periodType: sourcePeriod.periodType, sequence: 1 };
    const later = (await strapi.db.query("api::lms-academic-period.lms-academic-period").findOne({ where: laterKey })) as { id: number; documentId: string } | null ?? await create("api::lms-academic-period.lms-academic-period", { ...laterKey,
      ...(sourcePeriod.startDate ? { startDate: new Date(Date.parse(sourcePeriod.startDate) + 366 * 86400000).toISOString(), endDate: new Date(Date.parse(sourcePeriod.startDate) + 456 * 86400000).toISOString() } : {}) });
    const laterClass = await create(CLASS, { className: "Journey later-term class", campus: base.campusId, subjectLevel: base.subjectLevelId, academicPeriod: later.documentId });
    const sessions: { id: number; documentId: string }[] = [];
    for (let i = 0; i < 3; i++) sessions.push(await create("api::lms-session.lms-session", { lmsClass: base.classId, campus: base.campusId,
      startsAt: new Date(Date.now() + (i + 1) * 86400000).toISOString(), endsAt: new Date(Date.now() + (i + 1) * 86400000 + 3600000).toISOString() }));
    const trials = [await waitlist("Attended"), await waitlist("NoShow"), await waitlist("Cancelled")];
    // Reuse the concrete 21-05 storage fixture solely for historical placement/token cleanup.
    const f = await lifecycleFixture(strapi); f.restore();
    // Raw storage writes bypass Strapi's field conversion: SQLite keeps datetimes as epoch milliseconds, PostgreSQL as timestamps.
    const at = (ms: number) => strapi.db.dialect.client === "sqlite" ? ms : new Date(ms);
    finishTrialSessions = async () => {
      for (const session of sessions.slice(0, 2)) await f.inject("api::lms-session.lms-session", session, {
        startsAt: at(Date.now() - 7200000), endsAt: at(Date.now() - 3600000) });
    };
    const withdrawal = await waitlist("Withdrawal"), enrolled = await waitlist("Transfer"), terminal = await waitlist("Terminal");
    await post(enrolled.documentId, "place", { classId: base.classId });
    await post(terminal.documentId, "withdraw");
    const transferred = await waitlist("Transferred");
    await post(transferred.documentId, "place", { classId: base.classId });
    await post(transferred.documentId, "transfer", { targetClassId: base.secondClassId });
    const placement = await waitlist("Placement"), ambiguous = await waitlist("Ambiguous");
    const fixtureClass = await strapi.db.query(CLASS).findOne({ where: { documentId: base.classId } });
    const fixtureLevel = await strapi.db.query("api::lms-subject-level.lms-subject-level").findOne({ where: { documentId: base.subjectLevelId } });
    assert.ok(fixtureClass); assert.ok(fixtureLevel);
    const cleanupContext = { ...f, cls: fixtureClass, subjectLevel: fixtureLevel };
    const linked = await placementFixture(strapi, cleanupContext, placement, { inProgress: true });
    const unrelated = await placementFixture(strapi, cleanupContext, placement, { linked: false });
    const modulePlacement = await placementFixture(strapi, cleanupContext, placement, { linked: false, type: "MODULE" });
    const preserved = [await unrelated.token(), await unrelated.storedAssignment(), await modulePlacement.token(), await modulePlacement.storedAssignment()];
    const attemptBefore = await strapi.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: { id: linked.attempt!.id } });
    // A deliberately ambiguous historical approval is never reclassified by the portal.
    await f.inject(LEAD, ambiguous, { lifecycleStatus: null });
    const selfOne = await base.lead("AdminOneSelf", { contactEmail: "lms.admin.one@idambox.com" });
    // Other active membership and existing work must survive withdrawal of this enrolment.
    await post(withdrawal.documentId, "place", { classId: base.classId });
    const retainedSuccessor = await post(withdrawal.documentId, "reenrol", { targetClassId: laterClass.documentId }) as { successor: { documentId: string } };
    await post(retainedSuccessor.successor.documentId, "approve", { destination: "CLASS", classId: laterClass.documentId });
    const historicalModule = await create("api::lms-module.lms-module", { title: "Lifecycle retained work", moduleType: "LESSON", orderIndex: 119, lmsClass: base.classId });
    const homework = await create("api::lms-writing-homework.lms-writing-homework", { title: "Lifecycle retained answer", promptText: "Keep this work.", module: historicalModule.documentId });
    const work = await create(SUBMISSION, { writingHomework: homework.documentId, student: withdrawal.provisionedUser.documentId, submissionText: "Original retained answer" });
    // Attendance writes need a recorder scope; the seed seam stands in for a historical roll.
    const recorder = require(nodePath.join(strapi.dirs.dist.root, "src/lms/model/attendance-recorder.js")) as typeof import("../../src/lms/model/attendance-recorder");
    const attendance = await recorder.withSeedAttendance(strapi, () => create("api::lms-attendance.lms-attendance", { student: withdrawal.provisionedUser.documentId, session: sessions[0].documentId, status: "PRESENT", recordedAt: new Date().toISOString() }));
    const beforeWork = await strapi.db.query(SUBMISSION).findOne({ where: { documentId: work.documentId } });
    const beforeAttendance = await strapi.db.query("api::lms-attendance.lms-attendance").findOne({ where: { documentId: attendance.documentId } });
    const identities = new Map([enrolled, withdrawal, placement, ...trials].map(row => [row.documentId, row.provisionedUser.documentId]));
    const members = (classId: string, user: string) => strapi.db.query(CLASS).count({ where: { documentId: classId, students: { documentId: user } } });
    const events = (id: string, eventType: string) => strapi.db.query(EVENT).findMany({ where: { targetDocumentId: id, eventType } });
    lifecycleVerify = async () => {
      for (const [id, user] of identities) assert.equal((await read(id)).provisionedUser.documentId, user);
      const source = await read(enrolled.documentId);
      assert.equal(source.lifecycleStatus, "TRANSFERRED");
      const successor = await strapi.db.query(LEAD).findOne({ where: { predecessor: { documentId: source.documentId }, lmsClass: { documentId: base.secondClassId }, lifecycleStatus: "ENROLLED" }, populate: ["provisionedUser", "lmsClass"] });
      assert.ok(successor); assert.equal(successor.provisionedUser.documentId, source.provisionedUser.documentId);
      assert.equal(successor.lmsClass.documentId, base.secondClassId);
      const sent = await events(source.documentId, "ENROLMENT_TRANSFERRED"), received = await events(successor.documentId, "ENROLMENT_TRANSFER_RECEIVED");
      assert.equal(sent.length, 1); assert.equal(received.length, 1); assert.equal(sent[0].correlationId, received[0].correlationId);
      assert.equal(await members(base.classId, source.provisionedUser.documentId), 0);
      assert.equal(await members(base.secondClassId, source.provisionedUser.documentId), 1);
      assert.equal(successor.pendingContacts.filter((item: { action: string }) => item.action === "TRANSFERRED").length, 1);
      const next = await strapi.db.query(LEAD).findOne({ where: { predecessor: { documentId: source.documentId }, lmsClass: { documentId: laterClass.documentId } }, populate: ["provisionedUser"] });
      assert.ok(next); assert.equal(next.lifecycleStatus, "ENROLLED"); assert.equal(next.provisionedUser.documentId, source.provisionedUser.documentId);
      assert.equal(await members(laterClass.documentId, source.provisionedUser.documentId), 1);
      for (const [index, trial] of trials.entries()) {
        const stored = await read(trial.documentId);
        assert.equal(stored.trialOutcome, ["ATTENDED", "NO_SHOW", "CANCELLED"][index]);
        assert.equal(stored.lifecycleStatus, index === 0 ? "ENROLLED" : "WAITLIST");
        assert.equal(await members(base.classId, trial.provisionedUser.documentId), index === 0 ? 1 : 0);
        assert.equal((await events(trial.documentId, "ENROLMENT_TRIAL_BOOKED")).length, 1);
        assert.equal((await events(trial.documentId, "ENROLMENT_TRIAL_COMPLETED")).length, 1);
      }
      assert.equal((await read(withdrawal.documentId)).lifecycleStatus, "WITHDRAWN");
      assert.equal(await members(base.classId, withdrawal.provisionedUser.documentId), 0);
      assert.equal(await members(laterClass.documentId, withdrawal.provisionedUser.documentId), 1);
      assert.deepEqual(await strapi.db.query(SUBMISSION).findOne({ where: { documentId: work.documentId } }), beforeWork);
      assert.deepEqual(await strapi.db.query("api::lms-attendance.lms-attendance").findOne({ where: { documentId: attendance.documentId } }), beforeAttendance);
      assert.equal((await read(placement.documentId)).lifecycleStatus, "WITHDRAWN");
      assert.ok((await linked.storedAssignment()).revokedAt);
      await assert.rejects(linked.service.resolveExamToken(strapi, linked.clear), { status: 404 });
      assert.deepEqual([await unrelated.token(), await unrelated.storedAssignment(), await modulePlacement.token(), await modulePlacement.storedAssignment()], preserved);
      assert.deepEqual(await strapi.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: { id: linked.attempt!.id } }), attemptBefore);
      const contactEvents = await events(withdrawal.documentId, "FAMILY_CONTACT_RECORDED");
      assert.equal(contactEvents.length, 2);
      assert.deepEqual(contactEvents.map(event => (event.payload as { after: { channel: string } }).after.channel).sort(), ["IN_PERSON", "PHONE"]);
      const passwordEvents = await events(source.documentId, "PASSWORD_SETUP_REQUESTED");
      assert.equal(passwordEvents.length, 2); assert.equal(new Set(passwordEvents.map(event => event.correlationId)).size, 1); assert.equal((await read(withdrawal.documentId)).pendingContacts.length, 1);
      // Identity is reused even across successor approval, never duplicated by contact email.
      for (const [id, user] of identities) {
        const lead = await read(id);
        assert.equal(await strapi.db.query(USER).count({ where: { email: lead.contactEmail } }), 1);
        assert.equal(lead.provisionedUser.documentId, user);
      }
      assert.equal((await read(ambiguous.documentId)).lifecycleStatus, null);
    };
    // Same test-only subject attachment as runtime.subjectFor: actual approval created these identities locally.
    for (const row of [...trials, enrolled]) {
      const user = row.provisionedUser;
      if (!user.externalSubject) {
        user.externalSubject = `journey-lifecycle-${user.documentId}`;
        const identity = f.load("iam/identity/write-context") as typeof import("../../src/iam/identity/write-context");
        await identity.runKeycloakLinkage(strapi, user.documentId, user.externalSubject);
      }
    }
    const password = f.load("lms/enrolment/password-setup") as typeof import("../../src/lms/enrolment/password-setup");
    password.setPasswordSetupClockForTests(() => Date.now() + 60001);
    const trialCredentials = await Promise.all(trials.map(async trial => ({ userId: trial.provisionedUser.documentId,
      bearer: await runtime.token(trial.provisionedUser.externalSubject, "lms", journeyClaims) })));
    return { trialIds: trials.map(row => row.documentId), sessionIds: sessions.map(row => row.documentId), trialCredentials,
      withdrawalId: withdrawal.documentId, enrolledId: enrolled.documentId, terminalId: terminal.documentId, transferredId: transferred.documentId,
      placementId: placement.documentId, ambiguousId: ambiguous.documentId, selfOneId: selfOne.documentId, laterClassId: laterClass.documentId,
      laterPeriodId: later.documentId, workId: work.documentId };
  };
  const prepareAdminPeople = async () => {
    const PROFILE = "api::lms-learner-profile.lms-learner-profile";
    // Only year-level personas are seeded with a learner profile: find or create one for each journey learner.
    const profileOf = async (user: Row) => await strapi.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: user.documentId } } }) as Row | null
      ?? await strapi.documents(PROFILE).create({ data: { idamboxUser: user.documentId, enrolmentSource: "MANUAL" } as never }) as unknown as Row;
    const profile = await profileOf(one);
    const campus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "People centre", code: "PEOPLE1" } });
    const secondCampus = await strapi.documents("api::lms-campus.lms-campus").create({ data: { name: "People second centre", code: "PEOPLE2" } });
    await strapi.documents(PROFILE).update({ documentId: profile.documentId, data: { campus: campus.documentId, daySchoolLevel: "Y5", contactPhone: "0400000000" } });
    const second = await find(USER, { email: "lms.student.two@idambox.com" });
    const secondProfile = await profileOf(second);
    await strapi.documents(PROFILE).update({ documentId: secondProfile.documentId, data: { campus: secondCampus.documentId } });
    const candidate = await strapi.documents(USER).create({ data: { username: "journey-people-candidate", email: "journey-people-candidate@example.test", displayName: "Journey Tutor candidate", accountStatus: "active", protected: false } as never });
    const assigned = await strapi.documents(USER).create({ data: { username: "journey-people-tutor", email: "journey-people-tutor@example.test", displayName: "Journey assigned Tutor", accountStatus: "active", protected: false } as never });
    const grant = await runtime.request(`/api/v1/lms/admin/people/${assigned.documentId}/tutor_role`, { method: "POST", headers: {
      authorization: `Bearer ${credentials.adminOne}`, "content-type": "application/json" }, body: JSON.stringify({ data: {
        requestId: randomUUID(), expectedUpdatedAt: new Date(String(assigned.updatedAt)).toISOString(), reason: "Prepare an assigned Tutor for portal review." } }) });
    assert.equal(grant.status, 200, await grant.clone().text());
    await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classB.documentId, data: { tutors: { connect: [assigned.documentId] } } }));
    const adminOne = await find(USER, { email: "lms.admin.one@idambox.com" });
    const adminTwo = await find(USER, { email: "lms.admin.two@idambox.com" });
    await profileOf(adminOne); await profileOf(adminTwo);
    return { learnerId: one.documentId, learnerName: String(one.displayName), secondId: second.documentId, secondName: String(second.displayName),
      campusId: campus.documentId, secondCampusId: secondCampus.documentId, candidateId: candidate.documentId, candidateEmail: String(candidate.email), candidateName: String(candidate.displayName),
      tutorId: assigned.documentId, tutorName: String(assigned.displayName), tutorEmail: String(assigned.email), classId: classB.documentId,
      adminOneId: adminOne.documentId, adminTwoId: adminTwo.documentId, secondEmail: String(second.email) };
  };
  /** Class-job-only preparation: ordinary transitions use the actual admitted services, never lifecycle patches. */
  const prepareAdminClassJob = async (classId: string) => {
    const cls = await strapi.db.query(CLASS).findOne({ where: { documentId: classId }, populate: ["campus", "academicPeriod", "subjectLevel"] });
    assert.ok(cls?.campus);
    const adminOne = await find(USER, { email: "lms.admin.one@idambox.com" });
    const adminTwo = await find(USER, { email: "lms.admin.two@idambox.com" });
    // Administrator One normally has no Tutor standing. Another administrator grants it through the real workflow
    // so both personas can select their own eligible reference and reach the server's self-add check.
    const grant = await runtime.request(`/api/v1/lms/admin/people/${adminOne.documentId}/tutor_role`, { method: "POST", headers: {
      authorization: `Bearer ${credentials.adminTwo}`, "content-type": "application/json" }, body: JSON.stringify({ data: {
        requestId: randomUUID(), expectedUpdatedAt: new Date(String(adminOne.updatedAt)).toISOString(), reason: "Prepare eligible self-add refusal control." } }) });
    assert.equal(grant.status, 200, await grant.clone().text());
    const created = await runtime.request("/api/v1/lms/admin/classes", { method: "POST", headers: {
      authorization: `Bearer ${credentials.adminTwo}`, "content-type": "application/json" }, body: JSON.stringify({ data: {
        requestId: randomUUID(), className: "Existing self assignments", campusId: cls.campus.documentId,
        academicPeriodId: cls.academicPeriod.documentId, subjectLevelId: cls.subjectLevel.documentId } }) });
    assert.equal(created.status, 201, await created.clone().text());
    const selfClass = (await created.json() as { data: { documentId: string } }).data;
    // Historical membership is the explicit seed positive control; the acting administrator never assigns self.
    await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: selfClass.documentId,
      data: { tutors: [adminOne.documentId, adminTwo.documentId] } } as never));
    const leadWrite = require(nodePath.join(strapi.dirs.dist.root, "src/lms/enrolment/lead-write.js")) as typeof import("../../src/lms/enrolment/lead-write");
    for (let n = 0; n < 25; n++) {
      const lead = await strapi.db.transaction(() => leadWrite.createApplicant(strapi, { firstName: `Long roster learner ${n} `.repeat(4).trim(),
        lastName: "Class journey", contactEmail: `class-roster-${n}@example.test`, dateOfBirth: "1990-01-01", contactPhone: "0400000111",
        enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", campus: cls.campus.documentId })) as { documentId: string; updatedAt: string };
      const approved = await runtime.request(`/api/v1/lms/admin/enrolments/${lead.documentId}/approve`, { method: "POST", headers: {
        authorization: `Bearer ${credentials.adminOne}`, "content-type": "application/json" }, body: JSON.stringify({ data: {
          requestId: randomUUID(), expectedUpdatedAt: new Date(String(lead.updatedAt)).toISOString(), reason: "Prepare real paginated class roster.",
          destination: "CLASS", classId } }) });
      assert.equal(approved.status, 200, await approved.clone().text());
    }
    return { selfClassId: selfClass.documentId, adminOneName: String(adminOne.displayName), adminTwoName: String(adminTwo.displayName) };
  };
  /** Dedicated timetable journey: guarded sessions are created only by admitted generation, then read through the portal DTO. */
  const prepareAdminTimetable = async () => {
    const base = await prepareAdminEnrolments();
    const period = await strapi.documents("api::lms-academic-period.lms-academic-period").create({ data: {
      year: 2099, periodType: "TERM", sequence: 7,
      startDate: "2099-01-05T00:00:00.000Z", endDate: "2099-01-18T00:00:00.000Z",
    } as never });
    const classIds: string[] = [];
    for (const [name, campusId] of [["Timetable first campus", base.campusId], ["Timetable second campus", base.secondCampusId]]) {
      const headers = { authorization: `Bearer ${credentials.adminOne}`, "content-type": "application/json" };
      const response = await runtime.request("/api/v1/lms/admin/classes", { method: "POST", headers, body: JSON.stringify({ data: {
        requestId: randomUUID(), className: name, campusId, subjectLevelId: base.subjectLevelId, academicPeriodId: period.documentId,
      } }) });
      assert.equal(response.status, 201, await response.clone().text());
      const cls = (await response.json() as { data: { documentId: string; updatedAt: string } }).data;
      classIds.push(cls.documentId);
      const generated = await runtime.request(`/api/v1/lms/admin/classes/${cls.documentId}/sessions/generate`, { method: "POST", headers, body: JSON.stringify({ data: {
        requestId: randomUUID(), expectedUpdatedAt: cls.updatedAt, weekday: 1, startTime: "09:00", durationMinutes: 60,
        campusId, reason: "Prepare real dated timetable journey.",
      } }) });
      assert.equal(generated.status, 200, await generated.clone().text());
      const outcome = await generated.json() as { data: { createdIds: string[] } }; assert.ok(outcome.data.createdIds.length);
    }
    // Populate the first roster through the admitted approval service; the second remains empty.
    const leadWrite = require(nodePath.join(strapi.dirs.dist.root, "src/lms/enrolment/lead-write.js")) as typeof import("../../src/lms/enrolment/lead-write");
    const applicant = await strapi.db.transaction(() => leadWrite.createApplicant(strapi, {
      firstName: "Timetable learner with a deliberately long display name", lastName: "Journey",
      contactEmail: `timetable-learner-${Date.now()}@example.test`, contactPhone: "0400000111", dateOfBirth: "1990-01-01",
      enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", campus: base.campusId,
    })) as { documentId: string; updatedAt: string };
    const approved = await runtime.request(`/api/v1/lms/admin/enrolments/${applicant.documentId}/approve`, { method: "POST", headers: {
      authorization: `Bearer ${credentials.adminOne}`, "content-type": "application/json" }, body: JSON.stringify({ data: {
        requestId: randomUUID(), expectedUpdatedAt: new Date(String(applicant.updatedAt)).toISOString(), reason: "Prepare real whole-roll correction roster.",
        destination: "CLASS", classId: classIds[0] } }) });
    assert.equal(approved.status, 200, await approved.clone().text());
    const adminOne = await find(USER, { email: "lms.admin.one@idambox.com" });
    const adminTwo = await find(USER, { email: "lms.admin.two@idambox.com" });
    const listed = await runtime.request(`/api/v1/lms/admin/sessions?from=2099-01-05&to=2099-01-18&classId=${classIds[0]}`, { headers: { authorization: `Bearer ${credentials.adminOne}` } });
    assert.equal(listed.status, 200, await listed.clone().text());
    const sessions = (await listed.json() as { data: { sessions: { documentId: string; updatedAt: string }[] } }).data.sessions;
    assert.equal(sessions.length, 2);
    for (const session of sessions) { assert.ok(session.documentId); assert.ok(Number.isFinite(Date.parse(session.updatedAt))); }
    return { timetableClassIds: classIds, timetableCampusIds: [base.campusId, base.secondCampusId], timetableSessionIds: sessions.map(session => session.documentId), timetableAdminIds: [adminOne.documentId, adminTwo.documentId] };
  };
  const path = `/api/v1/lms/writing_submissions/${submission.documentId}`;
  const read = (bearer = credentials.student, suffix = path) => runtime.request(suffix, { headers: { authorization: `Bearer ${bearer}` } });
  const transition = async (action: "marking" | "publish" | "reset", extra: Record<string, unknown> = {}) => {
    const current = await find(SUBMISSION, { documentId: submission.documentId });
    const response = await runtime.request(`${path}/${action}`, { method: action === "marking" ? "PUT" : "POST",
      headers: { authorization: `Bearer ${credentials.tutor}`, "content-type": "application/json" },
      body: JSON.stringify({ data: { expectedUpdatedAt: new Date(String(current.updatedAt)).toISOString(), ...extra } }),
    });
    assert.equal(response.status, 200, await response.clone().text());
  };
  return {
    credentials, subject, tutorSubmissionId: tutorOwn.documentId, submissionId: submission.documentId, homeworkId: homework.documentId, classId: classA.documentId, tutorClassId: tutorClass.documentId, foreignClassId: classB.documentId,
    async placementCapability(assignmentId: string, expire = false) {
      const assignment = await strapi.db.query("api::lms-online-test-assignment.lms-online-test-assignment").findOne({ where: { documentId: assignmentId }, populate: ["student"] });
      assert.ok(assignment?.student);
      const capability = placementCapabilities.get(String(assignment.student.email)); assert.ok(capability);
      if (expire) {
        const uid = "api::lms-exam-attempt-token.lms-exam-attempt-token";
        const tokens = await strapi.db.query(uid).findMany({ where: { assignment: { id: assignment.id } } });
        const meta = strapi.db.metadata.get(uid);
        const expiresColumn = meta.attributes.expiresAt as { columnName: string };
        for (const token of tokens) await strapi.db.connection(meta.tableName).where({ id: token.id }).update({ [expiresColumn.columnName]: new Date(Date.now() - 60_000) });
      }
      return { capability };
    },
    read, prepareAdminEnrolments, prepareAdminPlacement, prepareAdminPeople, prepareAdminClassJob, prepareAdminTimetable,
    finishAdminTrialSessions: async () => { assert.ok(finishTrialSessions); await finishTrialSessions(); },
    verifyAdminLifecycle: async () => { assert.ok(lifecycleVerify); await lifecycleVerify(); },
    limitAdminPlacement: async () => {
      const role = await strapi.db.query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { slug: "lms" } }, populate: ["functions"] }); assert.ok(role);
      await strapi.documents("api::role.role").update({ documentId: role.documentId,
        data: { functions: role.functions.filter((fn: { menuPath: string }) => fn.menuPath === "Admin:Placement").map((fn: { documentId: string }) => fn.documentId) } } as never);
    },
    limitAdminEnrolments: async () => {
      const role = await strapi.db.query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { slug: "lms" } }, populate: ["functions"] });
      assert.ok(role);
      await strapi.documents("api::role.role").update({ documentId: role.documentId,
        data: { functions: role.functions.filter((fn: { menuPath: string }) => fn.menuPath === "Admin:Enrolments").map((fn: { documentId: string }) => fn.documentId) } } as never);
    },
    verifyAdminFamily: async () => {
      const guardian = await strapi.db.query(USER).findOne({ where: { email: guardianEmail }, populate: ["roles"] });
      assert.ok(guardian); assert.equal(guardian.roles.filter((role: { name: string }) => role.name === "Parent").length, 1);
      const links = await strapi.db.query("api::lms-guardian-link.lms-guardian-link").findMany({ where: { guardian: { documentId: guardian.documentId }, status: "ACTIVE" }, populate: ["student"] });
      assert.equal(links.length, 2);
      for (const link of links) assert.equal(await strapi.db.query("api::lms-learner-consent.lms-learner-consent").count({ where: { student: { documentId: link.student.documentId } } }), 2);
    },
    readOnlyAdminClasses: async () => {
      const fn = await strapi.db.query("api::function.function").findOne({ where: { menuPath: "Admin:Classes", application: { slug: "lms" } }, populate: ["functionApis"] }); assert.ok(fn);
      await strapi.documents("api::function.function").update({ documentId: fn.documentId,
        data: { functionApis: fn.functionApis.filter((api: { url: string }) => api.url.startsWith("GET:")).map((api: { documentId: string }) => api.documentId) } } as never);
    },
    rosterOnlyAdminClasses: async () => {
      const fn = await strapi.db.query("api::function.function").findOne({ where: { menuPath: "Admin:Classes", application: { slug: "lms" } }, populate: ["functionApis"] }); assert.ok(fn);
      await strapi.documents("api::function.function").update({ documentId: fn.documentId,
        data: { functionApis: fn.functionApis.filter((api: { url: string }) => api.url === "GET:/api/v1/lms/admin/classes/{classId}/roster").map((api: { documentId: string }) => api.documentId) } } as never);
    },
    restrictAdmin: async () => {
      const role = await strapi.db.query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { slug: "lms" } } });
      assert.ok(role);
      // Document Service invalidates the effective-grant generation; raw query updates would bypass that boundary.
      await strapi.documents("api::role.role").update({ documentId: role.documentId, data: { functions: [] } } as never);
    },
    prepareMedia: async (bytes: Buffer) => {
      assert.ok(bytes.length > 0 && bytes.length <= PRIVATE_READ_MAX_BYTES);
      const files = () => strapi.db.query("plugin::upload.file");
      const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", extensions: new Set([".pdf"]),
        files, providerName: () => "local", transport: () => createLocalPrivateObjectTransport(process.env.IDAMBOX_PRIVATE_LOCAL_DIR!, { expectedApplication: "lms", kind: "local" }, PRIVATE_READ_MAX_BYTES) });
      const stored = await storage.put(bytes, { ext: ".pdf", mime: "application/pdf" });
      const file = await files().findOne({ where: { id: stored.fileId } }) as Row;
      const material = await strapi.documents("api::lms-material.lms-material").create({ data: { title: "Private class material", description: "Authorized material description", module: module.documentId, pdf: stored.fileId } });
      const recording = await strapi.documents("api::lms-class-recording.lms-class-recording").create({ data: { title: "Private journey recording", description: "Admitted journey video", module: module.documentId, uploadStatus: "READY", videoProviderId: "12345" } });
      const video = await strapi.documents("api::lms-homework-video.lms-homework-video").create({ data: { title: "Private journey homework video", description: "Admitted journey video", module: module.documentId, uploadStatus: "READY", videoProviderId: "12345" } });
      return { materialId: material.documentId, fileId: file.documentId, classId: classA.documentId, recordingId: recording.documentId, videoId: video.documentId };
    },
    mark: (points = 0) => transition("marking", { tutorFeedback: reviewedSentinels[0], tutorCorrection: reviewedSentinels[1], tutorRubric: [{ criterionId: criterion.documentId, points }], finalScore: points }),
    publish: () => transition("publish"), reset: () => transition("reset"),
    enrolTutor: () => seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: tutorClass.documentId, data: { students: { connect: [tutor.documentId] } } })),
    revoke: () => seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [one.documentId] } } })),
  };
}

/** A fresh direct-id fixture beyond the first catalogue page, prepared only for the definition proof. */
async function prepareTestDetail(runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>>, classId: string, tutorClassId: string) {
  const TEST = "api::lms-online-test.lms-online-test";
  const module = await runtime.strapi.documents("api::lms-module.lms-module").create({ data: {
    title: "Cold definition module", moduleType: "LESSON", orderIndex: 104, lmsClass: classId,
  } });
  for (let i = 0; i < 101; i++) await runtime.strapi.documents(TEST).create({ data: {
    title: "Cold definition test", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId,
  } });
  const rows = await runtime.strapi.db.query(TEST).findMany({ where: { module: { documentId: module.documentId } }, orderBy: { documentId: "asc" } }) as Row[];
  const target = rows.at(-1)!;
  const question = await runtime.strapi.documents("api::lms-online-test-question.lms-online-test-question").create({ data: {
    onlineTest: target.documentId, body: "Cold definition question", order: 1, points: 1, answerMode: "SINGLE",
    explanation: "Withheld definition explanation", options: [{ text: "One", isCorrect: true }, { text: "Two", isCorrect: false }],
  } });
  const tutorModule = await runtime.strapi.documents("api::lms-module.lms-module").create({ data: {
    title: "Enrolled Tutor test module", moduleType: "LESSON", orderIndex: 105, lmsClass: tutorClassId,
  } });
  const tutorTest = await runtime.strapi.documents(TEST).create({ data: { title: "Own enrolled Tutor test", testType: "MODULE", deliveryMode: "ONLINE", module: tutorModule.documentId } });
  const classRow = await runtime.strapi.documents(CLASS).findOne({ documentId: classId, populate: ["subjectLevel", "students"] }) as unknown as { subjectLevel: Row; students: Row[] };
  const student = classRow.students.find(row => row.email === "lms.student.one@idambox.com"); assert.ok(student);
  const entrance = await runtime.strapi.documents(TEST).create({ data: { title: "Assigned journey entrance test", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: classRow.subjectLevel.documentId } });
  const assignment = await runtime.strapi.documents("api::lms-online-test-assignment.lms-online-test-assignment").create({ data: { student: student.documentId, onlineTest: entrance.documentId } });
  for (const test of [tutorTest, entrance]) await runtime.strapi.documents("api::lms-online-test-question.lms-online-test-question").create({ data: {
    onlineTest: test.documentId, body: "Assigned journey question", order: 1, points: 1, answerMode: "SINGLE",
    options: [{ text: "One", isCorrect: true }, { text: "Two", isCorrect: false }],
  } });
  return { testId: target.documentId, questionId: question.documentId, tutorTestId: tutorTest.documentId, entranceTestId: entrance.documentId, assignmentId: assignment.documentId };
}

/** An exam link issued through the 08-04 token service for one MODULE test, plus a second test it must not open. */
async function prepareExamLink(runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>>, classId: string) {
  const TEST = "api::lms-online-test.lms-online-test";
  const host = runtime.strapi;
  const service = require(path.join(host.dirs.dist.root, "src/lms/exam/token-service.js")) as typeof import("../../src/lms/exam/token-service");
  const module = await host.documents("api::lms-module.lms-module").create({ data: {
    title: "Exam link module", moduleType: "TEST", orderIndex: 107, lmsClass: classId,
  } });
  const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", extensions: new Set([".png"]),
    files: () => host.db.query("plugin::upload.file"), providerName: () => "local",
    transport: () => createLocalPrivateObjectTransport(process.env.IDAMBOX_PRIVATE_LOCAL_DIR!, { expectedApplication: "lms", kind: "local" }, PRIVATE_READ_MAX_BYTES) });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==", "base64");
  const stored = await storage.put(png, { ext: ".png", mime: "image/png" });
  const image = await host.db.query("plugin::upload.file").findOne({ where: { id: stored.fileId } }); assert.ok(image);
  const make = async (title: string) => {
    const test = await host.documents(TEST).create({ data: { title, testType: "MODULE", deliveryMode: "ONLINE", durationSeconds: 1800, module: module.documentId } });
    await host.documents("api::lms-online-test-question.lms-online-test-question").create({ data: {
      onlineTest: test.documentId, body: "Exam link question", order: 1, points: 1, answerMode: "SINGLE",
      explanation: "Withheld exam explanation", options: [{ text: "One", isCorrect: true, image: stored.fileId }, { text: "Two", isCorrect: false }],
    } });
    return test;
  };
  const linked = await make("Exam link test"), other = await make("Second exam test");
  const student = await host.db.query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row | null;
  assert.ok(student);
  const assignment = await host.documents("api::lms-online-test-assignment.lms-online-test-assignment").create({ data: { student: student.documentId, onlineTest: linked.documentId } });
  let token = "";
  // Capture the link from the composed message; nothing is sent and the token is never logged.
  const mailer = { send: async (message: { text?: string }) => {
    token = /\/exam\/([A-Za-z0-9_-]{43})/.exec(message.text ?? "")?.[1] ?? ""; return { ok: true, provider: "stub" };
  } } as unknown as NonNullable<Parameters<typeof service.issueExamLink>[3]>["mailer"];
  await service.issueExamLink(host, assignment.documentId, 1, { mailer });
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  return { token, testId: linked.documentId, otherTestId: other.documentId, fileId: image.documentId };
}

// Process-only control keeps signed credentials and database mutations out of HTTP routes.
if (require.main === module) {
  let runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  let closing = false;
  let mediaDirectory: string | undefined;
  const close = async () => { if (closing) return; closing = true; try { await runtime?.close(); if (mediaDirectory) await rm(mediaDirectory, { recursive: true, force: true }); } finally { process.exit(0); } };
  process.on("SIGTERM", () => void close());
  process.on("disconnect", () => void close());
  void (async () => {
    mediaDirectory = await mkdtemp(path.join(process.cwd(), ".tmp/lms-browser-media-"));
    // The boot-started job worker runs real writing feedback (deterministic provider) for the Tutor journey.
    runtime = await bootLmsEndpointRuntime("lms_browser_writing", { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: mediaDirectory,
      IDAMBOX_JOB_POLL_MS: "500", LMS_PUBLIC_URL: "http://127.0.0.1:3000", IDAMBOX_MAIL_PROVIDER: "stub" }, { dialect: "sqlite", port: 3903, jobWorker: true });
    // Process-local deterministic provider: even configured credentials never cause remote transport.
    const provider = require(path.join(runtime.strapi.dirs.dist.root, "src/lms/media/video-provider.js")) as typeof import("../../src/lms/media/video-provider");
    provider.createVideoProvider = () => ({ resolve: async () => ({ playbackUrl: "https://vod.vimeocdn.com/local-fixture.wav", videoDuration: 12 }) });
    const journey = await seedWritingJourney(runtime);
    await journey.mark();
    process.send?.({ ready: true, credentials: journey.credentials, subject: journey.subject, tutorSubmissionId: journey.tutorSubmissionId, submissionId: journey.submissionId, homeworkId: journey.homeworkId });
    let detail: Awaited<ReturnType<typeof prepareTestDetail>> | undefined;
    process.on("message", (raw: unknown) => { void (async () => {
      const message = raw as { id: number; action: string; bytes?: string; submissionId?: string };
      try {
        if (message.action === "prepareClosure") {
          assert.ok(detail);
          const lmsClass = await runtime!.strapi.documents(CLASS).findOne({ documentId: journey.classId, populate: ["subjectLevel"] }) as unknown as { subjectLevel: Row };
          const point = await runtime!.strapi.db.query("api::lms-knowledge-point.lms-knowledge-point").findOne({ where: { subjectLevel: { documentId: lmsClass.subjectLevel.documentId } } }) as Row | null;
          assert.ok(point);
          await runtime!.strapi.documents("api::lms-online-test-question.lms-online-test-question").update({ documentId: detail.questionId, data: { knowledgePoints: [point.documentId] } });
          const module = await runtime!.strapi.documents("api::lms-module.lms-module").create({ data: {
            title: "Closure lesson", moduleType: "LESSON", orderIndex: 106, lmsClass: journey.classId,
          } });
          const homework = await runtime!.strapi.documents("api::lms-writing-homework.lms-writing-homework").create({ data: {
            title: "Closure writing", promptText: "Explain the complete journey.", module: module.documentId,
          } });
          const announcement = await runtime!.strapi.documents("api::lms-announcement.lms-announcement").create({ data: {
            title: "Closure class notice", body: "Private closure class instructions.", targetAudience: "STUDENTS", classes: [journey.classId],
          } });
          process.send?.({ id: message.id, ok: true, data: { homeworkId: homework.documentId, announcementId: announcement.documentId, classId: journey.classId, knowledgePointId: point.documentId } }); return;
        }
        if (message.action === "prepareMilestoneHomework") {
          // A complete writing context in Class A with no submission: the Student submits it in the browser (09-01).
          const scenario = await (await writingFeedbackFixtures(runtime!.strapi)).scenario(undefined, { submit: false });
          process.send?.({ id: message.id, ok: true, data: { homeworkId: scenario.homework.documentId, homeworkTitle: String(scenario.homework.title) } }); return;
        }
        if (message.action === "prepareTutorMarking") {
          // A complete writing context (type, tiers, settings) in Class A, written as seed data only.
          const fixtures = await writingFeedbackFixtures(runtime!.strapi);
          const scenario = await fixtures.scenario("My dog ran fast and I chased him.");
          process.send?.({ id: message.id, ok: true, data: { tutorSubmissionId: scenario.submission.documentId, homeworkTitle: String(scenario.homework.title) } }); return;
        }
        if (message.action === "readOnlyAdminClasses" || message.action === "rosterOnlyAdminClasses" || message.action === "verifyAdminFamily" || message.action === "restrictAdmin" || message.action === "finishAdminTrialSessions" || message.action === "verifyAdminLifecycle" || message.action === "limitAdminEnrolments" || message.action === "limitAdminPlacement") {
          await journey[message.action](); process.send?.({ id: message.id, ok: true }); return;
        }
        if (message.action === "countTutorClasses") {
          // Admin class reads are served in a later plan: count the person's class Tutor links directly.
          const personId = String((message as { personId?: unknown }).personId ?? "");
          const count = await runtime!.strapi.db.query("api::lms-class.lms-class").count({ where: { tutors: { documentId: personId } } });
          process.send?.({ id: message.id, ok: true, data: { count } }); return;
        }
        if (message.action === "prepareAdminClassJob") {
          process.send?.({ id: message.id, ok: true, data: await journey.prepareAdminClassJob(String((message as { classId?: string }).classId)) }); return;
        }
        if (message.action === "prepareAdminTimetable") {
          process.send?.({ id: message.id, ok: true, data: await journey.prepareAdminTimetable() }); return;
        }
        if (message.action === "prepareAdminPeople") {
          process.send?.({ id: message.id, ok: true, data: await journey.prepareAdminPeople() }); return;
        }
        if (message.action === "placementCapability") {
          const input = message as unknown as { assignmentId: string; expire?: boolean };
          process.send?.({ id: message.id, ok: true, data: await journey.placementCapability(input.assignmentId, input.expire) }); return;
        }
        if (message.action === "prepareAdminPlacement") {
          process.send?.({ id: message.id, ok: true, data: await journey.prepareAdminPlacement() }); return;
        }
        if (message.action === "prepareAdminEnrolments") {
          process.send?.({ id: message.id, ok: true, data: await journey.prepareAdminEnrolments((message as { mode?: "decisions" | "lifecycle" }).mode) }); return;
        }
        if (message.action === "feedbackJobs") {
          const where = { application: "lms", type: "writing-feedback", dedupeKey: { $startsWith: `writing-feedback:${String((message as { submissionId?: string }).submissionId)}:` } };
          const count = await runtime!.strapi.db.query(JOB as UID.ContentType).count({ where });
          process.send?.({ id: message.id, ok: true, data: { count } }); return;
        }
        if (message.action === "prepareExamLink") {
          process.send?.({ id: message.id, ok: true, data: await prepareExamLink(runtime!, journey.classId) }); return;
        }
        if (message.action === "prepareTestDetail") {
          detail = await prepareTestDetail(runtime!, journey.classId, journey.tutorClassId);
          process.send?.({ id: message.id, ok: true, data: detail }); return;
        }
        if (message.action === "assertUniqueTestAttempt") {
          assert.ok(detail);
          assert.equal(await runtime!.strapi.db.query("api::lms-online-test-attempt.lms-online-test-attempt").count({ where: { onlineTest: { documentId: detail.testId } } }), 1);
          process.send?.({ id: message.id, ok: true }); return;
        }
        if (message.action === "revokeTestAssignment") {
          assert.ok(detail);
          const uid = "api::lms-online-test-assignment.lms-online-test-assignment";
          const assignment = await runtime!.strapi.db.query(uid).findOne({ where: { documentId: detail.assignmentId } }); assert.ok(assignment);
          // Server-owned revocation is seeded directly in this disposable database.
          const metadata = runtime!.strapi.db.metadata.get(uid);
          await runtime!.strapi.db.connection(metadata.tableName).where({ id: assignment.id })
            .update({ [(metadata.attributes.revokedAt as { columnName: string }).columnName]: new Date() });
          process.send?.({ id: message.id, ok: true }); return;
        }
        if (message.action === "assertNoTestAttempt") {
          assert.ok(detail);
          assert.equal(await runtime!.strapi.db.query("api::lms-online-test-attempt.lms-online-test-attempt").count({ where: { onlineTest: { documentId: detail.testId } } }), 0);
          process.send?.({ id: message.id, ok: true }); return;
        }
        if (message.action === "prepareMedia") {
          assert.equal(typeof message.bytes, "string");
          const data = await journey.prepareMedia(Buffer.from(message.bytes!, "base64"));
          process.send?.({ id: message.id, ok: true, data }); return;
        }
        if (message.action === "mark") await journey.mark();
        else if (message.action === "publish") await journey.publish();
        else if (message.action === "reset") await journey.reset();
        else if (message.action === "enrolTutor") await journey.enrolTutor();
        else if (message.action === "revoke") await journey.revoke();
        else throw new Error("Unknown journey action");
        process.send?.({ id: message.id, ok: true });
      } catch (error) { process.send?.({ id: message.id, error: String(error) }); }
    })(); });
  })().catch(async error => { process.send?.({ error: String(error) }); await runtime?.close(); if (mediaDirectory) await rm(mediaDirectory, { recursive: true, force: true }); process.exit(1); });
}
