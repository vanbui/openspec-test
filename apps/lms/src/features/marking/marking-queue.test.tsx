import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
const navigation = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), redirect: vi.fn((href: string) => { throw Error(`redirect:${href}`); }), pending: undefined as (() => void) | undefined }));
vi.mock('next/navigation', () => ({ useRouter: () => navigation, redirect: navigation.redirect }));
const pageReads = vi.hoisted(() => ({ access: vi.fn(), classes: vi.fn(), queue: vi.fn(), counts: vi.fn() }));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: pageReads.access }));
vi.mock('@/features/classes/classes-service', () => ({ getClassesPage: pageReads.classes }));
vi.mock('./marking-service', () => ({ getMarkingQueue: pageReads.queue, getMarkingCounts: pageReads.counts }));
vi.mock('@/features/tutor/tutor-service', () => ({ getClassHomework: async () => ({ status: 'available', data: [] }), getClassStudents: async () => ({ status: 'available', data: [] }) }));
import MarkingPage from '@/app/(protected)/marking/page';
import { markingCapability } from '@/features/access/route-registry';
import { MarkingQueue } from './marking-queue';
import { markingQueueLastPage, type MarkingQueueData, type MarkingQueueQuery } from './marking-schema';
const a = 'a'.repeat(24), b = 'b'.repeat(24);
const data: MarkingQueueData = { rows: [{ documentId: 's'.repeat(24), student: { displayName: 'Long Student name '.repeat(20) }, writingHomework: { title: 'Long homework title '.repeat(20) }, markedAt: '2026-11-13T00:00:00Z', lmsClass: { documentId: a, name: 'Class A' } }], pagination: { page: 2, pageSize: 1, pageCount: 26, total: 26 } };
const choices = { status: 'available' as const, data: { classes: [{ title: 'Class A', href: `/classes/${a}` }, { title: 'Class B', href: `/classes/${b}` }].map(row => ({ ...row, subjectLevel: '', period: '', schedule: '' })), pagination: { page: 1, pageSize: 100, pageCount: 1, total: 2 }, stale: false } };
const props = { query: { page: 2, pageSize: 1, state: 'to-mark' as const, sort: 'submitted-asc' as const }, result: { status: 'available' as const, data }, choices };
describe('scoped marking queue', () => {
  it('renders named workspace links, full server total and labelled responsive rows', () => {
    render(<MarkingQueue {...props} />);
    expect(screen.getByText('26 submissions: to mark')).toBeVisible();
    expect(within(screen.getByRole('table')).getByRole('columnheader', { name: 'Student' })).toBeVisible();
    const links = screen.getAllByRole('link', { name: /^Open marking for Long Student name/ });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', `/marking/${'s'.repeat(24)}`);
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/marking?page=3&pageSize=1');
    // P13-14: the saved state is a status Badge in both layouts, never "Saved state" or "Not provided".
    expect(screen.getAllByText('Ready to publish')).toHaveLength(2);
    expect(document.body.textContent).not.toMatch(/Saved state|Not provided/);
  });
  it('resets class intent to page one and masks old rows and counts during navigation', async () => {
    navigation.push.mockImplementation(() => new Promise<void>(resolve => { navigation.pending = resolve; }));
    render(<MarkingQueue {...props}><p>Old counts</p></MarkingQueue>);
    fireEvent.change(screen.getByLabelText('Class context'), { target: { value: b } });
    expect(navigation.push).toHaveBeenCalledWith(`/marking?pageSize=1&classId=${b}`);
    expect(screen.getByText('Loading marking queue…')).toBeVisible();
    expect(screen.queryByText('Old counts')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await act(async () => navigation.pending?.());
  });
  it('never submits an unlisted class', () => {
    render(<MarkingQueue {...props} />);
    navigation.push.mockClear();
    const select = screen.getByLabelText('Class context');
    select.appendChild(new Option('Foreign', 'foreign'));
    fireEvent.change(select, { target: { value: 'foreign' } });
    expect(navigation.push).not.toHaveBeenCalled();
  });
  it('shows admitted zero, verified no classes and failure distinctly', () => {
    const view = render(<MarkingQueue {...props} result={{ status: 'available', data: { ...data, rows: [], pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 } } }} />);
    expect(screen.getByText('Nothing to mark here.')).toBeVisible();
    view.rerender(<MarkingQueue {...props} choices={{ status: 'available', data: { classes: [], pagination: { page: 1, pageSize: 100, pageCount: 0, total: 0 }, stale: false } }} />);
    expect(screen.getByText('No tutored classes available.')).toBeVisible();
    view.rerender(<MarkingQueue {...props} result={{ status: 'unavailable', reason: 'network' }} />);
    expect(screen.getByText('The marking queue could not be loaded. Try refreshing it.')).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
  it.each(['refused', 'expired'] as const)('masks rows for %s', status => {
    render(<MarkingQueue {...props} result={{ status }} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText(status === 'expired' ? /Your session has ended/ : /Marking unavailable/)).toBeVisible();
  });
  it('hides only a verified single-choice selector', () => {
    const view = render(<MarkingQueue {...props} choices={{ ...choices, data: { ...choices.data, classes: choices.data.classes.slice(0, 1), pagination: { ...choices.data.pagination, total: 1 } } }} />);
    expect(screen.queryByRole('combobox', { name: 'Class context' })).not.toBeInTheDocument();
    // The class context names the single class; the rows' Class column repeats it.
    expect(screen.getAllByText('Class A')[0]).toBeVisible();
    view.rerender(<MarkingQueue {...props} choices={{ ...choices, data: { ...choices.data, classes: choices.data.classes.slice(0, 1), pagination: undefined } }} />);
    expect(screen.getByRole('combobox', { name: 'Class context' })).toBeVisible();
  });
  it('clamps only through returned page totals', () => {
    expect(markingQueueLastPage(data)).toBe(26);
    expect(markingQueueLastPage({ ...data, pagination: { ...data.pagination, pageCount: 0, total: 0 } })).toBe(1);
  });
});

it('keeps the latest class intent when an older render arrives after it', async () => {
  navigation.push.mockImplementation(() => undefined);
  const view = render(<MarkingQueue {...props} />);
  fireEvent.change(screen.getByLabelText('Class context'), { target: { value: a } });
  fireEvent.change(screen.getByLabelText('Class context'), { target: { value: b } });
  await act(async () => {});
  view.rerender(<MarkingQueue {...props} query={{ ...props.query, page: 1, classId: a }} result={{ status: 'available', data: { ...data, classId: a } }} />);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Class context')).toHaveValue(b);
  view.rerender(<MarkingQueue {...props} query={{ ...props.query, page: 1, classId: b }} result={{ status: 'available', data: { ...data, classId: b } }} />);
  expect(screen.getByRole('table')).toBeVisible();
  expect(screen.getByLabelText('Class context')).toHaveValue(b);
  view.rerender(<MarkingQueue {...props} query={{ ...props.query, page: 1, classId: a }} />);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Class context')).toHaveValue(b);
});
it('ignores a same path and query Navigation API revalidation', () => {
  const previousUrl = window.location.href;
  window.history.replaceState(null, '', '/marking?page=2&pageSize=1');
  const events = new EventTarget();
  Object.defineProperty(window, 'navigation', { configurable: true, value: events });
  const view = render(<MarkingQueue {...props} />);
  act(() => events.dispatchEvent(Object.assign(new Event('navigate'), { destination: { url: window.location.href } })));
  expect(screen.getByRole('table')).toBeVisible();
  view.unmount();
  Reflect.deleteProperty(window, 'navigation');
  window.history.replaceState(null, '', previousUrl);
});
it('masks page navigation and retries with its exact current scope', async () => {
  navigation.push.mockImplementation(() => undefined);
  const view = render(<MarkingQueue {...props} query={{ ...props.query, classId: a }} />);
  fireEvent.click(screen.getByRole('link', { name: 'Next page' }));
  expect(navigation.push).toHaveBeenLastCalledWith(`/marking?page=3&pageSize=1&classId=${a}`);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  await act(async () => {});
  view.rerender(<MarkingQueue {...props} query={{ ...props.query, page: 3, pageSize: 1, classId: a }} result={{ status: 'unavailable', reason: 'network' }} />);
  expect(screen.getByRole('link', { name: 'Refresh marking queue' })).toHaveAttribute('href', `/marking?page=3&pageSize=1&classId=${a}`);
});
it('omits supplied-state claims when date and saved metadata are absent', () => {
  render(<MarkingQueue {...props} result={{ status: 'available', data: { ...data, rows: [{ documentId: 's'.repeat(24), student: {}, lmsClass: { documentId: a, name: 'Class A' } }] } }} />);
  expect(screen.getAllByText(/Student name unavailable/)).toHaveLength(2);
  expect(screen.getAllByText('Homework title unavailable')).toHaveLength(2);
  // The section heading names the view; both layouts carry the row badge.
  expect(screen.getAllByText('To mark')).toHaveLength(3);
  expect(screen.queryByText('Ready to publish')).not.toBeInTheDocument();
  expect(document.body.textContent).not.toContain('Not provided');
});


function admitPage() {
  pageReads.access.mockResolvedValue({ status: 'available', access: { functions: [{ name: 'Marking', menuPath: markingCapability.menuPath }], operations: [markingCapability.operation] } });
  pageReads.classes.mockResolvedValue(choices);
  pageReads.queue.mockClear(); pageReads.counts.mockClear(); pageReads.classes.mockClear();
}
function queueSlot(page: ReactElement<{ children: ReactNode[] }>) {
  const shell = page.props.children[1] as ReactElement<ComponentProps<typeof MarkingQueue>>;
  const suspense = shell.props.content as ReactElement<{ children: ReactElement<{ query: MarkingQueueQuery }> }>;
  const child = suspense.props.children;
  return () => (child.type as (props: { query: MarkingQueueQuery }) => Promise<ReactNode>)(child.props);
}
it('reconciles out-of-range pages by redirecting to the returned total within the same class', async () => {
  admitPage();
  pageReads.queue.mockResolvedValue({ status: 'available', data: { ...data, rows: [], pagination: { page: 9, pageSize: 25, total: 26, pageCount: 2 } } });
  const page = await MarkingPage({ searchParams: Promise.resolve({ classId: a, page: '9' }) });
  await expect(queueSlot(page)()).rejects.toThrow(`redirect:/marking?page=2&classId=${a}`);
  expect(pageReads.queue).toHaveBeenCalledWith({ page: '9', pageSize: '25', classId: a, state: 'to-mark', sort: 'submitted-asc' });
});
it.each([{ page: ['1', '2'] }, { queue: 'awaiting-marking' }, { status: 'SUBMITTED' }, { classId: 'z'.repeat(24) }])('refuses unsupported or unlinked page intent without queue or count reads: %j', async query => {
  admitPage();
  const page = await MarkingPage({ searchParams: Promise.resolve(query) });
  render(page);
  expect(screen.getByText(/Marking unavailable/)).toBeVisible();
  expect(pageReads.queue).not.toHaveBeenCalled(); expect(pageReads.counts).not.toHaveBeenCalled();
});
it('does not infer no classes when linked-class reads fail', () => {
  render(<MarkingQueue {...props} choices={{ status: 'unavailable', reason: 'network' }} />);
  expect(screen.queryByText('No tutored classes available.')).not.toBeInTheDocument();
  expect(screen.getByRole('table')).toBeVisible();
});
