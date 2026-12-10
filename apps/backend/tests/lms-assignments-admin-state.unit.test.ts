import assert from "node:assert/strict";
import { test } from "node:test";
import { canRevoke, canSend, confirmationText, deliveryStatus, listPath, recipient } from "../src/admin/lms/test-assignments/state";
import type { AssignmentRow } from "../src/lms/admin/assignments/service";

const row: AssignmentRow = { documentId: "a".repeat(24), assignedAt: "2026-11-15T00:00:00.000Z", sentAt: null, sendCount: 0, revokedAt: null, attempt: "NONE",
  student: { documentId: "s".repeat(24), displayName: "Ada Lovelace", email: "ada@example.test" },
  test: { documentId: "t".repeat(24), title: "Algebra", testType: "MODULE", target: "Class A · Module 1" } };

test("assignment page state: status, allowed actions and a confirmation that names the recipient", () => {
  assert.equal(listPath({ kind: "test", documentId: ` ${"t".repeat(24)} ` }, 2), `/lms/module-test-assignments?testDocumentId=${"t".repeat(24)}&page=2`);
  assert.equal(listPath({ kind: "student", documentId: "s".repeat(24) }, 1), `/lms/module-test-assignments?studentDocumentId=${"s".repeat(24)}&page=1`);
  assert.equal(deliveryStatus(row), "Not sent");
  assert.equal(deliveryStatus({ ...row, sendCount: 2 }), "Link sent");
  assert.equal(deliveryStatus({ ...row, attempt: "SUBMITTED" }), "Submitted");
  assert.equal(deliveryStatus({ ...row, revokedAt: "2026-11-15T01:00:00.000Z", attempt: "SUBMITTED" }), "Revoked");
  assert.equal(canSend({ ...row, attempt: "SUBMITTED" }), false); assert.equal(canSend({ ...row, revokedAt: "x" }), false); assert.equal(canSend(row), true);
  assert.equal(canRevoke({ ...row, revokedAt: "x" }), false);
  assert.equal(recipient({ ...row.student, email: null }), "Ada Lovelace");
  assert.deepEqual(confirmationText({ kind: "send", row }), { title: "Send the exam link?", body: 'Email a link for "Algebra" to Ada Lovelace (ada@example.test).' });
  assert.deepEqual(confirmationText({ kind: "send", row: { ...row, sendCount: 1 } }), { title: "Resend the exam link?",
    body: 'Email a link for "Algebra" to Ada Lovelace (ada@example.test). The earlier link stops working; the student keeps their saved answers.' });
  assert.equal(confirmationText({ kind: "send", row }).body.includes("earlier link"), false);
  assert.match(confirmationText({ kind: "revoke", row }).body, /^Ada Lovelace \(ada@example.test\) loses access/);
  assert.equal(confirmationText({ kind: "assign", count: 1 }).body, "Assign the test to 1 Student. No link is sent until you send it.");
});

test("cached ENTRANCE rows can never offer residual MODULE send or revoke", () => {
  const entrance = { ...row, test: { ...row.test, testType: "ENTRANCE" as const } };
  assert.equal(canSend(entrance), false); assert.equal(canRevoke(entrance), false);
  assert.equal(canRevoke(row), true);
});
