import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeAnswers } from "@idambox/online-test-grading";
import { parseDocxConfig, parseOmrConfig } from "../src/lms/ai/authoring-config";
import { readOmrPdf } from "../src/lms/omr/pdf";
import { buildRecognitionBatch, omrAvailability, type SheetRecognizer } from "../src/lms/omr/recognize";
import { deriveConfirmFlags, type ServerReviewContext } from "../src/lms/omr/review-flags";
import { RecognitionRunCodec, recognitionRunFromBatch } from "../src/lms/omr/run-proof";
import { exactCalendarDate } from "../src/lms/omr/materialize";
import { OmrError, isBlockingReviewFlagCode, type OfflineExamTarget, type VlmCandidate } from "../src/lms/omr/types";
import { buildBlankPdf } from "./helpers/omr-pdf-fixture";

const target: OfflineExamTarget = {
  id: 1, documentId: "t".repeat(24), title: "Paper fixture", deliveryMode: "offline", type: "module", answerKeyConfirmedAt: "2026-11-01T00:00:00.000Z",
  module: { id: 2, documentId: "m".repeat(24), class: { id: 3, documentId: "c".repeat(24), className: "Class A" } },
  questions: [
    { id: 11, documentId: "q".repeat(23) + "1", order: 1, questionType: "single", points: 2, options: [{ text: "A", isCorrect: true }, { text: "B", isCorrect: false }] },
    { id: 12, documentId: "q".repeat(23) + "2", order: 2, questionType: "multiple", points: 1, options: [{ text: "A", isCorrect: true }, { text: "B", isCorrect: true }, { text: "C", isCorrect: false }] },
  ],
  fingerprint: "fixture-fingerprint",
};
const codec = new RecognitionRunCodec("unit-test-secret");

test("OMR settings default to deterministic and fail closed when malformed", () => {
  const unset = parseOmrConfig(undefined);
  assert.equal(unset.status, "available");
  assert.equal(unset.status === "available" && unset.config.provider, "deterministic");
  assert.equal(unset.status === "available" && unset.config.model, "lms-omr-deterministic-v1");
  for (const raw of [{ provider: "vision" }, { provider: "openai-compatible", model: "m", apiKey: "k" },
    { provider: "openai-compatible", model: "m", apiKey: "k", baseURL: "http://provider.example.test" }, { temperature: "2" }, { requestTimeoutMs: "10" }, "text"]) {
    assert.equal(parseOmrConfig(raw).status, "unavailable", JSON.stringify(raw));
  }
  // The DOCX settings keep their own deterministic model.
  const docx = parseDocxConfig(undefined);
  assert.equal(docx.status === "available" && docx.config.model, "lms-docx-deterministic-v1");
});

test("no configured provider can read sheet images, so recognition is unavailable and nothing is called", () => {
  assert.deepEqual(omrAvailability(parseOmrConfig(undefined)), { available: false, reason: "deterministic" });
  assert.deepEqual(omrAvailability(parseOmrConfig({ provider: "bogus" })), { available: false, reason: "settings-unavailable" });
  const configured = parseOmrConfig({ provider: "openai-compatible", model: "fixture", apiKey: "test-only", baseURL: "https://provider.example.test/v1" });
  assert.equal(configured.status, "available");
  assert.deepEqual(omrAvailability(configured), { available: false, reason: "no-image-input" });
  // Malformed settings stay unavailable even when a recogniser is offered.
  const fixture: SheetRecognizer = { model: "fixture", recognize: () => { throw new Error("must not be called"); } };
  assert.equal(omrAvailability(parseOmrConfig({ provider: "bogus" }), fixture).available, false);
});

test("PDF uploads are page-counted within the record's limits", async () => {
  assert.deepEqual(await readOmrPdf(buildBlankPdf(3)), { pageCount: 3 });
  await assert.rejects(readOmrPdf(buildBlankPdf(11)), (error: unknown) => error instanceof OmrError && error.code === "batch-too-large");
  await assert.rejects(readOmrPdf(new Uint8Array()), (error: unknown) => error instanceof OmrError && error.code === "pdf-empty");
  await assert.rejects(readOmrPdf(new Uint8Array(Buffer.from("not a pdf at all"))), (error: unknown) => error instanceof OmrError && error.code === "pdf-invalid");
  await assert.rejects(readOmrPdf(new Uint8Array(Buffer.from("%PDF-1.4\ngarbage"))), (error: unknown) => error instanceof OmrError && error.code === "pdf-invalid");
});

test("the run proof round-trips and refuses tampering and expiry", async () => {
  const { batch } = await buildRecognitionBatch({ target, pageCount: 2, availability: { available: false, reason: "deterministic" }, codec, existingSubmissionCount: 0 });
  const decoded = codec.decode(batch.recognitionRunProof);
  assert.deepEqual(decoded, recognitionRunFromBatch(batch));
  const [version, payload, signature] = batch.recognitionRunProof.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), t: "x".repeat(24) })).toString("base64url");
  assert.equal(codec.decode(`${version}.${forged}.${signature}`), null);
  assert.equal(new RecognitionRunCodec("another-secret").decode(batch.recognitionRunProof), null);
  let now = Date.now();
  const clocked = new RecognitionRunCodec("unit-test-secret", () => now, 1000);
  const proof = clocked.encode(recognitionRunFromBatch(batch));
  now += 1001;
  assert.equal(clocked.decode(proof), null);
});

test("manual entry: every page starts blank with no machine flags, and the server still decides confirm flags", async () => {
  const { unavailable, batch } = await buildRecognitionBatch({ target, pageCount: 2, availability: omrAvailability(parseOmrConfig(undefined)), codec, existingSubmissionCount: 0 });
  assert.equal(unavailable, true);
  assert.deepEqual(batch.pages.map(page => [page.vlm, page.reviewFlags.length, page.review.studentNumber]), [[null, 0, ""], [null, 0, ""]]);
  assert.deepEqual(batch.pages[0].review.selectedOptionIndices, { 1: [], 2: [] });
  const context: ServerReviewContext = { target, studentResolved: true, studentInClass: true, duplicate: false, existingAttemptSource: null, activeAssignmentIds: [], idVerified: true, blankAnswersAcknowledged: false };
  const entered: { studentNumber: string; selectedOptionIndices: Record<string, number[]> } = { studentNumber: "20250001", selectedOptionIndices: { 1: [0], 2: [0, 1] } };
  assert.deepEqual(deriveConfirmFlags(entered, context), []);
  const codes = (input: typeof entered, overrides: Partial<ServerReviewContext> = {}) => deriveConfirmFlags(input, { ...context, ...overrides }).map(flag => flag.code);
  assert.deepEqual(codes({ ...entered, studentNumber: "2025" }), ["invalid-id"]);
  assert.deepEqual(codes(entered, { studentResolved: false }), ["unmatched-id"]);
  assert.deepEqual(codes(entered, { studentInClass: false }), ["outside-class"]);
  assert.deepEqual(codes(entered, { idVerified: false }), ["invalid-id"]);
  assert.deepEqual(codes(entered, { existingAttemptSource: "ONLINE" }), ["r1-online-submission"]);
  assert.deepEqual(codes(entered, { existingAttemptSource: "OMR" }), []);
  assert.deepEqual(codes(entered, { activeAssignmentIds: ["a".repeat(24)] }), ["q2-active-assignment"]);
  assert.deepEqual(codes({ ...entered, selectedOptionIndices: { 1: [5], 2: [] } }), ["answer-shape"]);
  assert.deepEqual(codes({ ...entered, selectedOptionIndices: { 1: [] } }), ["answer-shape", "answer-shape", "blank-answers"]);
  assert.deepEqual(codes({ ...entered, selectedOptionIndices: { 1: [], 2: [] } }, { blankAnswersAcknowledged: true }), []);
  assert.ok(codes({ ...entered, studentNumber: "x" }).every(code => isBlockingReviewFlagCode(code)));
});

test("a fixture recogniser fills the review, signs its flags, and the reviewed answers grade with the shared grader", async () => {
  const sheets: VlmCandidate[] = [
    { model: "fixture", studentNumber: [2, 0, 2, 5, 0, 0, 0, 1].map(digit => ({ digit, confidence: 0.99 })),
      answers: [{ question: 1, selectedOptionIndices: [0], confidence: 0.95 }, { question: 2, selectedOptionIndices: [0, 1], confidence: 0.4 }] },
    { model: "fixture", studentNumber: [], answers: [] },
  ];
  const recognizer: SheetRecognizer = { model: "fixture", recognize: async pageIndex => { if (pageIndex === 2) throw new Error("unreadable"); return sheets[pageIndex]; } };
  const availability = omrAvailability(parseOmrConfig(undefined), recognizer);
  const { unavailable, batch } = await buildRecognitionBatch({ target, pageCount: 3, availability, codec, existingSubmissionCount: 1 });
  assert.equal(unavailable, false);
  assert.equal(batch.target.existingSubmissionCount, 1);
  const [first, blank, failed] = batch.pages;
  assert.equal(first.review.studentNumber, "20250001");
  assert.deepEqual(first.review.selectedOptionIndices, { 1: [0], 2: [0, 1] });
  assert.deepEqual(first.reviewFlags.map(flag => [flag.code, flag.question]), [["cv-faint", 2]]);
  assert.deepEqual(blank.reviewFlags.map(flag => flag.code), ["blank-page"]);
  assert.deepEqual(failed.reviewFlags.map(flag => flag.code), ["recognition-failed"]);
  assert.deepEqual(codec.decode(batch.recognitionRunProof)?.pages.map(page => page.reviewFlags.map(flag => flag.code)), [["cv-faint"], ["blank-page"], ["recognition-failed"]]);
  const grading = gradeAnswers(target.questions.map(question => ({ id: question.id, points: question.points, options: question.options })),
    new Map(target.questions.map(question => [question.id, first.review.selectedOptionIndices[String(question.order)]])));
  assert.equal(grading.score, 100); // the shared grader scores as a percentage
  assert.deepEqual(grading.answers.map(answer => answer.isCorrect), [true, true]);
});

test("exam dates are exact calendar dates kept at noon UTC", () => {
  assert.equal(exactCalendarDate("2026-11-14"), "2026-11-14T12:00:00.000Z");
  for (const bad of ["2026-02-30", "2026-13-01", "14/11/2026", ""]) assert.throws(() => exactCalendarDate(bad), { code: "invalid-exam-date" });
});
