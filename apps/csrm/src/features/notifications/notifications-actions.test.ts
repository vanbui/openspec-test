import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Phase 19.1 (D-02, D-03, D-19; T-19.1-26): the notification centre's Server Actions. An action is a public POST, so each
 * validates its input with a closed schema before anything is read, reads the session, calls only the typed service and
 * returns the data or the failure's status alone, because the hooks choose family T's words by status (WD-01, WD-04).
 * None revalidates: a mark returns the exact unread count and its asOf, which the header adopts (UI-SPEC §6.1). The
 * service and the session are mocked: Strapi's scope and authorisation are proven in its own suite.
 */

const listNotifications = vi.hoisted(() => vi.fn());
const getNotificationSummary = vi.hoisted(() => vi.fn());
const markNotifications = vi.hoisted(() => vi.fn());
const revalidatePath = vi.hoisted(() => vi.fn());
const signedIn = vi.hoisted(() => ({ current: true }));

vi.mock('./notifications-service', () => ({ listNotifications, getNotificationSummary, markNotifications }));
vi.mock('next/cache', () => ({ revalidatePath, revalidateTag: revalidatePath, updateTag: revalidatePath, refresh: revalidatePath }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({
    current: async () => (signedIn.current ? { userId: 'user-1', displayName: 'Sam Analyst' } : null),
  }),
}));

const {
  getNotificationSummaryAction,
  listNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationsAction,
  undoMarkAllNotificationsAction,
} = await import('./notifications-actions');

const asOf = '2026-10-25T09:00:00.000Z';
const page = { items: [], pagination: { page: 1, pageSize: 10, pageCount: 0, total: 0 }, unread: 0, asOf };
const services = [listNotifications, getNotificationSummary, markNotifications];

beforeEach(() => {
  signedIn.current = true;
  listNotifications.mockResolvedValue({ data: page, error: null });
  getNotificationSummary.mockResolvedValue({ data: { unread: 3, asOf }, error: null });
  markNotifications.mockResolvedValue({ data: { changed: 1, markedAt: null, unread: 2, asOf }, error: null });
});

afterEach(() => {
  const revalidated = revalidatePath.mock.calls.length;
  for (const mock of [...services, revalidatePath]) mock.mockReset();
  expect(revalidated, 'no action revalidates').toBe(0);
});

describe('listNotificationsAction', () => {
  it('reads the latest ten through the typed service', async () => {
    await expect(listNotificationsAction({ view: 'all', page: 1, pageSize: 10 })).resolves.toEqual({ ok: true, data: page });
    expect(listNotifications).toHaveBeenCalledWith({ view: 'all', page: 1, pageSize: 10 });
    await listNotificationsAction({ view: 'unread', page: 10_000, pageSize: 50 });
    expect(listNotifications).toHaveBeenLastCalledWith({ view: 'unread', page: 10_000, pageSize: 50 });
  });

  it.each([
    ['a page size outside 10, 25 and 50', { view: 'all', page: 1, pageSize: 20 }],
    ['an extra key', { view: 'all', page: 1, pageSize: 10, recipient: 'someone-else' }],
    ['a non-object', 'view=all'],
    ['null', null],
    ['an unknown view', { view: 'read', page: 1, pageSize: 10 }],
    ['page 0', { view: 'all', page: 0, pageSize: 10 }],
    ['page 10,001', { view: 'all', page: 10_001, pageSize: 10 }],
    ['a fractional page', { view: 'all', page: 1.5, pageSize: 10 }],
  ])('refuses %s without calling the service', async (_case, input) => {
    await expect(listNotificationsAction(input)).resolves.toEqual({ ok: false, status: 400 });
    expect(listNotifications).not.toHaveBeenCalled();
  });

  it('returns a refused or failed read’s status alone, with no words of its own', async () => {
    listNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Forbidden', status: 403 } });
    await expect(listNotificationsAction({ view: 'all', page: 1, pageSize: 10 })).resolves.toEqual({ ok: false, status: 403 });
    listNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Unavailable', status: 503 } });
    await expect(listNotificationsAction({ view: 'all', page: 1, pageSize: 10 })).resolves.toEqual({ ok: false, status: 503 });
    listNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Network' } });
    await expect(listNotificationsAction({ view: 'all', page: 1, pageSize: 10 })).resolves.toEqual({ ok: false, status: null });
  });

  it('reads nothing without a session', async () => {
    signedIn.current = false;
    await expect(listNotificationsAction({ view: 'all', page: 1, pageSize: 10 })).resolves.toEqual({ ok: false, status: 401 });
    expect(listNotifications).not.toHaveBeenCalled();
  });
});

describe('getNotificationSummaryAction', () => {
  it('reads the caller’s own unread count through the typed service', async () => {
    await expect(getNotificationSummaryAction()).resolves.toEqual({ ok: true, data: { unread: 3, asOf } });
    expect(getNotificationSummary).toHaveBeenCalledTimes(1);
  });

  it('returns the failure’s status and reads nothing without a session', async () => {
    getNotificationSummary.mockResolvedValueOnce({ data: null, error: { message: 'Forbidden', status: 403 } });
    await expect(getNotificationSummaryAction()).resolves.toEqual({ ok: false, status: 403 });
    signedIn.current = false;
    await expect(getNotificationSummaryAction()).resolves.toMatchObject({ ok: false, status: 401 });
    expect(getNotificationSummary).toHaveBeenCalledTimes(1);
  });
});

describe('markNotificationsAction', () => {
  it('marks the named notifications through the typed service and returns the exact count', async () => {
    await expect(markNotificationsAction({ ids: ['n1'], read: true })).resolves.toEqual({ ok: true, data: { changed: 1, markedAt: null, unread: 2, asOf } });
    expect(markNotifications).toHaveBeenCalledWith({ ids: ['n1'], read: true });
    const fifty = Array.from({ length: 50 }, (_, index) => `n${index}`);
    await markNotificationsAction({ ids: fifty, read: false });
    expect(markNotifications).toHaveBeenLastCalledWith({ ids: fifty, read: false });
  });

  it.each([
    ['no ids', { ids: [], read: true }],
    ['51 ids', { ids: Array.from({ length: 51 }, (_, index) => `n${index}`), read: true }],
    ['a repeated id', { ids: ['n1', 'n1'], read: true }],
    ['an empty id', { ids: [''], read: true }],
    ['a 256-character id', { ids: ['n'.repeat(256)], read: true }],
    ['a read that is not a boolean', { ids: ['n1'], read: 'yes' }],
    ['an extra key', { ids: ['n1'], read: true, recipient: 'someone-else' }],
    ['the all form, which no action here sends', { all: true, asOf }],
    ['a non-object', ['n1']],
  ])('refuses %s without calling the service', async (_case, input) => {
    await expect(markNotificationsAction(input)).resolves.toMatchObject({ ok: false, status: 400 });
    expect(markNotifications).not.toHaveBeenCalled();
  });

  it('returns a failed mark’s status alone, a 403 and a 404 included', async () => {
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Unavailable', status: 500 } });
    await expect(markNotificationsAction({ ids: ['n1'], read: true })).resolves.toEqual({ ok: false, status: 500 });
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Unavailable', status: 500 } });
    await expect(markNotificationsAction({ ids: ['n1'], read: false })).resolves.toEqual({ ok: false, status: 500 });
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Not found', status: 404 } });
    await expect(markNotificationsAction({ ids: ['n1'], read: true })).resolves.toEqual({ ok: false, status: 404 });
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Forbidden', status: 403 } });
    await expect(markNotificationsAction({ ids: ['n1'], read: true })).resolves.toEqual({ ok: false, status: 403 });
  });

  it('marks nothing without a session', async () => {
    signedIn.current = false;
    await expect(markNotificationsAction({ ids: ['n1'], read: true })).resolves.toMatchObject({ ok: false, status: 401 });
    expect(markNotifications).not.toHaveBeenCalled();
  });
});

/* D-19 (19.1-09): Mark all as read is bounded by the asOf of the view the person saw; its Undo names that mark's read time. */
const markedAt = '2026-10-25T09:00:07.000Z';

describe('markAllNotificationsReadAction', () => {
  it('marks every unread notification up to the view’s asOf and returns what changed with its read time', async () => {
    markNotifications.mockResolvedValueOnce({ data: { changed: 3, markedAt, unread: 0, asOf: markedAt }, error: null });
    await expect(markAllNotificationsReadAction({ asOf })).resolves.toEqual({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } });
    expect(markNotifications).toHaveBeenCalledWith({ all: true, asOf });
  });

  it.each([
    ['a value that is not an ISO instant', { asOf: 'yesterday' }],
    ['a date without a time', { asOf: '2026-10-25' }],
    ['an extra key', { asOf, recipient: 'someone-else' }],
    ['ids beside the bound', { asOf, ids: ['n1'] }],
    ['no bound', {}],
    ['a non-object', asOf],
  ])('refuses %s without calling the service', async (_case, input) => {
    await expect(markAllNotificationsReadAction(input)).resolves.toEqual({ ok: false, status: 400 });
    expect(markNotifications).not.toHaveBeenCalled();
  });

  it('returns a failure’s status alone, a 403 included, and marks nothing without a session', async () => {
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Unavailable', status: 503 } });
    await expect(markAllNotificationsReadAction({ asOf })).resolves.toEqual({ ok: false, status: 503 });
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Forbidden', status: 403 } });
    await expect(markAllNotificationsReadAction({ asOf })).resolves.toEqual({ ok: false, status: 403 });
    signedIn.current = false;
    await expect(markAllNotificationsReadAction({ asOf })).resolves.toMatchObject({ ok: false, status: 401 });
    expect(markNotifications).toHaveBeenCalledTimes(2);
  });
});

describe('undoMarkAllNotificationsAction', () => {
  it('marks unread exactly what that Mark all as read marked, by its read time', async () => {
    markNotifications.mockResolvedValueOnce({ data: { changed: 3, markedAt: null, unread: 3, asOf: '2026-10-25T09:00:09.000Z' }, error: null });
    await expect(undoMarkAllNotificationsAction({ markedAt })).resolves.toEqual({ ok: true, data: { changed: 3, markedAt: null, unread: 3, asOf: '2026-10-25T09:00:09.000Z' } });
    expect(markNotifications).toHaveBeenCalledWith({ undo: true, markedAt });
  });

  it.each([
    ['a value that is not an ISO instant', { markedAt: 'just now' }],
    ['a null read time', { markedAt: null }],
    ['an extra key', { markedAt, recipient: 'someone-else' }],
    ['the bound of a Mark all as read instead', { asOf }],
    ['a non-object', markedAt],
  ])('refuses %s without calling the service', async (_case, input) => {
    await expect(undoMarkAllNotificationsAction(input)).resolves.toEqual({ ok: false, status: 400 });
    expect(markNotifications).not.toHaveBeenCalled();
  });

  it('returns a failure’s status alone, a 403 included, and changes nothing without a session', async () => {
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Unavailable', status: 500 } });
    await expect(undoMarkAllNotificationsAction({ markedAt })).resolves.toEqual({ ok: false, status: 500 });
    markNotifications.mockResolvedValueOnce({ data: null, error: { message: 'Forbidden', status: 403 } });
    await expect(undoMarkAllNotificationsAction({ markedAt })).resolves.toEqual({ ok: false, status: 403 });
    signedIn.current = false;
    await expect(undoMarkAllNotificationsAction({ markedAt })).resolves.toMatchObject({ ok: false, status: 401 });
    expect(markNotifications).toHaveBeenCalledTimes(2);
  });
});

describe('the module', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/features/notifications/notifications-actions.ts'), 'utf8');

  it('is a Server Action module that never revalidates and never fetches directly', () => {
    expect(source.startsWith("'use server';")).toBe(true);
    expect(source).not.toContain('revalidatePath');
    expect(source).not.toContain('fetch(');
  });
});
