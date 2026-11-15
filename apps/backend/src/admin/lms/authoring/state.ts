import type { AuthoringQuestionInput, AuthoringTestInput, LoadedTestOutput } from "../../../lms/authoring/types";
import { findForeignDocumentIds, planReconcile } from "../../../lms/authoring/reconcile";
export const blankQuestion = (order: number): AuthoringQuestionInput => ({ questionType: "single", body: "", explanation: "", points: 1, order, imageIds: [], knowledgePointDocumentIds: [], options: [{ text: "", isCorrect: true, imageId: null }, { text: "", isCorrect: false, imageId: null }] });
export const blankTest = (): AuthoringTestInput => ({ title: "", durationSeconds: null, type: "module", deliveryMode: "online", moduleDocumentId: "", passages: [], questions: [] });
export const allQuestions = (draft: AuthoringTestInput) => [...draft.questions, ...draft.passages.flatMap(p => p.questions)];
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
  return null;
}
export function requestFailure(error: unknown): string {
  const value = error as { response?: { status?: number; data?: { error?: { message?: string } } } };
  const status = value?.response?.status;
  if (status === 409) return "The test has attempts or its definition is locked. Your draft is retained.";
  if (status === 401 || status === 403) return "Your session or authoring permission is unavailable. Your draft is retained.";
  if (status === 400) return value.response?.data?.error?.message ?? "Check the fields and answer key. Your draft is retained.";
  return "The request failed. Your draft is retained; reload the saved test before retrying an uncertain save.";
}
