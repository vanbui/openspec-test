import assert from "node:assert/strict";
import test from "node:test";
import { cleanQuestion } from "../src/lms/docx";
import type { DraftQuestion } from "../src/lms/docx/types";

/* 08-REVIEW B-WR-02: one skipped image must not strip the other options' images. */
test("B-WR-02: cleaning a question keeps option images that were not dropped", () => {
  const question: DraftQuestion = {
    questionType: "single", body: "Pick one", explanation: "", points: 1, difficulty: null, order: 1,
    imageRefs: ["kept-body", "external"], knowledgePoints: [], answerMarking: null, answerMarkingCandidates: [], missingCorrectAnswer: false,
    options: [
      { text: "", isCorrect: true, imageRef: "embedded" },
      { text: "Text and a skipped image", isCorrect: false, imageRef: "external" },
      { text: "Text only", isCorrect: false },
    ],
  };
  const cleaned = cleanQuestion(question, new Set(["external"]));
  assert.deepEqual(cleaned.imageRefs, ["kept-body"]);
  assert.deepEqual(cleaned.options.map(option => option.imageRef ?? null), ["embedded", null, null]);
  assert.deepEqual(cleaned.options.map(option => option.isCorrect), [true, false, false]);
  assert.equal(cleanQuestion(question, new Set()), question);
});
