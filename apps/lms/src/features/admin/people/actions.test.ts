import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const call = vi.fn(), revalidate = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidate(...args) }));
vi.mock('./service', () => ({ createPeopleService: () => ({ profile: call, grant: call, revoke: call, linkGuardian: call, revokeGuardian: call, recordConsent: call }) }));
import { saveLearnerProfile, grantTutor, revokeTutor, linkGuardian, revokeGuardian, recordConsent } from './actions';
beforeEach(() => vi.clearAllMocks());
describe('People actions', () => {
  it.each([saveLearnerProfile, grantTutor, revokeTutor, linkGuardian, revokeGuardian, recordConsent])('preserves the exact input for validation by the server service', async action => {
    const input = { personId: 'a'.repeat(24), requestId: 'same-request', expectedUpdatedAt: 'reviewed', reason: 'kept' };
    call.mockResolvedValue({ status: 'saved', data: {} });
    await action(input); expect(call).toHaveBeenCalledWith(input); expect(revalidate).toHaveBeenCalledExactlyOnceWith('/admin/people', 'page');
  });
  it('invalidates the confirmed learner family/history tree after a family write', async () => {
    const id = 'a'.repeat(24); call.mockResolvedValue({ status: 'saved', data: { student: { documentId: id } } });
    await recordConsent({ requestId: 'same' }); expect(revalidate).toHaveBeenCalledWith(`/admin/people/${id}`, 'layout');
  });
  it.each(['uncertain', 'conflict', 'invalid', 'refused', 'not-found', 'expired'])('does not revalidate or claim success after %s', async status => {
    call.mockResolvedValue({ status }); expect(await grantTutor({ requestId: 'same' })).toEqual({ status }); expect(revalidate).not.toHaveBeenCalled();
  });
});
