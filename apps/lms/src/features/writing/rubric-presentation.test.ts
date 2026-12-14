import { describe, expect, it } from 'vitest';
import { criterionMaximum, outOf, rubricLines, rubricMaximum } from './rubric-presentation';

const id = (c: string) => c.repeat(24);
const ideas = { documentId: id('a'), name: 'Ideas', tiers: [{ points: 0, description: 'Not yet' }, { points: 2, description: 'Some clear ideas' }, { points: 4, description: 'Strong ideas' }] };
const order = { documentId: id('b'), name: 'Order', tiers: [{ points: 4, description: 'Clear order' }, { points: 0, description: 'Hard to follow' }, { points: 2, description: 'Mostly in order' }] };

describe('rubric presentation (STU-14)', () => {
  it('reads 6 out of 8 with each achieved tier description', () => {
    const selections = [{ criterionId: ideas.documentId, points: 2 }, { criterionId: order.documentId, points: 4 }];
    expect(rubricMaximum([ideas, order])).toBe(8);
    expect(outOf(6, rubricMaximum([ideas, order]))).toBe('6 out of 8');
    expect(rubricLines([ideas, order], selections)).toEqual([
      { criterionId: ideas.documentId, label: 'Ideas', points: 2, maximum: 4, description: 'Some clear ideas' },
      { criterionId: order.documentId, label: 'Order', points: 4, maximum: 4, description: 'Clear order' },
    ]);
  });
  it('keeps a zero-only rubric and a zero score', () => {
    const zero = { documentId: id('c'), tiers: [{ points: 0, description: 'Only tier' }] };
    expect(criterionMaximum(zero)).toBe(0);
    expect(outOf(0, rubricMaximum([zero]))).toBe('0 out of 0');
  });
  it.each([
    ['no tiers', { documentId: id('d'), tiers: [] }],
    ['a missing point value', { documentId: id('d'), tiers: [{ description: 'x' }] }],
    ['a fractional point value', { documentId: id('d'), tiers: [{ points: 1.5 }] }],
    ['a negative point value', { documentId: id('d'), tiers: [{ points: -1 }] }],
    ['repeated point values', { documentId: id('d'), tiers: [{ points: 2, description: 'A' }, { points: 2, description: 'B' }] }],
  ])('never invents a maximum for %s', (_name, criterion) => {
    expect(criterionMaximum(criterion)).toBeUndefined();
    expect(rubricMaximum([ideas, criterion])).toBeUndefined();
    const [line] = rubricLines([criterion], [{ criterionId: id('d'), points: 2 }]);
    expect(line.maximum).toBeUndefined(); expect(line.description).toBeUndefined();
  });
  it('refuses repeated or missing criterion identities for the total', () => {
    expect(rubricMaximum([ideas, ideas])).toBeUndefined();
    expect(rubricMaximum([{ ...ideas, documentId: undefined }])).toBeUndefined();
    expect(rubricMaximum([])).toBeUndefined();
  });
  it('does not round a score into another tier or describe a missing one', () => {
    const [between, unknown, empty] = rubricLines([ideas, { ...order, tiers: [{ points: 4 }, { points: 0 }] }], [
      { criterionId: ideas.documentId, points: 3 }, { criterionId: id('z'), points: 2 }, { criterionId: order.documentId, points: 4 },
    ]);
    expect(between).toMatchObject({ points: 3 }); expect(between.maximum).toBeUndefined(); expect(between.description).toBeUndefined();
    expect(unknown).toMatchObject({ label: 'Criterion 2', points: 2 }); expect(unknown.maximum).toBeUndefined();
    expect(empty).toMatchObject({ maximum: 4 }); expect(empty.description).toBeUndefined();
  });
  it('has no text for a missing or out-of-range score', () => {
    expect(outOf(undefined, 8)).toBeUndefined(); expect(outOf(null, 8)).toBeUndefined();
    expect(outOf(9, 8)).toBeUndefined(); expect(outOf(6, undefined)).toBeUndefined();
  });
});
