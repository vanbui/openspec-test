import { vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProfileView } from './profile-view';

const identity = [{ label: 'Email', value: 'tutor@example.test' }];
const retry = async () => null;

describe('ProfileView audience', () => {
  it('shows Identity alone with no learner wording for a Tutor', () => {
    const { container } = render(<ProfileView identity={identity} retry={retry} dashboardAllowed />);
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Identity' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/learner/i);
  });
  it('keeps learner details for a Student', () => {
    render(<ProfileView identity={identity} learner={{ status: 'absent' }} retry={retry} dashboardAllowed />);
    expect(screen.getByRole('heading', { name: 'Learner details' })).toBeTruthy();
  });
});
