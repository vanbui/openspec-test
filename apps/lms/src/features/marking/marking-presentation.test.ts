import { describe, expect, it } from 'vitest';
import type { TutorMarking } from './marking-schema';
import { editMarking, initialMarkingState, publishReady } from './marking-state';
import { publishBlockingReason, workspaceStatus } from './marking-presentation';
import type { MarkingPresentationInput } from './marking-presentation';

const criterionId = 'c'.repeat(24);
const row: TutorMarking = {
  documentId: 's'.repeat(24), student: { documentId: 'p'.repeat(24) },
  submissionText: 'Synthetic essay.', submissionStatus: 'SUBMITTED',
  updatedAt: '2026-11-13T01:00:00.000Z', markedAt: '2026-11-13T01:00:00.000Z',
  writingHomework: { documentId: 'h'.repeat(24), promptText: 'Write a story.',
    criteria: [{ documentId: criterionId, tiers: [{ points: 0 }, { points: 2 }] }] },
  tutorFeedback: '', tutorCorrection: '', tutorRubric: [{ criterionId, points: 0 }], finalScore: 0,
};
function ready(): MarkingPresentationInput {
  return { state: initialMarkingState(structuredClone(row)), canPublish: true, canSave: true };
}
function withRow(input: MarkingPresentationInput, patch: Partial<TutorMarking>): MarkingPresentationInput {
  return { ...input, state: { ...input.state, base: { ...input.state.base, ...patch } } };
}
type Gate = {
  name: string;
  reason: string;
  apply: (input: MarkingPresentationInput) => MarkingPresentationInput;
};
const gates: Gate[] = [
  { name: 'expired', reason: 'Sign in again or restore access before publishing.', apply: input => ({ ...input, blocked: 'expired' }) },
  { name: 'uncertain publish', reason: 'Check publication status before trying again.', apply: input => ({ ...input, blocked: 'uncertain', pendingTransition: 'publish' }) },
  { name: 'conflict', reason: 'Compare latest marking before publishing.', apply: input => ({ ...input, blocked: 'conflict' }) },
  { name: 'busy', reason: 'Wait for marking to finish saving or updating.', apply: input => ({ ...input, busy: true }) },
  { name: 'capability', reason: 'Publishing is not available to you.', apply: input => ({ ...input, canPublish: false }) },
  { name: 'published', reason: 'This marking is already published or closed.', apply: input => withRow(input, { published: true, releasedAt: row.updatedAt }) },
  { name: 'dirty', reason: 'Save marking before publishing.', apply: input => ({ ...input, state: editMarking(input.state, { ...input.state.draft, tutorFeedback: 'Unsaved' }) }) },
  { name: 'no acknowledged mark', reason: 'Save marking before publishing.', apply: input => withRow(input, { markedAt: null }) },
  { name: 'missing context', reason: 'The essay, prompt or rubric needed for publishing is unavailable.', apply: input => withRow(input, { submissionText: ' ' }) },
  { name: 'incomplete rubric', reason: 'Choose one tier for each criterion, then save marking.', apply: input => withRow(input, { tutorRubric: [] }) },
  { name: 'inconsistent score', reason: 'Check the rubric score and save marking again.', apply: input => withRow(input, { finalScore: null }) },
];

describe('publish blocking reason', () => {
  it.each(gates)('$name uses the contracted copy', ({ apply, reason }) => {
    expect(publishBlockingReason(apply(ready()))).toBe(reason);
  });

  const pairs = gates.flatMap((higher, index) => gates.slice(index + 1)
    // Admission discriminators cannot coexist; every other pair can overlap.
    .filter(lower => !(higher.name === 'expired' && lower.name === 'conflict'))
    .map(lower => ({ name: `${higher.name} before ${lower.name}`, higher, lower })));
  it.each(pairs)('$name', ({ higher, lower }) => {
    expect(publishBlockingReason(higher.apply(lower.apply(ready())))).toBe(higher.reason);
  });

  it.each(['refused', 'expired'] as const)('prioritises %s over uncertain publication and every lower gate', blocked => {
    const input = gates.reduceRight((value, gate) => gate.apply(value), ready());
    expect(publishBlockingReason({ ...input, blocked })).toBe(gates[0].reason);
  });
  it.each<Partial<MarkingPresentationInput>>([
    { blocked: 'uncertain' }, { blocked: 'uncertain', pendingTransition: 'reset' },
  ])('maps other uncertain outcomes to comparison: %j', patch => {
    expect(publishBlockingReason({ ...ready(), ...patch })).toBe(gates[2].reason);
  });
  it.each<Partial<MarkingPresentationInput>>([
    { operation: 'publish' }, { operation: 'reset' }, { flight: true },
    { review: 'publish' }, { review: 'reset' },
    { pendingTransition: 'publish', operation: 'publish', flight: true },
    { pendingTransition: 'reset', operation: 'reset', flight: true },
  ])('blocks duplicate review and in-flight work: %j', patch => {
    expect(publishBlockingReason({ ...ready(), ...patch })).toBe(gates[3].reason);
  });
  it('shows a neutral reason while the capability read is pending, and higher gates still win', () => {
    expect(publishBlockingReason({ ...ready(), canPublish: undefined, busy: true })).toBe(gates[3].reason);
    expect(publishBlockingReason({ ...ready(), canPublish: undefined, blocked: 'refused' })).toBe(gates[0].reason);
    expect(workspaceStatus({ ...ready(), canPublish: undefined })).not.toBe('Ready to review and publish');
  });
  it('fails closed for an unconfirmed capability or missing save admission', () => {
    expect(publishBlockingReason({ ...ready(), canPublish: undefined })).toBe('Checking publishing access…');
    expect(publishBlockingReason({ ...ready(), canSave: false })).toBe(gates[5].reason);
    expect(publishBlockingReason(withRow(ready(), { submissionStatus: 'DRAFT' }))).toBe(gates[5].reason);
    expect(publishBlockingReason(withRow(ready(), { releasedAt: row.updatedAt }))).toBe(gates[5].reason);
  });
  it.each([undefined, [], [{ tiers: [{ points: 0 }] }],
    [{ documentId: criterionId, tiers: [{ points: 0 }, { points: 0 }] }],
    [{ documentId: criterionId, tiers: [{ points: -1 }] }],
  ])('handles missing or invalid criterion definitions: %j', criteria => {
    expect(publishBlockingReason(withRow(ready(), { writingHomework: { ...row.writingHomework, criteria } }))).toBe(gates[8].reason);
  });
  it.each([undefined, '', '  '])('requires a saved prompt: %j', promptText => {
    expect(publishBlockingReason(withRow(ready(), { writingHomework: { ...row.writingHomework, promptText } }))).toBe(gates[8].reason);
  });
  it.each([null, [], [{ criterionId, points: 1 }], [{ criterionId: 'unknown', points: 0 }],
    [{ criterionId, points: 0 }, { criterionId, points: 0 }],
  ])('requires valid complete saved selections: %j', tutorRubric => {
    expect(publishBlockingReason(withRow(ready(), { tutorRubric }))).toBe(gates[9].reason);
  });
  it.each([null, undefined, 2])('does not treat a missing or mismatched score as zero: %j', finalScore => {
    expect(publishBlockingReason(withRow(ready(), { finalScore }))).toBe(gates[10].reason);
  });
  it('allows complete zero and empty feedback/correction without changing its input', () => {
    const input = ready(), before = structuredClone(input);
    expect(publishReady(input.state)).toBe(true);
    expect(publishBlockingReason(input)).toBeUndefined();
    expect(workspaceStatus(input)).toBe('Ready to review and publish');
    expect(input).toEqual(before);
  });
  it('keeps over-limit later typing dirty despite the saved complete zero', () => {
    const input = ready();
    input.state = editMarking(input.state, { ...input.state.draft, tutorFeedback: 'x'.repeat(100001) });
    expect(publishBlockingReason(input)).toBe(gates[6].reason);
    expect(workspaceStatus(input)).toBe('Not published · Changes not saved');
  });
});

describe('workspace status', () => {
  const cases: { name: string; input: () => MarkingPresentationInput; text: string }[] = [
    { name: 'initial', input: () => withRow(ready(), { markedAt: null, tutorRubric: [], finalScore: null }), text: 'Not published · No marking saved yet' },
    { name: 'dirty', input: () => gates[6].apply(ready()), text: 'Not published · Changes not saved' },
    { name: 'saved incomplete', input: () => gates[9].apply(ready()), text: 'Not published · Marking saved' },
    { name: 'saving', input: () => ({ ...ready(), busy: true }), text: 'Saving marking…' },
    { name: 'publishing', input: () => ({ ...ready(), operation: 'publish' }), text: 'Publishing marking…' },
    { name: 'resetting', input: () => ({ ...ready(), operation: 'reset' }), text: 'Resetting marking…' },
    { name: 'published', input: () => gates[5].apply(ready()), text: 'Published' },
    { name: 'publication notice', input: () => ({ ...ready(), notice: 'published' }), text: 'Published' },
    { name: 'reset success', input: () => ({ ...ready(), notice: 'reset-success' }), text: 'Marking reset. The essay remains submitted.' },
    { name: 'failed', input: () => ({ ...ready(), failed: true }), text: 'Marking not saved' },
    { name: 'ready', input: ready, text: 'Ready to review and publish' },
  ];
  it.each(cases)('$name', ({ input, text }) => expect(workspaceStatus(input())).toBe(text));
  it.each<Partial<MarkingPresentationInput>>([
    { operation: 'publish', busy: true, failed: true, notice: 'reset-success' },
    { operation: 'reset', busy: true, failed: true, notice: 'published' },
    { notice: 'reset-success', busy: true, failed: true },
    { busy: true, failed: true },
    { failed: true },
  ])('preserves operation, notice, saving, failure precedence: %j', patch => {
    const expected = patch.operation === 'publish' ? 'Publishing marking…'
      : patch.operation === 'reset' ? 'Resetting marking…'
      : patch.notice ? 'Marking reset. The essay remains submitted.'
      : patch.busy ? 'Saving marking…' : 'Marking not saved';
    expect(workspaceStatus({ ...gates[6].apply(gates[5].apply(ready())), ...patch })).toBe(expected);
  });
  it.each(gates)('does not announce readiness while $name blocks publication', ({ apply }) => {
    expect(workspaceStatus(apply(ready()))).not.toBe('Ready to review and publish');
  });
  it('does not expose recovery details or a premature publication claim', () => {
    expect(workspaceStatus({ ...ready(), blocked: 'uncertain', pendingTransition: 'publish' })).toBe('Not published · Marking saved');
    expect(workspaceStatus(withRow(ready(), { published: true }))).toBe('Not published · Marking saved');
  });
});
