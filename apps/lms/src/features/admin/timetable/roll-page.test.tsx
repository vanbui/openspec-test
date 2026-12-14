import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('server-only', () => ({}));
const roll = vi.fn(), list = vi.fn(), access = vi.fn(), session = vi.fn();
vi.mock('./service', () => ({ createAdminTimetableService: () => ({ roll }) }));
vi.mock('../people/service', () => ({ createPeopleService: () => ({ list }) }));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: () => access() }));
vi.mock('@/lib/auth/session-adapter', () => ({ currentSession: () => session() }));
vi.mock('./roll-form', () => ({ AdminRollForm: ({ selfId, canCorrect }: { selfId?: string; canCorrect: boolean }) => <p>Roll controls: {canCorrect ? 'write' : 'read'}; own: {selfId ?? 'unknown'}</p> }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), notFound: () => { throw new Error('document-404'); }, redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
import Page from '@/app/(protected)/admin/timetable/sessions/[sessionId]/roll/page';
import { AdminRollPageData, knownRollSelfId } from './roll-page-data';
import { rollCapability } from './schema';
import { rollFixture, rollSessionId, learnerId } from './roll-fixture.test-data';
beforeEach(() => {
  vi.clearAllMocks(); roll.mockResolvedValue({ status: 'available', data: rollFixture }); session.mockResolvedValue({ email: 'self@example.test' });
  list.mockResolvedValue({ status: 'available', data: { data: [{ email: 'self@example.test', documentId: learnerId }] } });
  access.mockResolvedValue({ status: 'available', access: { displayName: 'Admin', functions: [{ name: 'Timetable', menuPath: 'Admin:Timetable' }], operations: [rollCapability('read').operation, rollCapability('correct').operation] } });
});
it('validates route ids before reads and preserves missing-roll 404', async () => {
  await expect(Page({ params: Promise.resolve({ sessionId: 'bad' }) })).rejects.toThrow('document-404'); expect(roll).not.toHaveBeenCalled();
  roll.mockResolvedValue({ status: 'not-found' }); await expect(AdminRollPageData({ sessionId: rollSessionId })).rejects.toThrow('document-404');
});
it('renders class/session facts and known own identity without family/export links', async () => {
  render(await AdminRollPageData({ sessionId: rollSessionId }));
  expect(screen.getByRole('heading', { name: 'Correct roll' })).toBeVisible(); expect(screen.getByRole('heading', { name: 'Mathematics' })).toBeVisible();
  expect(screen.getByText('Scheduled · Regular')).toBeVisible(); expect(screen.getByText(/Australia\/Sydney/)).toBeVisible();
  expect(screen.getByText(`Roll controls: write; own: ${learnerId}`)).toBeVisible(); expect(screen.queryByRole('link', { name: /family|export/i })).toBeNull();
});
it('independently gates correction and never guesses own identity by display name', async () => {
  list.mockResolvedValue({ status: 'refused' }); expect(await knownRollSelfId()).toBeUndefined();
  list.mockResolvedValue({ status: 'available', data: { data: [{ email: 'another@example.test', documentId: learnerId, displayName: 'Admin' }] } }); expect(await knownRollSelfId()).toBeUndefined();
  access.mockResolvedValue({ status: 'available', access: { displayName: 'Admin', functions: [{ name: 'Timetable', menuPath: 'Admin:Timetable' }], operations: [rollCapability('read').operation] } });
  render(await AdminRollPageData({ sessionId: rollSessionId })); expect(screen.getByText('Roll controls: read; own: unknown')).toBeVisible();
});
it('renders refused and failed reads without exposing session facts and redirects expired sessions', async () => {
  roll.mockResolvedValue({ status: 'refused' }); render(await AdminRollPageData({ sessionId: rollSessionId })); expect(screen.getByRole('heading', { name: 'Access unavailable' })).toBeVisible(); expect(screen.queryByText('Mathematics')).toBeNull();
  roll.mockResolvedValue({ status: 'expired' }); await expect(AdminRollPageData({ sessionId: rollSessionId })).rejects.toThrow('redirect:/sign-in');
});
