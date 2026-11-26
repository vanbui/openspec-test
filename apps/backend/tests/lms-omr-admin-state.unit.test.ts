import assert from "node:assert/strict";
import { test } from "node:test";
import {
  acknowledge, confirmBody, duplicateStudents, initialSheets, requestFailure, sheetProblems, toggleOption, type AssignmentState,
} from "../src/admin/lms/offline-exams/state";
import type { RecognitionBatch } from "../src/lms/omr/types";

const state: AssignmentState = {
  target: { documentId: "t".repeat(24), title: "Paper", classLabel: "Class A", questionCount: 2, existingSubmissionCount: 0 },
  questions: [{ order: 1, optionCount: 2, questionType: "single" }, { order: 2, optionCount: 3, questionType: "multiple" }],
  roster: [
    { documentId: "a".repeat(24), displayName: "Ada", studentNumber: "20250001", attempt: "NONE", activeAssignment: false },
    { documentId: "b".repeat(24), displayName: "Ben", studentNumber: "20250002", attempt: "ONLINE", activeAssignment: true },
    { documentId: "c".repeat(24), displayName: "Cy", studentNumber: null, attempt: "NONE", activeAssignment: false },
  ],
};
const batch: RecognitionBatch = { recognitionRunId: "run", recognitionRunProof: "proof", target: state.target, pageCount: 2, vlmConcurrency: 0, targetFingerprint: "fp",
  pages: [0, 1].map(pageIndex => ({ pageIndex, vlm: null, cv: null, reviewFlags: pageIndex === 1 ? [{ code: "recognition-failed" as const, severity: "red" as const, source: "server" as const, message: "Enter it by hand." }] : [],
    review: { studentNumber: "", include: true, idVerified: false, selectedOptionIndices: { 1: [], 2: [] } } })) };

test("manual entry state: toggling follows the question mode, and problems guide the reviewer", () => {
  let [sheet, failed] = initialSheets(batch);
  assert.deepEqual(sheetProblems(sheet, state), ["Choose the Student whose sheet this is.", "Confirm you checked the Student against the paper sheet.", "Acknowledge that this sheet has no answers."]);
  sheet = toggleOption(toggleOption(sheet, state.questions[0], 0), state.questions[0], 1);
  assert.deepEqual(sheet.selections["1"], [1]);
  sheet = toggleOption(toggleOption(sheet, state.questions[1], 2), state.questions[1], 0);
  assert.deepEqual(sheet.selections["2"], [0, 2]);
  assert.deepEqual(toggleOption(sheet, state.questions[1], 2).selections["2"], [0]);
  sheet = { ...sheet, studentNumber: "20250001", idVerified: true };
  assert.deepEqual(sheetProblems(sheet, state), []);
  assert.deepEqual(sheetProblems({ ...sheet, studentNumber: "20250002" }, state), ["Ben already has an online attempt for this test.", "Ben has an active online assignment. Revoke it in LMS test assignments first."]);
  assert.deepEqual(sheetProblems({ ...sheet, studentNumber: "20259999" }, state), ["This student number is not in the test's class."]);
  assert.ok(sheetProblems({ ...failed, studentNumber: "20250001", idVerified: true, blankAnswersAcknowledged: true }, state).includes("Enter it by hand."));
  failed = acknowledge({ ...failed, studentNumber: "20250001", idVerified: true, blankAnswersAcknowledged: true }, failed.flags[0], true);
  assert.deepEqual(sheetProblems(failed, state), []);
  assert.deepEqual([...duplicateStudents([sheet, failed])], ["20250001"]);
  assert.deepEqual(sheetProblems({ ...failed, include: false }, state), ["Give a reason for excluding this sheet."]);
});

test("the confirm body follows the closed grammar and strips excluded sheets' values", () => {
  const [sheet, other] = initialSheets(batch);
  const body = confirmBody(batch, "2026-11-14", [{ ...sheet, studentNumber: "20250001", idVerified: true, selections: { 1: [0], 2: [0, 1] } },
    { ...other, include: false, excludeReason: "  Spoilt  ", studentNumber: "20250002", idVerified: true, selections: { 1: [1] } }], state.questions);
  assert.deepEqual(Object.keys(body).sort(), ["examDate", "recognitionRunId", "recognitionRunProof", "sheets", "targetFingerprint", "testDocumentId"]);
  assert.deepEqual(body.sheets[0], { pageIndex: 0, studentNumber: "20250001", selectedOptionIndices: { 1: [0], 2: [0, 1] }, idVerified: true, include: true, acceptedFlagCodes: [] });
  assert.deepEqual(body.sheets[1], { pageIndex: 1, studentNumber: "", selectedOptionIndices: { 1: [], 2: [] }, idVerified: false, include: false, acceptedFlagCodes: [], excludeReason: "Spoilt" });
  assert.equal(requestFailure({ response: { data: { error: { message: "Sheet 1: blocked." } } } }), "Sheet 1: blocked.");
  assert.equal(requestFailure(new Error("socket")), "The request could not be completed. Try again.");
});

test("B-WR-06: the default exam date is the operator's local calendar date", async () => {
  const { localCalendarDate } = await import("../src/admin/lms/offline-exams/state");
  // Local midnight-adjacent times keep their own calendar day, whatever the host's offset from UTC.
  assert.equal(localCalendarDate(new Date(2026, 10, 18, 0, 30)), "2026-11-18");
  assert.equal(localCalendarDate(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});
