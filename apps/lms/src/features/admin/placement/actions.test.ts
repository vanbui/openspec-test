import { beforeEach, expect, it, vi } from 'vitest';
const assign = vi.fn(), send = vi.fn(), revoke = vi.fn(), complete = vi.fn(), revalidate = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidate(...args) }));
vi.mock('./service', () => ({ createPlacementService: () => ({ assign, send, revoke, complete }) }));
import { assignPlacement, sendExamLink, revokePlacement, completePlacement } from './actions';
import { assignment, requestId, stamp, id } from './test-data';
beforeEach(() => vi.clearAllMocks());
it.each([[assignPlacement, assign], [sendExamLink, send], [revokePlacement, revoke], [completePlacement, complete]] as const)('passes the exact reviewed input to the validating service and refreshes confirmed state', async (action, call) => {
  const input = { assignmentId: id, requestId, expectedUpdatedAt: stamp }; call.mockResolvedValue({ status: 'saved', data: assignment });
  expect(await action(input)).toEqual({ status: 'saved', data: assignment }); expect(call).toHaveBeenCalledExactlyOnceWith(input);
  expect(revalidate).toHaveBeenCalledWith('/admin/placement', 'page'); expect(revalidate).toHaveBeenCalledWith('/admin/enrolments/[enrolmentId]', 'page');
});
it('refreshes delivery bookkeeping even for a confirmed failed delivery', async () => {
  send.mockResolvedValue({ status: 'sent', data: { assignmentId: id, delivery: 'failed' } }); await sendExamLink({ requestId }); expect(revalidate).toHaveBeenCalledWith('/admin/placement', 'page');
});
it.each(['invalid', 'conflict', 'uncertain', 'expired', 'refused', 'not-found', 'rate-limited'])('does not invalidate on %s', async status => {
  assign.mockResolvedValue({ status }); expect(await assignPlacement({ requestId })).toEqual({ status }); expect(revalidate).not.toHaveBeenCalled();
});
