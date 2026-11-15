/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/validate-payload.test.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * Pure unit tests for the Online Test composite authoring payload validators
 * (issue #360): validateAuthoringPayload and assertKpScope.
 *
 * Per-question answer correctness is delegated to the shared
 * validateQuestionContent, so these tests also exercise that path indirectly.
 *
 * Attribution note (#669/#670): an invalid composite authoring request is
 * rejected by `validateAuthoringPayload` BEFORE the transaction opens, so a
 * composite-endpoint test asserting a 400 for durationSeconds: 90 here proves
 * the VALIDATOR, not the onlinetest database lifecycle. Lifecycle coverage
 * (Content Manager / core API / entity-manager writes) comes from
 * `onlinetest/content-types/onlinetest/lifecycles.test.ts` and from live QA.
 */

import { describe, it } from "node:test";
import { expect } from "./helpers/expect";


import {
  validateAuthoringPayload,
  validateOfflineConstraints,
  assertKpScope,
  validateDateWindow,
  MAX_OFFLINE_OPTIONS,
  MAX_OFFLINE_QUESTIONS,
} from '../src/lms/authoring/validate-payload';
import { DURATION_INVARIANT_MESSAGE } from '../src/lms/authoring/duration';

import type { AuthoringOptionInput, AuthoringQuestionInput, AuthoringTestInput } from '../src/lms/authoring/types';

const option = (text: string, isCorrect: boolean, imageId: number | null = null): AuthoringOptionInput => ({
  text,
  isCorrect,
  imageId,
});

const question = (overrides: Partial<AuthoringQuestionInput> = {}): AuthoringQuestionInput => ({
  questionType: 'single',
  body: 'What is 1 + 1?',
  points: 1,
  order: 1,
  imageIds: [],
  knowledgePointDocumentIds: [],
  options: [option('1', false), option('2', true)],
  ...overrides,
});

const test = (overrides: Partial<AuthoringTestInput> = {}): AuthoringTestInput => ({
  title: 'Term 2 Maths Test',
  durationSeconds: 3600,
  moduleDocumentId: 'mod-abc',
  passages: [],
  questions: [question()],
  ...overrides,
});

describe('validateAuthoringPayload', () => {
  it('accepts a valid payload mixing a passage and a standalone question', () => {
    const payload = test({
      passages: [
        {
          body: 'Read the passage.',
          imageIds: [],
          questions: [
            question({ order: 1, questionType: 'single', options: [option('a', true), option('b', false)] }),
            question({
              order: 2,
              questionType: 'multiple',
              options: [option('a', true), option('b', true), option('c', false)],
            }),
          ],
        },
      ],
      questions: [question({ order: 3, questionType: 'single', options: [option('a', false), option('b', true)] })],
    });

    expect(() => validateAuthoringPayload(payload)).not.toThrow();
  });

  describe('per-question answer correctness (delegated)', () => {
    it('rejects a single question with zero correct options', () => {
      const payload = test({
        questions: [question({ questionType: 'single', options: [option('a', false), option('b', false)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/exactly one correct option/);
    });

    it('rejects a single question with two correct options', () => {
      const payload = test({
        questions: [question({ questionType: 'single', options: [option('a', true), option('b', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/exactly one correct option/);
    });

    it('rejects a multiple question with zero correct options', () => {
      const payload = test({
        questions: [question({ questionType: 'multiple', options: [option('a', false), option('b', false)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/at least one correct option/);
    });

    it('accepts a multiple question with at least one correct option', () => {
      const payload = test({
        questions: [question({ questionType: 'multiple', options: [option('a', true), option('b', false)] })],
      });
      expect(() => validateAuthoringPayload(payload)).not.toThrow();
    });
  });

  describe('test-level structural rules', () => {
    it('rejects a missing/empty title', () => {
      expect(() => validateAuthoringPayload(test({ title: '   ' }))).toThrow(/title/);
    });

    it('rejects an empty moduleDocumentId', () => {
      expect(() => validateAuthoringPayload(test({ moduleDocumentId: '' }))).toThrow(/moduleDocumentId/);
    });

    it('rejects durationSeconds: 0 with the shared invariant message', () => {
      expect(() => validateAuthoringPayload(test({ durationSeconds: 0 }))).toThrow(DURATION_INVARIANT_MESSAGE);
    });

    it('rejects durationSeconds: -60 with the shared invariant message', () => {
      expect(() => validateAuthoringPayload(test({ durationSeconds: -60 }))).toThrow(DURATION_INVARIANT_MESSAGE);
    });

    it('rejects a non-integer durationSeconds (12.5) with the shared invariant message', () => {
      expect(() => validateAuthoringPayload(test({ durationSeconds: 12.5 }))).toThrow(DURATION_INVARIANT_MESSAGE);
    });

    it('rejects durationSeconds: 90 (not a multiple of 60) with the shared invariant message', () => {
      expect(() => validateAuthoringPayload(test({ durationSeconds: 90 }))).toThrow(DURATION_INVARIANT_MESSAGE);
    });

    it('accepts durationSeconds: null (untimed test — a designed mode, not "unset")', () => {
      expect(() => validateAuthoringPayload(test({ durationSeconds: null }))).not.toThrow();
    });

    it('accepts durationSeconds: 1800', () => {
      expect(() => validateAuthoringPayload(test({ durationSeconds: 1800 }))).not.toThrow();
    });

    it('rejects zero questions total', () => {
      expect(() => validateAuthoringPayload(test({ passages: [], questions: [] }))).toThrow(/at least one question/);
    });
  });

  describe('authoring target rules (#857, S5)', () => {
    it('accepts a legacy payload with no type (defaults to module)', () => {
      expect(() => validateAuthoringPayload(test({ type: undefined }))).not.toThrow();
    });

    it('accepts an explicit module target', () => {
      expect(() => validateAuthoringPayload(test({ type: 'module', moduleDocumentId: 'mod-abc' }))).not.toThrow();
    });

    it('accepts an entrance target with a subject level and no module', () => {
      expect(() =>
        validateAuthoringPayload(test({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: 'sl-9' })),
      ).not.toThrow();
    });

    it('rejects an explicit type outside module | entrance', () => {
      expect(() => validateAuthoringPayload(test({ type: 'banana' as never }))).toThrow(/Invalid authoring type/);
    });

    it('rejects a module target carrying both targets', () => {
      expect(() =>
        validateAuthoringPayload(test({ type: 'module', moduleDocumentId: 'mod-abc', subjectLevelDocumentId: 'sl-9' })),
      ).toThrow(/not both/);
    });

    it('rejects an entrance target carrying both targets', () => {
      expect(() =>
        validateAuthoringPayload(
          test({ type: 'entrance', moduleDocumentId: 'mod-abc', subjectLevelDocumentId: 'sl-9' }),
        ),
      ).toThrow(/not both/);
    });

    it('rejects an entrance target with neither target', () => {
      expect(() =>
        validateAuthoringPayload(test({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: null })),
      ).toThrow(/subjectLevelDocumentId/);
    });

    it('aggregates a target error with other structural errors', () => {
      expect(() =>
        validateAuthoringPayload(
          test({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: null, title: '' }),
        ),
      ).toThrow(/title/);
      // both problems present in one message
      try {
        validateAuthoringPayload(
          test({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: null, title: '' }),
        );
      } catch (error) {
        const message = (error as Error).message;
        expect(message).toMatch(/title/);
        expect(message).toMatch(/subjectLevelDocumentId/);
      }
    });

    it('trims whitespace around the target id but rejects a whitespace-only id', () => {
      expect(() => validateAuthoringPayload(test({ moduleDocumentId: '   mod-abc   ' }))).not.toThrow();
      expect(() => validateAuthoringPayload(test({ moduleDocumentId: '   ' }))).toThrow(/moduleDocumentId/);
      expect(() =>
        validateAuthoringPayload(test({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: '   ' })),
      ).toThrow(/subjectLevelDocumentId/);
    });
  });

  describe('per-question structural rules', () => {
    it('rejects a question with fewer than two options', () => {
      const payload = test({ questions: [question({ options: [option('only', true)] })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/at least two options/);
    });

    it('accepts an image-only option (empty text + valid imageId)', () => {
      const payload = test({
        questions: [question({ options: [option('', false, 5), option('b', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).not.toThrow();
    });

    it('accepts a text-only option', () => {
      const payload = test({
        questions: [question({ options: [option('a', false), option('b', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).not.toThrow();
    });

    it('accepts an option with both text and an image', () => {
      const payload = test({
        questions: [question({ options: [option('a', false, 5), option('b', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).not.toThrow();
    });

    it('rejects an option with neither text nor an image', () => {
      const payload = test({
        questions: [question({ options: [option('', false), option('b', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/every option must have text or an image/);
    });

    it('treats imageId: 0 as no image, so an empty-text option is rejected', () => {
      const payload = test({
        questions: [question({ options: [option('', false, 0), option('b', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/every option must have text or an image/);
    });

    it('rejects a question with negative points', () => {
      const payload = test({ questions: [question({ points: -1 })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/points/);
    });

    it('aggregates multiple problems into one error message', () => {
      const payload = test({
        title: '',
        questions: [question({ points: -1, options: [option('only', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/title[\s\S]*points|points[\s\S]*title/);
    });
  });

  describe('structural type rules', () => {
    it('rejects an invalid questionType', () => {
      const payload = test({ questions: [question({ questionType: 'truefalse' as never })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/questionType/);
    });

    it('rejects a non-integer order (NaN)', () => {
      const payload = test({ questions: [question({ order: Number.NaN })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/order/);
    });

    it('rejects a non-integer order (float)', () => {
      const payload = test({ questions: [question({ order: 1.5 })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/order/);
    });

    it('rejects an out-of-range difficulty', () => {
      const payload = test({ questions: [question({ difficulty: 6 })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/difficulty/);
    });

    it('rejects a non-integer difficulty', () => {
      const payload = test({ questions: [question({ difficulty: 2.5 })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/difficulty/);
    });

    it('accepts a valid in-range difficulty', () => {
      const payload = test({ questions: [question({ difficulty: 3 })] });
      expect(() => validateAuthoringPayload(payload)).not.toThrow();
    });

    it('rejects non-number imageIds on a question', () => {
      const payload = test({ questions: [question({ imageIds: ['x'] as never })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/imageIds/);
    });

    it('rejects non-number imageIds on a passage', () => {
      const payload = test({
        passages: [{ body: 'P', imageIds: ['x'] as never, questions: [question({ order: 1 })] }],
        questions: [],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/imageIds/);
    });

    it('rejects a non-string option text', () => {
      const payload = test({
        questions: [question({ options: [{ text: 1 as never, isCorrect: true, imageId: null }, option('b', false)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/every option must have text or an image/);
    });

    it('rejects a non-number non-null option imageId', () => {
      const payload = test({
        questions: [question({ options: [option('a', false, 'img' as never), option('b', true)] })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/option imageId must be a number or null/);
    });

    it('rejects a non-string question body', () => {
      const payload = test({ questions: [question({ body: 42 as never })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/body/);
    });

    it('rejects a non-string passage body', () => {
      const payload = test({
        passages: [{ body: 42 as never, imageIds: [], questions: [question({ order: 1 })] }],
        questions: [],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/body/);
    });

    it('rejects a present-but-non-array questions collection', () => {
      const payload = test({
        questions: {} as never,
        passages: [{ body: 'P', imageIds: [], questions: [question()] }],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/questions must be an array/);
    });

    it('rejects a present-but-non-array passages collection', () => {
      const payload = test({ passages: {} as never });
      expect(() => validateAuthoringPayload(payload)).toThrow(/passages must be an array/);
    });

    it('rejects a present-but-non-array passage.questions collection', () => {
      const payload = test({
        passages: [{ body: 'P', imageIds: [], questions: {} as never }],
        questions: [question()],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/questions must be an array/);
    });

    it('rejects a whitespace-only question body', () => {
      const payload = test({ questions: [question({ body: '   ' })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/body must be a non-empty string/);
    });

    it('rejects whitespace-only option text', () => {
      const payload = test({ questions: [question({ options: [option('  ', true), option('b', false)] })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/every option must have text or an image/);
    });

    it('rejects a relation-shaped knowledgePointDocumentIds (not a string[])', () => {
      const payload = test({
        questions: [question({ knowledgePointDocumentIds: { connect: ['kp-1'] } as never })],
      });
      expect(() => validateAuthoringPayload(payload)).toThrow(/knowledgePointDocumentIds must be an array of strings/);
    });

    it('rejects non-string entries in knowledgePointDocumentIds', () => {
      const payload = test({ questions: [question({ knowledgePointDocumentIds: [42] as never })] });
      expect(() => validateAuthoringPayload(payload)).toThrow(/knowledgePointDocumentIds must be an array of strings/);
    });
  });
});

describe('validateDateWindow', () => {
  const iso = (s: string) => s;

  it('accepts when all dates are absent/null', () => {
    expect(() => validateDateWindow({})).not.toThrow();
    expect(() => validateDateWindow({ startDate: null, endDate: null, dueDate: null })).not.toThrow();
  });

  it('accepts when only one date is present', () => {
    expect(() => validateDateWindow({ startDate: iso('2026-01-01T00:00:00.000Z') })).not.toThrow();
    expect(() => validateDateWindow({ endDate: iso('2026-01-01T00:00:00.000Z') })).not.toThrow();
    expect(() => validateDateWindow({ dueDate: iso('2026-01-01T00:00:00.000Z') })).not.toThrow();
  });

  it('accepts start < end < due', () => {
    expect(() =>
      validateDateWindow({
        startDate: iso('2026-01-01T00:00:00.000Z'),
        endDate: iso('2026-01-02T00:00:00.000Z'),
        dueDate: iso('2026-01-03T00:00:00.000Z'),
      }),
    ).not.toThrow();
  });

  it('accepts start == end (boundary)', () => {
    expect(() =>
      validateDateWindow({
        startDate: iso('2026-01-01T00:00:00.000Z'),
        endDate: iso('2026-01-01T00:00:00.000Z'),
      }),
    ).not.toThrow();
  });

  it('accepts dueDate before endDate (different semantics, any order allowed)', () => {
    expect(() =>
      validateDateWindow({
        startDate: iso('2026-01-01T00:00:00.000Z'),
        endDate: iso('2026-01-10T00:00:00.000Z'),
        dueDate: iso('2026-01-05T00:00:00.000Z'),
      }),
    ).not.toThrow();
  });

  it('rejects startDate > endDate', () => {
    expect(() =>
      validateDateWindow({
        startDate: iso('2026-01-02T00:00:00.000Z'),
        endDate: iso('2026-01-01T00:00:00.000Z'),
      }),
    ).toThrow(/startDate must be on or before endDate/);
  });

  it('rejects startDate > dueDate', () => {
    expect(() =>
      validateDateWindow({
        startDate: iso('2026-01-05T00:00:00.000Z'),
        dueDate: iso('2026-01-01T00:00:00.000Z'),
      }),
    ).toThrow(/startDate must be on or before dueDate/);
  });

  it('rejects an unparseable present date', () => {
    expect(() => validateDateWindow({ startDate: 'not-a-date' })).toThrow(/startDate is not a valid date/);
    expect(() => validateDateWindow({ endDate: 'nope' })).toThrow(/endDate is not a valid date/);
    expect(() => validateDateWindow({ dueDate: 'xxx' })).toThrow(/dueDate is not a valid date/);
  });
});

describe('validateAuthoringPayload date window (delegated)', () => {
  it('rejects a payload whose startDate is after its endDate', () => {
    const payload = test({
      startDate: '2026-01-02T00:00:00.000Z',
      endDate: '2026-01-01T00:00:00.000Z',
    });
    expect(() => validateAuthoringPayload(payload)).toThrow(/Invalid date window/);
  });

  it('accepts a payload with a valid date window', () => {
    const payload = test({
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2026-01-02T00:00:00.000Z',
      dueDate: '2026-01-03T00:00:00.000Z',
    });
    expect(() => validateAuthoringPayload(payload)).not.toThrow();
  });
});

describe('offline exam constraints (#882)', () => {
  const offline = (overrides: Partial<AuthoringTestInput> = {}): AuthoringTestInput =>
    test({ deliveryMode: 'offline', ...overrides });

  it('normalizes a missing delivery mode to online and leaves online limits unchanged', () => {
    const questions = Array.from({ length: MAX_OFFLINE_QUESTIONS + 1 }, (_, index) => question({ order: index + 1 }));
    expect(() => validateAuthoringPayload(test({ questions }))).not.toThrow();
    expect(() =>
      validateAuthoringPayload(
        test({
          questions: [
            question({
              options: [
                option('a', true),
                option('b', false),
                option('c', false),
                option('d', false),
                option('e', false),
                option('f', false),
              ],
            }),
          ],
        }),
      ),
    ).not.toThrow();
  });

  it('accepts the exact offline question and option boundaries', () => {
    const questions = Array.from({ length: MAX_OFFLINE_QUESTIONS }, (_, index) =>
      question({
        order: index + 1,
        options: [option('a', true), option('b', false), option('c', false), option('d', false), option('e', false)],
      }),
    );
    expect(() => validateAuthoringPayload(offline({ questions }))).not.toThrow();
    expect(MAX_OFFLINE_OPTIONS).toBe(5);
  });

  it('rejects one question over the total offline limit before persistence', () => {
    const questions = Array.from({ length: MAX_OFFLINE_QUESTIONS + 1 }, (_, index) => question({ order: index + 1 }));
    expect(() => validateAuthoringPayload(offline({ questions }))).toThrow(
      `Offline tests support at most ${MAX_OFFLINE_QUESTIONS} questions.`,
    );
  });

  it('rejects an offline question with more than five options', () => {
    const options = Array.from({ length: MAX_OFFLINE_OPTIONS + 1 }, (_, index) => option(String(index), index === 0));
    expect(() => validateAuthoringPayload(offline({ questions: [question({ options })] }))).toThrow(
      `offline questions may have at most ${MAX_OFFLINE_OPTIONS} options`,
    );
  });

  it('requires offline exams to be module tests', () => {
    expect(() =>
      validateAuthoringPayload(offline({ type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: 'sl-9' })),
    ).toThrow(/Offline tests must be module tests/);
  });

  it('rejects an offline payload carrying an inactive subject-level target', () => {
    expect(() =>
      validateOfflineConstraints({
        deliveryMode: 'offline',
        type: 'module',
        moduleDocumentId: 'mod-abc',
        subjectLevelDocumentId: 'sl-9',
        questions: [question()],
        passages: [],
      }),
    ).toThrow(/must not have a subject-level target/);
  });

  it('checks one global order permutation across standalone and passage questions', () => {
    const payload = offline({
      passages: [
        {
          body: 'Read this.',
          imageIds: [],
          questions: [question({ body: 'Passage question', order: 2 })],
        },
      ],
      questions: [question({ body: 'Standalone question', order: 1 })],
    });
    expect(() => validateAuthoringPayload(payload)).not.toThrow();
  });

  for (const [label, orders] of [['a duplicate', [1, 1]], ['a gap', [1, 3]], ['zero-based orders', [0, 1]]] as const) it(`rejects offline question order with ${label}`, () => {
    const payload = offline({
      questions: [question({ order: orders[0] }), question({ order: orders[1], body: 'Second' })],
    });
    expect(() => validateAuthoringPayload(payload)).toThrow(/Offline question order must contain every number/);
  });

  it('rejects malformed offline import trees without throwing a TypeError', () => {
    expect(() =>
      validateOfflineConstraints({
        deliveryMode: 'offline',
        type: 'module',
        moduleDocumentId: 'mod-abc',
        passages: [{ questions: { not: 'an array' } }, null],
        questions: [null],
      }),
    ).toThrow(/Invalid offline test payload/);
  });

  it('rejects an empty offline tree before enrichment', () => {
    expect(() =>
      validateOfflineConstraints({
        deliveryMode: 'offline',
        type: 'module',
        moduleDocumentId: 'mod-abc',
        passages: [],
        questions: [],
      }),
    ).toThrow(/at least one question/);
  });
});

describe('assertKpScope', () => {
  it('throws when a linked id is outside the allowed set', () => {
    expect(() => assertKpScope(['kp-1', 'kp-9'], new Set(['kp-1', 'kp-2']))).toThrow(/kp-9/);
  });

  it('passes when links are a subset of the allowed set', () => {
    expect(() => assertKpScope(['kp-1'], new Set(['kp-1', 'kp-2']))).not.toThrow();
  });

  it('passes for an empty link list', () => {
    expect(() => assertKpScope([], new Set(['kp-1']))).not.toThrow();
  });
});
