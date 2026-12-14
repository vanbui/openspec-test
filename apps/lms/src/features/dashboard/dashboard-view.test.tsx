import { vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CameBackView, DashboardClasses, DueThisWeekView, FollowUpView, NewsView, NextClassView, TodayView, ToMarkView } from './dashboard-view';
import type { WorkInventory } from '@/features/work/work-service';
import type { ClassCardModel } from '@/features/classes/classes-service';

const id = (c: string) => c.repeat(24);
// Saturday 28 November 2026, 09:00 in Sydney.
const now = new Date('2026-11-27T22:00:00Z');
const entry = (c: string, due: string | undefined) => ({ key: `homework:${id(c)}`, kind: 'homework' as const, documentId: id(c), title: `Homework ${c}`,
  due, href: `/homework/${id(c)}`, statuses: [{ label: 'Not started' }] });
const inventory = (entries: WorkInventory['entries'], complete = true): WorkInventory => ({ applicable: true, complete, entries, homeworks: [], tests: [] });
const card = (title: string, schedule: string, extra: Partial<ClassCardModel> = {}): ClassCardModel => ({ title, href: `/classes/${id(title[0].toLowerCase())}`, subjectLevel: 'Year 5', period: 'Term 4', schedule, ...extra });
const classes = (rows: ClassCardModel[]) => ({ status: 'available' as const, data: { classes: rows, stale: false } });
const retry = async () => null;

describe('Due this week (P18-09, UI18-07)', () => {
  it('lists every overdue and this-week item with no cap, and Later as one line', () => {
    const due = Array.from({ length: 8 }, (_, n) => entry(String.fromCharCode(97 + n), '2026-11-28T08:00:00Z'));
    render(<DueThisWeekView inventory={inventory([...due, entry('x', '2026-11-20T00:00:00Z'), entry('y', '2026-12-20T00:00:00Z'), entry('z', undefined)])} now={now} />);
    const list = screen.getByRole('list', { name: 'Due this week' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(9);
    expect(within(list).getAllByRole('listitem')[0].textContent).toContain('Overdue');
    expect(screen.getByRole('link', { name: '2 more due later' }).getAttribute('href')).toBe('/todo');
    expect(screen.getByRole('link', { name: 'View all to do' }).getAttribute('href')).toBe('/todo');
  });
  it('claims nothing is due only from a complete inventory', () => {
    const { rerender } = render(<DueThisWeekView inventory={inventory([])} now={now} />);
    expect(screen.getByText('Nothing due this week.')).toBeTruthy();
    rerender(<DueThisWeekView inventory={inventory([], false)} now={now} />);
    expect(screen.queryByText('Nothing due this week.')).toBeNull();
    expect(screen.getByText(/Some of your work couldn’t be loaded/)).toBeTruthy();
    rerender(<DueThisWeekView inventory={undefined} now={now} />);
    expect(screen.queryByRole('heading', { name: 'Due this week' })).toBeNull();
  });
});

describe('Came back and News (P18-10, P18-11)', () => {
  it('shows recent results with one link each and links to all results', () => {
    render(<CameBackView inventory={inventory([])} now={now} results={[{ key: 't', kind: 'test', title: 'Fractions', href: `/tests/${id('t')}/result`,
      date: { prefix: 'Submitted', value: '2026-11-26T00:00:00Z' }, status: { label: 'Result ready', tone: 'info' }, score: '80%' }]} />);
    const list = screen.getByRole('list', { name: 'Came back' });
    expect(within(list).getAllByRole('link')).toHaveLength(1);
    expect(list.textContent).toContain('Score 80%');
    expect(screen.getByRole('link', { name: 'All results' }).getAttribute('href')).toBe('/results');
  });
  it('gives News its own section and an honest empty state', () => {
    const { rerender } = render(<NewsView model={{ applicable: true, items: [], total: 0, incomplete: false }} />);
    expect(screen.getByText('No new announcements.')).toBeTruthy();
    rerender(<NewsView model={{ applicable: true, total: 1, incomplete: false, items: [{ key: 'a', title: 'Excursion', href: '/announcements/x', context: 'Year 7', posted: '2026-11-27T00:00:00Z' }] }} />);
    expect(within(screen.getByRole('list', { name: 'News' })).getByRole('link', { name: 'Excursion' })).toBeTruthy();
    rerender(<NewsView model={{ applicable: false, items: [], total: 0, incomplete: false }} />);
    expect(screen.queryByRole('heading', { name: 'News' })).toBeNull();
  });
});

describe('Next class, Today and Your classes (P18-12, P18-13, P18-17)', () => {
  it('names the soonest recognised class day and never guesses unrecognised text', () => {
    const { rerender } = render(<NextClassView classes={classes([card('Maths', 'Monday 4 pm'), card('English', 'Saturday 9:00–10:00 am'), card('Art', 'TBC')])} now={now} />);
    const section = screen.getByRole('region', { name: 'Next class' });
    expect(within(section).getByRole('link').textContent).toBe('English');
    expect(section.textContent).toContain('Today');
    expect(section.textContent).toContain('Saturday 9:00–10:00 am');
    rerender(<NextClassView classes={classes([card('Art', 'TBC')])} now={now} />);
    expect(screen.getByText('Your class times are listed under Your classes.')).toBeTruthy();
  });
  it('lists today’s classes by their usual day for a Tutor', () => {
    const { rerender } = render(<TodayView classes={classes([card('English', 'Sat 9 am'), card('Maths', 'Monday 4 pm')])} now={now} />);
    expect(within(screen.getByRole('region', { name: 'Today' })).getAllByRole('link').map(link => link.textContent)).toEqual(['English']);
    rerender(<TodayView classes={classes([card('Maths', 'Monday 4 pm')])} now={now} />);
    expect(screen.getByText('No classes today.')).toBeTruthy();
  });
  it('keeps Today to classes the caller teaches, inside their dates, and Next class to the rest (WR-02, WR-03)', () => {
    const english = card('English', 'Saturday 9 am'), art = card('Art', 'Saturday 11 am'), later = card('Lit', 'Saturday 1 pm', { dates: { startDate: '2027-02-01T00:00:00Z' } });
    const { rerender } = render(<TodayView classes={classes([english, art, later])} now={now} teaching={new Set([english.href!, later.href!])} />);
    expect(within(screen.getByRole('region', { name: 'Today' })).getAllByRole('link').map(link => link.textContent)).toEqual(['English']);
    rerender(<NextClassView classes={classes([english, art])} now={now} teaching={new Set([english.href!])} />);
    expect(within(screen.getByRole('region', { name: 'Next class' })).getByRole('link').textContent).toBe('Art');
  });
  it('leaves past-term classes off Home and says where they are', () => {
    render(<DashboardClasses retry={retry} result={classes([card('English', 'Sat', { past: true }), card('Maths', 'Mon')])} />);
    expect(screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual(['Maths']);
    expect(screen.getByRole('link', { name: 'My classes' }).getAttribute('href')).toBe('/classes');
  });
});

describe('Tutor Marking and follow-up (P18-18, P18-19)', () => {
  it('links both queue figures and each class, and never shows a failed count as zero', () => {
    const { rerender } = render(<ToMarkView model={{ applicable: true, totals: { toMark: 3, readyToPublish: 2 }, classes: [{ classId: id('a'), title: 'Year 7', count: 2 }] }} />);
    expect(screen.getByRole('link', { name: '3 to mark' }).getAttribute('href')).toBe('/marking?state=to-mark');
    expect(screen.getByRole('link', { name: '2 ready to publish' }).getAttribute('href')).toBe('/marking?state=ready-to-publish');
    expect(screen.getByRole('link', { name: 'Year 7: 2 to mark' }).getAttribute('href')).toBe(`/marking?classId=${id('a')}`);
    rerender(<ToMarkView model={{ applicable: true, classes: [{ classId: id('a'), title: 'Year 7' }] }} />);
    expect(screen.getByRole('link', { name: 'to mark: count unavailable' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Year 7: count unavailable' })).toBeTruthy();
  });
  it('links each Student to follow up to their page in the class, and admits what it could not check', () => {
    const columns = [{ columnId: id('t'), kind: 'ONLINE_TEST' as const, title: 'Quiz', moduleId: id('m'), dueAt: null, maxPoints: null }];
    const roster = { classId: id('a'), className: 'Year 7', columns, rows: [{ student: { documentId: id('s'), displayName: 'Sam' }, cells: [{ columnId: id('t'), state: 'MISSED' as const }] }] };
    const { rerender } = render(<FollowUpView now={now} rosters={{ applicable: true, rosters: [roster], failedClasses: 0, truncated: false }} />);
    expect(screen.getByRole('link', { name: 'Sam' }).getAttribute('href')).toBe(`/students/${id('s')}?classId=${id('a')}`);
    expect(screen.getByText('Year 7 · 1 missed test')).toBeTruthy();
    rerender(<FollowUpView now={now} rosters={{ applicable: true, rosters: [], failedClasses: 2, truncated: false }} />);
    expect(screen.queryByText('No one needs following up.')).toBeNull();
    expect(screen.getByText(/We couldn’t check 2 of your classes/)).toBeTruthy();
  });
});
