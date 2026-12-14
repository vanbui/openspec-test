import { expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), notFound: () => { throw new Error('document-404'); }, redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: async () => ({ status: 'refused' }) }));
const sessions = vi.fn(), list = vi.fn(), references = vi.fn();
vi.mock('./service', () => ({ createAdminTimetableService: () => ({ sessions }) }));
vi.mock('../classes/service', () => ({ createClassService: () => ({ list, references }) }));
import { render, screen } from '@testing-library/react';
import { TimetableView } from './timetable-view';
import { AdminWeek } from './page-data';
import AdminTimetablePage from '@/app/(protected)/admin/timetable/page';
import type { AdminSession } from './schema';
import { navigationFor, currentHref } from '@/features/access/route-registry';
import { timetableCapability, parseTimetableQuery, timetableHref } from './schema';
import { validatedReturnTo } from '@/lib/auth/return-to';
const id = 'a'.repeat(24), campusId = 'b'.repeat(24);
const row: AdminSession = { updatedAt: '2026-12-09T00:00:00.000Z', documentId: 'c'.repeat(24), class: { documentId: id, name: '<script>Long class</script>', subjectLevelName: null }, startsAt: '2026-12-06T22:00:00.000Z', endsAt: '2026-12-06T23:00:00.000Z', status: 'SCHEDULED', kind: 'REGULAR', campus: { documentId: campusId, name: 'Campus' }, room: 'A', onlineLink: null, originalStartsAt: null, makeUpForStartsAt: null, changeNote: null };
const props = { query: { week: '2026-12-07', classId: id, campusId }, rows: [row], classes: [{ documentId: id, name: row.class.name }], campuses: [row.campus!], now: '2026-12-07T00:00:00.000Z' };
it('renders centre dates/times and retains Class/Campus context in every week link', () => {
  const { container } = render(<TimetableView {...props} />);
  expect(screen.getByRole('heading', { name: 'Today · Monday 7 December' })).toBeVisible(); expect(screen.getByText('9:00 am – 10:00 am')).toBeVisible(); expect(container.querySelector('script')).toBeNull();
  expect(screen.getByRole('region', { name: 'Sessions for 2026-12-07' })).toHaveAttribute('tabindex', '0');
  for (const name of ['Previous week', 'This week', 'Next week']) expect(screen.getByRole('link', { name }).getAttribute('href')).toContain(`classId=${id}&campusId=${campusId}`);
  expect(screen.queryByRole('link', { name: 'Correct roll' })).toBeNull();
});
it('keeps empty weeks and partial reference failures useful without dropping active filters', () => {
  render(<TimetableView {...props} rows={[]} classes="unavailable" campuses="unavailable" />);
  expect(screen.getByText('No sessions this week.')).toBeVisible(); expect(screen.getByRole('link', { name: 'Next week' })).toBeVisible();
  expect(screen.getByRole('combobox', { name: 'Class' })).toBeDisabled(); expect(document.querySelector('input[type="hidden"][name="classId"]')).toHaveValue(id);
});
it('retains cancelled/moved/make-up words and family-visible note without Join links', () => {
  render(<TimetableView {...props} rows={[{ ...row, status: 'CANCELLED', kind: 'MAKE_UP', originalStartsAt: '2026-12-05T22:00:00.000Z', makeUpForStartsAt: '2026-12-04T22:00:00.000Z', changeNote: 'Changed for the class.' }]} />);
  expect(screen.getByText('Cancelled · Moved · Make-up')).toBeVisible(); expect(screen.getByText('Changed for the class.')).toBeVisible(); expect(screen.queryByRole('link', { name: /Join/ })).toBeNull();
});
it('validates the URL before reads and preserves a missing record document 404', async () => {
  sessions.mockClear();
  for (const params of [{ week: 'bad' }, { week: '2026-12-08' }, { campusId: 'bad' }]) await expect(AdminTimetablePage({ searchParams: Promise.resolve(params) })).rejects.toThrow('document-404');
  expect(sessions).not.toHaveBeenCalled();
  list.mockResolvedValue({ status: 'refused' }); references.mockResolvedValue({ status: 'refused' }); sessions.mockResolvedValue({ status: 'not-found' });
  await expect(AdminWeek({ query: props.query })).rejects.toThrow('document-404');
});
it('renders refused reads without session facts', async () => {
  list.mockResolvedValue({ status: 'refused' }); references.mockResolvedValue({ status: 'refused' }); sessions.mockResolvedValue({ status: 'refused' });
  render(await AdminWeek({ query: props.query })); expect(screen.getByRole('heading', { name: 'Access unavailable' })).toBeVisible(); expect(screen.queryByRole('table')).toBeNull();
});
it('keeps safe session rows when class and reference grants are missing', async () => {
  list.mockResolvedValue({ status: 'refused' }); references.mockResolvedValue({ status: 'refused' }); sessions.mockResolvedValue({ status: 'available', data: [row] });
  render(await AdminWeek({ query: props.query })); expect(screen.getByRole('table')).toBeVisible(); expect(screen.getByText('Class filters are unavailable.')).toBeVisible();
});
it('adds only the exact Admin navigation capability and validates sign-in returns', () => {
  const access = { displayName: 'Admin', functions: [{ name: 'Timetable', menuPath: 'Admin:Timetable' }], operations: [timetableCapability('read').operation] };
  const entries = navigationFor(access); expect(entries).toContainEqual({ label: 'Admin timetable', href: '/admin/timetable', group: 'admin' }); expect(currentHref('/admin/timetable', entries)).toBe('/admin/timetable');
  expect(navigationFor({ ...access, operations: [] })).toHaveLength(0);
  const back = timetableHref(props.query); expect(validatedReturnTo(back)).toBe(back); expect(validatedReturnTo('/admin/timetable?week=2026-12-08')).toBe('/dashboard'); expect(validatedReturnTo('/admin/timetable?week=2026-12-07&week=2026-12-14')).toBe('/dashboard');
  expect(parseTimetableQuery({ week: '2026-99-99' })).toBeUndefined();
});

it('offers only granted operations and keeps cancellation limited to make-up', () => {
  const { rerender } = render(<TimetableView {...props} permissions={['generate', 'cancel']} />);
  expect(screen.getByRole('button', { name: 'Generate sessions' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Cancel session' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Move session' })).toBeNull();
  rerender(<TimetableView {...props} rows={[{ ...row, status: 'CANCELLED' }]} permissions={['cancel', 'move', 'make-up']} />);
  expect(screen.queryByRole('button', { name: 'Cancel session' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Move session' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Book make-up' })).toBeVisible();
});

it('offers correction links only for granted scheduled rows and keeps the timetable navigation owner', () => {
  const { rerender } = render(<TimetableView {...props} canRoll />);
  const path = `/admin/timetable/sessions/${row.documentId}/roll`;
  expect(screen.getByRole('link', { name: 'Correct roll' })).toHaveAttribute('href', path);
  expect(currentHref(path, navigationFor({ displayName: 'Admin', functions: [{ name: 'Timetable', menuPath: 'Admin:Timetable' }], operations: [timetableCapability('read').operation] }))).toBe('/admin/timetable');
  expect(validatedReturnTo(path)).toBe(path);
  for (const invalid of [`${path}?version=guessed`, `${path}#note`, '/admin/timetable/sessions/bad/roll', `${path}/extra`]) expect(validatedReturnTo(invalid)).toBe('/dashboard');
  rerender(<TimetableView {...props} canRoll rows={[{ ...row, status: 'CANCELLED' }]} />); expect(screen.queryByRole('link', { name: 'Correct roll' })).toBeNull();
});
