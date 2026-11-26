import type { AuthoringQuestionInput, AuthoringTestInput, LoadedTestOutput } from "../../../lms/authoring/types";
import { findForeignDocumentIds, planReconcile } from "../../../lms/authoring/reconcile";
import { failureMessage, failureStatus } from "../decisions";
/** Client copy of the server's AUTHORING_PAYLOAD_LIMIT_BYTES (lms/authoring/service.ts); the server refuses larger bodies with 413. */
export const AUTHORING_PAYLOAD_LIMIT_BYTES = 4 * 1024 * 1024;
export const blankQuestion = (order: number): AuthoringQuestionInput => ({ questionType: "single", body: "", explanation: "", points: 1, order, imageIds: [], knowledgePointDocumentIds: [], options: [{ text: "", isCorrect: true, imageId: null }, { text: "", isCorrect: false, imageId: null }] });
export const blankTest = (): AuthoringTestInput => ({ title: "", durationSeconds: null, type: "module", deliveryMode: "online", moduleDocumentId: "", passages: [], questions: [] });
export const allQuestions = (draft: AuthoringTestInput) => [...draft.questions, ...draft.passages.flatMap(p => p.questions)];
/** 08-REVIEW B-WR-03: offline tests need orders 1..N, so adding or removing a question renumbers them in page order. */
export function withContiguousOrder(draft: AuthoringTestInput): AuthoringTestInput {
  if (draft.deliveryMode !== "offline") return draft;
  let next = 0;
  const renumber = (q: AuthoringQuestionInput) => ({ ...q, order: ++next });
  const questions = draft.questions.map(renumber);
  return { ...draft, questions, passages: draft.passages.map(p => ({ ...p, questions: p.questions.map(renumber) })) };
}
export function reconcilePreview(stored: LoadedTestOutput | null, draft: AuthoringTestInput) {
  if (!stored) return { questionsToDelete: [], passagesToDelete: [] };
  const foreign = findForeignDocumentIds(stored, draft);
  if (foreign.questions.length || foreign.passages.length) throw new Error("Reload this test before saving.");
  return planReconcile(stored, draft);
}
export function saveProblem(draft: AuthoringTestInput, reviewed: ReadonlySet<number>, imported: boolean): string | null {
  if (!draft.title.trim()) return "Enter a title.";
  if (!allQuestions(draft).length) return "Add a question.";
  if (imported && allQuestions(draft).some(q => !reviewed.has(q.order))) return "Review every imported question before saving.";
  if (/⟦(?:formula|image):/.test(JSON.stringify(draft))) return "Replace unresolved formula and image placeholders before saving.";
  if (new TextEncoder().encode(JSON.stringify(draft)).length > AUTHORING_PAYLOAD_LIMIT_BYTES) return "This test is larger than 4 MiB. Split it into smaller tests before saving. Your draft is retained.";
  return null;
}
export function requestFailure(error: unknown): string {
  const status = failureStatus(error);
  // A 409 can also mean the test still has assignments (B-WR-04); the server's reason is shown when it gives one.
  if (status === 409) { const reason = failureMessage(error); return `${reason ?? "The test has attempts or its definition is locked."} Your draft is retained.`; }
  if (status === 401 || status === 403) return "Your session or authoring permission is unavailable. Your draft is retained.";
  if (status === 400) return failureMessage(error) ?? "Check the fields and answer key. Your draft is retained.";
  return "The request failed. Your draft is retained; reload the saved test before retrying an uncertain save.";
}
