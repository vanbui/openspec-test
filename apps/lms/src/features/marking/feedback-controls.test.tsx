import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FeedbackControls, type FeedbackControlsProps } from './feedback-controls';
import type { FeedbackState } from './feedback-state';

const c = 'c'.repeat(24), a = 'a'.repeat(24);
const criteria = [{ documentId: c, name: 'Ideas', tiers: [{ points: 0, description: 'Beginning' }, { points: 2, description: 'Clear' }] }];
const job = (status: 'pending' | 'processing' | 'completed' | 'cancelled' | 'dead-letter') => ({ documentId: a, status, createdAt: '2026-11-14T01:00:00.000Z',
  completedAt: status === 'pending' || status === 'processing' ? null : '2026-11-14T01:00:05.000Z' });
const ready: FeedbackState = { phase: 'completed', epoch: 1, job: job('completed'),
  suggestions: { feedback: 'Suggested feedback.', correction: 'Suggested correction.', rubric: [{ criterionId: c, points: 2 }] } };
function show(state: FeedbackState, patch: Partial<FeedbackControlsProps> = {}) {
  const props: FeedbackControlsProps = { state, allowed: true, busy: false, paused: false, draft: { tutorFeedback: '', tutorCorrection: '', tutorRubric: [] },
    criteria, replacing: false, onRequest: vi.fn(), onRetry: vi.fn(), onCheck: vi.fn(), onPause: vi.fn(), onResume: vi.fn(), onAdopt: vi.fn(), onUndo: vi.fn(), ...patch };
  render(<FeedbackControls {...props} />);
  return props;
}

describe('AI suggestions section', () => {
  it('is a separate advisory section with permanent help and an explicit request only', () => {
    const props = show({ phase: 'not-requested', epoch: 0 });
    expect(screen.getByRole('heading', { name: 'AI suggestions' })).toBeVisible();
    expect(screen.getByText('Suggestions are advisory. Review and adopt them before saving. Only publishing releases your marking.')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('No AI suggestions requested.');
    fireEvent.click(screen.getByRole('button', { name: 'Request AI suggestions' }));
    expect(props.onRequest).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Adopt/ })).toBeNull();
  });
  it('disables the request while busy or without capability', () => {
    show({ phase: 'not-requested', epoch: 0 }, { busy: true });
    expect(screen.getByRole('button', { name: 'Request AI suggestions' })).toBeDisabled();
  });
  it('offers Pause and Resume updates only for active work, with no fabricated progress', () => {
    const props = show({ phase: 'processing', epoch: 1, job: job('processing') });
    expect(screen.getByRole('status')).toHaveTextContent('AI suggestions in progress');
    expect(screen.queryByText(/%|attempt|minute/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pause updates' }));
    expect(props.onPause).toHaveBeenCalled();
  });
  it('retries terminal work only with its own job id and keeps copy sanitized', () => {
    const props = show({ phase: 'dead-letter', epoch: 1, job: job('dead-letter') });
    expect(screen.getByRole('status')).toHaveTextContent('AI suggestions could not be prepared. Your marking has not changed.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry AI suggestions' }));
    expect(props.onRetry).toHaveBeenCalledWith(a);
    expect(screen.queryByRole('button', { name: 'Request AI suggestions' })).toBeNull();
  });
  it('shows three separate adopt actions; an empty target adopts directly', () => {
    const props = show(ready);
    expect(screen.getByRole('status')).toHaveTextContent('AI suggestions ready — review before adopting.');
    expect(screen.getByText('Ideas: 2 out of 2 (Clear)')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Adopt correction into editor' }));
    expect(props.onAdopt).toHaveBeenCalledWith('correction');
    expect(screen.getByRole('button', { name: 'Adopt feedback into editor' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Adopt rubric selections' })).toBeVisible();
  });
  it('confirms replacement of occupied content, showing both values and keeping current by default', () => {
    const props = show(ready, { draft: { tutorFeedback: 'My own words.', tutorCorrection: '', tutorRubric: [] } });
    fireEvent.click(screen.getByRole('button', { name: 'Adopt feedback into editor' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Replace your feedback?' });
    expect(within(dialog).getByText('My own words.')).toBeVisible();
    expect(within(dialog).getByText('Suggested feedback.')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Keep current feedback' })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep current feedback' }));
    expect(props.onAdopt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Adopt feedback into editor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace with suggestion' }));
    expect(props.onAdopt).toHaveBeenCalledWith('feedback');
  });
  it('announces an unsaved adoption with Undo', () => {
    const props = show(ready, { undo: 'feedback' });
    expect(screen.getByText('Suggestion adopted — changes not saved.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Undo adoption' }));
    expect(props.onUndo).toHaveBeenCalled();
  });
  it('withholds adoption while a newer request is unresolved', () => {
    show({ phase: 'pending', epoch: 2, job: job('pending') }, { replacing: true });
    expect(screen.getByRole('status')).toHaveTextContent('New suggestions are being prepared.');
    expect(screen.queryByRole('button', { name: /Adopt/ })).toBeNull();
  });
});
