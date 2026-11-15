/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/normalize-test.test.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure unit tests for the Online Test EDIT load normalizer (issue #361).
 * No Strapi, no DB — plain populated-entity fixtures.
 */

import { describe, it } from "node:test";
import { expect } from "./helpers/expect";

import { mapLoadedQuestion, normalizeTestForEdit } from '../src/lms/authoring/normalize-test';

/** A populated onlinetestquestion entity (as Document Service returns it). */
const rawQuestion = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  documentId: 'q1',
  answerMode: 'SINGLE',
  body: 'Q?',
  explanation: 'because',
  points: 2,
  difficulty: 3,
  order: 1,
  images: [{ id: 10 }, { id: 11 }],
  knowledgePoints: [{ documentId: 'kp1' }, { documentId: 'kp2' }],
  options: [
    { text: 'a', isCorrect: false, image: null },
    { text: 'b', isCorrect: true, image: null },
  ],
  passage: null,
  ...overrides,
});

describe('mapLoadedQuestion', () => {
  it('maps every field of a fully-populated question', () => {
    expect(mapLoadedQuestion(rawQuestion())).toEqual({
      documentId: 'q1',
      questionType: 'single',
      body: 'Q?',
      explanation: 'because',
      points: 2,
      difficulty: 3,
      order: 1,
      imageIds: [10, 11],
      knowledgePointDocumentIds: ['kp1', 'kp2'],
      options: [
        { text: 'a', isCorrect: false, imageId: null },
        { text: 'b', isCorrect: true, imageId: null },
      ],
    });
  });

  it('defaults missing optional fields', () => {
    const mapped = mapLoadedQuestion({
      documentId: 'q9',
      answerMode: 'MULTIPLE',
      // body, explanation, points, difficulty, order, images, knowledgePoints, options all absent
    });
    expect(mapped).toEqual({
      documentId: 'q9',
      questionType: 'multiple',
      body: '',
      explanation: '',
      points: 0,
      difficulty: 1,
      order: 0,
      imageIds: [],
      knowledgePointDocumentIds: [],
      options: [],
    });
  });

  it('coerces option isCorrect to a real boolean and defaults option text', () => {
    const mapped = mapLoadedQuestion(rawQuestion({ options: [{ isCorrect: 1 }, { text: 'x' }] }));
    expect(mapped.options).toEqual([
      { text: '', isCorrect: true, imageId: null },
      { text: 'x', isCorrect: false, imageId: null },
    ]);
  });

  it('maps a populated option image to imageId and absent/null images to null', () => {
    const mapped = mapLoadedQuestion(
      rawQuestion({
        options: [
          { text: 'a', isCorrect: false, image: { id: 7 } },
          { text: 'b', isCorrect: true },
          { text: 'c', isCorrect: false, image: null },
        ],
      }),
    );
    expect(mapped.options).toEqual([
      { text: 'a', isCorrect: false, imageId: 7 },
      { text: 'b', isCorrect: true, imageId: null },
      { text: 'c', isCorrect: false, imageId: null },
    ]);
  });
});

describe('normalizeTestForEdit', () => {
  it('handles a standalone-only test, sorted ascending by order', () => {
    const test = {
      documentId: 't1',
      title: 'T',
      durationSeconds: 600,
      module: { documentId: 'm1' },
      passages: [],
      questions: [
        rawQuestion({ documentId: 'qb', order: 2, passage: null }),
        rawQuestion({ documentId: 'qa', order: 1, passage: null }),
      ],
    };
    const result = normalizeTestForEdit(test, false);
    expect(result.moduleDocumentId).toBe('m1');
    expect(result.hasSubmissions).toBe(false);
    expect(result.passages).toEqual([]);
    expect(result.questions.map((q) => q.documentId)).toEqual(['qa', 'qb']);
  });

  it('groups passage questions and sorts them ascending by order', () => {
    const test = {
      documentId: 't2',
      title: 'T2',
      durationSeconds: 300,
      module: { documentId: 'm2' },
      passages: [{ documentId: 'p1', body: 'passage body', images: [{ id: 5 }] }],
      questions: [
        rawQuestion({ documentId: 'pq2', order: 2, passage: { documentId: 'p1' } }),
        rawQuestion({ documentId: 'pq1', order: 1, passage: { documentId: 'p1' } }),
      ],
    };
    const result = normalizeTestForEdit(test, true);
    expect(result.hasSubmissions).toBe(true);
    expect(result.passages).toHaveLength(1);
    expect(result.passages[0]).toMatchObject({
      documentId: 'p1',
      body: 'passage body',
      imageIds: [5],
    });
    expect(result.passages[0].questions.map((q) => q.documentId)).toEqual(['pq1', 'pq2']);
    expect(result.questions).toEqual([]);
  });

  it('separates interleaved standalone and passage questions, each group sorted', () => {
    const test = {
      documentId: 't3',
      title: 'T3',
      durationSeconds: 300,
      module: { documentId: 'm3' },
      passages: [{ documentId: 'p1', body: 'b', images: [] }],
      questions: [
        rawQuestion({ documentId: 's2', order: 4, passage: null }),
        rawQuestion({ documentId: 'p_b', order: 3, passage: { documentId: 'p1' } }),
        rawQuestion({ documentId: 's1', order: 2, passage: null }),
        rawQuestion({ documentId: 'p_a', order: 1, passage: { documentId: 'p1' } }),
      ],
    };
    const result = normalizeTestForEdit(test, false);
    expect(result.questions.map((q) => q.documentId)).toEqual(['s1', 's2']);
    expect(result.passages[0].questions.map((q) => q.documentId)).toEqual(['p_a', 'p_b']);
  });

  it('keeps an empty passage (zero questions) with questions: []', () => {
    const test = {
      documentId: 't4',
      title: 'T4',
      durationSeconds: 300,
      module: { documentId: 'm4' },
      passages: [{ documentId: 'empty', body: '', images: [] }],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    const result = normalizeTestForEdit(test, false);
    expect(result.passages).toHaveLength(1);
    expect(result.passages[0].documentId).toBe('empty');
    expect(result.passages[0].questions).toEqual([]);
    expect(result.questions.map((q) => q.documentId)).toEqual(['s1']);
  });

  it('defaults missing optional test/passage fields', () => {
    const test = {
      documentId: 't5',
      title: 'T5',
      durationSeconds: 120,
      module: { documentId: 'm5' },
      // passages and questions absent
    };
    const result = normalizeTestForEdit(test, false);
    expect(result.passages).toEqual([]);
    expect(result.questions).toEqual([]);
  });

  it('passes hasSubmissions through and maps a null module to null', () => {
    const test = {
      documentId: 't6',
      title: 'T6',
      durationSeconds: 120,
      testType: 'MODULE',
      module: null,
      subjectLevel: null,
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    expect(normalizeTestForEdit(test, true).moduleDocumentId).toBeNull();
    expect(normalizeTestForEdit(test, false).hasSubmissions).toBe(false);
  });

  // #857, S5: type/target normalization on the loaded output.
  it('normalizes a missing legacy type to module', () => {
    const test = {
      documentId: 't-legacy',
      title: 'Legacy',
      durationSeconds: 120,
      module: { documentId: 'm-legacy' },
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    expect(normalizeTestForEdit(test, false).type).toBe('module');
  });

  it('normalizes a missing legacy delivery mode to online and carries an offline marker', () => {
    const legacy = {
      documentId: 't-legacy-mode',
      title: 'Legacy mode',
      durationSeconds: 120,
      module: { documentId: 'm-legacy' },
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    expect(normalizeTestForEdit(legacy, false).deliveryMode).toBe('online');

    const offline = normalizeTestForEdit(
      { ...legacy, deliveryMode: 'OFFLINE', answerKeyConfirmedAt: '2026-09-02T01:02:03.000Z' },
      false,
    );
    expect(offline.deliveryMode).toBe('offline');
    expect(offline.answerKeyConfirmedAt).toBe('2026-09-02T01:02:03.000Z');

    expect(
      normalizeTestForEdit(
        { ...legacy, deliveryMode: 'OFFLINE', answerKeyConfirmedAt: new Date('2026-09-02T01:02:03.000Z') },
        false,
      ).answerKeyConfirmedAt,
    ).toBe('2026-09-02T01:02:03.000Z');
  });

  it('carries the stored entrance type and subjectLevel target through', () => {
    const test = {
      documentId: 't-entrance',
      title: 'Entrance',
      durationSeconds: 120,
      testType: 'ENTRANCE',
      module: null,
      subjectLevel: { documentId: 'sl-9' },
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    const result = normalizeTestForEdit(test, false);
    expect(result.type).toBe('entrance');
    expect(result.moduleDocumentId).toBeNull();
    expect(result.subjectLevelDocumentId).toBe('sl-9');
  });

  it('leaves a MISSING target visible as null so an orphan cannot silently save', () => {
    const test = {
      documentId: 't-orphan',
      title: 'Orphan',
      durationSeconds: 120,
      testType: 'MODULE',
      module: null,
      subjectLevel: null,
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    const result = normalizeTestForEdit(test, false);
    expect(result.type).toBe('module');
    expect(result.moduleDocumentId).toBeNull();
    expect(result.subjectLevelDocumentId).toBeNull();
  });

  it('passes the time-window dates through, defaulting absent ones to null', () => {
    const withDates = {
      documentId: 't8',
      title: 'T8',
      durationSeconds: 120,
      module: { documentId: 'm8' },
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-01-02T00:00:00.000Z',
      dueDate: '2026-01-03T00:00:00.000Z',
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    expect(normalizeTestForEdit(withDates, false)).toMatchObject({
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-01-02T00:00:00.000Z',
      dueDate: '2026-01-03T00:00:00.000Z',
    });

    const withoutDates = {
      documentId: 't9',
      title: 'T9',
      durationSeconds: 120,
      module: { documentId: 'm9' },
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    expect(normalizeTestForEdit(withoutDates, false)).toMatchObject({
      startDate: null,
      endDate: null,
      dueDate: null,
    });
  });

  // #671: `durationSeconds` must pass through verbatim, including `null` (the
  // designed untimed-test mode). Without this producer-side assertion, a
  // future coercion of `null` to `0` (or to some number) inside the
  // normalizer would go undetected — the admin-side hydration tests fabricate
  // their own `LoadedTestOutput` fixtures and never call this function.
  it('passes a stored null durationSeconds through verbatim (untimed test) — no coercion', () => {
    const test = {
      documentId: 't10',
      title: 'T10',
      durationSeconds: null,
      module: { documentId: 'm10' },
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: null })],
    };
    expect(normalizeTestForEdit(test, false).durationSeconds).toBeNull();
  });

  it('treats a question with undefined passage as standalone', () => {
    const test = {
      documentId: 't7',
      title: 'T7',
      durationSeconds: 120,
      module: { documentId: 'm7' },
      passages: [],
      questions: [rawQuestion({ documentId: 's1', order: 1, passage: undefined })],
    };
    const result = normalizeTestForEdit(test, false);
    expect(result.questions.map((q) => q.documentId)).toEqual(['s1']);
  });
});
