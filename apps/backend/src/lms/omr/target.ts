/* Ported by intent from the EdBright Portal source (apps/backend/src/services/offline-exam-omr/target.ts); retargeted to the lms-* model (Phase 8, D-20). */
import { createHash } from "node:crypto";
import type { Core, UID } from "@strapi/strapi";
import { studentTestKey } from "../model/attempt";
import { OmrError, type OfflineExamTarget, type OfflineExamTargetQuestion, type TargetSummary } from "./types";

export const OMR_TEST = "api::lms-online-test.lms-online-test" as UID.ContentType;
export const OMR_ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt" as UID.ContentType;
export const OMR_ANSWER = "api::lms-online-test-answer.lms-online-test-answer" as UID.ContentType;
export const OMR_ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment" as UID.ContentType;
const USER = "api::idambox-user.idambox-user" as UID.ContentType;
const CLASS = "api::lms-class.lms-class" as UID.ContentType;
const DOCUMENT_ID = /^[a-z0-9]{24}$/;

type Row = { id: number; documentId: string; [key: string]: unknown };
const asRow = (value: unknown): Row | null =>
  value && typeof value === "object" && !Array.isArray(value) && Number.isInteger((value as Row).id)
    && typeof (value as Row).documentId === "string" ? value as Row : null;

function fail(message: string, code: string, status = 409): never {
  throw new OmrError(code, message, status);
}

function fingerprintOf(test: Row, classDocumentId: string, questions: readonly OfflineExamTargetQuestion[]): string {
  // Any change to the scored definition (order, points, mode, options, correctness) changes the fingerprint.
  const shape = { test: test.documentId, class: classDocumentId, questions: questions.map(question => ({
    id: question.documentId, order: question.order, points: question.points, mode: question.questionType,
    options: question.options.map(option => [option.text ?? "", option.isCorrect]),
  })) };
  return createHash("sha256").update(JSON.stringify(shape)).digest("base64url");
}

/** Resolve an offline module test whose answer key is confirmed, rechecking the shape every read. */
export async function resolveOfflineExamTarget(host: Core.Strapi, testDocumentId: string): Promise<OfflineExamTarget> {
  if (typeof testDocumentId !== "string" || !DOCUMENT_ID.test(testDocumentId)) fail("Select an offline test first.", "target-required", 400);
  const test = asRow(await host.documents(OMR_TEST).findOne({ documentId: testDocumentId, populate: {
    module: { populate: { lmsClass: true } },
    questions: { sort: [{ order: "asc" }, { documentId: "asc" }], populate: { options: true, knowledgePoints: true } },
  } } as never));
  if (!test) fail("The selected offline test is no longer available.", "target-not-found", 404);
  if (test.testType !== "MODULE" || test.deliveryMode !== "OFFLINE") fail("The selected test is not an offline module test.", "target-not-offline");
  if (typeof test.answerKeyConfirmedAt !== "string" || !test.answerKeyConfirmedAt) {
    fail("The target test answer key has not been confirmed.", "target-not-ready");
  }
  const module = asRow(test.module), lmsClass = asRow(module?.lmsClass);
  if (!module || !lmsClass) fail("The target test is missing its module or class.", "target-shape-invalid");
  const rows = Array.isArray(test.questions) ? test.questions.map(asRow) : [];
  if (rows.length < 1 || rows.length > 60 || rows.some(row => !row)) fail("The target test must contain between 1 and 60 questions.", "target-shape-invalid");
  const questions = (rows as Row[]).map((row): OfflineExamTargetQuestion => {
    const options = Array.isArray(row.options) ? row.options as { text?: string | null; isCorrect?: boolean }[] : [];
    if ((row.answerMode !== "SINGLE" && row.answerMode !== "MULTIPLE") || options.length < 2 || options.length > 5
      || !options.some(option => option.isCorrect === true) || !Number.isInteger(row.order)) {
      fail("The target test contains an incomplete question shape.", "target-shape-invalid");
    }
    return { id: row.id, documentId: row.documentId, order: row.order as number,
      questionType: row.answerMode === "MULTIPLE" ? "multiple" : "single",
      points: Number.isInteger(row.points) ? row.points as number : 1,
      options: options.map(option => ({ text: option.text ?? null, isCorrect: option.isCorrect === true })),
      knowledgePoints: (Array.isArray(row.knowledgePoints) ? row.knowledgePoints : []).map(point => ({ id: (point as Row).id })) };
  });
  if (questions.some((question, index) => question.order !== index + 1)) {
    fail("The target test question order must be unique and contiguous from 1.", "target-shape-invalid");
  }
  return {
    id: test.id, documentId: test.documentId, title: String(test.title ?? ""), deliveryMode: "offline", type: "module",
    answerKeyConfirmedAt: test.answerKeyConfirmedAt as string,
    module: { id: module.id, documentId: module.documentId, title: typeof module.title === "string" ? module.title : undefined,
      class: { id: lmsClass.id, documentId: lmsClass.documentId, className: typeof lmsClass.className === "string" ? lmsClass.className : undefined } },
    questions, fingerprint: fingerprintOf(test, lmsClass.documentId, questions),
  };
}

export function targetSummary(target: OfflineExamTarget, existingSubmissionCount = 0): TargetSummary {
  return { documentId: target.documentId, title: target.title, classLabel: target.module.class.className ?? target.module.class.documentId ?? "",
    questionCount: target.questions.length, existingSubmissionCount };
}

export type OmrStudent = { id: number; documentId: string; username: string; displayName: string };

/**
 * A sheet's student number is the Student's IdamBox User username when that username is exactly eight ASCII
 * digits, as in the source (its lmsuser username). Anything else never resolves, so the sheet stays blocked.
 */
export async function resolveSheetStudent(host: Core.Strapi, studentNumber: string): Promise<OmrStudent | null> {
  if (typeof studentNumber !== "string" || !/^\d{8}$/.test(studentNumber)) return null;
  const rows = await host.db.query(USER).findMany({ where: { username: studentNumber }, select: ["id", "documentId", "username", "displayName", "firstName", "lastName"] }) as Row[];
  if (rows.length !== 1 || rows[0].username !== studentNumber) return null;
  const row = rows[0];
  const name = typeof row.displayName === "string" && row.displayName ? row.displayName : [row.firstName, row.lastName].filter(Boolean).join(" ");
  return { id: row.id, documentId: row.documentId, username: studentNumber, displayName: name || studentNumber };
}

export async function studentInTargetClass(host: Core.Strapi, target: OfflineExamTarget, student: OmrStudent): Promise<boolean> {
  return !!await host.db.query(CLASS).findOne({ where: { documentId: target.module.class.documentId, students: { documentId: student.documentId } }, select: ["id"] });
}

export type ExistingAttempt = { id: number; documentId: string; attemptSource: "ONLINE" | "OMR"; answers: Row[] };

/** The one attempt a Student can hold for the test (studentTestKey is unique). */
export async function findExistingAttempt(host: Core.Strapi, target: OfflineExamTarget, student: OmrStudent): Promise<ExistingAttempt | null> {
  const row = asRow(await host.db.query(OMR_ATTEMPT).findOne({ where: { studentTestKey: studentTestKey(student.documentId, target.documentId) },
    populate: { answers: { populate: { question: true } } } }));
  if (!row) return null;
  if (row.attemptSource !== "ONLINE" && row.attemptSource !== "OMR") fail("Attempt state could not be verified.", "review-state-stale");
  return { id: row.id, documentId: row.documentId, attemptSource: row.attemptSource, answers: (row.answers as Row[] | undefined) ?? [] };
}

/** Active (unrevoked) online-take assignments block paper results until revoked (source #885). */
export async function findActiveAssignmentIds(host: Core.Strapi, target: OfflineExamTarget, student: OmrStudent): Promise<string[]> {
  const rows = await host.db.query(OMR_ASSIGNMENT).findMany({ where: { student: { documentId: student.documentId },
    onlineTest: { documentId: target.documentId }, revokedAt: { $null: true } }, select: ["documentId"] }) as Row[];
  return [...new Set(rows.map(row => row.documentId))].sort();
}

export type SheetQuestion = { order: number; optionCount: number; questionType: "single" | "multiple" };
export type RosterEntry = { documentId: string; displayName: string; studentNumber: string | null; attempt: "NONE" | "ONLINE" | "OMR"; activeAssignment: boolean };

/**
 * Assignment and attempt state for the target's class, for the review screen, with the answer-grid shape of each
 * question. Never includes scores, answers or which options are correct.
 */
export async function assignmentState(host: Core.Strapi, target: OfflineExamTarget): Promise<{ target: TargetSummary; questions: SheetQuestion[]; roster: RosterEntry[] }> {
  const lmsClass = await host.db.query(CLASS).findOne({ where: { documentId: target.module.class.documentId },
    populate: { students: { select: ["id", "documentId", "username", "displayName", "firstName", "lastName"] } } }) as Row | null;
  const students = ((lmsClass?.students as Row[] | undefined) ?? []).slice().sort((a, b) => String(a.username).localeCompare(String(b.username)));
  const roster: RosterEntry[] = [];
  let existing = 0;
  for (const row of students) {
    const username = typeof row.username === "string" ? row.username : "";
    const student: OmrStudent = { id: row.id, documentId: row.documentId, username, displayName: "" };
    const attempt = await findExistingAttempt(host, target, student);
    if (attempt) existing += 1;
    const name = typeof row.displayName === "string" && row.displayName ? row.displayName : [row.firstName, row.lastName].filter(Boolean).join(" ");
    roster.push({ documentId: row.documentId, displayName: name || username, studentNumber: /^\d{8}$/.test(username) ? username : null,
      attempt: attempt?.attemptSource ?? "NONE", activeAssignment: (await findActiveAssignmentIds(host, target, student)).length > 0 });
  }
  const questions = target.questions.map(question => ({ order: question.order, optionCount: question.options.length, questionType: question.questionType }));
  return { target: targetSummary(target, existing), questions, roster };
}
