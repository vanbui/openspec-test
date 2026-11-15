/* Ported by intent from the EdBright Portal source (apps/backend/src/services/offline-exam-omr/materialize.ts); retargeted to the lms-* model (Phase 8, D-20). */
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { gradeAnswers } from "@idambox/online-test-grading";
import { appendLmsEvent } from "../audit/event-log";
import { lockTestDefinitions } from "../attempts/definition-lock";
import { MAX_OMR_BATCH_SHEETS } from "./pdf";
import { deriveConfirmFlags } from "./review-flags";
import type { RecognitionRun } from "./run-proof";
import {
  OMR_ANSWER, OMR_ATTEMPT, findActiveAssignmentIds, findExistingAttempt, resolveOfflineExamTarget, resolveSheetStudent,
  studentInTargetClass, type ExistingAttempt, type OmrStudent,
} from "./target";
import {
  OmrError, isBlockingReviewFlagCode, reviewFlagKey, type ConfirmRequest, type ConfirmResult, type ConfirmSheetInput, type OfflineExamTarget,
} from "./types";

function fail(code: string, message: string, status = 409): never {
  throw new OmrError(code, message, status);
}

/** The operator-entered calendar date, stored at noon UTC so no time zone moves it to another day. */
export function exactCalendarDate(examDate: string): string {
  const match = typeof examDate === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDate) : null;
  const instant = match ? new Date(`${examDate}T12:00:00.000Z`) : null;
  if (!match || !instant || !Number.isFinite(instant.getTime()) || instant.getUTCFullYear() !== Number(match[1])
    || instant.getUTCMonth() + 1 !== Number(match[2]) || instant.getUTCDate() !== Number(match[3])) {
    fail("invalid-exam-date", "Exam date must be a calendar date in YYYY-MM-DD format.", 400);
  }
  return instant.toISOString();
}

function validatePageShape(sheets: readonly ConfirmSheetInput[]): void {
  const indexes = sheets.map(sheet => sheet.pageIndex);
  if (indexes.some(index => index >= MAX_OMR_BATCH_SHEETS) || new Set(indexes).size !== indexes.length) {
    fail("confirm-shape", "Each reviewed sheet must have one unique page index.", 400);
  }
  for (const sheet of sheets) {
    const reason = sheet.excludeReason?.trim() ?? "";
    if (!sheet.include && !reason) fail("exclude-reason-required", "Every excluded sheet needs a reason.", 400);
    if (sheet.include && reason) fail("confirm-shape", "An included sheet cannot carry an exclusion reason.", 400);
  }
}

/** The signed run must match the target and cover every page, and each blocking machine flag must be acknowledged. */
function validateRun(input: ConfirmRequest, target: OfflineExamTarget, run: RecognitionRun | null): void {
  if (!run || run.recognitionRunId !== input.recognitionRunId || run.targetDocumentId !== target.documentId
    || run.targetFingerprint !== target.fingerprint || input.targetFingerprint !== run.targetFingerprint
    || run.pageCount !== run.pages.length || run.pageCount !== input.sheets.length) {
    fail("review-state-stale", "The upload no longer matches this test. Upload the sheets again.");
  }
  const pages = new Map(run.pages.map(page => [page.pageIndex, page]));
  for (const sheet of input.sheets) {
    const page = pages.get(sheet.pageIndex);
    if (!page) fail("review-state-stale", "A reviewed page is missing from the upload. Upload the sheets again.");
    const known = new Set(page.reviewFlags.map(reviewFlagKey));
    if (sheet.acceptedFlagCodes.some(key => !known.has(key))) fail("confirm-shape", "An acknowledgement does not belong to this upload.", 400);
    const accepted = new Set(sheet.acceptedFlagCodes);
    const open = sheet.include && page.reviewFlags.find(flag => isBlockingReviewFlagCode(flag.code) && !accepted.has(reviewFlagKey(flag)));
    if (open) fail("review-blocked", `Sheet ${sheet.pageIndex + 1}: ${open.message}`);
  }
}

type Prepared = { input: ConfirmSheetInput; student: OmrStudent; existing: ExistingAttempt | null };

async function prepareSheets(host: Core.Strapi, target: OfflineExamTarget, sheets: readonly ConfirmSheetInput[]): Promise<Prepared[]> {
  const resolved = [] as { input: ConfirmSheetInput; student: OmrStudent | null; inClass: boolean; existing: ExistingAttempt | null; active: string[] }[];
  for (const input of sheets.filter(sheet => sheet.include)) {
    const student = await resolveSheetStudent(host, input.studentNumber);
    const inClass = !!student && await studentInTargetClass(host, target, student);
    resolved.push({ input, student, inClass, existing: student && inClass ? await findExistingAttempt(host, target, student) : null,
      active: student && inClass ? await findActiveAssignmentIds(host, target, student) : [] });
  }
  const counts = new Map<string, number>();
  for (const row of resolved) if (row.student) counts.set(row.student.documentId, (counts.get(row.student.documentId) ?? 0) + 1);
  const prepared: Prepared[] = [];
  for (const row of resolved) {
    const flags = deriveConfirmFlags(row.input, { target, studentResolved: !!row.student, studentInClass: row.inClass,
      duplicate: !!row.student && (counts.get(row.student.documentId) ?? 0) > 1, existingAttemptSource: row.existing?.attemptSource ?? null,
      activeAssignmentIds: row.active, idVerified: row.input.idVerified, blankAnswersAcknowledged: row.input.blankAnswersAcknowledged === true });
    const blocking = flags.find(flag => isBlockingReviewFlagCode(flag.code));
    if (blocking || !row.student) fail("review-blocked", `Sheet ${row.input.pageIndex + 1}: ${blocking?.message ?? "The sheet does not resolve to one Student."}`);
    prepared.push({ input: row.input, student: row.student, existing: row.existing });
  }
  if (!prepared.length) fail("empty-confirm", "Include at least one reviewed sheet before confirming.");
  return prepared;
}

async function writeSheet(host: Core.Strapi, target: OfflineExamTarget, row: Prepared, submittedAt: string, runId: string) {
  const selections = new Map(target.questions.map(question => [question.id, row.input.selectedOptionIndices[String(question.order)] ?? []]));
  const grading = gradeAnswers(target.questions.map(question => ({ id: question.id, points: question.points,
    options: question.options.map(option => ({ text: option.text ?? "", isCorrect: option.isCorrect })), knowledgePoints: question.knowledgePoints })), selections);
  let attemptId: string;
  if (row.existing) {
    attemptId = row.existing.documentId;
    await host.documents(OMR_ATTEMPT).update({ documentId: attemptId, data: { score: grading.score, submittedAt } } as never);
  } else {
    // Born submitted and scored: an OMR attempt never passes through IN_PROGRESS.
    const created = await host.documents(OMR_ATTEMPT).create({ data: { student: row.student.documentId, onlineTest: target.documentId,
      attemptSource: "OMR", attemptStatus: "SUBMITTED", startedAt: submittedAt, submittedAt, elapsedSeconds: 0, score: grading.score } } as never);
    attemptId = (created as { documentId: string }).documentId;
  }
  const prior = new Map((row.existing?.answers ?? []).map(answer => [(answer.question as { id?: number } | null)?.id, answer.documentId]));
  const knowledgePointIds = await knowledgePointDocumentIds(host, target);
  for (const graded of grading.answers) {
    const question = target.questions.find(item => item.id === graded.questionId)!;
    const data = { selectedOptionIndices: graded.selectedOptionIndices, selectedOptionTexts: graded.selectedOptionTexts,
      correctOptionIndices: graded.correctOptionIndices, correctOptionTexts: graded.correctOptionTexts, isCorrect: graded.isCorrect,
      pointsAwarded: graded.pointsAwarded, knowledgePoints: graded.knowledgePointIds.map(id => knowledgePointIds.get(id)!) };
    const existing = prior.get(question.id);
    if (existing) await host.documents(OMR_ANSWER).update({ documentId: existing, data } as never);
    else await host.documents(OMR_ANSWER).create({ data: { ...data, attempt: attemptId, question: question.documentId } } as never);
  }
  await appendLmsEvent(host, { eventType: "SUBMITTED", occurredAt: new Date(), userDocumentId: row.student.documentId, actorRole: "Admin",
    sourceType: "online-test-attempt", sourceDocumentId: attemptId,
    dedupeKey: row.existing ? `online-test-attempt:${attemptId}:OMR_CORRECTED:${runId}` : `online-test-attempt:${attemptId}:SUBMITTED`,
    payload: { attemptStatus: "SUBMITTED", attemptSource: "OMR", score: grading.score, corrected: !!row.existing } });
  return { attemptId, corrected: !!row.existing };
}

async function knowledgePointDocumentIds(host: Core.Strapi, target: OfflineExamTarget): Promise<Map<number, string>> {
  const ids = [...new Set(target.questions.flatMap(question => (question.knowledgePoints ?? []).map(point => point.id)))];
  if (!ids.length) return new Map();
  const rows = await host.db.query("api::lms-knowledge-point.lms-knowledge-point").findMany({ where: { id: { $in: ids } }, select: ["id", "documentId"] }) as { id: number; documentId: string }[];
  return new Map(rows.map(row => [row.id, row.documentId]));
}

/**
 * Revalidate a reviewed batch and write it all or nothing. A sheet for a Student who already has an OMR attempt
 * corrects that attempt in place (a re-run is idempotent: one attempt per Student and test); an ONLINE attempt or
 * an active online assignment blocks the paper result.
 */
export async function confirmOfflineExam(host: Core.Strapi, input: ConfirmRequest, run: RecognitionRun | null): Promise<ConfirmResult> {
  const submittedAt = exactCalendarDate(input.examDate);
  validatePageShape(input.sheets);
  const initial = await resolveOfflineExamTarget(host, input.testDocumentId);
  validateRun(input, initial, run);
  await prepareSheets(host, initial, input.sheets);
  try {
    return await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      // Reserve the writer and lock the definition before every deciding read is repeated.
      await lockTestDefinitions(host, trx, [initial.id]);
      const target = await resolveOfflineExamTarget(host, input.testDocumentId);
      if (target.fingerprint !== initial.fingerprint) fail("review-state-stale", "The test changed after upload. Upload the sheets again.");
      validateRun(input, target, run);
      const prepared = (await prepareSheets(host, target, input.sheets)).sort((a, b) => a.student.documentId.localeCompare(b.student.documentId));
      const written = [];
      for (const row of prepared) written.push(await writeSheet(host, target, row, submittedAt, input.recognitionRunId));
      return { submittedCount: written.length, correctedExistingOmrCount: written.filter(row => row.corrected).length,
        excludedPages: input.sheets.filter(sheet => !sheet.include).map(sheet => sheet.pageIndex).sort((a, b) => a - b),
        submissionDocumentIds: written.map(row => row.attemptId) };
    });
  } catch (error) {
    if (error instanceof OmrError) throw error;
    const text = String((error as { message?: unknown })?.message ?? "");
    if (/unique|duplicate|serializ|could not serialize/i.test(text)) fail("confirm-conflict", "Another write changed this batch. Refresh and review again.");
    throw error;
  }
}
