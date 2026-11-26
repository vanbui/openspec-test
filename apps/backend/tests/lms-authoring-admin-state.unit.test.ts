import assert from "node:assert/strict";
import { test } from "node:test";
import { AUTHORING_PAYLOAD_LIMIT_BYTES as CLIENT_LIMIT, blankQuestion, blankTest, saveProblem, reconcilePreview, requestFailure } from "../src/admin/lms/authoring/state";
import { AUTHORING_PAYLOAD_LIMIT_BYTES } from "../src/lms/authoring/service";
import { fetchError } from "./helpers/admin-fetch-error";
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
  for (const status of [400, 401, 403, 409, 500]) assert.match(requestFailure(fetchError(status)), /retained/);
  assert.equal(requestFailure(fetchError(400, "Offline question order must contain every number from 1 to 3.")), "Offline question order must contain every number from 1 to 3.");
  assert.equal(requestFailure(fetchError(400)), "Check the fields and answer key. Your draft is retained.");
  for (const status of [401, 403]) assert.equal(requestFailure(fetchError(status)), "Your session or authoring permission is unavailable. Your draft is retained.");
  assert.equal(requestFailure(fetchError(409)), "The test has attempts or its definition is locked. Your draft is retained.");
  const generic = "The request failed. Your draft is retained; reload the saved test before retrying an uncertain save.";
  assert.equal(requestFailure(fetchError(500)), generic);
  assert.equal(requestFailure(new TypeError("Failed to fetch")), generic);
  assert.equal(requestFailure(undefined), generic);
});

test("a draft over the 4 MiB authoring limit is refused before any request and kept", () => {
  assert.equal(CLIENT_LIMIT, AUTHORING_PAYLOAD_LIMIT_BYTES);
  const draft = { ...blankTest(), title: "Large", questions: [{ ...blankQuestion(1), body: "x".repeat(AUTHORING_PAYLOAD_LIMIT_BYTES) }] };
  assert.equal(saveProblem(draft, new Set(), false), "This test is larger than 4 MiB. Split it into smaller tests before saving. Your draft is retained.");
  // UTF-8 bytes, not characters: 1.5 Mi three-byte characters exceed 4 MiB.
  const wide = { ...draft, questions: [{ ...blankQuestion(1), body: "€".repeat(1.5 * 1024 * 1024) }] };
  assert.match(saveProblem(wide, new Set(), false) ?? "", /larger than 4 MiB/);
  assert.equal(saveProblem({ ...draft, questions: [{ ...blankQuestion(1), body: "small" }] }, new Set(), false), null);
});

test("B-WR-03: offline drafts renumber to 1..N after a removal, online drafts keep their orders", async () => {
  const { blankQuestion, blankTest, withContiguousOrder } = await import("../src/admin/lms/authoring/state");
  const draft = { ...blankTest(), questions: [blankQuestion(1), blankQuestion(3)], passages: [{ body: "", imageIds: [], questions: [blankQuestion(4)] }] };
  const orders = (value: Parameters<typeof withContiguousOrder>[0]) => [...value.questions, ...value.passages.flatMap(p => p.questions)].map(q => q.order);
  assert.deepEqual(orders(withContiguousOrder(draft)), [1, 3, 4]);
  assert.deepEqual(orders(withContiguousOrder({ ...draft, deliveryMode: "offline" })), [1, 2, 3]);
});

test("B-WR-04: a 409 with a server reason shows that reason and keeps the draft", () => {
  assert.equal(requestFailure(fetchError(409, "This test has been assigned, so it cannot be deleted.")),
    "This test has been assigned, so it cannot be deleted. Your draft is retained.");
});
