import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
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
  const credentials = {
    student: await runtime.token(subject), foreign: await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com")),
    tutor: await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com")),
    foreignTutor: await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com")),
    csrm: await runtime.token(subject, "csrm"),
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
    read,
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
    enrolTutor: () => strapi.documents(CLASS).update({ documentId: tutorClass.documentId, data: { students: { connect: [tutor.documentId] } } }),
    revoke: () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [one.documentId] } } }),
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
  const make = async (title: string) => {
    const test = await host.documents(TEST).create({ data: { title, testType: "MODULE", deliveryMode: "ONLINE", durationSeconds: 1800, module: module.documentId } });
    await host.documents("api::lms-online-test-question.lms-online-test-question").create({ data: {
      onlineTest: test.documentId, body: "Exam link question", order: 1, points: 1, answerMode: "SINGLE",
      explanation: "Withheld exam explanation", options: [{ text: "One", isCorrect: true }, { text: "Two", isCorrect: false }],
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
  return { token, testId: linked.documentId, otherTestId: other.documentId };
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
