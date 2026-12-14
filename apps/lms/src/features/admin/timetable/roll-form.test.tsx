import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const send = vi.fn(), reload = vi.fn();
vi.mock('./actions', () => ({ correctSessionRoll: (...args: unknown[]) => send(...args), reloadSessionRoll: (...args: unknown[]) => reload(...args) }));
import { AdminRollForm } from './roll-form';
import { correctionDraft, rollMarks, STALE_ROLL, UNKNOWN_ROLL, SELF_ROLL } from './roll-model';
import { correctionSchema } from './schema';
import { rollFixture as initial, learnerId, otherLearnerId, correctionFixture } from './roll-fixture.test-data';
beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.clearAllMocks(); send.mockResolvedValue({ status: 'saved', data: { ...initial, updatedAt: '2026-12-09T03:00:00.000Z' } }); });
function reason(text = 'Correct historical attendance.') { fireEvent.change(screen.getByLabelText('Reason for correction', { exact: true }), { target: { value: text } }); }
async function review() {
  fireEvent.click(screen.getByRole('button', { name: 'Mark everyone present' })); reason();
  fireEvent.click(screen.getByRole('button', { name: 'Review roll correction' })); return screen.findByRole('alertdialog');
}
it('requires a complete permitted roster and reason, with linked errors and focused summary', async () => {
  render(<AdminRollForm initial={initial} canCorrect />);
  fireEvent.click(within(screen.getByRole('radiogroup', { name: /Avery/ })).getByRole('radio', { name: 'Present' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review roll correction' }));
  expect(screen.queryByRole('alertdialog')).toBeNull(); expect(send).not.toHaveBeenCalled();
  const alert = screen.getByRole('alert'); expect(alert).toHaveTextContent('Check the highlighted fields.');
  await waitFor(() => expect(alert.parentElement).toHaveFocus());
  expect(screen.getByRole('link', { name: 'Mark every permitted learner before reviewing.' })).toHaveAttribute('href', `#status-${otherLearnerId}`);
  expect(screen.getByRole('link', { name: /Enter a reason/ })).toHaveAttribute('href', '#correction-reason');
});
it('corrects outside the Tutor window with null first version and whole entries, then uses only server truth', async () => {
  render(<AdminRollForm initial={initial} canCorrect />); const dialog = await review();
  expect(within(dialog).getAllByText('Before: Not marked. After: Present.')).toHaveLength(2);
  expect(send).not.toHaveBeenCalled(); fireEvent.click(within(dialog).getByRole('button', { name: 'Save roll correction' }));
  await screen.findByText('Roll correction saved.'); expect(send.mock.calls[0]![0]).toMatchObject({ expectedUpdatedAt: null, entries: [{ studentId: learnerId, status: 'PRESENT' }, { studentId: otherLearnerId, status: 'PRESENT' }] });
  // The returned unmarked server truth wins over the submitted local marks.
  expect(screen.getByText('Avery · Not marked')).toBeVisible();
  await waitFor(() => expect(screen.getByText('Roll correction saved.').parentElement).toHaveFocus());
});
it('locks unknown outcomes and retries exactly the same body/requestId after a thrown acknowledgement loss', async () => {
  send.mockRejectedValueOnce(new Error('lost acknowledgement'));
  render(<AdminRollForm initial={initial} canCorrect />); const dialog = await review();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save roll correction' })); await screen.findByText(UNKNOWN_ROLL);
  expect(screen.getByLabelText('Reason for correction')).toBeDisabled(); expect(within(dialog).getByRole('button', { name: 'Keep editing roll' })).toBeDisabled();
  expect(screen.queryByText('Roll correction saved.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry same request' })); await screen.findByText('Roll correction saved.');
  expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
});
it('retains a stale draft, reloads new server values for review and uses the refreshed Roll version', async () => {
  send.mockResolvedValueOnce({ status: 'conflict', code: 'ROLL_CHANGED' });
  const version = '2026-12-09T04:00:00.000Z';
  reload.mockResolvedValue({ status: 'available', data: { ...initial, updatedAt: version, entries: initial.entries.map(entry => ({ ...entry, attendance: { status: 'LATE', absenceReason: null, note: null, recordedAt: version } })) } });
  render(<AdminRollForm initial={initial} canCorrect />); let dialog = await review();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save roll correction' })); await screen.findByText(STALE_ROLL);
  expect(within(dialog).getByRole('button', { name: 'Save roll correction' })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing roll' }));
  expect(screen.getByLabelText('Reason for correction')).toHaveValue('Correct historical attendance.');
  fireEvent.click(screen.getByRole('button', { name: 'Reload roll' })); await screen.findByText(/Latest roll loaded/);
  expect(screen.getByLabelText('Reason for correction')).toHaveValue('Correct historical attendance.');
  expect(within(screen.getByRole('radiogroup', { name: 'Avery' })).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true');
  expect(send).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Review roll correction' })); dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getAllByText('Before: Late. After: Present.')).toHaveLength(2);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save roll correction' })); await screen.findByText('Roll correction saved.');
  expect(send.mock.calls[1]![0].expectedUpdatedAt).toBe(version); expect(send.mock.calls[1]![0].requestId).not.toBe(send.mock.calls[0]![0].requestId);
});
it.each(['Administrator One', 'Administrator Two'])('disables known own attendance for %s and handles server self refusal when unknown', async persona => {
  const own = { ...initial, entries: [{ student: { documentId: learnerId, displayName: persona }, attendance: null }, initial.entries[1]] };
  render(<AdminRollForm initial={own} selfId={learnerId} canCorrect />);
  expect(screen.getByText(SELF_ROLL)).toBeVisible();
  expect(within(screen.getByRole('radiogroup', { name: new RegExp(persona) })).getByRole('radio', { name: 'Present' })).toBeDisabled();
  send.mockResolvedValue({ status: 'conflict', code: 'SELF_ADMINISTRATION_REFUSED' });
  const dialog = await review(); fireEvent.click(within(dialog).getByRole('button', { name: 'Save roll correction' }));
  await waitFor(() => expect(within(dialog).getByText(SELF_ROLL)).toBeVisible()); expect(send.mock.calls[0]![0].entries).toHaveLength(1);
  expect(screen.queryByText('Roll correction saved.')).toBeNull();
});
it('requires absence reason, clears it when present, keeps notes operational and enforces note/reason bounds', async () => {
  render(<AdminRollForm initial={initial} canCorrect />);
  fireEvent.click(screen.getByRole('button', { name: 'Mark everyone present' }));
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Avery' })).getByRole('radio', { name: 'Absent' })); reason();
  fireEvent.click(screen.getByRole('button', { name: 'Review roll correction' })); expect(screen.getByRole('link', { name: 'Choose a reason.' })).toHaveAttribute('href', `#reason-${learnerId}`);
  fireEvent.change(screen.getByLabelText('Reason for Avery', { exact: true }), { target: { value: 'SICK' } });
  fireEvent.change(screen.getByLabelText('Note for centre staff and Tutors — Avery'), { target: { value: 'Private operational note' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review roll correction' })); const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText(/Private operational note/)).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing roll' }));
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Avery' })).getByRole('radio', { name: 'Present' }));
  expect(screen.queryByLabelText('Reason for Avery')).toBeNull();
  const marks = rollMarks(initial); marks[learnerId] = { status: 'ABSENT', absenceReason: null, note: 'x'.repeat(201) };
  expect(correctionDraft(initial, marks, 'reason').ok).toBe(false);
  for (const entry of [{ status: 'PRESENT', absenceReason: 'SICK' }, { status: 'ABSENT', absenceReason: null }, { note: 'x'.repeat(201) }]) expect(correctionSchema.safeParse({ ...correctionFixture, entries: [{ ...correctionFixture.entries[0], ...entry }] }).success).toBe(false);
  expect(screen.queryByRole('link', { name: /family|export/i })).toBeNull();
});
it.each([{ ...initial, session: { ...initial.session, status: 'CANCELLED' as const } }, { ...initial, entries: [] }])('refuses cancelled and no-member rolls', roll => {
  render(<AdminRollForm initial={roll} canCorrect />); expect(screen.queryByRole('button', { name: 'Review roll correction' })).toBeNull(); expect(send).not.toHaveBeenCalled();
});
it('does not expose write controls without the correction grant', () => {
  render(<AdminRollForm initial={initial} canCorrect={false} />); expect(screen.queryByLabelText('Reason for correction')).toBeNull(); expect(screen.getAllByRole('radio').every(radio => radio.hasAttribute('disabled'))).toBe(true);
});
it('supports keyboard review, focus containment and return to editing without saving', async () => {
  const user = userEvent.setup(); render(<AdminRollForm initial={initial} canCorrect />); await review();
  const dialog = screen.getByRole('alertdialog'); await user.tab(); expect(dialog.contains(document.activeElement)).toBe(true);
  await user.click(within(dialog).getByRole('button', { name: 'Keep editing roll' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Review roll correction' })).toHaveFocus()); expect(send).not.toHaveBeenCalled();
});
