import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
const write = vi.fn(), detail = vi.fn(), reload = vi.fn(), refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('./actions', () => ({ generateSessions: (...args: unknown[]) => write(...args), cancelSession: (...args: unknown[]) => write(...args), moveSession: (...args: unknown[]) => write(...args), bookMakeUp: (...args: unknown[]) => write(...args), readGenerationClass: (...args: unknown[]) => detail(...args), reloadReviewedSession: (...args: unknown[]) => reload(...args) }));
import { SessionConfirmation, TimetableConfirmations, SessionAction } from './session-form';
import type { AdminSession } from './schema';
const ref = { documentId: 'a'.repeat(24), name: 'Campus' };
const session: AdminSession = { documentId: 'b'.repeat(24), updatedAt: '2026-02-01T00:00:00.000Z', class: { ...ref, name: 'Class', subjectLevelName: null }, startsAt: '2099-01-04T22:00:00.000Z', endsAt: '2099-01-04T23:00:00.000Z', status: 'SCHEDULED', kind: 'REGULAR', campus: ref, room: 'A', onlineLink: null, originalStartsAt: null, makeUpForStartsAt: null, changeNote: null };
const cls = { documentId: ref.documentId, className: 'Class', updatedAt: '2026-01-01T00:00:00.000Z', startDate: '2099-01-05', endDate: '2099-01-12', academicPeriod: ref };
const props = { session, classes: [{ ...ref, name: 'Class' }], campuses: [ref], periods: [ref], sessions: [session] };
beforeEach(() => { vi.clearAllMocks(); write.mockResolvedValue({ status: 'saved', data: session }); detail.mockResolvedValue({ status: 'available', data: cls }); });
function change(label: string, value: string) { fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } }); }
async function open(title: string) { fireEvent.click(screen.getByRole('button', { name: title })); return screen.findByRole('alertdialog'); }
it.each(['cancel', 'move', 'make-up'] as const)('confirms %s with separate note/reason and the session version', async kind => {
  const title = kind === 'cancel' ? 'Cancel session' : kind === 'move' ? 'Move session' : 'Book make-up';
  render(<SessionConfirmation {...props} kind={kind} />); const dialog = await open(title);
  expect(within(dialog).getByText('Shown to the class.')).toBeVisible(); expect(within(dialog).getByText('Recorded in the administrative history.')).toBeVisible();
  change('Change note', 'Family note'); change('Reason', 'Administrative reason');
  fireEvent.click(within(dialog).getByRole('button', { name: title }));
  await waitFor(() => expect(write).toHaveBeenCalledOnce());
  expect(write.mock.calls[0]![0]).toMatchObject({ sessionId: session.documentId, expectedUpdatedAt: session.updatedAt, changeNote: 'Family note', reason: 'Administrative reason' });
  await waitFor(() => expect(refresh).toHaveBeenCalled());
});
it('locks unknown drafts and replays the identical body, then shows server truth', async () => {
  write.mockResolvedValueOnce({ status: 'uncertain' }).mockResolvedValueOnce({ status: 'saved', data: session });
  render(<SessionConfirmation {...props} kind="cancel" />); const dialog = await open('Cancel session');
  change('Change note', 'Kept'); change('Reason', 'Reviewed'); fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel session' }));
  await screen.findByText("We couldn't confirm whether the timetable was saved. Retry the same request.");
  expect(screen.getByLabelText('Change note', { exact: true })).toBeDisabled(); expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry same request' }));
  await screen.findByText('Session cancelled.'); expect(write.mock.calls[1]![0]).toEqual(write.mock.calls[0]![0]);
});
it('keeps a stale draft, reloads the actual session version and requires a second confirmation', async () => {
  write.mockResolvedValueOnce({ status: 'conflict', code: 'STALE_WRITE' }).mockResolvedValueOnce({ status: 'saved', data: session });
  reload.mockResolvedValue({ status: 'available', data: { ...session, updatedAt: '2026-03-01T00:00:00.000Z' } });
  render(<SessionConfirmation {...props} kind="cancel" />); const dialog = await open('Cancel session');
  change('Change note', 'Kept'); change('Reason', 'Reviewed'); fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel session' }));
  await screen.findByText('This timetable changed while you were editing. Reload it and check the dates before trying again.');
  fireEvent.click(screen.getByRole('button', { name: 'Reload timetable' }));
  await waitFor(() => expect(screen.getByLabelText('Change note', { exact: true })).toBeEnabled());
  expect(screen.getByLabelText('Change note', { exact: true })).toHaveValue('Kept'); expect(write).toHaveBeenCalledOnce();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel session' }));
  await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
  expect(write.mock.calls[1]![0].expectedUpdatedAt).toBe('2026-03-01T00:00:00.000Z'); expect(write.mock.calls[1]![0].requestId).not.toBe(write.mock.calls[0]![0].requestId);
});
it.each([{ createdIds: [], skipped: 0 }, { createdIds: ['c'.repeat(24)], skipped: 1 }, { createdIds: ['c'.repeat(24), 'd'.repeat(24)], skipped: 3 }])('generates with detail version and response counts %j', async outcome => {
  write.mockResolvedValue({ status: 'saved', data: outcome });
  render(<SessionConfirmation {...props} kind="generate" />); await open('Generate sessions');
  change('Class', ref.documentId); await screen.findByText('Academic period: Campus');
  fireEvent.click(screen.getByRole('button', { name: 'Preview dates' })); expect(await screen.findByText(/Already scheduled/)).toBeVisible();
  change('Campus', ref.documentId); change('Room', 'A'); change('Reason', 'Generate dates'); fireEvent.click(screen.getByRole('button', { name: 'Create sessions' }));
  await screen.findByText(`${outcome.createdIds.length} sessions created. ${outcome.skipped} already scheduled.`);
  expect(write.mock.calls[0]![0].expectedUpdatedAt).toBe(cls.updatedAt);
});
it('handles missing references and field validation without a write', async () => {
  render(<SessionConfirmation {...props} classes="unavailable" campuses="unavailable" kind="generate" />); await open('Generate sessions');
  expect(screen.getByLabelText('Class', { exact: true })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Create sessions' })).toBeDisabled(); expect(write).not.toHaveBeenCalled();
});

it('validates separate field errors, focuses the notice and does not write invalid notes', async () => {
  render(<SessionConfirmation {...props} kind="cancel" />); const dialog = await open('Cancel session');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel session' }));
  await screen.findByText('Enter a reason of 1 to 500 characters.');
  expect(screen.getByLabelText('Change note', { exact: true })).toHaveAttribute('maxlength', '200');
  expect(screen.getByLabelText('Reason', { exact: true })).toHaveAttribute('maxlength', '500');
  expect(write).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toHaveAttribute('tabindex', '-1'));
});

it('keeps the active confirmation after refreshed rows disappear from the week', async () => {
  const { rerender } = render(<TimetableConfirmations {...props}><SessionAction kind="move" session={session} /></TimetableConfirmations>);
  const dialog = await open('Move session');
  change('Change note', 'Moved to next week'); change('Reason', 'Administrative reason');
  change('Date', '2099-01-12');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Move session' }));
  await screen.findByText('Session moved.');
  rerender(<TimetableConfirmations {...props} sessions={[]}>{null}</TimetableConfirmations>);
  expect(screen.getByRole('alertdialog')).toBeVisible(); expect(screen.getByText('Session moved.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Keep session time' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
});
