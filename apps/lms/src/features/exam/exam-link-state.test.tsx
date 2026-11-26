import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ExamLinkState } from './exam-link-state';

describe('ExamLinkState (UIX-03, P10-14)', () => {
  it('shows one neutral state that names every possible cause, with a next step and no Retry', () => {
    render(<ExamLinkState kind="unusable" />);
    expect(screen.getByRole('heading', { level: 1, name: 'This test link can’t be used' })).toBeTruthy();
    expect(screen.getByText(/may have expired, may already have been submitted, or the test may be closed/)).toBeTruthy();
    expect(screen.getByText(/contact your learning centre/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Go to sign in' }).getAttribute('href')).toBe('/sign-in');
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('tells a malformed link apart', () => {
    render(<ExamLinkState kind="not-valid" />);
    expect(screen.getByRole('heading', { level: 1, name: 'This test link is not valid' })).toBeTruthy();
  });
});
