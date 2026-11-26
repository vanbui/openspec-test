import { vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { NextUpView, ToMarkView } from './dashboard-view';

const id = (c: string) => c.repeat(24);

describe('NextUpView (UIX-10)', () => {
  it('renders each item with one link, a status and its date; notes a failed source', () => {
    render(<NextUpView model={{ applicable: true, incomplete: true, items: [
      { key: 'h', kind: 'homework', title: 'Essay', href: '/homework/h', status: { label: 'Not started' }, date: { prefix: 'Due', value: '2026-12-03T00:00:00Z' } },
    ] }} />);
    const list = screen.getByRole('list', { name: 'Next up' });
    expect(within(list).getAllByRole('link')).toHaveLength(1);
    expect(list.textContent).toContain('Not started');
    expect(list.textContent).toMatch(/Due 3 Dec 2026/);
    expect(screen.getByText(/Some items couldn’t be loaded/)).toBeTruthy();
  });
  it('shows one empty state when nothing is due, and nothing when not applicable', () => {
    const { rerender } = render(<NextUpView model={{ applicable: true, incomplete: false, items: [] }} />);
    expect(screen.getByRole('heading', { name: 'You’re all caught up' })).toBeTruthy();
    rerender(<NextUpView model={{ applicable: false, incomplete: false, items: [] }} />);
    expect(screen.queryByRole('heading', { name: 'Next up' })).toBeNull();
  });
});

describe('ToMarkView (UIX-10, P13-06)', () => {
  it('links each class to its filtered queue and shows the total only when every count loaded', () => {
    const { rerender } = render(<ToMarkView model={{ applicable: true, total: 3, classes: [{ classId: id('a'), title: 'Year 7', count: 2 }, { classId: id('b'), title: 'Year 8', count: 1 }] }} />);
    expect(screen.getByRole('link', { name: 'Year 7: 2 to mark' }).getAttribute('href')).toBe(`/marking?classId=${id('a')}`);
    expect(screen.getByRole('link', { name: 'Open marking (3 awaiting publish)' }).getAttribute('href')).toBe('/marking');
    rerender(<ToMarkView model={{ applicable: true, classes: [{ classId: id('a'), title: 'Year 7' }] }} />);
    expect(screen.getByRole('link', { name: 'Year 7: count unavailable' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open marking' })).toBeTruthy();
  });
});
