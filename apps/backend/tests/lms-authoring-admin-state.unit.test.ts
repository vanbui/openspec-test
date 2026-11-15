import assert from "node:assert/strict";
import { test } from "node:test";
import { blankQuestion, blankTest, saveProblem, reconcilePreview, requestFailure } from "../src/admin/lms/authoring/state";
import type { LoadedTestOutput } from "../src/lms/authoring/types";
test("imported questions require explicit review and unresolved anchors refuse saving", () => {
  const draft = { ...blankTest(), title: "Review", questions: [blankQuestion(1)] };
  assert.match(saveProblem(draft, new Set(), true)!, /every imported question/);
  assert.equal(saveProblem(draft, new Set([1]), true), null);
  draft.questions[0].body = "⟦image:i1⟧";
  assert.match(saveProblem(draft, new Set([1]), true)!, /unresolved/);
});
test("reconcile preview names removals and refuses foreign identities", () => {
  const question = { ...blankQuestion(1), documentId: "q1" };
  const stored = { ...blankTest(), documentId: "test", title: "Saved", questions: [question], hasSubmissions: false } as LoadedTestOutput;
  assert.deepEqual(reconcilePreview(stored, { ...stored, questions: [] }), { questionsToDelete: ["q1"], passagesToDelete: [] });
  assert.throws(() => reconcilePreview(stored, { ...stored, questions: [{ ...question, documentId: "foreign" }] }), /Reload/);
});
test("conflict, refusal and uncertain-save messages retain the draft", () => {
  for (const status of [400, 401, 403, 409, 500]) assert.match(requestFailure({ response: { status } }), /retained/);
});
