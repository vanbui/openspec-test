import { beforeEach, describe, expect, it, vi } from 'vitest';
const create = vi.fn(), update = vi.fn(), setTutors = vi.fn(), tutorCandidates = vi.fn(), revalidate = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidate(...args) }));
vi.mock('./service', () => ({ createClassService: () => ({ create, update, setTutors, tutorCandidates }) }));
import { createClass, updateClass, setClassTutors, getTutorCandidates } from './actions';
import { row, fields, requestId } from './test-data';
beforeEach(() => vi.clearAllMocks());
describe('Class actions', () => {
  it.each([[createClass, create], [updateClass, update], [setClassTutors, setTutors]] as const)('preserves exact inputs for server validation and invalidates confirmed saved data', async (action, call) => {
    const input = { ...fields, requestId }; call.mockResolvedValue({ status: 'saved', data: row });
    expect(await action(input)).toEqual({ status: 'saved', data: row }); expect(call).toHaveBeenCalledExactlyOnceWith(input);
    expect(revalidate).toHaveBeenCalledWith('/admin/classes', 'page'); expect(revalidate).toHaveBeenCalledWith(`/admin/classes/${row.documentId}`, 'page');
  });
  it.each(['invalid', 'conflict', 'uncertain', 'expired', 'refused', 'not-found', 'rate-limited'])('does not invalidate for %s', async status => {
    create.mockResolvedValue({ status }); expect(await createClass({ requestId })).toEqual({ status }); expect(revalidate).not.toHaveBeenCalled();
  });
});

it('validates bounded Tutor reference queries before using the service', async () => {
  expect(await getTutorCandidates({ page: 0, pageSize: 500 })).toEqual({ status: 'not-found' }); expect(tutorCandidates).not.toHaveBeenCalled();
  tutorCandidates.mockResolvedValue({ status: 'available', data: [] }); await getTutorCandidates({ page: 2, pageSize: 25, q: 'Tutor' });
  expect(tutorCandidates).toHaveBeenCalledWith({ page: 2, pageSize: 25, q: 'Tutor' });
});
