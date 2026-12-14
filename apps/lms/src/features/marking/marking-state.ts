import { outOf, rubricLines as presentRubricLines, rubricMaximum } from '@/features/writing/rubric-presentation';
import type { Result } from '@/features/shell/result';
import { markingSaveInputSchema } from './marking-schema';
import type { MarkingCriterion, MarkingSaveInput, TutorMarking } from './marking-schema';

export type MarkingOutcome = Result<TutorMarking> | { status: 'conflict' };
export type ReviewedDraft = Pick<MarkingSaveInput, 'tutorFeedback' | 'tutorCorrection' | 'tutorRubric'>;
export function reviewedDraft(row: TutorMarking): ReviewedDraft {
  return { tutorFeedback: row.tutorFeedback ?? '', tutorCorrection: row.tutorCorrection ?? '', tutorRubric: row.tutorRubric ?? [] };
}
export function rubricScore(criteria: MarkingCriterion[] | undefined, rubric: ReviewedDraft['tutorRubric']) {
  const invalid: { valid: boolean; complete: boolean; total: number; maximum?: number } = { valid: false, complete: false, total: 0 };
  if (!criteria?.length || criteria.some(c => !c.documentId || !c.tiers?.length
    || c.tiers.some(t => t.points === undefined || !Number.isSafeInteger(t.points) || t.points < 0)
    || new Set(c.tiers.map(t => t.points)).size !== c.tiers.length)
    || new Set(criteria.map(c => c.documentId)).size !== criteria.length) return invalid;
  const ids = new Set<string>(); let total = 0;
  for (const item of rubric) {
    const criterion = criteria.find(c => c.documentId === item.criterionId);
    if (ids.has(item.criterionId) || !criterion?.tiers?.some(t => t.points === item.points)
      || !Number.isSafeInteger(item.points) || item.points < 0) return invalid;
    ids.add(item.criterionId); total += item.points;
  }
  const maximum = rubricMaximum(criteria);
  return Number.isSafeInteger(total) ? { valid: true, complete: rubric.length === criteria.length, total, ...(maximum === undefined ? {} : { maximum }) } : invalid;
}
export function selectTier(draft: ReviewedDraft, criterionId: string, points: number): ReviewedDraft {
  return { ...draft, tutorRubric: [...draft.tutorRubric.filter(r => r.criterionId !== criterionId), { criterionId, points }] };
}
export function saveSnapshot(row: TutorMarking, scope: string, draft: ReviewedDraft): MarkingSaveInput | undefined {
  const score = rubricScore(row.writingHomework.criteria, draft.tutorRubric);
  // Missing rubric context still permits text-only incomplete marking; fabricated selections never pass.
  if (!score.valid && draft.tutorRubric.length) return undefined;
  return { submissionId: row.documentId, scope, expectedUpdatedAt: row.updatedAt, ...draft,
    ...(score.valid && score.complete ? { finalScore: score.total } : {}) };
}
export function markingAcknowledged(input: MarkingSaveInput, row: TutorMarking) {
  return row.documentId === input.submissionId && row.submissionStatus === 'SUBMITTED' && !row.published && !row.releasedAt
    && Date.parse(row.updatedAt) > Date.parse(input.expectedUpdatedAt) && !!row.markedAt
    && row.tutorFeedback === input.tutorFeedback && row.tutorCorrection === input.tutorCorrection
    && JSON.stringify([...(row.tutorRubric ?? [])].sort((a, b) => a.criterionId.localeCompare(b.criterionId)))
      === JSON.stringify([...input.tutorRubric].sort((a, b) => a.criterionId.localeCompare(b.criterionId)))
    && (input.finalScore === undefined || row.finalScore === input.finalScore);
}
export type MarkingEditorState = {
  base: TutorMarking; draft: ReviewedDraft; sequence: number; acceptedSequence: number;
  advisory: Pick<TutorMarking, 'aiDraftFeedback' | 'aiDraftCorrection' | 'aiDraftRubric'>;
};
export function initialMarkingState(base: TutorMarking): MarkingEditorState {
  return { base, draft: reviewedDraft(base), sequence: 0, acceptedSequence: 0,
    advisory: { aiDraftFeedback: base.aiDraftFeedback, aiDraftCorrection: base.aiDraftCorrection, aiDraftRubric: base.aiDraftRubric } };
}
export function editMarking(state: MarkingEditorState, draft: ReviewedDraft): MarkingEditorState {
  return { ...state, draft, sequence: state.sequence + 1 };
}
export function acknowledgeMarking(state: MarkingEditorState, sentSequence: number, input: MarkingSaveInput, row: TutorMarking): MarkingEditorState {
  return sameSubmission(state.base, row) && input.expectedUpdatedAt === state.base.updatedAt && sentSequence >= state.acceptedSequence && sentSequence <= state.sequence && markingAcknowledged(input, row) ? { ...state, base: { ...row, writingHomework: { ...state.base.writingHomework, ...row.writingHomework } }, acceptedSequence: sentSequence } : state;
}

export function markingEditable(row: TutorMarking) {
  return row.submissionStatus === 'SUBMITTED' && !row.published && !row.releasedAt;
}
export function sameMarkingContext(base: TutorMarking, latest: TutorMarking) {
  return base.documentId === latest.documentId && base.student.documentId === latest.student.documentId
    && base.submissionText === latest.submissionText
    && JSON.stringify(base.writingHomework) === JSON.stringify(latest.writingHomework)
    && markingEditable(latest) && !(base.markedAt && !latest.markedAt)
    && (base.updatedAt === latest.updatedAt || !!latest.markedAt);
}
export function markingPersistence(state: MarkingEditorState, busy: boolean, failed: boolean) {
  if (busy) return 'Saving marking…';
  if (failed) return 'Marking not saved. Your edits are still on this page. Try saving again before leaving.';
  return state.sequence !== state.acceptedSequence ? 'Editing — changes not saved' : state.base.markedAt ? 'Marking saved' : 'No marking saved yet.';
}
/** Readable rubric selections for comparison and recovery; never exposes record identifiers. */
export function rubricLines(criteria: MarkingCriterion[] | undefined, rubric: ReviewedDraft['tutorRubric'] | null | undefined): string[] {
  // Without the rubric (recovery copies), the saved points are shown as they are; with it, "n out of m" and the tier's text.
  return presentRubricLines(criteria, rubric).map((line, index) => {
    const known = criteria?.some(c => c.documentId === line.criterionId);
    const label = known ? line.label : 'Unknown criterion';
    const score = outOf(line.points, line.maximum) ?? `${line.points} points`;
    return `${label}: ${score}${line.description ? ` (${line.description})` : ''}`;
  });
}

export type MarkingTransition = 'publish' | 'reset';
export const markingTransitionInputSchema = markingSaveInputSchema.pick({ submissionId: true, scope: true, expectedUpdatedAt: true });
export function publishReady(state: MarkingEditorState) {
  const row = state.base, score = rubricScore(row.writingHomework.criteria, row.tutorRubric ?? []);
  return state.sequence === state.acceptedSequence && markingEditable(row) && !!row.markedAt
    && !!row.submissionText.trim() && !!row.writingHomework.promptText?.trim()
    && score.valid && score.complete && row.finalScore === score.total;
}
function sameSubmission(base: TutorMarking, row: TutorMarking) {
  return base.documentId === row.documentId && base.student.documentId === row.student.documentId
    && base.writingHomework.documentId === row.writingHomework.documentId && base.submissionText === row.submissionText
    && row.submissionStatus === 'SUBMITTED';
}
export function transitionAcknowledged(action: MarkingTransition, base: TutorMarking, row: TutorMarking) {
  if (!sameSubmission(base, row) || Date.parse(row.updatedAt) <= Date.parse(base.updatedAt)) return false;
  if (action === 'publish') {
    return row.published === true && !!row.releasedAt && row.markedAt === base.markedAt
      && row.finalScore === base.finalScore && JSON.stringify(reviewedDraft(row)) === JSON.stringify(reviewedDraft(base));
  }
  return !row.published && !row.releasedAt && !row.markedAt && row.finalScore == null
    && !row.tutorFeedback && !row.tutorCorrection && !(row.tutorRubric?.length)
    && !row.aiDraftFeedback && !row.aiDraftCorrection && !(row.aiDraftRubric?.length) && !row.aiRequestedAt;
}
/** Keep only the local recovery draft when admission ends. */
export function maskMarking(state: MarkingEditorState): MarkingEditorState {
  return { ...state, draft: state.sequence !== state.acceptedSequence ? state.draft : { tutorFeedback: '', tutorCorrection: '', tutorRubric: [] }, base: { documentId: state.base.documentId, updatedAt: state.base.updatedAt, submissionStatus: 'SUBMITTED',
    submissionText: '', student: { documentId: state.base.student.documentId }, writingHomework: { documentId: state.base.writingHomework.documentId } }, advisory: {} };
}

/** UI7-07: one advisory field or group adopted into the local draft; nothing is saved, published or released. */
export type AdoptionTarget = 'feedback' | 'correction' | 'rubric';
export type Adoption = Readonly<{ target: AdoptionTarget; previous: ReviewedDraft; sequence: number }>;
const FIELD = { feedback: 'tutorFeedback', correction: 'tutorCorrection', rubric: 'tutorRubric' } as const;
/** Replacing non-empty or selected local content needs confirmation first. */
export function adoptionReplaces(draft: ReviewedDraft, target: AdoptionTarget): boolean {
  const value = draft[FIELD[target]];
  return Array.isArray(value) ? value.length > 0 : value.trim().length > 0;
}
export function adoptSuggestion(state: MarkingEditorState, target: AdoptionTarget,
  suggestion: { feedback: string; correction: string; rubric: ReviewedDraft['tutorRubric'] }): { state: MarkingEditorState; adoption: Adoption } {
  const value = target === 'feedback' ? suggestion.feedback : target === 'correction' ? suggestion.correction : suggestion.rubric.map(item => ({ ...item }));
  const next = editMarking(state, { ...state.draft, [FIELD[target]]: value });
  return { state: next, adoption: { target, previous: state.draft, sequence: next.sequence } };
}
/** Undo restores only the adopted field/group, and only while no later edit or save has superseded the adoption. */
export function undoAdoption(state: MarkingEditorState, adoption: Adoption): MarkingEditorState | undefined {
  if (state.sequence !== adoption.sequence || state.acceptedSequence === adoption.sequence) return undefined;
  const field = FIELD[adoption.target];
  return editMarking(state, { ...state.draft, [field]: adoption.previous[field] });
}

/**
 * A newer server revision that differs from the base only in advisory fields (a completed suggestion bundle). Then the
 * Tutor's local draft can keep going against the new revision; any reviewed, release or context change still needs the
 * explicit comparison flow.
 */
export function advisoryOnlyRevision(base: TutorMarking, row: TutorMarking): boolean {
  return base.documentId === row.documentId && base.student.documentId === row.student.documentId
    && base.submissionText === row.submissionText && JSON.stringify(base.writingHomework) === JSON.stringify(row.writingHomework)
    && markingEditable(row) && JSON.stringify(reviewedDraft(base)) === JSON.stringify(reviewedDraft(row))
    && (base.markedAt ?? null) === (row.markedAt ?? null) && (base.finalScore ?? null) === (row.finalScore ?? null)
    && Date.parse(row.updatedAt) >= Date.parse(base.updatedAt);
}
