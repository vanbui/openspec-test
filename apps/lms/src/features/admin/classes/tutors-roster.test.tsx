import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const send = vi.fn(), candidates = vi.fn(), refresh = vi.fn(), roster = vi.fn(), detail = vi.fn(), jobs = vi.fn();
vi.mock('./actions', () => ({ setClassTutors: (input: unknown) => send(input), getTutorCandidates: (input: unknown) => candidates(input) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }), redirect: (path: string) => { throw Error(`redirect:${path}`); }, notFound: () => { throw Error('document-404'); } }));
vi.mock('./page-data', async () => { const actual = await vi.importActual<typeof import('./page-data')>('./page-data'); return { ...actual, classService: () => ({ roster, detail }), classPermissions: async () => ({ create: false, update: false, detail: true }), classJobPermissions: () => jobs() }; });
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TutorForm } from './tutor-form';
import { RosterView } from './roster-view';
import RosterRoute from '@/app/(protected)/admin/classes/[classId]/roster/page';
import { id, other, row, stamp } from './test-data';
import { currentHref } from '@/features/access/route-registry';
import { validatedReturnTo } from '@/lib/auth/return-to';
const pagination = { page: 1, pageSize: 25, total: 1, hasMore: false };
const tutor = { documentId: other, name: 'Eligible Tutor with a long name' };
const person = { documentId: other, displayName: tutor.name, email: 'self@example.test', accountStatus: 'active' as const, lmsRoles: ['Tutor' as const], updatedAt: stamp };
const legacy = { studentId: other, displayName: 'Learner '.repeat(40), enrolmentId: null, lifecycleStatus: null, yearLevel: null, campus: row.campus, period: row.academicPeriod };
async function open() { fireEvent.click(screen.getByRole('button', { name: /^Assign Tutors$/ })); await screen.findByRole('checkbox'); }
const reason = () => fireEvent.change(screen.getByRole('textbox', { name: /^Reason for Tutor changes$/ }), { target: { value: 'Reviewed the operational Tutor assignments.' } });
const save = () => fireEvent.click(screen.getByRole('button', { name: /^Save Tutor assignments$/ }));
beforeEach(() => {
  vi.clearAllMocks(); send.mockResolvedValue({ status: 'saved', data: row }); candidates.mockResolvedValue({ status: 'available', data: { data: [tutor], pagination } });
  detail.mockResolvedValue({ status: 'available', data: row }); roster.mockResolvedValue({ status: 'available', data: { data: [], pagination: { ...pagination, total: 0 } } }); jobs.mockResolvedValue({ roster: true, review: true });
});
describe('Tutor reviewed assignment', () => {
  it('focuses search, requires a reason, reviews additions, saves only after explicit confirmation', async () => {
    render(<TutorForm row={row} selfName="Administrator" />); await open();
    expect(screen.getByRole('searchbox', { name: /^Search Tutors$/ })).toHaveFocus();
    expect(screen.getByText('No Tutors assigned')).toBeVisible(); save(); await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox')); expect(screen.getByText(`Add: ${tutor.name}`)).toBeVisible(); expect(screen.getByRole('button', { name: new RegExp(`^Remove ${tutor.name}$`) })).toBeVisible();
    reason(); save(); await screen.findByText('Tutor assignments saved.'); expect(send).toHaveBeenCalledWith({ classId: id, expectedUpdatedAt: stamp, tutorIds: [other], reason: 'Reviewed the operational Tutor assignments.', requestId: expect.any(String) });
  });
  it('preserves selected chips across search and candidate pages and can remove off-page selections', async () => {
    candidates.mockResolvedValueOnce({ status: 'available', data: { data: [tutor], pagination: { ...pagination, hasMore: true, total: 26 } } });
    render(<TutorForm row={row} selfName="Administrator" />); await open(); fireEvent.click(screen.getByRole('checkbox'));
    candidates.mockResolvedValue({ status: 'available', data: { data: [{ documentId: 'e'.repeat(24), name: 'Other Tutor' }], pagination: { ...pagination, page: 2, total: 26 } } });
    fireEvent.click(screen.getByRole('button', { name: /^Next Tutors$/ })); await screen.findByRole('checkbox', { name: /^Other Tutor$/ }); expect(candidates).toHaveBeenLastCalledWith({ page: 2, pageSize: 25 });
    expect(screen.getByRole('button', { name: new RegExp(`^Remove ${tutor.name}$`) })).toBeVisible();
    candidates.mockResolvedValue({ status: 'available', data: { data: [], pagination: { ...pagination, total: 0 } } });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'unmatched' } }); fireEvent.click(screen.getByRole('button', { name: /^Search Tutors$/ }));
    await screen.findByText('No eligible Tutors match this search.'); expect(candidates).toHaveBeenLastCalledWith({ page: 1, pageSize: 25, q: 'unmatched' });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Remove ${tutor.name}$`) })); expect(screen.getByText('No Tutors assigned')).toBeVisible();
  });
  it('caps selection at twenty and permits zero; a role grant is never offered', async () => {
    const tutors = Array.from({ length: 20 }, (_, i) => ({ ...person, documentId: String(i).padStart(24, '0'), displayName: `Tutor ${i}` }));
    render(<TutorForm row={{ ...row, tutors }} selfName="Administrator" />); await open(); expect(screen.getByRole('checkbox')).toBeDisabled();
    for (const item of tutors) fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Remove ${item.displayName}$`) }));
    reason(); save(); await waitFor(() => expect(send).toHaveBeenCalled()); expect(send.mock.calls[0]![0].tutorIds).toEqual([]);
    expect(screen.queryByRole('button', { name: /Grant Tutor role/ })).toBeNull();
  });
  it('never guesses self from a same-name candidate; reviewed own removal is explicit', async () => {
    // A same-name candidate may be a different person: it stays selectable and the server decides (its refusal is covered below).
    const view = render(<TutorForm row={row} selfName={tutor.name} />); await open(); expect(screen.getByRole('checkbox')).toBeEnabled(); view.unmount();
    render(<TutorForm row={{ ...row, tutors: [person] }} selfName={tutor.name} selfEmail={person.email} />); await open(); expect(screen.getByRole('checkbox')).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Remove ${tutor.name}$`) })); expect(screen.getByText('You are removing your own Tutor assignment from this class.')).toBeVisible();
    reason(); save(); await waitFor(() => expect(send).toHaveBeenCalled()); expect(send.mock.calls[0]![0].tutorIds).toEqual([]);
  });
  it('retains exact reviewed request and locks alternate changes for an unknown outcome', async () => {
    send.mockResolvedValueOnce({ status: 'uncertain' }).mockResolvedValueOnce({ status: 'saved', data: row });
    render(<TutorForm row={row} selfName="Administrator" />); await open(); fireEvent.click(screen.getByRole('checkbox')); reason(); save();
    await screen.findByRole('button', { name: /^Retry this change$/ }); expect(screen.queryByText('Tutor assignments saved.')).toBeNull(); expect(screen.getByRole('checkbox')).toBeDisabled(); expect(screen.getByRole('button', { name: /^Keep Tutor assignments$/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^Retry this change$/ })); await screen.findByText('Tutor assignments saved.'); expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
  });
  it.each(['SELF_ADMINISTRATION_REFUSED', 'STALE_WRITE'])('retains the draft on %s and requires reviewed discard for reload', async code => {
    send.mockResolvedValue({ status: 'conflict', code }); render(<TutorForm row={row} selfName="Administrator" />); await open(); reason(); save();
    await screen.findByRole('button', { name: /^Reload class$/ }); expect(screen.getByRole('textbox', { name: /^Reason for Tutor changes$/ })).toHaveValue('Reviewed the operational Tutor assignments.'); expect(screen.getByRole('button', { name: /^Save Tutor assignments$/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^Reload class$/ })); expect(screen.getByRole('alertdialog', { name: /^Leave without saving\?$/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Keep editing$/ })); expect(send).toHaveBeenCalledTimes(1);
  });
  it('retains an ineligible/role-revoked selection after a server rejection', async () => {
    send.mockResolvedValue({ status: 'conflict', code: 'PERSON_INELIGIBLE' }); render(<TutorForm row={row} selfName="Administrator" />); await open(); fireEvent.click(screen.getByRole('checkbox')); reason(); save();
    await screen.findByRole('button', { name: /^Reload class$/ }); expect(screen.getByText(`Add: ${tutor.name}`)).toBeVisible(); expect(screen.queryByText('Tutor assignments saved.')).toBeNull();
  });
  it('blocks saving when references fail but retains current Tutors and permits cancellation', async () => {
    candidates.mockResolvedValue({ status: 'unavailable', reason: 'network' }); render(<TutorForm row={{ ...row, tutors: [person] }} selfName="Administrator" />);
    fireEvent.click(screen.getByRole('button', { name: /^Assign Tutors$/ })); await screen.findByRole('button', { name: /^Retry Tutors$/ });
    expect(screen.getByRole('button', { name: /^Save Tutor assignments$/ })).toBeDisabled(); expect(screen.getByRole('button', { name: new RegExp(`^Remove ${tutor.name}$`) })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Keep Tutor assignments$/ })); expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
describe('Roster detail subroute and presentation', () => {
  it.each([0, 1, 25])('supports %s safe rows with pagination, legacy review and no direct membership controls', count => {
    const rows = Array.from({ length: count }, (_, i) => ({ ...legacy, studentId: String(i).padStart(24, '0'), ...(i ? { enrolmentId: id, lifecycleStatus: 'ENROLLED' as const, yearLevel: 'Y5' } : {}) }));
    const { container } = render(<RosterView classId={id} back="/admin/classes" query={{ page: 2, pageSize: 25 }} page={{ data: rows, pagination: { ...pagination, page: 2, total: count + 25, hasMore: count > 1 } }} canReview />);
    expect(container.querySelectorAll('input[type=checkbox]')).toHaveLength(0); expect(container.textContent).not.toMatch(/Contact|Score|Mark work/);
    if (!count) expect(screen.getByText('No learners enrolled in this class.')).toBeVisible(); else {
      const mobile = within(screen.getByRole('list', { name: /^Learners$/ })); expect(mobile.getAllByText('Placement needs review')).toHaveLength(1); expect(mobile.queryAllByRole('link', { name: /^Review enrolment$/ })).toHaveLength(Math.max(0, count - 1));
      expect(container.querySelector('.md\\:hidden')).toBeTruthy(); expect(container.querySelector('.hidden.md\\:block')).toBeTruthy();
    }
    for (const position of ['before', 'after']) expect(within(screen.getByRole('navigation', { name: `Roster pages ${position}` })).getByRole('link', { name: /^Previous page$/ })).toHaveAttribute('href', expect.stringContaining('page=1'));
  });
  it('does not manufacture legacy enrolment links or reveal links without the exact grant', () => {
    render(<RosterView classId={id} back="/admin/classes" query={{ page: 1, pageSize: 25 }} page={{ data: [legacy, { ...legacy, studentId: id, enrolmentId: id }], pagination }} canReview={false} />);
    expect(screen.queryByRole('link', { name: /^Review enrolment$/ })).toBeNull(); expect(screen.queryByRole('button', { name: /Add|Remove/ })).toBeNull();
  });
  it('preserves document 404 for malformed/foreign classes and invalid page query', async () => {
    const args = { params: Promise.resolve({ classId: 'foreign' }), searchParams: Promise.resolve({}) };
    roster.mockResolvedValue({ status: 'not-found' }); await expect(RosterRoute(args)).rejects.toThrow('document-404'); expect(detail).not.toHaveBeenCalled();
    roster.mockClear(); await expect(RosterRoute({ ...args, searchParams: Promise.resolve({ page: ['1', '2'] }) })).rejects.toThrow('document-404'); expect(roster).not.toHaveBeenCalled();
  });
  it('keeps loaded class header and safe facts when the secondary roster fails', async () => {
    roster.mockResolvedValue({ status: 'unavailable', reason: 'network' }); render(await RosterRoute({ params: Promise.resolve({ classId: id }), searchParams: Promise.resolve({ page: '2', pageSize: '50' }) }));
    expect(screen.getByRole('heading', { name: `Roster for ${row.className}` })).toBeVisible(); expect(screen.getByRole('button', { name: /^Retry roster$/ })).toBeVisible(); expect(screen.getByText(/Second campus/)).toBeVisible(); expect(roster).toHaveBeenCalledWith(id, { page: 2, pageSize: 50 });
  });
  it('refuses a deep link without leaking class facts', async () => {
    roster.mockResolvedValue({ status: 'refused' }); render(await RosterRoute({ params: Promise.resolve({ classId: id }), searchParams: Promise.resolve({}) })); expect(screen.getByRole('heading', { name: /^Access unavailable$/ })).toBeVisible(); expect(detail).not.toHaveBeenCalled();
  });
  it('keeps Classes navigation ownership and bounded sign-in return state', () => {
    const path = `/admin/classes/${id}/roster`; expect(currentHref(path, [{ href: '/admin/classes', label: 'Admin classes', group: 'admin' }])).toBe('/admin/classes'); expect(validatedReturnTo(path)).toBe(path);
    expect(validatedReturnTo(`${path}?page=2&pageSize=50`)).toContain('page=2&pageSize=50');
    for (const suffix of ['?page=0', '?page=1&page=2', '?pageSize=500', '?q=private', '#hash']) expect(validatedReturnTo(path + suffix)).toBe('/dashboard');
  });
});

it('announces candidate loading and restores keyboard focus to the dialog trigger on cancel', async () => {
  let resolve!: (value: unknown) => void;
  candidates.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  render(<TutorForm row={row} selfName="Administrator" />);
  const trigger = screen.getByRole('button', { name: /^Assign Tutors$/ }); fireEvent.click(trigger);
  expect(screen.getByText('Loading Tutors…')).toBeVisible(); expect(screen.getByRole('button', { name: /^Save Tutor assignments$/ })).toBeDisabled();
  resolve({ status: 'available', data: { data: [], pagination: { ...pagination, total: 0 } } });
  await screen.findByText('No eligible Tutors match this search.'); fireEvent.click(screen.getByRole('button', { name: /^Keep Tutor assignments$/ }));
  await waitFor(() => expect(trigger).toHaveFocus());
});

it('admits queue and individual enrolment links independently', () => {
  const view = render(<RosterView classId={id} back="/admin/classes" query={{ page: 1, pageSize: 25 }} page={{ data: [], pagination: { ...pagination, total: 0 } }} canReview canList={false} />);
  expect(screen.queryByRole('link', { name: /^Review enrolments$/ })).toBeNull(); view.unmount();
  render(<RosterView classId={id} back="/admin/classes" query={{ page: 1, pageSize: 25 }} page={{ data: [], pagination: { ...pagination, total: 0 } }} canReview={false} canList />);
  expect(screen.getByRole('link', { name: /^Review enrolments$/ })).toHaveAttribute('href', `/admin/enrolments?classId=${id}`);
});
