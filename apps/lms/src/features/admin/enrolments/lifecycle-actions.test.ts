import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const write = vi.fn(), revalidate = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidate(...args) }));
vi.mock('./service', () => ({ createAdminEnrolmentService: () => ({ place: write, bookTrial: write, completeTrial: write, withdraw: write, reenrol: write, transfer: write, passwordSetup: write }) }));
import { placeEnrolment, bookTrial, completeTrial, withdrawEnrolment, reenrolEnrolment, transferEnrolment, sendPasswordSetup } from './actions';
beforeEach(() => { vi.clearAllMocks(); });
describe('lifecycle server actions', () => {
  it.each([placeEnrolment, bookTrial, completeTrial, withdrawEnrolment, reenrolEnrolment, transferEnrolment])('refreshes queue and Home only after a confirmed lifecycle write', async action => {
    const input = { requestId: 'reviewed-identity' };
    write.mockResolvedValueOnce({ status: 'uncertain' });
    expect(await action(input)).toEqual({ status: 'uncertain' });
    expect(revalidate).not.toHaveBeenCalled();
    const result = { status: 'saved', data: { enrolment: {}, successor: null, eventIds: [] } };
    write.mockResolvedValueOnce(result);
    expect(await action(input)).toBe(result);
    expect(write).toHaveBeenLastCalledWith(input);
    expect(revalidate.mock.calls).toEqual([['/admin/enrolments', 'layout'], ['/dashboard']]);
  });
  it('password delivery alone never claims a changed decision or contact queue', async () => {
    const result = { status: 'password-saved', data: { passwordSetup: 'failed' } };
    write.mockResolvedValue(result);
    expect(await sendPasswordSetup({})).toBe(result);
    expect(revalidate).not.toHaveBeenCalled();
  });
});
