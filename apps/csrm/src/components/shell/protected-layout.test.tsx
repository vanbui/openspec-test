import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  current: vi.fn(),
  granted: vi.fn(),
  loadNavigationCounts: vi.fn(),
  getNotificationSummary: vi.fn(),
  shellProps: [] as Array<{ notificationSummary?: Promise<unknown> }>,
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth/development-session-adapter', () => ({ getSessionAdapter: () => ({
  current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }),
}) }));
vi.mock('@/lib/auth/development-runtime', () => ({ resolveSessionRuntimeMode: () => 'development' }));
vi.mock('@/lib/time/viewer-time-zone', () => ({ readViewerTimeZone: async () => null }));
vi.mock('./app-shell', () => ({ AppShell: ({ children, ...props }: { children: ReactNode; notificationSummary?: Promise<unknown> }) => {
  mocks.shellProps.push(props);
  return <main>{children}</main>;
} }));
vi.mock('./navigation-counts', () => ({ loadNavigationCounts: mocks.loadNavigationCounts }));
vi.mock('@/features/notifications/notifications-service', () => ({ getNotificationSummary: mocks.getNotificationSummary }));

import ProtectedLayout from '../../../app/(app)/layout';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.shellProps.length = 0;
  mocks.current.mockResolvedValue({ displayName: 'Development user', developmentRole: 'Requestor' });
  mocks.granted.mockResolvedValue(new Set());
});

it('offers sign-in recovery when the entire protected shell is refused, without claiming Home is available', async () => {
  render(await ProtectedLayout({ children: <p>Protected work</p> }));
  expect(screen.getByRole('alert')).toHaveTextContent('Your access is unavailable. Return to sign in and try again. If the problem continues, contact your administrator.');
  expect(screen.getByRole('link', { name: 'Return to sign in' })).toHaveAttribute('href', '/sign-in');
  expect(screen.queryByRole('link', { name: 'Go to Home' })).not.toBeInTheDocument();
  expect(screen.queryByText('Protected work')).not.toBeInTheDocument();
  expect(mocks.loadNavigationCounts).not.toHaveBeenCalled();
  expect(mocks.getNotificationSummary).not.toHaveBeenCalled();
  await expect(mocks.shellProps.at(-1)?.notificationSummary).resolves.toBeNull();
});

it('stays dynamic and withholds protected children while current access is pending, then refuses', async () => {
  const { dynamic } = await import('../../../app/(app)/layout');
  expect(dynamic).toBe('force-dynamic');
  let resolve!: (granted: Set<string>) => void;
  mocks.current.mockResolvedValue({ displayName: 'Existing session', identityKey: 'same-person' });
  mocks.granted.mockReturnValue(new Promise<Set<string>>((done) => { resolve = done; }));
  let settled = false;
  const rendering = ProtectedLayout({ children: <p>Private assessment details</p> }).then((element) => { settled = true; return element; });
  await vi.waitFor(() => expect(mocks.granted).toHaveBeenCalledOnce());
  expect(settled).toBe(false);
  expect(screen.queryByText('Private assessment details')).not.toBeInTheDocument();
  expect(mocks.getNotificationSummary).not.toHaveBeenCalled();
  resolve(new Set());
  render(await rendering);
  expect(screen.getByRole('heading', { name: 'You don’t have access to this area' })).toBeVisible();
  expect(screen.queryByText('Private assessment details')).not.toBeInTheDocument();
  expect(mocks.loadNavigationCounts).not.toHaveBeenCalled();
  expect(mocks.getNotificationSummary).not.toHaveBeenCalled();
});

/*
 * Phase 19.1 (D-25, D-37): with notification:read the layout starts the unread summary once and never awaits it, so the
 * page renders while the read is still in flight; without the capability it starts no read and hands the shell a
 * summary of null. A failed read becomes null too, so the header shows no count.
 */
it('starts the unread summary once without awaiting it, and renders its children while the read never settles', async () => {
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read', 'notification:read']));
  mocks.getNotificationSummary.mockReturnValue(new Promise(() => {}));

  render(await ProtectedLayout({ children: <p>Protected work</p> }));

  expect(screen.getByText('Protected work')).toBeInTheDocument();
  expect(mocks.getNotificationSummary).toHaveBeenCalledOnce();
  expect(mocks.shellProps.at(-1)?.notificationSummary).toBeInstanceOf(Promise);
});

it('hands the shell the summary Strapi returned, and null when the read fails', async () => {
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read', 'notification:read']));
  mocks.getNotificationSummary.mockResolvedValueOnce({ data: { unread: 4, asOf: '2026-10-25T09:00:00.000Z' }, error: null });
  render(await ProtectedLayout({ children: <p>Protected work</p> }));
  await expect(mocks.shellProps.at(-1)?.notificationSummary).resolves.toEqual({ unread: 4, asOf: '2026-10-25T09:00:00.000Z' });

  mocks.getNotificationSummary.mockResolvedValueOnce({ data: null, error: { message: 'refused', status: 403 } });
  render(await ProtectedLayout({ children: <p>Protected work</p> }));
  await expect(mocks.shellProps.at(-1)?.notificationSummary).resolves.toBeNull();

  mocks.getNotificationSummary.mockRejectedValueOnce(new Error('unreachable'));
  render(await ProtectedLayout({ children: <p>Protected work</p> }));
  await expect(mocks.shellProps.at(-1)?.notificationSummary).resolves.toBeNull();
});

/*
 * UI-12: the refused shell renders the same control, so it starts the same summary, and the control behaves the same
 * wherever it renders. Strapi still decides the read.
 */
it('starts the unread summary in the refused shell too, for a viewer who holds notification:read', async () => {
  mocks.granted.mockResolvedValue(new Set(['notification:read']));
  mocks.getNotificationSummary.mockResolvedValueOnce({ data: { unread: 2, asOf: '2026-10-25T09:00:00.000Z' }, error: null });

  render(await ProtectedLayout({ children: <p>Protected work</p> }));

  expect(screen.getByRole('alert')).toHaveTextContent('Your access is unavailable.');
  expect(screen.queryByText('Protected work')).not.toBeInTheDocument();
  expect(mocks.loadNavigationCounts).not.toHaveBeenCalled();
  expect(mocks.getNotificationSummary).toHaveBeenCalledOnce();
  await expect(mocks.shellProps.at(-1)?.notificationSummary).resolves.toEqual({ unread: 2, asOf: '2026-10-25T09:00:00.000Z' });
});

it('never reads the summary without notification:read, and hands the shell a summary of null', async () => {
  mocks.granted.mockResolvedValue(new Set(['assessment-request:read']));

  render(await ProtectedLayout({ children: <p>Protected work</p> }));

  expect(screen.getByText('Protected work')).toBeInTheDocument();
  expect(mocks.getNotificationSummary).not.toHaveBeenCalled();
  await expect(mocks.shellProps.at(-1)?.notificationSummary).resolves.toBeNull();
});
