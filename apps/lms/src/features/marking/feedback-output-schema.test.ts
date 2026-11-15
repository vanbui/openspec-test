import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createFeedbackOutputSchemas, parseFeedbackBundle, parseScriptedCompletion } from './feedback-output-schema';

const criteria = [
  { documentId: 'a'.repeat(24), title: 'Development', tiers: [{ points: 0, descriptor: 'Not demonstrated' }, { points: 2, descriptor: 'Partly developed' }, { points: 4, descriptor: 'Sustained development' }] },
  { documentId: 'b'.repeat(24), title: 'Development', tiers: [{ points: 0, descriptor: 'Not demonstrated' }, { points: 3, descriptor: 'Clear sequence' }] },
];
const bundle = { feedback: { feedback: 'Specific advice.' }, correction: { correction: 'Preserved writing.' }, rubric: { rubric: criteria.map(c => ({ criterionId: c.documentId, points: 0 })) } };

describe('strict advisory schemas', () => {
  it('accepts exact zero and duplicate titles by identity', () => {
    expect(parseFeedbackBundle(criteria, bundle)).toEqual(bundle);
  });
  it.each([
    { ...bundle, finalScore: 0 }, { ...bundle, correction: undefined },
    { ...bundle, feedback: { feedback: ' ', extra: true } },
    { ...bundle, feedback: { feedback: 'x'.repeat(12001) } },
    { ...bundle, correction: { correction: 'x'.repeat(100001) } },
    { ...bundle, rubric: { rubric: [{ criterionId: criteria[0].documentId, points: 0 }] } },
    ...[-1, 0.5, '0', 1, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1].map(points => ({ ...bundle, rubric: { rubric: [{ criterionId: criteria[0].documentId, points }, bundle.rubric.rubric[1]] } })),
  ])('refuses malformed bundles %#', invalid => {
    expect(() => parseFeedbackBundle(criteria, invalid)).toThrow();
  });
  it.each([
    [], [criteria[0], criteria[0]],
    [{ ...criteria[0], tiers: [{ points: -1, descriptor: 'Invalid' }] }],
    [{ ...criteria[0], tiers: [{ points: 0, descriptor: ' ' }] }],
    [{ ...criteria[0], tiers: [{ points: 0, descriptor: 'A' }, { points: 0, descriptor: 'B' }] }],
    criteria.map(c => ({ ...c, tiers: [{ points: Number.MAX_SAFE_INTEGER, descriptor: 'Unsafe combined maximum' }] })),
  ])('refuses unusable context %#', invalid => {
    expect(() => createFeedbackOutputSchemas(invalid)).toThrow();
  });
  it('accepts exact text limits without trimming and rejects nested extras', () => {
    const output = { ...bundle, feedback: { feedback: 'x'.repeat(12000) }, correction: { correction: '界'.repeat(100000) } };
    expect(parseFeedbackBundle(criteria, output)).toEqual(output);
    expect(() => parseFeedbackBundle(criteria, { ...bundle, rubric: { rubric: bundle.rubric.rubric.map(row => ({ ...row, total: 0 })) } })).toThrow();
    expect(parseFeedbackBundle(criteria, { ...bundle, feedback: { feedback: '\nAdvice.\n' } }).feedback.feedback).toBe('\nAdvice.\n');
  });
  it('snapshots criteria before validating outputs', () => {
    const copy = structuredClone(criteria);
    const schemas = createFeedbackOutputSchemas(copy);
    copy[0].tiers[0].points = 1;
    expect(schemas.rubric.parse(bundle.rubric)).toEqual(bundle.rubric);
  });
  it('derives strict bounded transport schemas without losing local membership checks', () => {
    const schemas = createFeedbackOutputSchemas(criteria);
    for (const name of ['feedback', 'correction', 'rubric'] as const) {
      const json = z.toJSONSchema(schemas[name]);
      expect(json.additionalProperties).toBe(false);
      expect(json.required).toEqual([name]);
      if (name === 'rubric') {
        const property = json.properties?.rubric;
        expect(property).toMatchObject({ minItems: 1, maxItems: 100, items: { additionalProperties: false, required: ['criterionId', 'points'] } });
      } else {
        expect(json.properties?.[name]).toMatchObject({ minLength: 1, maxLength: name === 'feedback' ? 12000 : 100000 });
      }
    }
  });
  it('checks raw byte limits and successful completion before parsing JSON', () => {
    expect(() => parseScriptedCompletion(criteria, 'feedback', { status: 'completed', finishReason: 'stop', content: JSON.stringify(bundle.feedback) })).not.toThrow();
    expect(() => parseScriptedCompletion(criteria, 'feedback', { status: 'completed', finishReason: 'length', content: JSON.stringify(bundle.feedback) })).toThrow();
    expect(() => parseScriptedCompletion(criteria, 'feedback', { status: 'completed', finishReason: 'stop', content: JSON.stringify(bundle.feedback) + ' '.repeat(524288) })).toThrow();
  });
});
