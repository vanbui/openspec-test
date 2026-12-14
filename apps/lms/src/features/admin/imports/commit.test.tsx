import { beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const commit = vi.hoisted(() => vi.fn());
vi.mock('./actions', () => ({ commitImport: commit }));
import { CommitForm } from './commit-form';
import { PreviewView } from './preview-view';
import { previewPage, previewId } from './test-data';
const review = { canCommit: true, creates: 1 };
const saved = { status: 'created', data: { previewId, kind: 'STUDENTS', created: 1, documentIds: ['c'.repeat(24)], eventId: 'e'.repeat(24) }, canEnrolments: true, canClasses: true };
beforeEach(() => { cleanup(); sessionStorage.clear(); vi.clearAllMocks(); commit.mockReset(); commit.mockResolvedValue(saved); });
async function confirm() { const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Commit import' })); return user; }
it('requires deliberate confirmation, supports cancellation/focus and sends the reviewed version and digest', async () => {
  const preview = previewPage(); render(<CommitForm preview={preview} review={review} />);
  expect(commit).not.toHaveBeenCalled();
  const user = await confirm();
  expect(screen.getByRole('button', { name: 'Keep preview only' })).toHaveFocus();
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Students · 1 rows · 1 records to create.');
  expect(screen.getByRole('alertdialog')).toHaveTextContent('This creates pending applications. It does not create learner accounts or class access.');
  await user.click(screen.getByRole('button', { name: 'Keep preview only' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Commit import' })).toHaveFocus());
  expect(commit).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Commit import' }));
  await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  expect(commit).toHaveBeenCalledExactlyOnceWith({ previewId, expectedUpdatedAt: preview.updatedAt, digest: preview.digest, requestId: expect.stringMatching(/^[a-f0-9-]{36}$/), confirmed: true, consentEvidence: false }, undefined);
  expect(screen.getByRole('heading', { name: 'Import complete' })).toHaveFocus();
  expect(screen.getByRole('region', { name: 'Import result' })).toHaveTextContent('1 records created.');
  expect(screen.getByRole('link', { name: 'Review pending enrolments' })).toHaveAttribute('href', '/admin/enrolments?status=PENDING');
  expect(screen.queryByRole('link', { name: 'Review classes' })).not.toBeInTheDocument();
});
it('requires the unchecked, explicitly associated family consent evidence', async () => {
  const preview = previewPage(2); preview.kind = 'FAMILIES';
  render(<CommitForm preview={preview} review={{ ...review, creates: 3 }} />); const user = await confirm();
  const label = "I have evidence of the family's consent choices and privacy notice acknowledgement.";
  const checkbox = screen.getByLabelText(label, { exact: true });
  expect(checkbox).not.toBeChecked(); expect(screen.getByRole('button', { name: 'Create 3 records' })).toBeDisabled();
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Families · 2 rows · 3 records to create.');
  await user.click(checkbox); await user.click(screen.getByRole('button', { name: 'Create 3 records' }));
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ consentEvidence: true }), undefined);
});
it.each(['invalid', 'expired', 'committed', 'no-grant', 'global-later-error'])('hides commit for %s', problem => {
  const preview = problem === 'global-later-error' ? previewPage(500, { page: 1, pageSize: 25 }, 450) : previewPage();
  if (problem === 'invalid') preview.status = 'INVALID';
  if (problem === 'expired') preview.expiresAt = '2020-01-01T00:00:00.000Z';
  if (problem === 'committed') preview.status = 'COMMITTED';
  render(<CommitForm preview={preview} review={{ ...review, canCommit: problem !== 'no-grant' }} />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
it('mounts the control on the real preview view only with server commit admission', () => {
  render(<PreviewView preview={previewPage()} commitReview={review} />);
  expect(screen.getByRole('button', { name: 'Commit import' })).toBeVisible();
});
it.each([true, false])('limits class result links to granted reads (%s)', async allowed => {
  commit.mockResolvedValue({ ...saved, data: { ...saved.data, kind: 'CLASSES' }, canClasses: allowed });
  const preview = previewPage(); preview.kind = 'CLASSES';
  render(<CommitForm preview={preview} review={review} />); const user = await confirm();
  expect(screen.getByRole('alertdialog')).toHaveTextContent('You cannot add yourself as a Tutor.');
  await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  expect(screen.queryByRole('link', { name: 'Review classes' }) !== null).toBe(allowed);
  expect(screen.queryByRole('link', { name: 'Review pending enrolments' })).not.toBeInTheDocument();
});
it('hides enrolment results without the read grant', async () => {
  commit.mockResolvedValue({ ...saved, canEnrolments: false });
  render(<CommitForm preview={previewPage()} review={review} />); const user = await confirm(); await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
it.each(['self-refused', 'uncertain', 'refused', 'not-found', 'expired', 'blocked', 'invalid', 'rate-limited'])('never claims creation for %s', async status => {
  commit.mockResolvedValue({ status }); render(<CommitForm preview={previewPage()} review={review} />);
  const user = await confirm(); await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  const dialog = screen.getByRole('alertdialog'); expect(within(dialog).getByRole('alert')).toBeVisible();
  if (status === 'self-refused') expect(dialog).toHaveTextContent('You cannot add yourself as a Tutor. No records were created.');
  expect(screen.queryByRole('heading', { name: 'Import complete' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Create 1 records' })).toBeDisabled();
});
it('shows pending without optimistic success or another concurrent submit', async () => {
  let resolve!: (value: unknown) => void; commit.mockImplementation(() => new Promise(done => { resolve = done; }));
  render(<CommitForm preview={previewPage()} review={review} />); const user = await confirm();
  await user.dblClick(screen.getByRole('button', { name: 'Create 1 records' }));
  expect(commit).toHaveBeenCalledTimes(1); expect(screen.getByRole('button', { name: 'Creating records…' })).toBeDisabled();
  expect(screen.queryByRole('heading', { name: 'Import complete' })).not.toBeInTheDocument();
  resolve(saved); await screen.findByRole('heading', { name: 'Import complete' });
});

it('replaces the old ready preview and private rows after acknowledged creation', async () => {
  render(<PreviewView preview={previewPage()} commitReview={review} />);
  const user = await confirm(); await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  expect(screen.getByRole('heading', { name: 'Import complete' })).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Preview rows' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Preview summary' })).not.toBeInTheDocument();
});

it('retries an unknown outcome with the identical request, suppressing concurrent retries', async () => {
  commit.mockRejectedValueOnce(Error('connection lost'));
  const preview = previewPage(); const view = render(<CommitForm preview={preview} review={review} />);
  const user = await confirm(); await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  const original = commit.mock.calls[0][0];
  // Even a changed refreshed preview cannot silently replace the confirmed version or digest.
  view.rerender(<CommitForm preview={{ ...preview, digest: 'c'.repeat(64), updatedAt: '2026-12-12T01:00:00.000Z' }} review={review} />);
  let resolve!: (value: unknown) => void;
  commit.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  await user.dblClick(screen.getByRole('button', { name: 'Retry import commit' }));
  expect(commit).toHaveBeenCalledTimes(2);
  expect(commit.mock.calls[1]).toEqual([original, { kind: 'STUDENTS', creates: 1 }]);
  resolve(saved); await screen.findByRole('heading', { name: 'Import complete' });
  expect(sessionStorage.length).toBe(0);
});
it('requires fresh upload when the preview expires while confirmation is open', async () => {
  const preview = previewPage(); render(<CommitForm preview={preview} review={review} />); const user = await confirm();
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(preview.expiresAt));
  await user.click(screen.getByRole('button', { name: 'Create 1 records' })); clock.mockRestore();
  expect(commit).not.toHaveBeenCalled();
  expect(within(screen.getByRole('alertdialog')).getByRole('alert')).toHaveTextContent('This preview has expired. No records were created.');
  expect(screen.getByRole('link', { name: 'Create a fresh preview' })).toHaveAttribute('href', '/admin/data/import');
});
it('preserves a request unmounted in flight and retries from Import CSV without preview rows', async () => {
  const { PendingImportCommit } = await import('./pending-commit');
  let resolve!: (value: unknown) => void;
  commit.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const view = render(<CommitForm preview={previewPage()} review={review} />); const user = await confirm();
  await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  const original = commit.mock.calls[0][0]; view.unmount();
  resolve(saved); await Promise.resolve();
  render(<PendingImportCommit />);
  expect(screen.queryByRole('heading', { name: 'Import complete' })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Retry import commit' }));
  expect(commit.mock.calls[1]).toEqual([original, { kind: 'STUDENTS', creates: 1 }]);
  await screen.findByRole('heading', { name: 'Import complete' });
});
it('restores a mounted confirmation and returns focus after closing unknown recovery', async () => {
  commit.mockResolvedValueOnce({ status: 'uncertain' });
  const view = render(<CommitForm preview={previewPage()} review={review} />); const user = await confirm();
  await user.click(screen.getByRole('button', { name: 'Create 1 records' })); const original = commit.mock.calls[0][0];
  view.unmount(); render(<CommitForm preview={previewPage()} review={review} />);
  await screen.findByRole('button', { name: 'Retry import commit' });
  await user.click(screen.getByRole('button', { name: 'Keep preview only' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Review import outcome' })).toHaveFocus());
  await user.click(screen.getByRole('button', { name: 'Review import outcome' }));
  await user.click(screen.getByRole('button', { name: 'Retry import commit' }));
  expect(commit.mock.calls[1][0]).toEqual(original);
});
it.each(['stale', 'preview-expired', 'conflict', 'refused', 'not-found'] as const)('freezes an explicit %s refusal without issuing another request', async status => {
  commit.mockResolvedValue({ status }); render(<PreviewView preview={previewPage()} commitReview={review} />);
  const user = await confirm(); await user.click(screen.getByRole('button', { name: 'Create 1 records' }));
  expect(screen.queryByRole('button', { name: 'Retry import commit' })).not.toBeInTheDocument();
  if (status === 'stale' || status === 'preview-expired') expect(screen.getByRole('link', { name: 'Create a fresh preview' })).toHaveAttribute('href', '/admin/data/import');
  if (status === 'refused' || status === 'not-found') expect(screen.queryByRole('region', { name: 'Preview rows' })).not.toBeInTheDocument();
  expect(commit).toHaveBeenCalledTimes(1);
});
it('retries the saved request after expiry without issuing a new confirmation identity', async () => {
  commit.mockResolvedValueOnce({ status: 'uncertain' });
  const preview = previewPage(); render(<CommitForm preview={preview} review={review} />); const user = await confirm();
  await user.click(screen.getByRole('button', { name: 'Create 1 records' })); const original = commit.mock.calls[0][0];
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(preview.expiresAt));
  await user.click(screen.getByRole('button', { name: 'Retry import commit' })); clock.mockRestore();
  expect(commit.mock.calls[1][0]).toEqual(original);
  await screen.findByRole('heading', { name: 'Import complete' });
});
it('does not send if the request cannot be saved for navigation recovery', async () => {
  const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('unavailable'); });
  render(<CommitForm preview={previewPage()} review={review} />); const user = await confirm();
  await user.click(screen.getByRole('button', { name: 'Create 1 records' })); storage.mockRestore();
  expect(commit).not.toHaveBeenCalled();
});
it.each(['refused', 'expired', 'rate-limited'] as const)('retains the original identity when recovery is interrupted by %s', async status => {
  commit.mockResolvedValueOnce({ status: 'uncertain' }).mockResolvedValueOnce({ status });
  const view = render(<CommitForm preview={previewPage()} review={review} />); const user = await confirm();
  await user.click(screen.getByRole('button', { name: 'Create 1 records' })); const original = commit.mock.calls[0][0];
  await user.click(screen.getByRole('button', { name: 'Retry import commit' }));
  expect(sessionStorage.length).toBe(1);
  view.unmount(); render(<CommitForm preview={previewPage()} review={review} />);
  await user.click(await screen.findByRole('button', { name: 'Retry import commit' }));
  expect(commit.mock.calls[2][0]).toEqual(original);
});
