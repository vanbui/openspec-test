import type { Core, UID } from "@strapi/strapi";
import type { AcademicContext } from "../../src/lms/http/academic";
import functionPolicy from "../../src/policies/idambox-function-api";
import scopePolicy from "../../src/policies/lms-record-scope";
import { serveStudentWriting } from "../../src/lms/writing/student";
import { serveWritingReads } from "../../src/lms/writing/reads";
import { updateWritingMarking, publishWritingMark, resetWritingSubmission } from "../../src/lms/writing/transitions";
import { requestWritingFeedback } from "../../src/lms/writing/feedback-jobs";
import { createWritingFeedbackHandler, readWritingFeedbackConfig } from "../../src/lms/writing/feedback-handler";
import { deterministicWritingTransport } from "../../src/lms/writing/feedback-deterministic";
import { composeProductionJobs } from "../../src/platform/jobs/production-registry";
import { createJobRunner } from "../../src/platform/jobs/runner";
import { readJobRunnerConfig } from "../../src/platform/jobs/config";
import { createPendingEnrolment } from "../../src/lms/enrolment/pending";
import { approveEnrolment } from "../../src/lms/enrolment/approve";
import { createAssignments } from "../../src/lms/admin/assignments/service";
import { issueExamLink, hashExamToken, resolveExamToken } from "../../src/lms/exam/token-service";
import { assertFixtureGate, assertLocalConfiguration } from "./gates";
import { localExamMailer } from "./local-transports";
import type { ScenarioName, ScenarioReport } from "./report";

type Row = { id: number; documentId: string; [key: string]: unknown };
type Actors = { student: Row; tutor: Row; lmsClass: Row; adminId: number };
type Output = { read: () => Promise<string | null>; write: (link: string) => Promise<void> };
type Prepared = { actors: Actors; module?: Row; homework?: Row; criterion?: Row; submission?: Row; test?: Row; assignment?: Row; lead?: Row; campus?: Row };
const USER = "api::idambox-user.idambox-user", CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module", HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const CRITERION = "api::lms-criterion.lms-criterion", SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const TEST = "api::lms-online-test.lms-online-test", ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const LEAD = "api::lms-enrolment.lms-enrolment", TOKEN = "api::lms-exam-attempt-token.lms-exam-attempt-token";
const ESSAY = "The kite fell into the tree. We worked together to bring it home.";
const FEEDBACK = "You described the problem clearly. Tell us more about the ending.";
const PREFIX = "lms-uat-fixtures:v1:";
const query = (host: Core.Strapi, uid: string) => host.db.query(uid as UID.ContentType);
const docs = (host: Core.Strapi, uid: string) => host.documents(uid as never) as unknown as {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
};
const relation = (row: Row | undefined, key: string) => row?.[key] as Row | undefined;
const conflict = (): never => { throw new Error("FIXTURE_OWNERSHIP_CONFLICT"); };
const requireProof = (ok: unknown) => { if (!ok) throw new Error("FIXTURE_PROOF_FAILED"); };
const name = (scenario: ScenarioName) => `${PREFIX}${scenario}`;

async function unique(host: Core.Strapi, uid: string, where: Record<string, unknown>, populate?: unknown): Promise<Row | undefined> {
  const rows = await query(host, uid).findMany({ where, limit: 2, ...(populate ? { populate } : {}) }) as Row[];
  if (rows.length > 1) conflict();
  return rows[0];
}

async function admin(host: Core.Strapi, id: number, actions: string[]) {
  const user = await host.db.query("admin::user").findOne({ where: { id, isActive: true }, populate: ["roles"] });
  if (!user) throw new Error("FIXTURE_ADMIN_REQUIRED");
  const permission = host.service("admin::permission") as unknown as {
    engine: { generateUserAbility: (user: unknown) => Promise<{ can: (action: string, subject?: string) => boolean }> };
  };
  const ability = await permission.engine.generateUserAbility(user);
  if (actions.some(action => !ability.can(action))) throw new Error("FIXTURE_ADMIN_PERMISSION_REQUIRED");
}

async function admitted(host: Core.Strapi, actor: Row, operation: string, params: Record<string, string> = {}, data?: unknown): Promise<AcademicContext> {
  const ctx: AcademicContext = { state: { idamboxUser: { documentId: actor.documentId },
    idamboxClient: { clientId: null, application: "lms" } }, params, query: {}, querystring: "",
    ...(data === undefined ? {} : { request: { body: { data } } }) };
  if (!await functionPolicy(ctx, { application: "lms", operation }, { strapi: host })
    || !await scopePolicy(ctx, { operation }, { strapi: host })) throw new Error("FIXTURE_ACTOR_ADMISSION_REFUSED");
  return ctx;
}

async function resolveActors(host: Core.Strapi, adminId: number, scenario: ScenarioName): Promise<Actors> {
  const { DEVELOPMENT_FIXTURE_SUBJECTS } = await import("../../src/keycloak/development-fixture-subjects");
  const find = async (email: "lms.student.one@idambox.com" | "lms.tutor@idambox.com") => {
    const row = await unique(host, USER, { email });
    if (!row || row.accountStatus !== "active" || row.externalSubject !== DEVELOPMENT_FIXTURE_SUBJECTS[email]) {
      throw new Error("FIXTURE_SEEDED_ACTOR_REQUIRED");
    }
    return row;
  };
  const student = await find("lms.student.one@idambox.com"), tutor = await find("lms.tutor@idambox.com");
  const lmsClass = await unique(host, CLASS, { className: "LMS Development Class A" }, { students: true, tutors: true });
  if (!lmsClass || !(lmsClass.students as Row[]).some(row => row.documentId === student.documentId)
    || !(lmsClass.tutors as Row[]).some(row => row.documentId === tutor.documentId)) throw new Error("FIXTURE_CLASS_OWNERSHIP_REQUIRED");
  await admitted(host, student, "GET:/api/v1/lms/classes/{classId}", { classId: lmsClass.documentId });
  await admitted(host, tutor, "GET:/api/v1/lms/classes/{classId}", { classId: lmsClass.documentId });
  const actions = scenario === "exam-link" ? ["admin::lms.test-assignment.manage", "admin::lms.exam-link.send"]
    : scenario.endsWith("enrolment") ? ["admin::lms.enrolment.approve"] : [];
  // Even writing-only invocations deliberately select an existing administrative operator.
  await admin(host, adminId, actions);
  return { student, tutor, lmsClass, adminId };
}

/** Complete read-only preflight of each namespace before any selected scenario creates a record. */
export async function preflightScenario(host: Core.Strapi, scenario: ScenarioName, adminId: number): Promise<Prepared> {
  assertFixtureGate(); assertLocalConfiguration();
  const actors = await resolveActors(host, adminId, scenario), prepared: Prepared = { actors };
  if (scenario === "rejected-enrolment") throw new Error("FIXTURE_REJECTION_SERVICE_UNAVAILABLE");
  if (scenario === "approved-enrolment") {
    prepared.campus = await unique(host, "api::lms-campus.lms-campus", { name: name(scenario) });
    if (prepared.campus && prepared.campus.code !== "LMS-UAT-APPROVED-V1") conflict();
    prepared.lead = await unique(host, LEAD, { contactEmail: "lms-uat-approved-v1@example.invalid" }, { campus: true, provisionedUser: true });
    const lead = prepared.lead;
    if (lead && (lead.firstName !== "Fixture" || lead.lastName !== "Approved"
      || !prepared.campus || relation(lead, "campus")?.documentId !== prepared.campus.documentId
      || !["PENDING", "APPROVED"].includes(String(lead.enrolmentStatus)))) conflict();
    const user = await unique(host, USER, { email: "lms-uat-approved-v1@example.invalid" });
    if (user && (!lead || relation(lead, "provisionedUser")?.documentId !== user.documentId)) conflict();
    return prepared;
  }
  const title = name(scenario);
  prepared.module = await unique(host, MODULE, { title }, { lmsClass: true });
  if (prepared.module && (prepared.module.description !== title || relation(prepared.module, "lmsClass")?.documentId !== actors.lmsClass.documentId)) conflict();
  if (scenario === "exam-link") {
    prepared.test = await unique(host, TEST, { title }, { module: true });
    if (prepared.test && (!prepared.module || relation(prepared.test, "module")?.documentId !== prepared.module.documentId
      || prepared.test.testType !== "MODULE" || prepared.test.deliveryMode !== "ONLINE"
      || prepared.test.startDate != null || prepared.test.endDate != null)) conflict();
    if (prepared.test) {
      const assignments = await query(host, ASSIGNMENT).findMany({ where: { onlineTest: { documentId: prepared.test.documentId } }, populate: { student: true } }) as Row[];
      if (assignments.length > 1 || assignments.some(row => relation(row, "student")?.documentId !== actors.student.documentId || row.revokedAt)) conflict();
      prepared.assignment = assignments[0];
    }
    return prepared;
  }
  prepared.criterion = await unique(host, CRITERION, { name: title }, { tiers: true });
  if (prepared.criterion && JSON.stringify((prepared.criterion.tiers as Row[]).map(tier => ({ points: tier.points, description: tier.description })))
    !== JSON.stringify([{ points: 0, description: "Keep practising" }, { points: 2, description: "Clear ideas" }])) conflict();
  prepared.homework = await unique(host, HOMEWORK, { title }, { module: true, criteria: true });
  if (prepared.homework && (!prepared.module || relation(prepared.homework, "module")?.documentId !== prepared.module.documentId
    || prepared.homework.promptText !== "Write a story about a kite." || prepared.homework.writingType !== "narrative"
    || prepared.homework.startDate != null || prepared.homework.endDate != null
    || (prepared.homework.criteria as Row[]).length !== 1
    || (prepared.homework.criteria as Row[])[0]?.documentId !== prepared.criterion?.documentId)) conflict();
  if (prepared.homework) {
    const submissions = await query(host, SUBMISSION).findMany({ where: { writingHomework: { documentId: prepared.homework.documentId } }, populate: { student: true, aiDraftJob: true } }) as Row[];
    if (submissions.length > 1 || submissions.some(row => relation(row, "student")?.documentId !== actors.student.documentId
      || row.submissionText !== ESSAY || !["DRAFT", "SUBMITTED"].includes(String(row.submissionStatus)))) conflict();
    prepared.submission = submissions[0];
    if (prepared.submission) {
      await admitted(host, actors.student, "GET:/api/v1/lms/writing_submissions/{submissionId}", { submissionId: prepared.submission.documentId });
      await admitted(host, actors.tutor, "GET:/api/v1/lms/writing_submissions/{submissionId}", { submissionId: prepared.submission.documentId });
    }
  }
  if (scenario === "unpublished-advisory") {
    if (prepared.submission?.published || prepared.submission?.markedAt) conflict();
    const config = readWritingFeedbackConfig(host);
    if (!config || config.provider !== "deterministic") throw new Error("FIXTURE_LOCAL_FEEDBACK_REQUIRED");
    if (!await query(host, "api::lms-writing-ai-settings.lms-writing-ai-settings").findOne({})) throw new Error("FIXTURE_FEEDBACK_SETTINGS_REQUIRED");
    const linked = relation(prepared.submission, "aiDraftJob");
    const active = await query(host, "api::idambox-job.idambox-job").findMany({ where: { status: { $in: ["pending", "processing"] } }, limit: 2 }) as Row[];
    if (active.some(row => row.id !== linked?.id)) throw new Error("FIXTURE_UNRELATED_JOBS_PRESENT");
    if (linked && linked.status !== "completed") throw new Error("FIXTURE_PARTIAL_JOB_REQUIRES_REVIEW");
  }
  return prepared;
}

async function ownRead(host: Core.Strapi, actors: Actors, id: string): Promise<Row> {
  return (await serveWritingReads(host, await admitted(host, actors.student, "GET:/api/v1/lms/writing_submissions/{submissionId}", { submissionId: id }), "get-writing-submission")).data as Row;
}

async function writing(host: Core.Strapi, scenario: ScenarioName, p: Prepared): Promise<ScenarioReport> {
  const { actors } = p, title = name(scenario);
  p.module ??= await docs(host, MODULE).create({ data: { title, description: title, moduleType: "LESSON", orderIndex: 9000, lmsClass: actors.lmsClass.documentId } });
  p.criterion ??= await docs(host, CRITERION).create({ data: { name: title, tiers: [{ points: 0, description: "Keep practising" }, { points: 2, description: "Clear ideas" }] } });
  p.homework ??= await docs(host, HOMEWORK).create({ data: { title, promptText: "Write a story about a kite.", writingType: "narrative", module: p.module.documentId, criteria: [p.criterion.documentId] } });
  const studentCall = async (action: "create" | "update" | "submit", id?: string) => serveStudentWriting(host,
    await admitted(host, actors.student, `${action === "update" ? "PUT" : "POST"}:/api/v1/lms/writing_submissions${action === "create" ? "" : `/{submissionId}${action === "submit" ? "/submit" : ""}`}`,
      id ? { submissionId: id } : {}, action === "create" ? { homeworkId: p.homework!.documentId, submissionText: ESSAY } : action === "update" ? { submissionText: ESSAY } : {}), action);
  if (!p.submission) p.submission = (await studentCall("create")).data as Row;
  const id = p.submission.documentId;
  if (p.submission.submissionStatus === "DRAFT") {
    await studentCall("update", id); await studentCall("submit", id);
  }
  let stored = await query(host, SUBMISSION).findOne({ where: { documentId: id }, populate: { aiDraftJob: true } }) as Row;
  const tutorCall = async (action: "marking" | "publish" | "reset", data: Record<string, unknown>) => {
    const ctx = await admitted(host, actors.tutor, `${action === "marking" ? "PUT" : "POST"}:/api/v1/lms/writing_submissions/{submissionId}/${action}`, { submissionId: id }, data);
    const operation = action === "marking" ? updateWritingMarking : action === "publish" ? publishWritingMark : resetWritingSubmission;
    await operation(host, ctx);
    stored = await query(host, SUBMISSION).findOne({ where: { documentId: id }, populate: { aiDraftJob: true } }) as Row;
  };
  if (scenario === "unpublished-advisory") {
    if (!relation(stored, "aiDraftJob")) {
      const handler = createWritingFeedbackHandler(host, process.env, { transport: deterministicWritingTransport });
      const jobs = composeProductionJobs(host, [handler]);
      await requestWritingFeedback(host, await admitted(host, actors.tutor, "POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs", { submissionId: id }, {}));
      // Another local worker of the same runtime may claim the job first; the stored terminal state is the proof.
      await createJobRunner(host, readJobRunnerConfig(), jobs.registry).runOne();
      for (let wait = 0; wait < 120; wait++) {
        stored = await query(host, SUBMISSION).findOne({ where: { documentId: id }, populate: { aiDraftJob: true } }) as Row;
        if (!["pending", "processing"].includes(String(relation(stored, "aiDraftJob")?.status))) break;
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    }
    requireProof(relation(stored, "aiDraftJob")?.status === "completed" && stored.aiDraftFeedback && !stored.published && !stored.markedAt);
  } else {
    const resetAlreadyDone = scenario === "reset-writing" && !stored.markedAt && !stored.published
      && await query(host, "api::lms-event-log.lms-event-log").count({ where: { sourceDocumentId: id, eventType: "RESET" } }) > 0;
    if (!resetAlreadyDone) {
      if (!stored.markedAt) await tutorCall("marking", { expectedUpdatedAt: new Date(String(stored.updatedAt)).toISOString(), tutorFeedback: FEEDBACK,
        tutorCorrection: ESSAY, tutorRubric: [{ criterionId: p.criterion.documentId, points: 2 }], finalScore: 2 });
      if (!stored.published) await tutorCall("publish", { expectedUpdatedAt: new Date(String(stored.updatedAt)).toISOString() });
      if (scenario === "reset-writing") await tutorCall("reset", { expectedUpdatedAt: new Date(String(stored.updatedAt)).toISOString() });
    }
    requireProof(scenario === "published-writing" ? stored.published && stored.releasedAt && stored.finalScore === 2
      : !stored.published && !stored.markedAt && stored.tutorFeedback == null && stored.aiDraftFeedback == null);
  }
  const student = await ownRead(host, actors, id);
  requireProof(student.submissionStatus === "SUBMITTED" && student.submissionText === ESSAY);
  if (scenario === "published-writing") requireProof(student.tutorFeedback === FEEDBACK && student.finalScore === 2);
  else requireProof(student.tutorFeedback === undefined && student.finalScore === undefined && student.aiDraftFeedback === undefined);
  requireProof(await query(host, "api::lms-event-log.lms-event-log").count({ where: { sourceDocumentId: id, eventType: "SUBMITTED", actor: { documentId: actors.student.documentId } } }) === 1);
  return { scenario, status: "verified", code: "FIXTURE_STATE_VERIFIED", ids: [p.homework.documentId, id] };
}

/** Operates only on a preflighted exact namespace; every transition repeats its native admission. */
export async function executeScenario(host: Core.Strapi, scenario: ScenarioName, prepared: Prepared, output?: Output): Promise<ScenarioReport> {
  assertFixtureGate(); assertLocalConfiguration();
  // Resolve actors again at the transition boundary, including administrative permissions.
  const p = { ...prepared, actors: await resolveActors(host, prepared.actors.adminId, scenario) };
  if (scenario === "rejected-enrolment") throw new Error("FIXTURE_REJECTION_SERVICE_UNAVAILABLE");
  if (scenario === "approved-enrolment") {
    p.campus ??= await docs(host, "api::lms-campus.lms-campus").create({ data: { name: name(scenario), code: "LMS-UAT-APPROVED-V1" } });
    if (!p.lead) {
      await createPendingEnrolment(host, { firstName: "Fixture", lastName: "Approved", contactEmail: "lms-uat-approved-v1@example.invalid", campus: p.campus!.documentId });
      p.lead = await unique(host, LEAD, { contactEmail: "lms-uat-approved-v1@example.invalid" }, { campus: true, provisionedUser: true });
    }
    requireProof(p.lead);
    const response = await approveEnrolment(host, p.actors.adminId, { params: { enrolmentId: p.lead!.documentId }, query: {}, querystring: "", body: { data: {} } });
    requireProof(response.data.enrolmentStatus === "APPROVED" && (!response.data.passwordSetup || response.data.passwordSetup === "not-configured"));
    const row = await unique(host, LEAD, { documentId: p.lead!.documentId }, { provisionedUser: true });
    requireProof(row?.enrolmentStatus === "APPROVED" && relation(row, "provisionedUser")?.documentId === response.data.provisionedUser.documentId);
    requireProof(await query(host, "api::lms-learner-profile.lms-learner-profile").count({ where: { idamboxUser: { documentId: response.data.provisionedUser.documentId }, enrolmentSource: "ENROL" } }) === 1);
    return { scenario, status: "verified", code: "FIXTURE_STATE_VERIFIED", ids: [p.lead!.documentId, response.data.provisionedUser.documentId] };
  }
  if (scenario !== "exam-link") return writing(host, scenario, p);
  const title = name(scenario);
  p.module ??= await docs(host, MODULE).create({ data: { title, description: title, moduleType: "LESSON", orderIndex: 9000, lmsClass: p.actors.lmsClass.documentId } });
  p.test ??= await docs(host, TEST).create({ data: { title, testType: "MODULE", deliveryMode: "ONLINE", module: p.module.documentId } });
  if (!p.assignment) {
    await admin(host, p.actors.adminId, ["admin::lms.test-assignment.manage"]);
    const created = await createAssignments(host, p.test.documentId, [p.actors.student.documentId]);
    p.assignment = await unique(host, ASSIGNMENT, { documentId: created.assignmentDocumentIds[0] });
  }
  requireProof(p.assignment);
  const tokens = await query(host, TOKEN).findMany({ where: { assignment: { documentId: p.assignment!.documentId } } }) as Row[];
  if (tokens.length > 1) conflict();
  let link = await output?.read() ?? null;
  if (!tokens.length) {
    if (link) conflict();
    await admin(host, p.actors.adminId, ["admin::lms.exam-link.send"]);
    await issueExamLink(host, p.assignment!.documentId, p.actors.adminId, {
      config: { publicUrl: "http://localhost", ttlHours: 48 }, mailer: localExamMailer(async value => { link = value; await output?.write(value); }),
    });
  }
  const storedTokens = await query(host, TOKEN).findMany({ where: { assignment: { documentId: p.assignment!.documentId } } }) as Row[];
  requireProof(storedTokens.length === 1);
  if (!link) return { scenario, status: "issued-link-unrecoverable", code: "FIXTURE_ISSUED_LINK_UNRECOVERABLE", ids: [p.assignment!.documentId, storedTokens[0].documentId] };
  const raw = link.slice(link.lastIndexOf("/") + 1);
  requireProof(storedTokens[0].tokenHash === hashExamToken(raw));
  const admission = await resolveExamToken(host, raw);
  requireProof(admission.studentDocumentId === p.actors.student.documentId && admission.assignmentDocumentId === p.assignment!.documentId);
  return { scenario, status: "verified", code: "FIXTURE_STATE_VERIFIED", ids: [p.assignment!.documentId, storedTokens[0].documentId] };
}
