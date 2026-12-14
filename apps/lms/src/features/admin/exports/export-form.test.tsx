import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const prepare = vi.hoisted(() => vi.fn());
const shell = vi.hoisted(() => vi.fn());
const options = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: shell }));
vi.mock('./service', () => ({ exportOptions: options }));
vi.mock('@/components/shell/account-menu', () => ({ SignOutControl: () => <button>Sign out</button> }));
vi.mock('./actions', () => ({ prepareExport: prepare }));
import Page from '@/app/(protected)/admin/data/export/page';
import { ExportForm } from './export-form';
import { offerExport } from './download';
import { exportMimes, type ExportRequest } from './schema';
import type { AdminClass } from '../classes/schema';
const cls: AdminClass = { documentId: 'a'.repeat(24), className: 'Operational class', description: null, startDate: null, endDate: null, classDayTime: null, zoomLink: null, campus: { documentId: 'c'.repeat(24), name: 'Campus' }, subjectLevel: { documentId: 'd'.repeat(24), name: 'Subject' }, academicPeriod: { documentId: 'b'.repeat(24), name: 'Term' }, tutors: [], studentCount: 0, updatedAt: '2026-12-11T00:00:00.000Z' };
const props = { classes: [cls], classId: cls.documentId, kinds: ['roster', 'gradebook', 'results'] as Array<'roster' | 'gradebook' | 'results'> };
let create: ReturnType<typeof vi.fn>, revoke: ReturnType<typeof vi.fn>, click: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.restoreAllMocks(); sessionStorage.clear(); prepare.mockReset();
  create = vi.fn(() => 'blob:export'); revoke = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
  click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
function response(request: ExportRequest, bytes = new Uint8Array([1, 2, 3])) {
  return { status: 'available', metadata: { filename: `lms-${request.kind}-${request.input.requestId}.${request.input.format.toLowerCase()}`, mime: exportMimes[request.input.format], contentLength: 3 }, bytes };
}
describe('explicit export selection', () => {
  for (const kind of ['Roster', 'Gradebook', 'Results']) for (const format of ['CSV', 'XLSX']) it(`${kind} ${format} submits exactly once with selected filters`, async () => {
    prepare.mockImplementation(async request => response(request));
    render(<ExportForm {...props} />);
    expect(prepare).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: kind })); fireEvent.click(screen.getByRole('radio', { name: format }));
    if (kind === 'Results') fireEvent.change(screen.getByLabelText('Academic period'), { target: { value: cls.academicPeriod.documentId } });
    const button = screen.getByRole('button', { name: `Download ${format}` });
    fireEvent.click(button); fireEvent.click(button);
    await screen.findByText('Download prepared. Your browser will handle saving the file.');
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(prepare.mock.calls[0]![0]).toEqual({ kind: kind.toLowerCase(), input: { requestId: expect.any(String), classId: cls.documentId, format, ...(kind === 'Results' ? { academicPeriodId: cls.academicPeriod.documentId } : {}) } });
    expect(create).toHaveBeenCalledTimes(1); expect(click).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:export'));
    expect(sessionStorage.getItem('lms:pending-export')).toBeNull();
  });
  it('does not submit missing class, period or grant; class GET is labelled and does not export', async () => {
    const view = render(<ExportForm {...props} classId="" kinds={['results']} />);
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
    expect(screen.getByLabelText('Class')).toHaveAttribute('autoComplete', 'off');
    expect(screen.getByRole('button', { name: 'Apply class' }).closest('form')).toHaveAttribute('method', 'get');
    view.rerender(<ExportForm {...props} kinds={['results']} />);
    fireEvent.submit(screen.getByRole('button', { name: 'Download CSV' }).closest('form')!);
    expect(prepare).not.toHaveBeenCalled();
    view.unmount(); render(<ExportForm {...props} kinds={['roster']} />);
    expect(screen.queryByRole('radio', { name: 'Results' })).not.toBeInTheDocument(); expect(prepare).not.toHaveBeenCalled();
  });
  it('waits for action completion, discards late bytes on unmount and restores the same request', async () => {
    let release!: () => void;
    prepare.mockImplementationOnce((request: ExportRequest) => new Promise(resolve => { release = () => resolve(response(request)); }));
    const view = render(<ExportForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await screen.findByRole('button', { name: 'Cancel download' });
    expect(create).not.toHaveBeenCalled(); expect(screen.queryByText(/Download prepared/)).not.toBeInTheDocument();
    view.unmount(); await act(async () => { release(); }); expect(create).not.toHaveBeenCalled();
    const original = prepare.mock.calls[0]![0];
    prepare.mockImplementation(async request => response(request));
    render(<ExportForm {...props} classId="" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry download' }));
    await screen.findByText('Download prepared. Your browser will handle saving the file.');
    expect(prepare.mock.calls[1]![0]).toEqual(original);
  });
  it('retries a lost action response with the same body and locks selection', async () => {
    prepare.mockRejectedValueOnce(new Error('private')).mockImplementation(async request => response(request));
    render(<ExportForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    const retry = await screen.findByRole('button', { name: 'Retry download' });
    expect(screen.getByLabelText('Class')).toBeDisabled(); expect(create).not.toHaveBeenCalled();
    fireEvent.click(retry); await screen.findByText('Download prepared. Your browser will handle saving the file.');
    expect(prepare.mock.calls[1]![0]).toEqual(prepare.mock.calls[0]![0]);
  });
  it.each(['too-large', 'refused', 'expired', 'conflict', 'not-found', 'invalid'])('keeps safe %s recovery without a download', async status => {
    prepare.mockResolvedValue({ status }); render(<ExportForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await waitFor(() => expect(screen.getByRole('alert')).not.toHaveTextContent('Preparing download'));
    expect(create).not.toHaveBeenCalled(); expect(screen.getByLabelText('Class')).toHaveValue(cls.documentId);
  });
  it.each(['available', 'unavailable', 'reject'])('cancels saving immediately and discards late %s results during a same-request retry', async outcome => {
    let finish!: () => void, finishRetry!: () => void;
    prepare.mockImplementationOnce((request: ExportRequest) => new Promise((resolve, reject) => {
      finish = () => outcome === 'reject' ? reject(new Error('private')) : resolve(outcome === 'available' ? response(request) : { status: 'unavailable' });
    })).mockImplementationOnce((request: ExportRequest) => new Promise(resolve => { finishRetry = () => resolve(response(request)); }));
    render(<ExportForm {...props} />); fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel download' }));
    const retry = await screen.findByRole('button', { name: 'Retry download' }); expect(create).not.toHaveBeenCalled();
    fireEvent.click(retry);
    expect(prepare.mock.calls[1]![0]).toEqual(prepare.mock.calls[0]![0]);
    await act(async () => { finish(); });
    expect(create).not.toHaveBeenCalled(); expect(screen.getByRole('button', { name: 'Cancel download' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Retry download' })).toBeNull();
    await act(async () => { finishRetry(); });
    await screen.findByText('Download prepared. Your browser will handle saving the file.');
    expect(create).toHaveBeenCalledOnce();
  });
  it.each(['unavailable', 'cancelled'])('keeps the request and body after a server-side %s receipt outcome', async status => {
    prepare.mockResolvedValueOnce({ status }).mockImplementation(async request => response(request));
    render(<ExportForm {...props} />); fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    const retry = await screen.findByRole('button', { name: 'Retry download' });
    expect(create).not.toHaveBeenCalled(); expect(screen.getByLabelText('Class')).toBeDisabled();
    fireEvent.click(retry); await screen.findByText('Download prepared. Your browser will handle saving the file.');
    expect(prepare.mock.calls[1]![0]).toEqual(prepare.mock.calls[0]![0]);
  });
  it('releases a successful object URL on unmount', async () => {
    prepare.mockImplementation(async request => response(request));
    const view = render(<ExportForm {...props} />); fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await screen.findByText('Download prepared. Your browser will handle saving the file.');
    view.unmount(); expect(revoke).toHaveBeenCalledWith('blob:export');
  });
  it('releases the URL if the browser cannot start the download', () => {
    click.mockImplementationOnce(() => { throw new Error('blocked'); });
    expect(() => offerExport(new Blob(['header']), 'safe.csv')).toThrow('Export download interrupted.');
    expect(revoke).toHaveBeenCalledWith('blob:export');
  });
});


describe('export page admission and references', () => {
  const access = { displayName: 'Admin', functions: [{ menuPath: 'Admin:Data:Export', name: 'Export' }], operations: ['POST:/api/v1/lms/admin/exports/roster'] };
  beforeEach(() => { shell.mockReset().mockResolvedValue({ status: 'available', access }); options.mockReset().mockResolvedValue({ status: 'available', data: [cls] }); });
  it('renders only granted kinds and keeps class return context without preparing an export', async () => {
    render(await Page({ searchParams: Promise.resolve({ classId: cls.documentId }) }));
    expect(screen.getByRole('heading', { name: 'Export data' })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Roster' })).toBeVisible(); expect(screen.queryByRole('radio', { name: 'Results' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to class' })).toHaveAttribute('href', `/admin/classes/${cls.documentId}`);
    expect(prepare).not.toHaveBeenCalled();
  });
  it.each([
    { operations: ['roster'], visible: ['Roster'] },
    { operations: ['gradebook', 'results'], visible: ['Gradebook', 'Results'] },
  ])('limits kinds to exact grants even with an ungranted URL kind: $operations', async ({ operations, visible }) => {
    shell.mockResolvedValue({ status: 'available', access: { ...access, operations: operations.map(kind => `POST:/api/v1/lms/admin/exports/${kind}`) } });
    render(await Page({ searchParams: Promise.resolve({ classId: cls.documentId, kind: 'results' }) }));
    expect(screen.getByRole('group', { name: 'Export kind' }).querySelectorAll('input')).toHaveLength(visible.length);
    const offered = screen.getByRole('group', { name: 'Export kind' });
    expect(offered.textContent).toBe(`Export kind${visible.join('')}`);
    expect(screen.getByRole('link', { name: 'Back to Data' })).toHaveAttribute('href', '/admin/data');
    expect(screen.getByRole('link', { name: 'Back to class' })).toHaveAttribute('href', `/admin/classes/${cls.documentId}`);
    expect(prepare).not.toHaveBeenCalled();
  });
  it('refuses before reading references if no exact export grant exists', async () => {
    shell.mockResolvedValue({ status: 'available', access: { ...access, operations: [] } });
    render(await Page({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole('heading', { name: 'Access unavailable' })).toBeVisible(); expect(options).not.toHaveBeenCalled(); expect(prepare).not.toHaveBeenCalled();
  });
  it('shows the eligible-class empty state', async () => {
    options.mockResolvedValue({ status: 'available', data: [] });
    render(await Page({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText('No eligible classes are available. Ask the centre to check the setup.')).toBeVisible(); expect(screen.queryByRole('button', { name: /^Download/ })).toBeNull();
  });
  it.each(['not-found', 'refused', 'expired'])('preserves %s reference refusal without a form', async status => {
    options.mockResolvedValue({ status }); render(await Page({ searchParams: Promise.resolve({ classId: cls.documentId }) }));
    expect(screen.queryByRole('button', { name: /^Download/ })).toBeNull(); expect(prepare).not.toHaveBeenCalled();
  });
  it.each([{ classId: 'bad' }, { classId: [cls.documentId, cls.documentId] }, { extra: 'value' }])('rejects malformed or unsupported URL context', async query => {
    render(await Page({ searchParams: Promise.resolve(query) })); expect(options).not.toHaveBeenCalled(); expect(prepare).not.toHaveBeenCalled();
    expect(screen.getByText('This export selection is unavailable. Return to Data and choose a class again.')).toBeVisible();
  });
});
