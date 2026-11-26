import type { Core } from "@strapi/strapi";
import { buildQuestionData, buildQuestionUpdateData, gatherAllQuestions } from "./build-question-data";
import { normalizeTestForEdit } from "./normalize-test";
import { validateAuthoringPayload, validateOfflineConstraints } from "./validate-payload";
import { findDuplicateDocumentIds, findForeignDocumentIds, findMovedQuestionDocumentIds, planReconcile } from "./reconcile";
import { parseAuthoringTarget, normalizeAuthoringSchedule } from "./target";
import { lockTestDefinitions } from "../attempts/definition-lock";
import type { AuthoringTestInput, LoadedTestOutput } from "./types";
/** One limit for authoring payloads: validation and the route-scoped JSON parser (global::lms-authoring-body). */
export const AUTHORING_PAYLOAD_LIMIT_BYTES = 4 * 1024 * 1024;
export const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const populate = { module: true, subjectLevel: true, passages: { populate: { images: true } },
  questions: { populate: { options: { populate: { image: true } }, images: true, knowledgePoints: true, passage: true } } };
export const TEST_HAS_ASSIGNMENTS_MESSAGE = "This test has been assigned, so it cannot be deleted. Revoke its assignments to stop every exam link.";
export function authoringFailure(status: number, message: string): never {
  throw Object.assign(new Error(message), { status, expose: true, name: status === 409 ? "ConflictError" : "ValidationError" });
}
export async function loadTest(host: Core.Strapi, documentId: string): Promise<LoadedTestOutput> {
  const row = await host.documents(TEST).findOne({ documentId, populate } as never);
  if (!row) return authoringFailure(404, "Test not found.");
  const attempts = await host.db.query(ATTEMPT).count({ where: { onlineTest: { documentId } } });
  return normalizeTestForEdit(row, attempts > 0);
}
export function validateTree(input: AuthoringTestInput): void {
  validateAuthoringPayload(input);
  if (!Array.isArray(input.questions) || !Array.isArray(input.passages)) authoringFailure(400, "Questions and passages must be arrays.");
  if (gatherAllQuestions(input).length > 2000 || input.passages.length > 2000 || Buffer.byteLength(JSON.stringify(input)) > AUTHORING_PAYLOAD_LIMIT_BYTES) authoringFailure(400, "Authoring payload exceeds the limit.");
  const identity = (value: unknown) => value === undefined || (typeof value === "string" && /^[a-z0-9]{24}$/.test(value));
  const media = (value: unknown) => Array.isArray(value) && value.every(id => Number.isSafeInteger(id) && id > 0);
  const orders = new Set<number>();
  for (const q of gatherAllQuestions(input)) {
    if (!identity(q.documentId) || !media(q.imageIds) || !Array.isArray(q.knowledgePointDocumentIds) || q.knowledgePointDocumentIds.some(id => !identity(id))
      || (q.explanation !== undefined && typeof q.explanation !== "string") || q.order <= 0 || orders.has(q.order)
      || q.options.length > 100 || q.options.some(o => typeof o.isCorrect !== "boolean" || typeof o.text !== "string" || (o.imageId != null && (!Number.isSafeInteger(o.imageId) || o.imageId <= 0)))) authoringFailure(400, "Invalid question fields or repeated question order.");
    orders.add(q.order);
  }
  for (const p of input.passages) if (!identity(p.documentId) || !media(p.imageIds) || !Array.isArray(p.questions)) authoringFailure(400, "Invalid passage fields.");
  const duplicate = findDuplicateDocumentIds(input);
  if (duplicate.questions.length || duplicate.passages.length) authoringFailure(400, "Repeated document identity.");
  for (const q of gatherAllQuestions(input)) {
    if (/⟦(?:formula|image):/.test(q.body + q.explanation + q.options.map(o => o.text).join(""))) authoringFailure(400, "Resolve all import placeholders before saving.");
  }
  for (const p of input.passages) if (/⟦(?:formula|image):/.test(p.body)) authoringFailure(400, "Resolve all import placeholders before saving.");
}
export async function saveTest(host: Core.Strapi, input: AuthoringTestInput, documentId?: string) {
  validateTree(input);
  return host.db.transaction(async ({ trx }) => {
    const row = documentId ? await host.db.query(TEST).findOne({ where: { documentId } }) : null;
    if (documentId && !row) return authoringFailure(404, "Test not found.");
    await lockTestDefinitions(host, trx, row ? [row.id] : []);
    const stored = documentId ? await loadTest(host, documentId) : null;
    if (stored?.hasSubmissions) authoringFailure(409, "A test definition with an attempt cannot change.");
    if (stored) {
      const foreign = findForeignDocumentIds(stored, input);
      if (foreign.passages.length || foreign.questions.length || findMovedQuestionDocumentIds(stored, input).length) authoringFailure(400, "Question or passage identity does not belong here.");
    } else if (input.passages.some(p => p.documentId) || gatherAllQuestions(input).some(q => q.documentId)) authoringFailure(400, "New tests cannot reuse document identities.");
    const target = parseAuthoringTarget(input);
    const data = { title: input.title, durationSeconds: input.durationSeconds, testType: target.type === "module" ? "MODULE" : "ENTRANCE",
      deliveryMode: input.deliveryMode === "offline" ? "OFFLINE" : "ONLINE", module: target.type === "module" ? target.moduleDocumentId : null,
      subjectLevel: target.type === "entrance" ? target.subjectLevelDocumentId : null, ...normalizeAuthoringSchedule(target, input), answerKeyConfirmedAt: null };
    const test = documentId ? await host.documents(TEST).update({ documentId, data } as never) : await host.documents(TEST).create({ data } as never);
    const id = test!.documentId;
    const plan = stored ? planReconcile(stored, input) : { questionsToDelete: [], passagesToDelete: [] };
    for (const q of plan.questionsToDelete) await host.documents(QUESTION).delete({ documentId: q });
    for (const p of input.passages) {
      const data = { body: p.body, images: p.imageIds, onlineTest: id };
      const passage = p.documentId ? await host.documents(PASSAGE).update({ documentId: p.documentId, data } as never) : await host.documents(PASSAGE).create({ data } as never);
      for (const q of p.questions) await writeQuestion(q, passage!.documentId);
    }
    for (const q of input.questions) await writeQuestion(q, null);
    for (const p of plan.passagesToDelete) await host.documents(PASSAGE).delete({ documentId: p });
    return loadTest(host, id);
    async function writeQuestion(q: AuthoringTestInput["questions"][number], passage: string | null) {
      if (q.documentId) await host.documents(QUESTION).update({ documentId: q.documentId, data: buildQuestionUpdateData(q, id, passage) } as never);
      else await host.documents(QUESTION).create({ data: buildQuestionData(q, id, passage ?? undefined) } as never);
    }
  });
}
export async function changeDraft(host: Core.Strapi, id: string, operation: "delete" | "confirm") {
  return host.db.transaction(async ({ trx }) => {
    const row = await host.db.query(TEST).findOne({ where: { documentId: id } });
    if (!row) return authoringFailure(404, "Test not found.");
    await lockTestDefinitions(host, trx, [row.id]);
    const stored = await loadTest(host, id);
    if (stored.hasSubmissions) authoringFailure(409, "A test with an attempt cannot change.");
    // 08-REVIEW B-WR-04: deleting a test must not orphan its assignments and their exam links.
    if (operation === "delete" && await host.db.query("api::lms-online-test-assignment.lms-online-test-assignment")
      .count({ where: { onlineTest: { id: row.id } } })) authoringFailure(409, TEST_HAS_ASSIGNMENTS_MESSAGE);
    if (operation === "confirm") {
      validateTree(stored);
      validateOfflineConstraints(stored);
      await host.documents(TEST).update({ documentId: id, data: { answerKeyConfirmedAt: new Date().toISOString() } });
      return loadTest(host, id);
    }
    for (const q of [...stored.questions, ...stored.passages.flatMap(p => p.questions)]) await host.documents(QUESTION).delete({ documentId: q.documentId });
    for (const p of stored.passages) await host.documents(PASSAGE).delete({ documentId: p.documentId });
    await host.documents(TEST).delete({ documentId: id });
    return { deleted: true };
  });
}
export async function testStats(host: Core.Strapi, id: string) {
  const test = await loadTest(host, id);
  const where = { onlineTest: { documentId: id } };
  const total = await host.db.query(ATTEMPT).count({ where });
  const submitted = await host.db.query(ATTEMPT).count({ where: { ...where, attemptStatus: "SUBMITTED" } });
  const questions = await Promise.all([...test.questions, ...test.passages.flatMap(p => p.questions)].map(async q => {
    const where = { question: { documentId: q.documentId }, attempt: { attemptStatus: "SUBMITTED", onlineTest: { documentId: id } } };
    const query = host.db.query("api::lms-online-test-answer.lms-online-test-answer");
    return { documentId: q.documentId, order: q.order, answered: await query.count({ where }), correct: await query.count({ where: { ...where, isCorrect: true } }) };
  }));
  return { attempts: total, submitted, questions };
}
export async function listTests(host: Core.Strapi, page: number, pageSize: number) {
  const rows = await host.documents(TEST).findMany({ start: (page - 1) * pageSize, limit: pageSize, sort: [{ title: "asc" }, { id: "asc" }] });
  const total = await host.documents(TEST).count({});
  const data = await Promise.all(rows.map(async row => {
    const test = await loadTest(host, row.documentId);
    return { documentId: test.documentId, title: test.title, type: test.type, deliveryMode: test.deliveryMode,
      hasSubmissions: test.hasSubmissions, answerKeyConfirmedAt: test.answerKeyConfirmedAt, questionCount: test.questions.length + test.passages.reduce((n, p) => n + p.questions.length, 0) };
  }));
  const [modules, subjectLevels] = await Promise.all([
    host.documents("api::lms-module.lms-module").findMany({ fields: ["title"], sort: { title: "asc" }, limit: 1000 }),
    host.documents("api::lms-subject-level.lms-subject-level").findMany({ populate: { subject: true, level: true }, limit: 1000 }),
  ]);
  const targets = {
    modules: modules.map(row => ({ documentId: row.documentId, label: row.title })),
    subjectLevels: subjectLevels.map(row => {
      const value = row as unknown as { documentId: string; subject?: { name?: string }; level?: { name?: string } };
      return { documentId: value.documentId, label: `${value.subject?.name ?? "Subject"} · ${value.level?.name ?? "Level"}` };
    }),
  };
  return { data, pagination: { page, pageSize, total, hasMore: page * pageSize < total }, targets };
}
