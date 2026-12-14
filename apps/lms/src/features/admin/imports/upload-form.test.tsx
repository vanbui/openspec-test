import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const upload = vi.fn(), push = vi.fn(), shell = vi.fn();
vi.mock('./actions', () => ({ uploadImport: (form: FormData) => upload(form) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: () => shell() }));
vi.mock('@/features/shell/state-panel', () => ({ StatePanel: ({ retryLabel }: { retryLabel: string }) => <button>{retryLabel}</button> }));
vi.mock('@/components/shell/account-menu', () => ({ SignOutControl: () => <button>Sign out</button> }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { savePendingCommit } from './recovery';
import { UploadForm } from './upload-form';
import { DataLinks, DataPage } from './data-page';
import { IMPORT_TEMPLATES, templateCsv } from './templates';
import { adminImportCapability, adminExportCapabilities } from '@/features/access/route-registry';
const file = () => new File(['studentKey,firstName\r\none,Synthetic'], 'students.csv', { type: 'text/csv' });
const access = { displayName: 'Admin', functions: [{ name: 'Import', menuPath: adminImportCapability.menuPath }], operations: [adminImportCapability.operation] };
beforeEach(() => { sessionStorage.clear(); vi.clearAllMocks(); upload.mockResolvedValue({ status: 'created', previewId: 'a'.repeat(24) }); shell.mockResolvedValue({ status: 'available', access }); });
function select() {
  fireEvent.click(screen.getByRole('radio', { name: 'Students' }));
  fireEvent.change(screen.getByLabelText('CSV file', { exact: true }), { target: { files: [file()] } });
}
it('starts unselected and blocks missing kind or file before action', () => {
  render(<UploadForm />);
  expect(screen.getAllByRole('radio').every(radio => !(radio as HTMLInputElement).checked)).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' })); expect(screen.getByRole('alert')).toHaveTextContent('Choose an import kind and a CSV file to review.');
  fireEvent.click(screen.getByRole('radio', { name: 'Students' }));
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' })); expect(screen.getByRole('alert')).toHaveTextContent('Choose a CSV file.'); expect(upload).not.toHaveBeenCalled();
});
it('shows domain effects, removes the file and checks byte bounds', () => {
  render(<UploadForm />); select();
  expect(screen.getByText('This creates pending applications. It does not create learner accounts or class access.')).toBeVisible();
  expect(screen.getByText(/students.csv ·/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Remove selected file' })); expect(screen.queryByText(/students.csv ·/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('CSV file', { exact: true }), { target: { files: [new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'large.csv')] } });
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' })); expect(screen.getByRole('alert')).toHaveTextContent('The file is too large. Choose a CSV file up to 2 MiB.'); expect(upload).not.toHaveBeenCalled();
});
it('sends a file, selected kind and fresh identity then follows only the returned id', async () => {
  render(<UploadForm />); select(); fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/data/import/${'a'.repeat(24)}`));
  const form = upload.mock.calls[0]![0] as FormData;
  expect([...form.keys()].sort()).toEqual(['file', 'kind', 'requestId']); expect(form.get('kind')).toBe('STUDENTS'); expect((form.get('file') as File).name).toBe('students.csv'); expect(form.get('requestId')).toMatch(/^[0-9a-f-]{36}$/);
});
it.each(['uncertain', 'throw', 'rate-limited'])('freezes and retries exactly the same file/kind/identity after %s', async state => {
  if (state === 'throw') upload.mockRejectedValueOnce(Error('network')); else upload.mockResolvedValueOnce({ status: state });
  render(<UploadForm />); select(); fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  const retry = await screen.findByRole('button', { name: 'Retry this upload' }); expect(push).not.toHaveBeenCalled();
  expect(screen.getByLabelText('CSV file', { exact: true })).toBeDisabled(); expect(screen.getByRole('radio', { name: 'Classes' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Remove selected file' })).toBeDisabled();
  fireEvent.click(retry); await waitFor(() => expect(push).toHaveBeenCalledOnce()); expect(upload.mock.calls[1]![0]).toBe(upload.mock.calls[0]![0]);
});
it('keeps the file on a known validation error and generates a fresh identity on corrected submission', async () => {
  upload.mockResolvedValueOnce({ status: 'invalid', message: 'Check the CSV headers.' });
  render(<UploadForm />); select(); fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  expect(await screen.findByText('Check the CSV headers.')).toBeVisible(); expect(screen.getByLabelText('CSV file', { exact: true })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' })); await waitFor(() => expect(push).toHaveBeenCalledOnce());
  expect(upload.mock.calls[1]![0].get('requestId')).not.toBe(upload.mock.calls[0]![0].get('requestId'));
});
it.each(['conflict', 'refused', 'expired', 'not-found'])('retains draft and stops submission after %s', async status => {
  upload.mockResolvedValue({ status }); render(<UploadForm />); select(); fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  await screen.findByRole('alert'); expect(screen.getByRole('button', { name: 'Preview import' })).toBeDisabled(); expect(screen.getByText(/students.csv ·/)).toBeVisible(); expect(push).not.toHaveBeenCalled();
});
it('disables every draft control and duplicate submission while checking', async () => {
  let resolve!: (value: unknown) => void; upload.mockReturnValue(new Promise(done => { resolve = done; }));
  render(<UploadForm />); select(); const submit = screen.getByRole('button', { name: 'Preview import' }); fireEvent.click(submit); fireEvent.click(submit);
  expect(screen.getByRole('button', { name: 'Checking CSV…' })).toBeDisabled(); expect(upload).toHaveBeenCalledOnce(); expect(screen.getByLabelText('CSV file', { exact: true })).toBeDisabled();
  resolve({ status: 'created', previewId: 'b'.repeat(24) }); await waitFor(() => expect(push).toHaveBeenCalledOnce());
});
it.each([{ imports: true, exports: false }, { imports: false, exports: true }, { imports: true, exports: true }])('shows exact admitted Data links %j', can => {
  render(<DataLinks can={can} />);
  expect(screen.queryByRole('link', { name: 'Import CSV' }) !== null).toBe(can.imports); expect(screen.queryByRole('link', { name: 'Export data' }) !== null).toBe(can.exports);
  if (can.imports) expect(screen.getByRole('link', { name: 'Import CSV' })).toHaveAttribute('href', '/admin/data/import');
  if (can.exports) expect(screen.getByRole('link', { name: 'Export data' })).toHaveAttribute('href', '/admin/data/export');
});
it('renders all exact header-only templates and effects before the upload form', async () => {
  render(await DataPage({ upload: true }));
  for (const kind of Object.keys(IMPORT_TEMPLATES) as (keyof typeof IMPORT_TEMPLATES)[]) {
    const name = kind === 'STUDENTS' ? 'Students' : kind === 'FAMILIES' ? 'Families' : 'Classes';
    const section = screen.getByRole('region', { name: `${name} template` });
    expect(within(section).getByText(`Required headers: ${IMPORT_TEMPLATES[kind].required.join(', ')}`)).toBeVisible();
    const link = within(section).getByRole('link'); expect(link).toHaveAttribute('href', `data:text/csv;charset=utf-8,${encodeURIComponent(templateCsv(kind))}`);
    expect(decodeURIComponent(link.getAttribute('href')!.split(',').slice(1).join(','))).toBe(templateCsv(kind));
  }
  expect(screen.getByText(/A child without their own email cannot be approved yet/)).toBeVisible();
  expect(screen.getByText(/It does not add learners/)).toBeVisible(); expect(screen.queryByRole('button', { name: /commit/i })).not.toBeInTheDocument();
});
it('denies the hub with no jobs and denies upload for an export-only account', async () => {
  shell.mockResolvedValueOnce({ status: 'available', access: { ...access, operations: [] } });
  const first = render(await DataPage({})); expect(screen.getAllByRole('heading', { name: 'Access unavailable' })).toHaveLength(1); first.unmount();
  shell.mockResolvedValueOnce({ status: 'available', access: { ...access, functions: [{ name: 'Export', menuPath: adminExportCapabilities[0]!.menuPath }], operations: [adminExportCapabilities[0]!.operation] } });
  render(await DataPage({ upload: true })); expect(screen.getAllByRole('heading', { name: 'Access unavailable' })).toHaveLength(1); expect(screen.queryByLabelText('CSV file')).not.toBeInTheDocument();
});
it.each(['unavailable', 'rate-limited'])('offers safe options recovery after access %s', async status => {
  shell.mockResolvedValue({ status }); render(await DataPage({ upload: true })); expect(screen.getByRole('button', { name: 'Retry import options' })).toBeVisible(); expect(screen.queryByLabelText('CSV file')).not.toBeInTheDocument();
});

it('blocks a fresh upload while an earlier commit outcome remains unknown', () => {
  savePendingCommit({ input: { previewId: 'a'.repeat(24), expectedUpdatedAt: '2026-12-11T01:00:00.000Z', digest: 'b'.repeat(64), requestId: '11111111-1111-4111-8111-111111111111', confirmed: true, consentEvidence: false }, review: { kind: 'STUDENTS', creates: 1 } });
  render(<UploadForm />); select(); fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Resolve the pending import commit before uploading another CSV.');
  expect(upload).not.toHaveBeenCalled();
});
