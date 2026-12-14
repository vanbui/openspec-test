import { beforeEach, expect, it, vi } from 'vitest';
const write = vi.fn(), revalidate = vi.fn(), sessions = vi.fn(), detail = vi.fn(), correctRoll = vi.fn(), roll = vi.fn();
vi.mock('../classes/service', () => ({ createClassService: () => ({ detail }) }));
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidate(...args) }));
vi.mock('./service', () => ({ createAdminTimetableService: () => ({ write, sessions, correctRoll, roll }) }));
import { cancelSession, generateSessions, moveSession, bookMakeUp, readGenerationClass, reloadReviewedSession } from './actions';
const common = { expectedUpdatedAt: '2026-12-09T00:00:00.000Z', requestId: '11111111-1111-4111-8111-111111111111', reason: 'Reviewed.' };
beforeEach(() => vi.clearAllMocks());
it('validates every server action before service admission', async () => {
  for (const action of [cancelSession, generateSessions, moveSession, bookMakeUp]) expect((await action({})).status).toBe('invalid');
  expect(write).not.toHaveBeenCalled(); expect(revalidate).not.toHaveBeenCalled();
});
it('retains exact identity/version and invalidates only on confirmed truth', async () => {
  const input = { ...common, sessionId: 'a'.repeat(24), changeNote: 'Shown to class.' };
  for (const status of ['uncertain', 'conflict', 'refused', 'expired']) { write.mockResolvedValue({ status }); expect((await cancelSession(input)).status).toBe(status); }
  expect(revalidate).not.toHaveBeenCalled();
  write.mockResolvedValue({ status: 'saved', data: {} }); await cancelSession(input);
  expect(write).toHaveBeenLastCalledWith('cancel', input); expect(revalidate).toHaveBeenCalledExactlyOnceWith('/admin/timetable', 'page');
});

it('validates review reloads and uses a bounded read with the actual session identity', async () => {
  expect(await readGenerationClass('bad')).toEqual({ status: 'not-found' }); expect(detail).not.toHaveBeenCalled();
  detail.mockResolvedValue({ status: 'available', data: { documentId: 'a'.repeat(24) } });
  await readGenerationClass('a'.repeat(24)); expect(detail).toHaveBeenCalledWith('a'.repeat(24));
  expect(await reloadReviewedSession({ sessionId: 'bad' })).toEqual({ status: 'not-found' }); expect(sessions).not.toHaveBeenCalled();
  const row = { documentId: 'b'.repeat(24), updatedAt: common.expectedUpdatedAt };
  sessions.mockResolvedValue({ status: 'available', data: [row] });
  expect(await reloadReviewedSession({ sessionId: row.documentId, classId: 'a'.repeat(24), date: '2026-12-09' })).toEqual({ status: 'available', data: row });
  expect(sessions).toHaveBeenCalledWith({ from: '2026-11-18', to: '2026-12-30', classId: 'a'.repeat(24) });
});

import { correctSessionRoll, reloadSessionRoll } from './actions';
import { correctionFixture, rollSessionId } from './roll-fixture.test-data';
it('validates whole-roll corrections and reload ids before service admission', async () => {
  expect((await correctSessionRoll({ ...correctionFixture, entries: [] })).status).toBe('invalid');
  expect(await reloadSessionRoll('bad')).toEqual({ status: 'not-found' }); expect(correctRoll).not.toHaveBeenCalled(); expect(roll).not.toHaveBeenCalled();
});
it('preserves roll null/version/requestId and revalidates only server-confirmed corrections', async () => {
  for (const status of ['uncertain', 'conflict', 'refused', 'expired', 'invalid']) { correctRoll.mockResolvedValue({ status }); expect((await correctSessionRoll(correctionFixture)).status).toBe(status); }
  expect(revalidate).not.toHaveBeenCalled();
  correctRoll.mockResolvedValue({ status: 'saved', data: {} }); await correctSessionRoll(correctionFixture);
  expect(correctRoll).toHaveBeenLastCalledWith(correctionFixture); expect(revalidate).toHaveBeenCalledExactlyOnceWith(`/admin/timetable/sessions/${rollSessionId}/roll`, 'page');
  roll.mockResolvedValue({ status: 'available', data: {} }); await reloadSessionRoll(rollSessionId); expect(roll).toHaveBeenCalledWith(rollSessionId);
});
