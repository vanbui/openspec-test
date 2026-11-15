import { expect, it } from 'vitest';
import { completeSnapshot, sameSnapshot, selectOption, snapshotSchema, validSnapshot } from './answer-snapshot';
import { testDefinition as definition } from './test-data';
it('includes every question, preserves other answers and explicitly clears a selection', () => {
  const initial = completeSnapshot(definition, []);
  const selected = selectOption(selectOption(initial, initial[0].questionId, 1, false), initial[1].questionId, 0, true);
  const changed = selectOption(selected, initial[0].questionId, 0, false);
  expect(changed.map(answer => answer.selectedOptionIndices)).toEqual([[0], [0]]);
  const cleared = selectOption(changed, initial[1].questionId, 0, true);
  expect(cleared.map(answer => answer.selectedOptionIndices)).toEqual([[0], []]);
  expect(validSnapshot(definition, cleared)).toBe(true);
});
it('rejects foreign, duplicate, incomplete, out of range and multiple selections for single choice', () => {
  const initial = completeSnapshot(definition, []);
  for (const snapshot of [[initial[0]], [initial[0], initial[0]], [{ ...initial[0], questionId: 'z'.repeat(24) }, initial[1]], [{ ...initial[0], selectedOptionIndices: [2] }, initial[1]], [{ ...initial[0], selectedOptionIndices: [0, 1] }, initial[1]]]) expect(validSnapshot(definition, snapshot)).toBe(false);
  expect(snapshotSchema.safeParse([{ ...initial[0], selectedOptionIndices: [0, 0] }]).success).toBe(false);
  expect(snapshotSchema.safeParse([{ ...initial[0], selectedOptionIndices: [-1] }]).success).toBe(false);
});
it('compares exact acknowledged selections independently of row and option order', () => {
  const initial = completeSnapshot(definition, []); initial[1].selectedOptionIndices = [0, 1];
  expect(sameSnapshot(initial, [ { ...initial[1], selectedOptionIndices: [1, 0] }, initial[0] ])).toBe(true);
  expect(sameSnapshot(initial, completeSnapshot(definition, []))).toBe(false);
});
