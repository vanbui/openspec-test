import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
// The state panel's sign-out control is a server action; these tests render only the empty state and the alert.
vi.mock('@/features/shell/state-panel', () => ({ SectionRefusal: () => null, StatePanel: () => null }));
import { ClassesContent } from './classes-view';
import { Alert } from '@/components/ui/alert';

const empty = { status: 'available', data: { classes: [], stale: false } } as never;
const retry = async () => null;

/* 09-07 (05-UI-REVIEW): audience-specific empty copy and a recoverable alert tone. */
describe('ClassesContent empty state', () => {
  it('tells a confirmed Tutor that assigned classes will appear', () => {
    render(<ClassesContent result={empty} retry={retry} dashboardAllowed audience="tutor" />);
    expect(screen.getByRole('heading', { name: 'No assigned classes yet' })).toBeInTheDocument();
    expect(screen.queryByText(/when you’re enrolled/)).not.toBeInTheDocument();
  });
  it('keeps the enrolment copy for everyone else', () => {
    render(<ClassesContent result={empty} retry={retry} dashboardAllowed />);
    expect(screen.getByRole('heading', { name: 'No classes yet' })).toBeInTheDocument();
  });
});

describe('Alert tone', () => {
  it('defaults to the error tone and offers a warning tone for recoverable states', () => {
    const { rerender } = render(<Alert>Failure</Alert>);
    expect(screen.getByRole('alert')).toHaveAttribute('data-tone', 'error');
    rerender(<Alert tone="warning">Please wait</Alert>);
    expect(screen.getByRole('alert')).toHaveAttribute('data-tone', 'warning');
    expect(screen.getByRole('alert').className).toContain('bg-warning-subtle');
  });
});

/* Phase 18 (NAV-03, P18-13): past-term classes are labelled and listed after current ones. */
describe('ClassesContent past terms', () => {
  it('lists current classes first and labels past ones as text', () => {
    const card = (title: string, past: boolean) => ({ title, href: `/classes/${title[0].toLowerCase().repeat(24)}`, subjectLevel: 'Year 5', period: 'Term', schedule: 'Monday', past });
    render(<ClassesContent result={{ status: 'available', data: { classes: [card('Old', true), card('Now', false)], stale: false } } as never} retry={retry} dashboardAllowed />);
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual(['Now', 'Old']);
    expect(screen.getAllByText('Past term')).toHaveLength(1);
  });
});
