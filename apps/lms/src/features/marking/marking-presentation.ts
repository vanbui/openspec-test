import { markingEditable, publishReady, rubricScore } from './marking-state';
import type { MarkingEditorState, MarkingTransition } from './marking-state';

export type MarkingPresentationInput = {
  state: MarkingEditorState;
  canPublish: boolean | undefined;
  canSave: boolean;
  blocked?: 'expired' | 'refused' | 'conflict' | 'uncertain';
  pendingTransition?: MarkingTransition;
  operation?: MarkingTransition;
  busy?: boolean;
  flight?: boolean;
  review?: MarkingTransition;
  failed?: boolean;
  /** Only acknowledged success notices belong in the concise workspace line. */
  notice?: 'published' | 'reset-success';
};

/** First applicable UI-SPEC reason. This is presentation, never mutation authorisation. */
export function publishBlockingReason(input: MarkingPresentationInput): string | undefined {
  const { state, blocked } = input;
  if (blocked === 'expired' || blocked === 'refused') return 'Sign in again or restore access before publishing.';
  // A transition still in flight is "wait"; only an unresolved outcome asks for a status check.
  if (blocked === 'uncertain' && input.pendingTransition === 'publish') return 'Check publication status before trying again.';
  if (blocked) return 'Compare latest marking before publishing.';
  if (input.busy || input.operation || input.flight || input.review) return 'Wait for marking to finish saving or updating.';
  // Undefined means the capability read has not settled yet: still blocked, but not "denied".
  if (input.canPublish === undefined) return 'Checking publishing access…';
  if (input.canPublish !== true) return 'Publishing is not available to you.';
  if (!input.canSave || !markingEditable(state.base)) return 'This marking is already published or closed.';
  if (state.sequence !== state.acceptedSequence || !state.base.markedAt) return 'Save marking before publishing.';
  if (publishReady(state)) return undefined;
  const row = state.base;
  // Validate definitions separately so malformed saved selections get a rubric reason.
  if (!row.submissionText.trim() || !row.writingHomework.promptText?.trim()
    || !rubricScore(row.writingHomework.criteria, []).valid) {
    return 'The essay, prompt or rubric needed for publishing is unavailable.';
  }
  const score = rubricScore(row.writingHomework.criteria, row.tutorRubric ?? []);
  if (!score.valid || !score.complete) return 'Choose one tier for each criterion, then save marking.';
  return 'Check the rubric score and save marking again.';
}

/** Operations precede success notices; detailed recovery copy stays in its panel. */
export function workspaceStatus(input: MarkingPresentationInput): string {
  if (input.operation === 'publish') return 'Publishing marking…';
  if (input.operation === 'reset') return 'Resetting marking…';
  if (input.notice === 'published') return 'Published';
  if (input.notice === 'reset-success') return 'Marking reset. The essay remains submitted.';
  if (input.busy) return 'Saving marking…';
  if (input.failed) return 'Marking not saved';
  if (input.state.base.published && input.state.base.releasedAt) return 'Published';
  if (input.state.sequence !== input.state.acceptedSequence) return 'Not published · Changes not saved';
  if (!publishBlockingReason(input)) return 'Ready to review and publish';
  return input.state.base.markedAt ? 'Not published · Marking saved' : 'Not published · No marking saved yet';
}
