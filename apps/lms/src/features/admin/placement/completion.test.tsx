import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const complete = vi.fn(), refresh = vi.fn();
vi.mock('./actions', () => ({ assignPlacement: vi.fn(), sendExamLink: vi.fn(), revokePlacement: vi.fn(), completePlacement: (input: unknown) => complete(input) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CompletionForm } from './completion-form';
import { canCompletePlacement, placementResultText } from './model';
import { assignment, enrolment, stamp, id, enrolmentId } from './test-data';
const submitted = { ...assignment, attempt: 'SUBMITTED' as const };
const lead = { documentId: enrolmentId, updatedAt: stamp, displayName: 'Placement learner' };
beforeEach(() => { vi.clearAllMocks(); complete.mockResolvedValue({ status: 'saved' }); });
async function review() {
  fireEvent.change(screen.getByRole('textbox', { name: 'Reason (required)' }), { target: { value: 'Reviewed submitted work.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Complete placement' }));
  return screen.findByRole('alertdialog');
}
it('uses only the released result, preserving zero and literal unavailable copy', () => {
  expect(placementResultText(assignment)).toBe('Not submitted');
  expect(placementResultText({ ...assignment, attempt: 'IN_PROGRESS' })).toBe('Not submitted');
  expect(placementResultText(submitted)).toBe('No score');
  for (const score of [0, 73, 100]) expect(placementResultText({ ...submitted, result: { score, maxScore: 100, submittedAt: stamp } })).toBe(`Score: ${score} / 100`);
});
it('requires a current submitted association, independently of score', () => {
  const current = { status: 'available' as const, data: { ...enrolment, lifecycleStatus: 'PLACEMENT' as const, placement: { assignmentId: id, attemptStatus: 'SUBMITTED' as const } } };
  expect(canCompletePlacement(submitted, current)).toBe(true);
  expect(canCompletePlacement(assignment, current)).toBe(false);
  expect(canCompletePlacement({ ...submitted, revokedAt: stamp }, current)).toBe(false);
  expect(canCompletePlacement(submitted)).toBe(false);
  expect(canCompletePlacement(submitted, { ...current, data: enrolment })).toBe(false);
  expect(canCompletePlacement({ ...submitted, enrolmentId: id }, current)).toBe(false);
});
it('requires a reason and a separate human confirmation using the enrolment version', async () => {
  render(<CompletionForm assignment={{ ...submitted, updatedAt: '2026-12-10T02:00:00Z' }} enrolment={lead} self={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Complete placement' }));
  expect((await screen.findAllByText('Enter a reason.'))[0]).toBeVisible(); expect(complete).not.toHaveBeenCalled();
  const dialog = await review();
  expect(dialog).toHaveTextContent('returns to the waitlist'); expect(dialog).toHaveTextContent('does not place the learner or grant class access');
  expect(complete).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Complete placement' }));
  expect(await screen.findByText(/Placement completed — learner returned to the waitlist/)).toBeVisible();
  expect(complete).toHaveBeenCalledWith({ assignmentId: id, enrolmentId, reason: 'Reviewed submitted work.', expectedUpdatedAt: stamp, requestId: expect.any(String) });
  expect(refresh).toHaveBeenCalledOnce();
});
it('retries an unknown outcome with the identical body', async () => {
  complete.mockResolvedValueOnce({ status: 'uncertain' });
  render(<CompletionForm assignment={submitted} enrolment={lead} self={false} />);
  const dialog = await review(); fireEvent.click(within(dialog).getByRole('button', { name: 'Complete placement' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Retry this change' }));
  await screen.findByText(/Placement completed/);
  expect(complete.mock.calls[1]).toEqual(complete.mock.calls[0]);
});
it.each(['STALE_STATE', 'SELF_ADMINISTRATION_REFUSED'] as const)('retains the draft after %s without placement', async code => {
  complete.mockResolvedValue({ status: 'conflict', code });
  render(<CompletionForm assignment={submitted} enrolment={lead} self={false} />);
  fireEvent.click(within(await review()).getByRole('button', { name: 'Complete placement' }));
  await screen.findByText(code === 'STALE_STATE' ? /This placement changed/ : /You can't make administrative changes/);
  expect(screen.getByRole('textbox')).toHaveValue('Reviewed submitted work.'); expect(refresh).not.toHaveBeenCalled();
});
it('refuses a known self target without exposing a completion control', () => {
  render(<CompletionForm assignment={submitted} enrolment={lead} self />);
  expect(screen.queryByRole('button', { name: 'Complete placement' })).toBeNull(); expect(complete).not.toHaveBeenCalled();
});
