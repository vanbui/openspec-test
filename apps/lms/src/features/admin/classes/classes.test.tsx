import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const create = vi.fn(), update = vi.fn(), refresh = vi.fn(), detail = vi.fn(), permissions = vi.fn();
vi.mock('./actions', () => ({ createClass: (input: unknown) => create(input), updateClass: (input: unknown) => update(input) }));
vi.mock('./page-data', async () => { const actual = await vi.importActual<typeof import('./page-data')>('./page-data'); return { ...actual, classService: () => ({ detail }), classPermissions: () => permissions(), classJobPermissions: async () => ({ tutors: false, roster: false, people: false, review: false }), classReferences: async () => references }; });
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }), redirect: (path: string) => { throw new Error(`redirect:${path}`); }, notFound: () => { throw new Error('document-404'); } }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ClassPage from '@/app/(protected)/admin/classes/[classId]/page';
import EditClassPage from '@/app/(protected)/admin/classes/[classId]/edit/page';
import NewClassPage from '@/app/(protected)/admin/classes/new/page';
import { ClassForm } from './class-form';
import { ClassesView, ClassView } from './class-view';
import { ClassFailure } from './page-data';
import { IMMUTABLE } from './reviewed-write';
import { id, stamp, row, references, fields } from './test-data';
import type { ClassReferences } from './schema';
const can = { create: true, update: true, detail: true }, back = '/admin/classes?campusId=' + row.campus.documentId + '&page=2';
const edit = (refs: ClassReferences = references) => render(<ClassForm row={row} references={refs} back={back} />);
const changeName = (name = 'Updated class') => fireEvent.change(screen.getByRole('textbox', { name: /^Class name/ }), { target: { value: name } });
const save = () => fireEvent.click(screen.getByRole('button', { name: /^Save class details$/ }));
beforeEach(() => { vi.clearAllMocks(); create.mockResolvedValue({ status: 'saved', data: row }); update.mockResolvedValue({ status: 'saved', data: row }); permissions.mockResolvedValue(can); });
describe('Class list, Overview and full-page forms', () => {
  it.each([ClassPage, EditClassPage])('keeps a missing entity a document 404', async page => {
    detail.mockResolvedValue({ status: 'not-found' }); await expect(page({ params: Promise.resolve({ classId: 'invalid' }), searchParams: Promise.resolve({}) })).rejects.toThrow('document-404');
  });
  it.each([ClassPage, EditClassPage])('refuses direct entity reads without rendering class facts', async page => {
    detail.mockResolvedValue({ status: 'refused' }); render(await page({ params: Promise.resolve({ classId: id }), searchParams: Promise.resolve({}) }));
    expect(screen.getByRole('heading', { name: /^Access unavailable$/ })).toBeVisible(); expect(screen.queryByText(row.className)).toBeNull();
  });
  it.each([NewClassPage, EditClassPage])('checks the exact write capability on a direct form URL', async page => {
    detail.mockResolvedValue({ status: 'available', data: row }); permissions.mockResolvedValue({ create: false, update: false, detail: true });
    render(await page({ params: Promise.resolve({ classId: id }), searchParams: Promise.resolve({}) }));
    expect(screen.getByRole('heading', { name: /^Access unavailable$/ })).toBeVisible(); expect(screen.queryByRole('form')).toBeNull();
  });
  it('renders safe facts/Tutors without identity fields, content, membership or dead future links', () => {
    const { container } = render(<ClassView row={row} back={back} can={can} />);
    expect(container.querySelector('script')).toBeNull(); expect(screen.getByText('No Tutors assigned.')).toBeVisible(); expect(screen.getByText(row.campus.name)).toBeVisible();
    expect(screen.getByRole('link', { name: /^Return to Classes$/ })).toHaveAttribute('href', back);
    for (const name of ['View roster', 'Assign Tutors', 'View class timetable', 'Export roster', 'Delete class']) expect(screen.queryByRole('link', { name: new RegExp(`^${name}$`) })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
  it('retains server order/counts, query state and separate list/detail permission', () => {
    const data = [row, { ...row, documentId: 'e'.repeat(24), className: 'A class' }];
    const { container } = render(<ClassesView query={{ page: 2, pageSize: 25, campusId: row.campus.documentId }} page={{ data, pagination: { page: 2, pageSize: 25, total: 60, hasMore: true } }} references={references} can={can} />);
    expect(screen.getByText('26–27 of 60 classes')).toBeVisible(); expect(screen.getByRole('link', { name: row.className }).getAttribute('href')).toContain('return=');
    expect(screen.getByRole('link', { name: /^Next page$/ }).getAttribute('href')).toContain('page=3'); expect(container.querySelector('script')).toBeNull();
    const cells = within(screen.getByRole('table')).getAllByRole('row'); expect(cells[1]).toHaveTextContent(row.className);
    expect(screen.getByRole('link', { name: row.className })).toHaveClass('whitespace-nowrap');
  });
  it('handles empty/missing reference filters without fabricating labels or losing active filters', () => {
    render(<ClassesView query={{ page: 1, pageSize: 25, campusId: row.campus.documentId }} page={{ data: [], pagination: { page: 1, pageSize: 25, total: 0, hasMore: false } }} references={{ ...references, campuses: 'unavailable' }} can={{ ...can, create: false }} />);
    expect(screen.getByText('No classes match these filters.')).toBeVisible(); expect(screen.getByRole('combobox', { name: /^Campus$/ })).toBeDisabled(); expect(screen.queryByRole('link', { name: /^Create class$/ })).toBeNull();
    expect(document.querySelector('input[type="hidden"][name="campusId"]')).toHaveValue(row.campus.documentId);
  });
  it('validates ranges/HTTPS with a focused shared summary and retains draft', async () => {
    edit(); changeName(); fireEvent.change(screen.getByLabelText('Online link'), { target: { value: 'http://bad.test' } }); save();
    expect(await screen.findByText('Check the highlighted fields.')).toBeVisible(); await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('alert').querySelector('a')!); expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('textbox', { name: /^Class name/ })).toHaveValue('Updated class');
    fireEvent.change(screen.getByLabelText('Online link'), { target: { value: 'https://good.test' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-02-02' } }); fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2027-02-01' } }); save();
    expect(screen.getAllByText('End date must be after start date.').length).toBeGreaterThan(0); expect(update).not.toHaveBeenCalled();
  });
  it('sends a strict partial edit with reviewed timestamp, no relations, and confirmed success only', async () => {
    edit(); expect(screen.getByRole('button', { name: /^Save class details$/ })).toBeDisabled(); changeName(); save();
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(update.mock.calls[0]![0]).toEqual({ classId: id, expectedUpdatedAt: stamp, requestId: expect.any(String), className: 'Updated class' });
    expect(await screen.findByText('Class details saved.')).toBeVisible(); expect(refresh).toHaveBeenCalledOnce();
  });
  it('creates using only chosen operational refs and fields, without a version or default relations', async () => {
    render(<ClassForm references={references} back={back} />); changeName('New');
    fireEvent.change(screen.getByRole('combobox', { name: /^Campus/ }), { target: { value: fields.campusId } });
    fireEvent.change(screen.getByRole('combobox', { name: /^Subject level/ }), { target: { value: fields.subjectLevelId } });
    fireEvent.change(screen.getByRole('combobox', { name: /^Academic period/ }), { target: { value: fields.academicPeriodId } });
    fireEvent.click(screen.getByRole('button', { name: /^Create class$/ }));
    expect(await screen.findByText('Class created.')).toBeVisible(); expect(create.mock.calls[0]![0]).toEqual({ ...fields, className: 'New', requestId: expect.any(String) });
  });
  it('blocks missing create refs while leaving independent edits usable', () => {
    const refs = { ...references, campuses: [] };
    const { rerender } = render(<ClassForm references={refs} back={back} />); changeName(); expect(screen.getByRole('button', { name: /^Create class$/ })).toBeDisabled();
    expect(screen.getByText(/No eligible class references/)).toBeVisible();
    rerender(<ClassForm row={row} references={refs} back={back} />); expect(screen.getByRole('combobox', { name: /^Campus/ })).toBeDisabled(); expect(screen.getByRole('textbox', { name: /^Class name/ })).toBeEnabled();
  });
  it.each(['STALE_WRITE', 'CLASS_REFERENCES_IMMUTABLE', 'REQUEST_REPLAY_CONFLICT', 'SELF_ADMINISTRATION_REFUSED'])('keeps the draft and requires explicit reload/discard after %s', async code => {
    update.mockResolvedValue({ status: 'conflict', code }); edit(); changeName(); save();
    await screen.findByRole('button', { name: /^Reload class$/ }); expect(screen.getByRole('textbox', { name: /^Class name/ })).toHaveValue('Updated class'); expect(screen.getByRole('button', { name: /^Save class details$/ })).toBeDisabled();
    if (code === 'CLASS_REFERENCES_IMMUTABLE') expect(screen.getByText(IMMUTABLE)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Reload class$/ })); expect(await screen.findByRole('alertdialog', { name: /^Leave without saving\?$/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Keep editing$/ })); expect(screen.getByRole('textbox', { name: /^Class name/ })).toHaveValue('Updated class'); expect(screen.queryByText('Class details saved.')).toBeNull();
  });
  it.each(['edit', 'create'])('replays the identical unknown %s requestId/body without accepting new edits', async mode => {
    const send = mode === 'edit' ? update : create;
    send.mockResolvedValueOnce({ status: 'uncertain' }).mockResolvedValueOnce({ status: 'saved', data: row });
    render(<ClassForm row={mode === 'edit' ? row : undefined} references={references} back={back} />); changeName();
    if (mode === 'create') for (const [name, value] of [['Campus', fields.campusId], ['Subject level', fields.subjectLevelId], ['Academic period', fields.academicPeriodId]]) fireEvent.change(screen.getByRole('combobox', { name: new RegExp(`^${name}`) }), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: mode === 'edit' ? /^Save class details$/ : /^Create class$/ }));
    const retry = await screen.findByRole('button', { name: /^Retry this change$/ }); expect(screen.getByRole('textbox', { name: /^Class name/ })).toBeDisabled();
    fireEvent.click(retry); expect(await screen.findByText(mode === 'edit' ? 'Class details saved.' : 'Class created.')).toBeVisible(); expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
  });
  it.each(['refused', 'expired', 'not-found'])('removes actionable stale data after a write %s', async status => {
    update.mockResolvedValue({ status }); edit(); changeName(); save(); await waitFor(() => expect(screen.queryByRole('form')).toBeNull()); expect(refresh).toHaveBeenCalled();
  });
  it('keeps server field errors editable and never reports success', async () => {
    update.mockResolvedValue({ status: 'invalid', fields: { form: 'Period bounds refused.' } }); edit(); changeName(); save(); expect(await screen.findByText('Period bounds refused.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: /^Class name/ })).toBeEnabled(); expect(screen.queryByText('Class details saved.')).toBeNull();
  });
  it('keeps a rate-limited write request blocked until the server retry time without automatic resubmission', async () => {
    update.mockResolvedValue({ status: 'rate-limited', retryAt: Date.now() + 60000 }); edit(); changeName(); save();
    expect(await screen.findByText('Please wait before trying again.')).toBeVisible(); expect(screen.getByText(/Try again after/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Retry page$/ })).toBeNull(); expect(screen.getByRole('textbox', { name: /^Class name/ })).toBeDisabled(); expect(update).toHaveBeenCalledOnce();
  });
  it('guards internal departures while keeping error-summary field anchors within the draft', async () => {
    edit(); changeName(); fireEvent.click(screen.getByRole('link', { name: /^Keep class unchanged$/ }));
    expect(await screen.findByRole('alertdialog', { name: /^Leave without saving\?$/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Keep editing$/ })); expect(screen.getByRole('textbox', { name: /^Class name/ })).toHaveValue('Updated class');
    const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); expect(event.defaultPrevented).toBe(true);
  });
  it('does not offer a detail destination after saving without its exact read capability', async () => {
    edit(); changeName(); save(); await screen.findByText('Class details saved.');
    expect(screen.queryByRole('link', { name: /^Return to class$/ })).toBeNull(); expect(screen.getByRole('link', { name: /^Return to Classes$/ })).toHaveAttribute('href', back);
  });
  it('shows a recoverable read error with the exact retry, without entity facts', () => {
    render(<ClassFailure result={{ status: 'unavailable', reason: 'network' }} title="Class" path="/admin/classes" label="class" retry="Retry class" />);
    expect(screen.getByText("We couldn't load class. Please try again.")).toBeVisible(); expect(screen.getByRole('button', { name: /^Retry class$/ })).toBeVisible();
  });
});
