import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReleasedFeedbackView } from './released-feedback-view';
const writing = { documentId: 's'.repeat(24), homeworkId: 'h'.repeat(24), submissionText: 'Own writing.', submissionStatus: 'SUBMITTED' as const, submittedAt: '2026-11-12T12:00:00Z' };
const releasedAt = '2026-11-12T13:00:00Z';
describe('submitted feedback surface', () => {
  it('shows only own text and the release notice before release, with a read-only GET refresh', () => {
    render(<ReleasedFeedbackView writing={writing} feedback={{ status: 'unreleased' }} />);
    expect(screen.getByRole('region', { name: 'Your submitted writing' })).toHaveTextContent('Own writing.');
    expect(screen.getByRole('region', { name: 'Writing feedback' })).toHaveTextContent('Feedback is not available yet.');
    expect(screen.queryByText(/Score/)).not.toBeInTheDocument();
    const form = screen.getByRole('button', { name: 'Refresh feedback' }).closest('form');
    expect(form).toHaveAttribute('method', 'get'); expect(form).toHaveAttribute('action', `/homework/${writing.homeworkId}`);
  });
  it.each([undefined, null])('uses explicit unavailable copy for released score %s', score => {
    render(<ReleasedFeedbackView writing={writing} feedback={{ status: 'released', releasedAt, score, rubric: [] }} />);
    expect(screen.getByText('Score unavailable')).toBeVisible();
    expect(screen.getByText('Your Tutor has not added a comment.')).toBeVisible();
  });
  it('renders zero, correction and supplied rubric as text without inventing a denominator', () => {
    const { container } = render(<ReleasedFeedbackView writing={writing} feedback={{ status: 'released', releasedAt, score: 0, maximum: 4, feedback: '<script>literal feedback</script>', correction: 'Reviewed correction.', rubric: [{ criterionId: 'c'.repeat(24), label: 'Reasoning', points: 0, maximum: 2, description: 'Beginning' }, { criterionId: 'd'.repeat(24), label: 'Structure', points: 0 }] }} />);
    expect(screen.getByText('Score: 0 out of 4', { exact: true })).toBeVisible(); expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>literal feedback</script>')).toBeVisible(); expect(screen.getByText('0 out of 2 · Beginning')).toBeVisible();
    // A criterion the rubric can't prove shows unavailable values, never an invented denominator or description.
    expect(screen.getByText('Score unavailable · Description unavailable')).toBeVisible();
    expect(container.querySelector(`time[datetime="${releasedAt}"]`)).toHaveTextContent(/^Feedback ready \d/);
  });
});
