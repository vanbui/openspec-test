/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/build-question-data.test.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure unit tests for the Online Test composite authoring mapping/gathering
 * helpers (issue #360). No Strapi, no DB.
 */

import { describe, it } from "node:test";
import { expect } from "./helpers/expect";

import {
  buildQuestionData,
  buildQuestionUpdateData,
  gatherAllQuestions,
  gatherKpDocumentIds,
} from '../src/lms/authoring/build-question-data';
import type { AuthoringQuestionInput, AuthoringTestInput } from '../src/lms/authoring/types';

const question = (overrides: Partial<AuthoringQuestionInput> = {}): AuthoringQuestionInput => ({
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

describe('buildQuestionData', () => {
  it('maps all fields and wires the test relation by documentId', () => {
    const data = buildQuestionData(
      question({
        questionType: 'multiple',
        body: 'Pick',
        points: 3,
        order: 7,
        imageIds: [11, 22],
        knowledgePointDocumentIds: ['kp-1', 'kp-2'],
        explanation: 'because',
        difficulty: 4,
        options: [
          { text: 'a', isCorrect: true, imageId: null },
          { text: 'b', isCorrect: true, imageId: null },
        ],
      }),
      'test-doc',
    );

    expect(data).toEqual({
      body: 'Pick',
      answerMode: 'MULTIPLE',
      points: 3,
      order: 7,
      images: [11, 22],
      options: [
        { text: 'a', isCorrect: true, image: null },
        { text: 'b', isCorrect: true, image: null },
      ],
      onlineTest: 'test-doc',
      knowledgePoints: ['kp-1', 'kp-2'],
      explanation: 'because',
      difficulty: 4,
    });
    // Standalone — no passage relation.
    expect('passage' in data).toBe(false);
  });

  it('includes the passage relation by documentId when passage-bound', () => {
    const data = buildQuestionData(question(), 'test-doc', 'passage-doc');
    expect(data.passage).toBe('passage-doc');
    expect(data.onlineTest).toBe('test-doc');
  });

  it('omits optional fields when absent', () => {
    const data = buildQuestionData(question(), 'test-doc');
    expect('explanation' in data).toBe(false);
    expect('difficulty' in data).toBe(false);
    expect('passage' in data).toBe(false);
  });

  it('maps each option imageId to the component media field', () => {
    const data = buildQuestionData(
      question({
        options: [
          { text: 'a', isCorrect: false, imageId: 5 },
          { text: 'b', isCorrect: true, imageId: null },
        ],
      }),
      'test-doc',
    );

    expect(data.options).toEqual([
      { text: 'a', isCorrect: false, image: 5 },
      { text: 'b', isCorrect: true, image: null },
    ]);
  });

  it('normalizes a non-positive-integer imageId to a null image on the write', () => {
    // A media id is a positive integer; 0/negative/non-integer means "no image"
    // (validation lets such a value through only when the option has text), so the
    // write must never emit a bogus media connect.
    const data = buildQuestionData(
      question({
        options: [
          { text: 'a', isCorrect: true, imageId: 0 },
          { text: 'b', isCorrect: false, imageId: -3 },
          { text: 'c', isCorrect: false, imageId: 2.5 },
          { text: 'd', isCorrect: false, imageId: 7 },
        ],
      }),
      'test-doc',
    );

    expect(data.options.map((option) => option.image)).toEqual([null, null, null, 7]);
  });
});

describe('buildQuestionUpdateData', () => {
  it('always emits passage — a documentId string connects the owning passage', () => {
    const data = buildQuestionUpdateData(question(), 'test-doc', 'passage-doc');
    expect(data.passage).toBe('passage-doc');
    expect(data.onlineTest).toBe('test-doc');
  });

  it('emits passage: null to disconnect a now-standalone question', () => {
    const data = buildQuestionUpdateData(question(), 'test-doc', null);
    expect('passage' in data).toBe(true);
    expect(data.passage).toBeNull();
  });

  it('maps all fields and carries optional explanation/difficulty when present', () => {
    const data = buildQuestionUpdateData(
      question({
        questionType: 'multiple',
        body: 'Pick',
        points: 3,
        order: 7,
        imageIds: [11, 22],
        knowledgePointDocumentIds: ['kp-1', 'kp-2'],
        explanation: 'because',
        difficulty: 4,
        options: [
          { text: 'a', isCorrect: true, imageId: null },
          { text: 'b', isCorrect: true, imageId: null },
        ],
      }),
      'test-doc',
      null,
    );

    expect(data).toEqual({
      body: 'Pick',
      answerMode: 'MULTIPLE',
      points: 3,
      order: 7,
      images: [11, 22],
      options: [
        { text: 'a', isCorrect: true, image: null },
        { text: 'b', isCorrect: true, image: null },
      ],
      onlineTest: 'test-doc',
      knowledgePoints: ['kp-1', 'kp-2'],
      passage: null,
      explanation: 'because',
      difficulty: 4,
    });
  });

  it('omits optional explanation/difficulty when absent', () => {
    const data = buildQuestionUpdateData(question(), 'test-doc', null);
    expect('explanation' in data).toBe(false);
    expect('difficulty' in data).toBe(false);
  });

  it('maps each option imageId to the component media field on update', () => {
    const data = buildQuestionUpdateData(
      question({
        options: [
          { text: 'a', isCorrect: false, imageId: 5 },
          { text: 'b', isCorrect: true, imageId: null },
        ],
      }),
      'test-doc',
      null,
    );

    expect(data.options).toEqual([
      { text: 'a', isCorrect: false, image: 5 },
      { text: 'b', isCorrect: true, image: null },
    ]);
  });
});

describe('gatherAllQuestions', () => {
  it('returns standalone first, then passage questions in order', () => {
    const input: AuthoringTestInput = {
      title: 't',
      durationSeconds: 60,
      moduleDocumentId: 'm',
      questions: [question({ body: 'S1' })],
      passages: [{ body: 'p1', imageIds: [], questions: [question({ body: 'P1' }), question({ body: 'P2' })] }],
    };
    expect(gatherAllQuestions(input).map((q) => q.body)).toEqual(['S1', 'P1', 'P2']);
  });
});

describe('gatherKpDocumentIds', () => {
  it('collects distinct KP ids across standalone and passage questions', () => {
    const input: AuthoringTestInput = {
      title: 't',
      durationSeconds: 60,
      moduleDocumentId: 'm',
      questions: [question({ knowledgePointDocumentIds: ['kp-1', 'kp-2'] })],
      passages: [
        {
          body: 'p',
          imageIds: [],
          questions: [question({ knowledgePointDocumentIds: ['kp-2', 'kp-3'] })],
        },
      ],
    };
    expect(gatherKpDocumentIds(input).sort()).toEqual(['kp-1', 'kp-2', 'kp-3']);
  });

  it('returns an empty array when nothing is linked', () => {
    const input: AuthoringTestInput = {
      title: 't',
      durationSeconds: 60,
      moduleDocumentId: 'm',
      questions: [question()],
      passages: [],
    };
    expect(gatherKpDocumentIds(input)).toEqual([]);
  });
});
