import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  gradeAnswers,
  normalizeSelectedIndices,
  setEquals,
  type GradeableQuestion,
  type GradeResult,
  type GradedAnswer,
  type GradeableOption,
} from './index';

test('grades single and multiple options using server-owned weighted answers', () => {
  const questions: GradeableQuestion[] = [
    {
      id: 10,
      points: 2,
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
      knowledgePoints: [{ id: 4 }],
    },
    {
      id: 11,
      points: 1,
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }, { text: 'C' }],
    },
  ];
  assert.deepEqual(gradeAnswers(questions, new Map([[10, [0]], [11, [1, 0]]])), {
    answers: [
      {
        questionId: 10,
        selectedOptionIndices: [0], selectedOptionTexts: ['A'],
        correctOptionIndices: [0], correctOptionTexts: ['A'],
        isCorrect: true, pointsAwarded: 2, knowledgePointIds: [4],
      },
      {
        questionId: 11,
        selectedOptionIndices: [0, 1], selectedOptionTexts: ['A', 'B'],
        correctOptionIndices: [0, 1], correctOptionTexts: ['A', 'B'],
        isCorrect: true, pointsAwarded: 1, knowledgePointIds: [],
      },
    ],
    score: 100,
  });
});

test('partial, extra, wrong and missing selections earn no partial credit', () => {
  const questions: GradeableQuestion[] = [
    { id: 10, points: 2, options: [{ isCorrect: true }, {}] },
    { id: 11, points: 1, options: [{ isCorrect: true }, { isCorrect: true }, {}] },
  ];
  for (const selected of [[0], [1], [0, 1, 2], [], [2]]) {
    const result = gradeAnswers(questions, new Map([[10, [0]], [11, selected]]));
    assert.equal(result.score, 66.67);
    assert.equal(result.answers[1]?.isCorrect, false);
    assert.equal(result.answers[1]?.pointsAwarded, 0);
  }
  assert.equal(gradeAnswers(questions, new Map([[10, [1]]])).score, 0);
  assert.equal(gradeAnswers(questions, new Map()).score, 0);
});

test('empty and zero-point sets have zero score even with a correct answer', () => {
  assert.deepEqual(gradeAnswers([], new Map([[99, [0]]])), { answers: [], score: 0 });
  const result = gradeAnswers([
    { id: 1, points: 0, options: [{ isCorrect: true }] },
  ], new Map([[1, [0]]]));
  assert.equal(result.score, 0);
  assert.equal(result.answers[0]?.pointsAwarded, 0);
  assert.equal(result.answers[0]?.isCorrect, true);
});

test('null and absent points default to one and null knowledge points are empty', () => {
  const result = gradeAnswers([
    { id: 1, points: null, options: [{ isCorrect: true }], knowledgePoints: null },
    { id: 2, options: [{ isCorrect: true }] },
    { id: 3, points: 2, options: [{ isCorrect: true }] },
  ], new Map([[1, [0]], [2, [0]]]));
  assert.equal(result.score, 50);
  assert.deepEqual(result.answers.map((answer) => answer.pointsAwarded), [1, 1, 0]);
  assert.deepEqual(result.answers.map((answer) => answer.knowledgePointIds), [[], [], []]);
});

test('fractional points are accumulated before rounding the percentage to two decimals', () => {
  const fractional = gradeAnswers([
    { id: 1, points: 0.004, options: [{ isCorrect: true }] },
    { id: 2, points: 0.004, options: [{ isCorrect: true }] },
    { id: 3, points: 0.992, options: [{ isCorrect: true }] },
  ], new Map([[1, [0]], [2, [0]]]));
  assert.equal(fractional.score, 0.8);
  assert.deepEqual(fractional.answers.map((answer) => answer.pointsAwarded), [0.004, 0.004, 0]);
  assert.equal(gradeAnswers([
    { id: 1, points: 1, options: [{ isCorrect: true }] },
    { id: 2, points: 5, options: [{ isCorrect: true }] },
  ], new Map([[1, [0]]])).score, 16.67);
});

test('normalizes malformed option selections without changing their input', () => {
  const raw = Object.freeze([2, 0, 2, 99, -1, 1.5, NaN, Infinity, '1', null, undefined, true, {}, [1]]);
  assert.deepEqual(normalizeSelectedIndices(raw, 3), [0, 2]);
  assert.equal(raw.length, 14);
  assert.equal(raw[0], 2);
  for (const invalid of [undefined, null, '0', 0, {}, new Set([0])]) {
    assert.deepEqual(normalizeSelectedIndices(invalid, 3), []);
  }
  for (const count of [-1, 1.5, NaN, Infinity, 0]) {
    assert.deepEqual(normalizeSelectedIndices([0, 1], count), []);
  }
});

test('grading uses normalized option order and excludes unknown question selections', () => {
  const result = gradeAnswers([
    { id: 42, options: [{ text: 'A', isCorrect: true }, {}, { text: 'C', isCorrect: true }] },
  ], new Map([[42, [2, 0, 2, -1, 1.5, 99, NaN]], [99, [0]]]));
  assert.equal(result.score, 100);
  assert.equal(result.answers.length, 1);
  assert.deepEqual(result.answers[0]?.selectedOptionIndices, [0, 2]);
  assert.deepEqual(result.answers[0]?.selectedOptionTexts, ['A', 'C']);
  assert.equal(result.answers[0]?.questionId, 42);
});

test('missing option text becomes empty text and absent correctness never earns credit', () => {
  const options: GradeableOption[] = [{ isCorrect: true }, { text: null, isCorrect: true }, {}];
  const result = gradeAnswers([
    { id: 1, options },
    { id: 2, options: [{ text: 'No key' }] },
    { id: 3, options: [] },
  ], new Map([[1, [0, 1]], [2, [0]], [3, [0]]]));
  assert.equal(result.score, 33.33);
  assert.deepEqual(result.answers[0]?.correctOptionTexts, ['', '']);
  assert.deepEqual(result.answers[0]?.selectedOptionTexts, ['', '']);
  assert.deepEqual(result.answers.slice(1).map((answer) => answer.isCorrect), [false, false]);
  assert.deepEqual(result.answers[2]?.selectedOptionIndices, []);
  assert.deepEqual(result.answers[2]?.correctOptionIndices, []);
});

test('public set comparison retains the source selection helper behavior', () => {
  assert.equal(setEquals([2, 0], [0, 2]), true);
  assert.equal(setEquals([0], [0, 1]), false);
  assert.equal(setEquals([0, 2], [0, 1]), false);
  assert.equal(setEquals([], []), true);
  assert.equal(setEquals([0, 0], [0, 0]), true);
});

test('grading leaves frozen definitions and selections unchanged and returns independent arrays', () => {
  const questions: GradeableQuestion[] = [{
    id: 1,
    options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }],
    knowledgePoints: [{ id: 9 }],
  }];
  for (const question of questions) {
    question.options.forEach(Object.freeze);
    Object.freeze(question.options);
    question.knowledgePoints?.forEach(Object.freeze);
    Object.freeze(question.knowledgePoints);
    Object.freeze(question);
  }
  Object.freeze(questions);
  const selected = Object.freeze([1, 0, 1]);
  const selections = new Map([[1, selected]]);
  const before = structuredClone({ questions, selections });
  const result: GradeResult = gradeAnswers(questions, selections);
  const answer: GradedAnswer | undefined = result.answers[0];
  assert.ok(answer);
  answer.selectedOptionIndices.push(99);
  answer.correctOptionIndices.push(99);
  answer.selectedOptionTexts.push('changed');
  answer.correctOptionTexts.push('changed');
  answer.knowledgePointIds.push(99);
  assert.deepEqual({ questions, selections }, before);
  const again = gradeAnswers(questions, selections);
  assert.equal(again.score, 100);
  assert.deepEqual(again.answers[0], {
    questionId: 1,
    selectedOptionIndices: [0, 1], selectedOptionTexts: ['A', 'B'],
    correctOptionIndices: [0, 1], correctOptionTexts: ['A', 'B'],
    isCorrect: true, pointsAwarded: 1, knowledgePointIds: [9],
  });
});

test('built package loads through its CommonJS entry with the same public exports', () => {
  const entry = require('..');
  assert.equal(entry.gradeAnswers, gradeAnswers);
  assert.equal(entry.normalizeSelectedIndices, normalizeSelectedIndices);
  assert.equal(entry.setEquals, setEquals);
  assert.deepEqual(entry.gradeAnswers([], new Map()), { answers: [], score: 0 });
});
