import { describe, expect, it, vi } from 'vitest';
vi.mock('@/components/shell/account-menu', () => ({ SignOutControl: () => null }));
import { render, screen } from '@testing-library/react';
import { EmptyState, ExpiredState, LoadingState, UnavailableSection } from './state-panel';

describe('StatePanel family (UIX-07)', () => {
  it('shows an empty state as a neutral region, not an alert, with one next step', () => {
    render(<EmptyState title="No homework yet" message="Your Tutor hasn't set any homework." action={<a href="/classes">Go to your classes</a>} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'No homework yet' })).toBeTruthy();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
  it('shows an expired state as a warning with its one action', () => {
    render(<ExpiredState message="Your session has ended." action={<a href="/sign-in">Sign in again</a>} />);
    expect(screen.getByRole('alert').getAttribute('data-tone')).toBe('warning');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
  it('keeps the page h1: an unavailable section uses a section heading', () => {
    const { container } = render(<UnavailableSection title="Announcements" message="Announcements aren't available right now." />);
    expect(container.querySelector('h1')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Announcements' })).toBeTruthy();
    expect(screen.getByRole('alert').getAttribute('data-tone')).toBe('warning');
  });
  it('announces loading once with an ellipsis', () => {
    render(<LoadingState label="classes" />);
    expect(screen.getByRole('status').textContent).toBe('Loading classes…');
    expect(screen.getByLabelText('Loading classes').getAttribute('aria-busy')).toBe('true');
  });
});
