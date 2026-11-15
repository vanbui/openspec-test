/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/reconcile.test.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure unit tests for the Online Test EDIT reconcile helpers (issue #361).
 * No Strapi, no DB — plain fixtures of the STORED (`LoadedTestOutput`) and
 * INCOMING (`AuthoringTestInput`) shapes.
 */

import { describe, it } from "node:test";
import { expect } from "./helpers/expect";

import {
  findDuplicateDocumentIds,
  findForeignDocumentIds,
  findMovedQuestionDocumentIds,
  hasStructuralChange,
  planReconcile,
} from '../src/lms/authoring/reconcile';
import type {
  AuthoringPassageInput,
  AuthoringQuestionInput,
  AuthoringTestInput,
  LoadedPassageOutput,
  LoadedQuestionOutput,
  LoadedTestOutput,
} from '../src/lms/authoring/types';

/** A stored (loaded) question with all defaults filled, as the normalizer emits. */
const storedQuestion = (overrides: Partial<LoadedQuestionOutput> = {}): LoadedQuestionOutput => ({
  documentId: 'q1',
  questionType: 'single',
  body: 'Q?',
  explanation: '',
  points: 1,
  difficulty: 1,
  order: 1,
  imageIds: [],
  knowledgePointDocumentIds: [],
  options: [
    { text: 'a', isCorrect: false, imageId: null },
    { text: 'b', isCorrect: true, imageId: null },
  ],
  ...overrides,
});

/** An incoming (authoring) question. documentId present = update an existing one. */
const incomingQuestion = (overrides: Partial<AuthoringQuestionInput> = {}): AuthoringQuestionInput => ({
  documentId: 'q1',
  questionType: 'single',
  body: 'Q?',
  points: 1,
  order: 1,
  imageIds: [],
  knowledgePointDocumentIds: [],
  options: [
    { text: 'a', isCorrect: false, imageId: null },
    { text: 'b', isCorrect: true, imageId: null },
  ],
  ...overrides,
});

const storedTest = (overrides: Partial<LoadedTestOutput> = {}): LoadedTestOutput => ({
  startDate: null,
  endDate: null,
  dueDate: null,
  answerKeyConfirmedAt: null,
  documentId: 't1',
  title: 'Test',
  durationSeconds: 600,
  deliveryMode: 'online',
  type: 'module',
  moduleDocumentId: 'm1',
  subjectLevelDocumentId: null,
  hasSubmissions: false,
  passages: [],
  questions: [storedQuestion()],
  ...overrides,
}) as LoadedTestOutput;

const incomingTest = (overrides: Partial<AuthoringTestInput> = {}): AuthoringTestInput => ({
  title: 'Test',
  durationSeconds: 600,
  type: 'module',
  moduleDocumentId: 'm1',
  passages: [],
  questions: [incomingQuestion()],
  ...overrides,
});

describe('hasStructuralChange', () => {
  it('is false when only the title differs', () => {
    expect(hasStructuralChange(storedTest(), incomingTest({ title: 'Renamed' }))).toBe(false);
  });

  it('is false for a faithful round-trip (incoming omits explanation/difficulty defaults)', () => {
    // stored carries explanation '' + difficulty 1; incoming omits them — equal.
    expect(hasStructuralChange(storedTest(), incomingTest())).toBe(false);
  });

  it('is true when durationSeconds changes', () => {
    expect(hasStructuralChange(storedTest(), incomingTest({ durationSeconds: 900 }))).toBe(true);
  });

  it('treats a missing legacy delivery mode and explicit online as equivalent', () => {
    expect(hasStructuralChange(storedTest(), incomingTest({ deliveryMode: 'online' }))).toBe(false);
  });

  it('treats deliveryMode as a test-level structural scalar', () => {
    expect(hasStructuralChange(storedTest({ deliveryMode: 'online' }), incomingTest({ deliveryMode: 'offline' }))).toBe(
      true,
    );
    expect(hasStructuralChange(storedTest({ deliveryMode: 'offline' }), incomingTest({ deliveryMode: 'online' }))).toBe(
      true,
    );
  });

  // #671: a locked (submissions ≥1) UNTIMED test must stay editable for a
  // title/date-only save. That save path (controllers/online-test-authoring.ts
  // update()) sends the incoming durationSeconds through unchanged — always
  // `null` for an untimed test's own metadata edit — and this comparison is
  // what decides whether that save is treated as structural. Existing coverage
  // above only ever exercises a `600` stored/incoming value; `null` is untested.
  it('is false when both stored and incoming durationSeconds are null (locked untimed test, title/date-only save)', () => {
    expect(hasStructuralChange(storedTest({ durationSeconds: null }), incomingTest({ durationSeconds: null }))).toBe(
      false,
    );
  });

  it('is true when stored is null and incoming is a number (untimed test turned timed)', () => {
    expect(hasStructuralChange(storedTest({ durationSeconds: null }), incomingTest({ durationSeconds: 1800 }))).toBe(
      true,
    );
  });

  it('is true when stored is a number and incoming is null (timed test turned untimed)', () => {
    expect(hasStructuralChange(storedTest({ durationSeconds: 1800 }), incomingTest({ durationSeconds: null }))).toBe(
      true,
    );
  });

  it('is true when moduleDocumentId changes', () => {
    expect(hasStructuralChange(storedTest(), incomingTest({ moduleDocumentId: 'm2' }))).toBe(true);
  });

  // #857, S5: the authoring target is part of the structural comparison.
  it('is true when the type flips module → entrance', () => {
    const stored = storedTest({ type: 'module', moduleDocumentId: 'm1', subjectLevelDocumentId: null });
    const incoming = incomingTest({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: 'sl-9' });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is true when the type flips entrance → module', () => {
    const stored = storedTest({
      type: 'entrance',
      moduleDocumentId: null,
      subjectLevelDocumentId: 'sl-9',
    });
    const incoming = incomingTest({ type: 'module', moduleDocumentId: 'm1', subjectLevelDocumentId: null });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is true when the active target changes within a type', () => {
    const stored = storedTest({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: 'sl-9' });
    const incoming = incomingTest({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: 'sl-10' });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is false for an unchanged entrance target with a title-only edit', () => {
    const stored = storedTest({
      type: 'entrance',
      moduleDocumentId: null,
      subjectLevelDocumentId: 'sl-9',
      startDate: null,
      endDate: null,
      dueDate: null,
    });
    const incoming = incomingTest({
      title: 'Renamed entrance',
      type: 'entrance',
      moduleDocumentId: null,
      subjectLevelDocumentId: 'sl-9',
    });
    expect(hasStructuralChange(stored, incoming)).toBe(false);
  });

  it('is true for a NEW question with no documentId', () => {
    const incoming = incomingTest({ questions: [incomingQuestion({ documentId: undefined })] });
    expect(hasStructuralChange(storedTest(), incoming)).toBe(true);
  });

  it('is true when a question is removed (set shrinks)', () => {
    const stored = storedTest({
      questions: [storedQuestion({ documentId: 'q1' }), storedQuestion({ documentId: 'q2' })],
    });
    const incoming = incomingTest({ questions: [incomingQuestion({ documentId: 'q1' })] });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is true when a question body changes', () => {
    expect(
      hasStructuralChange(storedTest(), incomingTest({ questions: [incomingQuestion({ body: 'changed' })] })),
    ).toBe(true);
  });

  it('is true when option order changes (options compared ordered)', () => {
    const incoming = incomingTest({
      questions: [
        incomingQuestion({
          options: [
            { text: 'b', isCorrect: true, imageId: null },
            { text: 'a', isCorrect: false, imageId: null },
          ],
        }),
      ],
    });
    expect(hasStructuralChange(storedTest(), incoming)).toBe(true);
  });

  it('is true when only an option imageId changes', () => {
    const stored = storedTest({
      questions: [
        storedQuestion({
          options: [
            { text: 'a', isCorrect: false, imageId: null },
            { text: 'b', isCorrect: true, imageId: null },
          ],
        }),
      ],
    });
    const incoming = incomingTest({
      questions: [
        incomingQuestion({
          options: [
            { text: 'a', isCorrect: false, imageId: 7 },
            { text: 'b', isCorrect: true, imageId: null },
          ],
        }),
      ],
    });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is false when options match including imageId', () => {
    const options = [
      { text: 'a', isCorrect: false, imageId: 7 },
      { text: 'b', isCorrect: true, imageId: null },
    ];
    const stored = storedTest({ questions: [storedQuestion({ options })] });
    const incoming = incomingTest({ questions: [incomingQuestion({ options })] });
    expect(hasStructuralChange(stored, incoming)).toBe(false);
  });

  it('is FALSE when KP link order changes (KPs compared as a set)', () => {
    const stored = storedTest({ questions: [storedQuestion({ knowledgePointDocumentIds: ['kp1', 'kp2'] })] });
    const incoming = incomingTest({ questions: [incomingQuestion({ knowledgePointDocumentIds: ['kp2', 'kp1'] })] });
    expect(hasStructuralChange(stored, incoming)).toBe(false);
  });

  it('is true when KP membership changes', () => {
    const stored = storedTest({ questions: [storedQuestion({ knowledgePointDocumentIds: ['kp1'] })] });
    const incoming = incomingTest({ questions: [incomingQuestion({ knowledgePointDocumentIds: ['kp1', 'kp2'] })] });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is true when imageIds order changes (images compared ordered)', () => {
    const stored = storedTest({ questions: [storedQuestion({ imageIds: [1, 2] })] });
    const incoming = incomingTest({ questions: [incomingQuestion({ imageIds: [2, 1] })] });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is true when a question moves between standalone and a passage (grouping change)', () => {
    const storedPassage: LoadedPassageOutput = { documentId: 'p1', body: 'P', imageIds: [], questions: [] };
    const stored = storedTest({ passages: [storedPassage], questions: [storedQuestion({ documentId: 'q1' })] });
    // Same question documentId, now nested under the passage.
    const incomingPassage: AuthoringPassageInput = {
      documentId: 'p1',
      body: 'P',
      imageIds: [],
      questions: [incomingQuestion({ documentId: 'q1' })],
    };
    const incoming = incomingTest({ passages: [incomingPassage], questions: [] });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is true when a passage body changes', () => {
    const stored = storedTest({
      passages: [{ documentId: 'p1', body: 'P', imageIds: [], questions: [] }],
      questions: [storedQuestion()],
    });
    const incoming = incomingTest({
      passages: [{ documentId: 'p1', body: 'P changed', imageIds: [], questions: [] }],
      questions: [incomingQuestion()],
    });
    expect(hasStructuralChange(stored, incoming)).toBe(true);
  });

  it('is FALSE for an unchanged passage + its unchanged question', () => {
    const stored = storedTest({
      passages: [
        { documentId: 'p1', body: 'P', imageIds: [7], questions: [storedQuestion({ documentId: 'pq1', order: 2 })] },
      ],
      questions: [storedQuestion({ documentId: 's1', order: 1 })],
    });
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P',
          imageIds: [7],
          questions: [incomingQuestion({ documentId: 'pq1', order: 2 })],
        },
      ],
      questions: [incomingQuestion({ documentId: 's1', order: 1 })],
    });
    expect(hasStructuralChange(stored, incoming)).toBe(false);
  });
});

describe('planReconcile', () => {
  it('deletes nothing when the same entities are present (add/keep)', () => {
    const stored = storedTest({
      passages: [{ documentId: 'p1', body: 'P', imageIds: [], questions: [storedQuestion({ documentId: 'pq1' })] }],
      questions: [storedQuestion({ documentId: 's1' })],
    });
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P',
          imageIds: [],
          questions: [incomingQuestion({ documentId: 'pq1' }), incomingQuestion({ documentId: undefined })],
        },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(planReconcile(stored, incoming)).toEqual({ passagesToDelete: [], questionsToDelete: [] });
  });

  it('marks a removed passage and a removed question for deletion', () => {
    const stored = storedTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [storedQuestion({ documentId: 's1' }), storedQuestion({ documentId: 's2' })],
    });
    const incoming = incomingTest({
      passages: [{ documentId: 'p1', body: 'P1', imageIds: [], questions: [] }],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(planReconcile(stored, incoming)).toEqual({ passagesToDelete: ['p2'], questionsToDelete: ['s2'] });
  });

  it('deletes nothing on a pure reorder (same documentIds, new order)', () => {
    const stored = storedTest({
      questions: [storedQuestion({ documentId: 's1', order: 1 }), storedQuestion({ documentId: 's2', order: 2 })],
    });
    const incoming = incomingTest({
      questions: [incomingQuestion({ documentId: 's2', order: 1 }), incomingQuestion({ documentId: 's1', order: 2 })],
    });
    expect(planReconcile(stored, incoming)).toEqual({ passagesToDelete: [], questionsToDelete: [] });
  });

  it('deletes nothing when a question moves between passages (same documentId)', () => {
    const stored = storedTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [storedQuestion({ documentId: 'q1' })] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [],
    });
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [incomingQuestion({ documentId: 'q1' })] },
      ],
      questions: [],
    });
    expect(planReconcile(stored, incoming)).toEqual({ passagesToDelete: [], questionsToDelete: [] });
  });

  it('deletes nothing on a pure metadata change (same documentId)', () => {
    const stored = storedTest({ questions: [storedQuestion({ documentId: 's1', points: 1 })] });
    const incoming = incomingTest({ questions: [incomingQuestion({ documentId: 's1', points: 5 })] });
    expect(planReconcile(stored, incoming)).toEqual({ passagesToDelete: [], questionsToDelete: [] });
  });

  it('marks ALL stored entities for deletion when the incoming tree is brand-new content', () => {
    const stored = storedTest({
      passages: [{ documentId: 'p1', body: 'P', imageIds: [], questions: [storedQuestion({ documentId: 'pq1' })] }],
      questions: [storedQuestion({ documentId: 's1' })],
    });
    const incoming = incomingTest({
      passages: [
        {
          // brand-new passage, brand-new question (no documentIds)
          body: 'New P',
          imageIds: [],
          questions: [incomingQuestion({ documentId: undefined })],
        },
      ],
      questions: [incomingQuestion({ documentId: undefined })],
    });
    expect(planReconcile(stored, incoming)).toEqual({
      passagesToDelete: ['p1'],
      questionsToDelete: ['pq1', 's1'],
    });
  });
});

describe('findForeignDocumentIds (FIX C1 — ownership guard)', () => {
  /** A stored test with one passage (p1 + its question pq1) and one standalone s1. */
  const storedWithTree = (): LoadedTestOutput =>
    storedTest({
      passages: [{ documentId: 'p1', body: 'P', imageIds: [], questions: [storedQuestion({ documentId: 'pq1' })] }],
      questions: [storedQuestion({ documentId: 's1' })],
    });

  it('flags nothing for brand-new entities (no documentId)', () => {
    const incoming = incomingTest({
      passages: [{ body: 'New P', imageIds: [], questions: [incomingQuestion({ documentId: undefined })] }],
      questions: [incomingQuestion({ documentId: undefined })],
    });
    expect(findForeignDocumentIds(storedWithTree(), incoming)).toEqual({ passages: [], questions: [] });
  });

  it('flags nothing when every supplied id legitimately belongs to this test', () => {
    const incoming = incomingTest({
      passages: [{ documentId: 'p1', body: 'P', imageIds: [], questions: [incomingQuestion({ documentId: 'pq1' })] }],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findForeignDocumentIds(storedWithTree(), incoming)).toEqual({ passages: [], questions: [] });
  });

  it('flags a passage documentId from another test', () => {
    const incoming = incomingTest({
      passages: [{ documentId: 'foreign-p', body: 'P', imageIds: [], questions: [] }],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findForeignDocumentIds(storedWithTree(), incoming)).toEqual({ passages: ['foreign-p'], questions: [] });
  });

  it('flags a question documentId from another test', () => {
    const incoming = incomingTest({ questions: [incomingQuestion({ documentId: 'foreign-q' })] });
    expect(findForeignDocumentIds(storedWithTree(), incoming)).toEqual({ passages: [], questions: ['foreign-q'] });
  });

  it('flags a question id reused as a passage id (wrong kind)', () => {
    // 's1' is a legit QUESTION id but is presented here as a PASSAGE id.
    const incoming = incomingTest({
      passages: [{ documentId: 's1', body: 'P', imageIds: [], questions: [] }],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findForeignDocumentIds(storedWithTree(), incoming)).toEqual({ passages: ['s1'], questions: [] });
  });

  it('flags a foreign question nested under a legit passage', () => {
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P', imageIds: [], questions: [incomingQuestion({ documentId: 'foreign-q' })] },
      ],
      questions: [],
    });
    expect(findForeignDocumentIds(storedWithTree(), incoming)).toEqual({ passages: [], questions: ['foreign-q'] });
  });
});

describe('findDuplicateDocumentIds (FIX M1 — duplicate-id guard)', () => {
  it('reports no duplicates for distinct ids and new entities', () => {
    const incoming = incomingTest({
      passages: [{ documentId: 'p1', body: 'P', imageIds: [], questions: [incomingQuestion({ documentId: 'pq1' })] }],
      questions: [incomingQuestion({ documentId: 's1' }), incomingQuestion({ documentId: undefined })],
    });
    expect(findDuplicateDocumentIds(incoming)).toEqual({ passages: [], questions: [] });
  });

  it('flags a passage documentId that appears twice', () => {
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P', imageIds: [], questions: [] },
        { documentId: 'p1', body: 'P again', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findDuplicateDocumentIds(incoming)).toEqual({ passages: ['p1'], questions: [] });
  });

  it('flags a question documentId duplicated across standalone and a passage', () => {
    const incoming = incomingTest({
      passages: [{ documentId: 'p1', body: 'P', imageIds: [], questions: [incomingQuestion({ documentId: 'q1' })] }],
      questions: [incomingQuestion({ documentId: 'q1' })],
    });
    expect(findDuplicateDocumentIds(incoming)).toEqual({ passages: [], questions: ['q1'] });
  });

  it('does not count NEW entities (no documentId) as duplicates', () => {
    const incoming = incomingTest({
      passages: [
        { body: 'New P1', imageIds: [], questions: [] },
        { body: 'New P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: undefined }), incomingQuestion({ documentId: undefined })],
    });
    expect(findDuplicateDocumentIds(incoming)).toEqual({ passages: [], questions: [] });
  });
});

describe('findMovedQuestionDocumentIds (issue #782 — passage-membership guard)', () => {
  /** A stored test with two passages (p1 + its question pq1, p2 empty) and one standalone s1. */
  const storedWithTree = (): LoadedTestOutput =>
    storedTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [storedQuestion({ documentId: 'pq1' })] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [storedQuestion({ documentId: 's1' })],
    });

  it('flags a standalone question moved into an existing passage', () => {
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P1',
          imageIds: [],
          questions: [incomingQuestion({ documentId: 'pq1' }), incomingQuestion({ documentId: 's1' })],
        },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual(['s1']);
  });

  it('flags a passage question moved to standalone', () => {
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 'pq1' }), incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual(['pq1']);
  });

  it('flags a question moved from passage A to passage B', () => {
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [incomingQuestion({ documentId: 'pq1' })] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual(['pq1']);
  });

  it('flags an existing question (originally in a passage) moved into a brand-new passage', () => {
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [] },
        { body: 'New P', imageIds: [], questions: [incomingQuestion({ documentId: 'pq1' })] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual(['pq1']);
  });

  it('flags an existing STANDALONE question moved into a brand-new passage', () => {
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P1',
          imageIds: [],
          questions: [incomingQuestion({ documentId: 'pq1' })],
        },
        { body: 'New P', imageIds: [], questions: [incomingQuestion({ documentId: 's1' })] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual(['s1']);
  });

  it('does not flag a standalone question that stays standalone', () => {
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [incomingQuestion({ documentId: 'pq1' })] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual([]);
  });

  it('does not flag brand-new questions (no documentId)', () => {
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P1',
          imageIds: [],
          questions: [incomingQuestion({ documentId: 'pq1' }), incomingQuestion({ documentId: undefined })],
        },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' }), incomingQuestion({ documentId: undefined })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual([]);
  });

  it('does not flag a deleted question', () => {
    const incoming = incomingTest({
      passages: [
        { documentId: 'p1', body: 'P1', imageIds: [], questions: [] },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual([]);
  });

  it('does not flag a within-group reorder', () => {
    const stored = storedTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P1',
          imageIds: [],
          questions: [storedQuestion({ documentId: 'pq1', order: 1 }), storedQuestion({ documentId: 'pq2', order: 2 })],
        },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [storedQuestion({ documentId: 's1' })],
    });
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P1',
          imageIds: [],
          questions: [
            incomingQuestion({ documentId: 'pq2', order: 1 }),
            incomingQuestion({ documentId: 'pq1', order: 2 }),
          ],
        },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(stored, incoming)).toEqual([]);
  });

  it('does not flag a content-only edit', () => {
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P1',
          imageIds: [],
          questions: [
            incomingQuestion({
              documentId: 'pq1',
              body: 'Changed body',
              points: 3,
              options: [{ text: 'x', isCorrect: true, imageId: null }],
            }),
          ],
        },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual([]);
  });

  it('does not flag a foreign question documentId', () => {
    const incoming = incomingTest({
      passages: [
        {
          documentId: 'p1',
          body: 'P1',
          imageIds: [],
          questions: [incomingQuestion({ documentId: 'pq1' }), incomingQuestion({ documentId: 'foreign-q' })],
        },
        { documentId: 'p2', body: 'P2', imageIds: [], questions: [] },
      ],
      questions: [incomingQuestion({ documentId: 's1' })],
    });
    expect(findMovedQuestionDocumentIds(storedWithTree(), incoming)).toEqual([]);
  });
});
