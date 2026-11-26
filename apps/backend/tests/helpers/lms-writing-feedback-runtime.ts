import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import path from "node:path";
import { parseWritingFeedbackConfig, type WritingFeedbackConfig } from "../../src/lms/writing/feedback-config";
import { WRITING_FEEDBACK_JOB, writingFeedbackDedupeKey, type WritingFeedbackPayload } from "../../src/lms/writing/feedback-completion";
import { createJobStore } from "../../src/platform/jobs/store";
import type { JobAuthority } from "../../src/platform/jobs/transitions";

/*
 * Writing-feedback completion fixtures over the seeded LMS development data: Class A (year 3) with Student One and
 * the Tutor. Each scenario gets its own homework, criteria and SUBMITTED submission, an enqueued and claimed
 * lms/writing-feedback job linked through the request-link capability, and a valid three-part bundle.
 */
export const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
export const CLASS = "api::lms-class.lms-class";
export const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
export const CRITERION = "api::lms-criterion.lms-criterion";
export const SETTINGS = "api::lms-writing-ai-settings.lms-writing-ai-settings";
export const USER = "api::idambox-user.idambox-user";
export const JOB = "api::idambox-job.idambox-job";
export type Row = { id: number; documentId: string; [key: string]: unknown };

export const writingConfig = (raw: unknown = {}): WritingFeedbackConfig => {
  const result = parseWritingFeedbackConfig(raw, { attemptMs: 30_000, leaseMs: 60_000 });
  assert.equal(result.status, "available");
  return (result as { config: WritingFeedbackConfig }).config;
};

/**
 * The capability lives in module-level async context, so the modules that issue and consume it must be the booted
 * instance's own compiled copies (dist), never the test build's separate copies.
 */
export function distWritingModules(strapi: Core.Strapi) {
  const load = <T>(relative: string) => require(path.join(strapi.dirs.dist.root, relative)) as T;
  return {
    authority: load<typeof import("../../src/lms/writing/feedback-authority")>("src/lms/writing/feedback-authority.js"),
    completion: load<typeof import("../../src/lms/writing/feedback-completion")>("src/lms/writing/feedback-completion.js"),
    coordination: load<typeof import("../../src/lms/writing/feedback-coordination")>("src/lms/writing/feedback-coordination.js"),
  };
}

export async function writingFeedbackFixtures(strapi: Core.Strapi) {
  const dist = distWritingModules(strapi);
  const { runAdvisoryWrite } = dist.authority;
  const { completeWritingFeedback } = dist.completion;
  const { lockWritingFeedbackContext, writingFeedbackInputDigest } = dist.coordination;
  const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as {
    create: (p: unknown) => Promise<Row>; update: (p: unknown) => Promise<Row>; findOne: (p: unknown) => Promise<Row | null>;
  };
  const find = async (uid: string, where: Record<string, unknown>, populate?: unknown) => {
    const row = await query(uid).findOne({ where, ...(populate ? { populate } : {}) }) as Row | null;
    assert.ok(row, `${uid} fixture`); return row;
  };
  const tutor = await find(USER, { email: "lms.tutor@idambox.com" });
  const student = await find(USER, { email: "lms.student.one@idambox.com" });
  const classA = await find(CLASS, { className: "LMS Development Class A" }, { subjectLevel: { populate: { level: true } } });
  assert.ok(((classA.subjectLevel as Row).level as Row).value, "seeded year level");
  if (!await query(SETTINGS).findOne({})) {
    await query(SETTINGS).create({ data: { feedbackPrompt: "Feedback for {writingType}, Year {level}.",
      correctionPrompt: "Correct Year {level} {writingType} writing.", rubricPrompt: "Score against {rubricCriteria}." } });
  }
  const config = writingConfig();
  const store = createJobStore(strapi, { enabled: application => application === "lms" });
  let order = 200;

  async function scenario(text = "The kite fell. I got it back and we went home.", { submit = true } = {}) {
    const module = await docs("api::lms-module.lms-module").create({ data: { title: `Writing feedback ${order}`, moduleType: "LESSON", orderIndex: order++, lmsClass: classA.documentId } });
    const ideas = await docs(CRITERION).create({ data: { name: "Ideas", tiers: [{ points: 0, description: "None" }, { points: 2, description: "Some" }, { points: 4, description: "Developed" }] } });
    const language = await docs(CRITERION).create({ data: { name: "Ideas", tiers: [{ points: 0, description: "None" }, { points: 3, description: "Clear" }] } });
    const homework = await docs(HOMEWORK).create({ data: { title: "Kite story", writingType: "narrative", promptText: "Write a narrative about a small challenge.",
      module: module.documentId, criteria: [ideas.documentId, language.documentId] } });
    // `submit: false` leaves the homework open for a Student to submit through the web app (09-01 milestone journey).
    if (!submit) return { module, homework, criteria: [ideas, language], submission: undefined as unknown as Row };
    const submission = await docs(SUBMISSION).create({ data: { student: student.documentId, writingHomework: homework.documentId, submissionText: text,
      published: false, submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
    return { module, homework, criteria: [ideas, language], submission };
  }

  /** The digest a request would record, computed under the same coordination. */
  async function inputDigest(submissionDocumentId: string, digestConfig = config): Promise<string> {
    return strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      const snapshot = await lockWritingFeedbackContext(strapi, trx, { submissionDocumentId, actorDocumentId: tutor.documentId });
      return writingFeedbackInputDigest(snapshot.stored, digestConfig.digest);
    });
  }

  /** Enqueue, link through request-link, and claim: the state a worker holds after generation. */
  async function requested(submissionDocumentId: string, options: { claim?: boolean } = {}) {
    const payload: WritingFeedbackPayload = {
      submissionDocumentId, actorDocumentId: tutor.documentId, intent: randomBytes(32).toString("hex"),
      inputDigest: await inputDigest(submissionDocumentId), configDigest: config.digest, adaptationVersion: 1, schemaVersion: 1,
    };
    const job = await store.enqueue({ ...WRITING_FEEDBACK_JOB, dedupeKey: writingFeedbackDedupeKey(payload), payload, userDocumentId: tutor.documentId }) as unknown as Row;
    await link(submissionDocumentId, job.id, payload.intent);
    let authority: JobAuthority | undefined;
    if (options.claim !== false) {
      const claim = await store.claim();
      assert.equal(claim?.status, "claimed");
      const claimed = (claim as unknown as { job: Row & { generation: number; leaseOwner: string } }).job;
      assert.equal(claimed.id, job.id, "the scenario's job is the one claimed");
      authority = { id: claimed.id, generation: claimed.generation, leaseOwner: claimed.leaseOwner };
    }
    return { payload, job, authority: authority! };
  }

  async function link(submissionDocumentId: string, jobId: number, intent: string) {
    await strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      const row = await query(SUBMISSION).findOne({ where: { documentId: submissionDocumentId } }) as Row;
      await runAdvisoryWrite({ purpose: "request-link", host: strapi, trx, target: { id: row.id, documentId: row.documentId, updatedAt: row.updatedAt }, jobId, intent },
        { aiDraftJob: jobId, aiRequestedAt: new Date().toISOString(), aiDraftFeedback: null, aiDraftCorrection: null, aiDraftRubric: null },
        data => query(SUBMISSION).update({ where: { id: row.id }, data }));
    });
  }

  const bundle = (s: Awaited<ReturnType<typeof scenario>>, text = String(s.submission.submissionText)) => ({
    feedback: { feedback: "A clear opening with a real problem." }, correction: { correction: text },
    rubric: { rubric: [{ criterionId: s.criteria[0]!.documentId, points: 2 }, { criterionId: s.criteria[1]!.documentId, points: 0 }] },
  });

  const complete = (request: Awaited<ReturnType<typeof requested>>, value: unknown, extra: Partial<Parameters<typeof import("../../src/lms/writing/feedback-completion").completeWritingFeedback>[1]> = {}) =>
    completeWritingFeedback(strapi, { authority: request.authority, payload: request.payload, bundle: value, config,
      signal: new AbortController().signal, deadline: Date.now() + 25_000, ...extra });

  const load = (documentId: string) => query(SUBMISSION).findOne({ where: { documentId }, populate: { aiDraftJob: true, publishedBy: true } }) as Promise<Row>;
  const jobStatus = async (id: number) => (await query(JOB).findOne({ where: { id } }) as Row).status;

  return { dist, runAdvisoryWrite, query, docs, tutor, student, classA, config, store, scenario, requested, link, bundle, complete, load, jobStatus, inputDigest };
}

/** A promise you can resolve from outside, for deterministic barriers. */
export function gate() {
  let open!: () => void;
  const opened = new Promise<void>(resolve => { open = resolve; });
  return { open, opened };
}
