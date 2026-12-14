import { describe, expect, it } from 'vitest';
import { sameMarkingContext, maskMarking, publishReady, transitionAcknowledged, acknowledgeMarking, editMarking, initialMarkingState, rubricLines, rubricScore, saveSnapshot, selectTier } from './marking-state';
import type { TutorMarking } from './marking-schema';
const criterionId = 'c'.repeat(24);
const criteria = [{ documentId: criterionId, tiers: [{ points: 0 }, { points: 2 }] }];
const row: TutorMarking = { documentId: 's'.repeat(24), submissionText: 'Synthetic essay.', submissionStatus: 'SUBMITTED', updatedAt: '2026-11-13T01:00:00.000Z', student: { documentId: 'p'.repeat(24) }, writingHomework: { documentId: 'h'.repeat(24), criteria } };
describe('reviewed marking state', () => {
  it('starts with no preselected rubric, keeps incomplete subtotal separate from exact zero', () => {
    const state = initialMarkingState(row);
    expect(state.draft.tutorRubric).toEqual([]);
    expect(rubricScore(criteria, [])).toEqual({ valid: true, complete: false, total: 0, maximum: 2 });
    expect(rubricScore(criteria, [{ criterionId, points: 0 }])).toEqual({ valid: true, complete: true, total: 0, maximum: 2 });
    expect(saveSnapshot(row, 'scope', state.draft)).not.toHaveProperty('finalScore');
    expect(saveSnapshot(row, 'scope', selectTier(state.draft, criterionId, 0))).toHaveProperty('finalScore', 0);
  });
  it.each([{ rubric: [{ criterionId, points: 1 }] }, { rubric: [{ criterionId: 'x'.repeat(24), points: 0 }] }, { rubric: [{ criterionId, points: 0 }, { criterionId, points: 0 }] }])('refuses non-tier, unknown and duplicate selections', ({ rubric }) => {
    expect(rubricScore(criteria, rubric).valid).toBe(false);
    expect(saveSnapshot(row, 'scope', { tutorFeedback: '', tutorCorrection: '', tutorRubric: rubric })).toBeUndefined();
  });
  it.each([undefined, [], [{ tiers: [{ points: 0 }] }], [{ documentId: criterionId, tiers: [{ points: 0 }, { points: 0 }] }], [...criteria, ...criteria], [{ documentId: criterionId, tiers: [{ points: 0.5 }] }]])('fails closed for unusable criterion definitions', value => {
    expect(rubricScore(value, []).complete).toBe(false); expect(rubricScore(value, []).valid).toBe(false);
  });
  it('rejects an unsafe rubric sum', () => {
    const rows = [{ criterionId, points: Number.MAX_SAFE_INTEGER }, { criterionId: 'd'.repeat(24), points: 1 }];
    const definitions = rows.map(r => ({ documentId: r.criterionId, tiers: [{ points: r.points }] }));
    expect(rubricScore(definitions, rows).valid).toBe(false);
  });
  it('acknowledges only the captured sequence and advances the server revision while preserving later typing and advisory state', () => {
    let state = initialMarkingState({ ...row, aiDraftFeedback: 'Advisory only.' });
    state = editMarking(state, { ...state.draft, tutorFeedback: 'Sent.' });
    const sentSequence = state.sequence, input = saveSnapshot(row, 'scope', state.draft)!;
    state = editMarking(state, { ...state.draft, tutorFeedback: 'Later.' });
    const ack = { ...row, tutorFeedback: 'Sent.', tutorCorrection: '', tutorRubric: [], updatedAt: '2026-11-13T01:00:01.000Z', markedAt: '2026-11-13T01:00:01.000Z' };
    state = acknowledgeMarking(state, sentSequence, input, ack);
    expect(state.draft.tutorFeedback).toBe('Later.'); expect(state.acceptedSequence).toBe(1); expect(state.sequence).toBe(2);
    expect(state.base.updatedAt).toBe(ack.updatedAt); expect(state.advisory.aiDraftFeedback).toBe('Advisory only.');
    expect(saveSnapshot(state.base, 'scope', state.draft)?.expectedUpdatedAt).toBe(ack.updatedAt);
  });
  it('never accepts an old revision or unrelated acknowledgement', () => {
    const state = initialMarkingState(row), input = saveSnapshot(row, 'scope', state.draft)!;
    expect(acknowledgeMarking(state, 0, input, row)).toBe(state);
  });
  it('describes rubric selections by criterion name without record identifiers', () => {
    const named = [{ documentId: criterionId, name: 'Ideas', tiers: [{ points: 0 }, { points: 2, description: 'Clear ideas' }] }];
    expect(rubricLines(named, [{ criterionId, points: 2 }])).toEqual(['Ideas: 2 out of 2 (Clear ideas)']);
    expect(rubricLines(criteria, [{ criterionId, points: 0 }])).toEqual(['Criterion 1: 0 out of 2']);
    expect(rubricLines(named, null)).toEqual([]);
  });
});

const complete: TutorMarking = { ...row, writingHomework: { ...row.writingHomework, promptText: 'Write a story.' }, markedAt: row.updatedAt,
  tutorFeedback: '', tutorCorrection: '', tutorRubric: [{ criterionId, points: 0 }], finalScore: 0 };
describe('release and reset acknowledgements', () => {
  it('permits acknowledged complete zero but blocks dirty, incomplete and inconsistent marks', () => {
    expect(publishReady(initialMarkingState(complete))).toBe(true);
    expect(publishReady(editMarking(initialMarkingState(complete), { ...initialMarkingState(complete).draft, tutorFeedback: 'Unsaved' }))).toBe(false);
    for (const patch of [{ markedAt: null }, { finalScore: null }, { finalScore: 2 }, { tutorRubric: [] }, { published: true }, { releasedAt: row.updatedAt }, { submissionText: '' }]) {
      expect(publishReady(initialMarkingState({ ...complete, ...patch }))).toBe(false);
    }
    expect(publishReady(initialMarkingState({ ...complete, writingHomework: { ...complete.writingHomework, promptText: '' } }))).toBe(false);
  });
  it('requires release acknowledgement to retain the confirmed reviewed snapshot and essay identity', () => {
    const published = { ...complete, published: true, releasedAt: '2026-11-13T01:00:01.000Z', updatedAt: '2026-11-13T01:00:01.000Z' };
    expect(transitionAcknowledged('publish', complete, published)).toBe(true);
    for (const patch of [{ published: false }, { releasedAt: undefined }, { finalScore: 2 }, { tutorFeedback: 'Other' }, { submissionText: 'Changed' }, { updatedAt: row.updatedAt }]) {
      expect(transitionAcknowledged('publish', complete, { ...published, ...patch })).toBe(false);
    }
  });
  it('requires reset acknowledgement to clear reviewed, suggestion and release data while retaining submitted essay', () => {
    const reset = { ...row, updatedAt: '2026-11-13T01:00:01.000Z', published: false };
    expect(transitionAcknowledged('reset', complete, reset)).toBe(true);
    for (const patch of [{ tutorFeedback: 'Still there' }, { tutorRubric: [{ criterionId, points: 0 }] }, { finalScore: 0 }, { aiDraftFeedback: 'Stale' }, { aiRequestedAt: row.updatedAt }, { markedAt: row.updatedAt }, { submissionStatus: 'DRAFT' as const }, { submissionText: 'Changed' }, { updatedAt: row.updatedAt }]) {
      expect(transitionAcknowledged('reset', complete, { ...reset, ...patch })).toBe(false);
    }
  });
});

it('refuses reapply after an external reset even when the initial base was unmarked', () => {
  expect(sameMarkingContext(row, { ...row, updatedAt: '2026-11-13T01:00:01.000Z' })).toBe(false);
  expect(sameMarkingContext(row, row)).toBe(true);
});
it('on access loss removes protected server and saved marking while retaining only dirty local values', () => {
  const clean = initialMarkingState(complete);
  expect(maskMarking(clean).draft).toEqual({ tutorFeedback: '', tutorCorrection: '', tutorRubric: [] });
  const masked = maskMarking(editMarking(clean, { ...clean.draft, tutorFeedback: 'Local edit' }));
  expect(masked.draft.tutorFeedback).toBe('Local edit');
  expect(masked.base.submissionText).toBe(''); expect(masked.base.writingHomework.promptText).toBeUndefined();
  expect(masked.base.tutorFeedback).toBeUndefined(); expect(masked.advisory).toEqual({});
});

describe('suggestion adoption', () => {
  const c = 'c'.repeat(24);
  const base = { documentId: 's'.repeat(24), submissionText: 'Essay', submissionStatus: 'SUBMITTED' as const, updatedAt: '2026-11-14T01:00:00.000Z',
    student: { documentId: 'p'.repeat(24) }, writingHomework: { documentId: 'h'.repeat(24), criteria: [{ documentId: c, name: 'Ideas', tiers: [{ points: 0 }, { points: 2 }] }] } };
  const suggestion = { feedback: 'Suggested feedback.', correction: 'Suggested correction.', rubric: [{ criterionId: c, points: 2 }] };
  it('replaces only the adopted field locally, marks the draft dirty and can be undone', async () => {
    const { adoptSuggestion, adoptionReplaces, initialMarkingState, undoAdoption, editMarking } = await import('./marking-state');
    const start = editMarking(initialMarkingState(base), { tutorFeedback: 'Mine', tutorCorrection: 'Keep', tutorRubric: [] });
    expect(adoptionReplaces(start.draft, 'feedback')).toBe(true);
    expect(adoptionReplaces(start.draft, 'rubric')).toBe(false);
    const { state, adoption } = adoptSuggestion(start, 'feedback', suggestion);
    expect(state.draft).toEqual({ tutorFeedback: 'Suggested feedback.', tutorCorrection: 'Keep', tutorRubric: [] });
    expect(state.sequence).toBe(start.sequence + 1);
    expect(state.base).toBe(start.base);
    expect(undoAdoption(state, adoption)?.draft).toEqual(start.draft);
    const rubric = adoptSuggestion(state, 'rubric', suggestion);
    expect(rubric.state.draft.tutorRubric).toEqual([{ criterionId: c, points: 2 }]);
    expect(rubric.state.draft.tutorFeedback).toBe('Suggested feedback.');
    // A later edit supersedes the adoption; undo is no longer offered.
    expect(undoAdoption(editMarking(rubric.state, { ...rubric.state.draft, tutorCorrection: 'Edited' }), rubric.adoption)).toBeUndefined();
  });
});

describe('advisory-only revision', () => {
  const base = { documentId: 's'.repeat(24), submissionText: 'Essay', submissionStatus: 'SUBMITTED' as const, updatedAt: '2026-11-14T01:00:00.000Z',
    student: { documentId: 'p'.repeat(24) }, writingHomework: { documentId: 'h'.repeat(24) } };
  it('accepts a newer revision that changed only advisory drafts, and nothing else', async () => {
    const { advisoryOnlyRevision } = await import('./marking-state');
    const advisory = { ...base, updatedAt: '2026-11-14T01:00:05.000Z', aiDraftFeedback: 'Suggested.' };
    expect(advisoryOnlyRevision(base, advisory)).toBe(true);
    for (const patch of [{ tutorFeedback: 'Other Tutor' }, { markedAt: advisory.updatedAt }, { published: true }, { submissionText: 'Changed' },
      { finalScore: 2 }, { updatedAt: '2026-11-14T00:59:00.000Z' }, { writingHomework: { documentId: 'x'.repeat(24) } }]) {
      expect(advisoryOnlyRevision(base, { ...advisory, ...patch })).toBe(false);
    }
  });
});
