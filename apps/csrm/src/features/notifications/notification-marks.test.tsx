/** @vitest-environment jsdom */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Suspense, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationCount, notificationCountStore, unseededNotificationCount, useNotificationCount } from './notification-count';
import type { NotificationItem, NotificationListPage } from './notifications-domain';

/*
 * Phase 19.1 (D-19, D-29; UI-SPEC §6.1, §6.2; UI-D18): the marks the panel and the Notifications page share. Mark all as
 * read applies read to every unread item shown and lowers the one count at once, then confirms with the X-14 toast and
 * its Undo, or reverts everything with T3; Undo marks unread exactly what that mark marked, by its read time, or keeps
 * them read with T4. A single mark changes the item and the count at once, confirms in a polite status, and reverts with
 * T1 or T2, or removes the item with T6 when the server no longer finds it. The Server Actions and the toasts are mocked.
 */

const markAllNotificationsReadAction = vi.hoisted(() => vi.fn());
const undoMarkAllNotificationsAction = vi.hoisted(() => vi.fn());
const markNotificationsAction = vi.hoisted(() => vi.fn());
const getNotificationSummaryAction = vi.hoisted(() => vi.fn());
const listNotificationsAction = vi.hoisted(() => vi.fn());
const successToast = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() }));
const refresh = vi.hoisted(() => vi.fn());

vi.mock('./notifications-actions', () => ({
  markAllNotificationsReadAction,
  undoMarkAllNotificationsAction,
  markNotificationsAction,
  getNotificationSummaryAction,
  listNotificationsAction,
}));
vi.mock('@/components/ui/success-toast', () => ({ successToast }));
vi.mock('sonner', () => ({ toast }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }), usePathname: () => '/app' }));

const { useMarkAllWithUndo, useMarkNotification } = await import('./notification-marks');

const t0 = '2026-10-25T09:00:00.000Z';
const markedAt = '2026-10-25T09:00:05.000Z';
const t2 = '2026-10-25T09:00:10.000Z';
const t3 = '2026-10-25T09:00:15.000Z';

/** The visible list's query, which the hook reads again after a successful Undo (WD-08). */
const visible = { view: 'all', page: 1, pageSize: 25 } as const;

function notification(index: number, readAt: string | null): NotificationItem {
  return {
    documentId: `n${index}`,
    kind: 'note-added',
    notifiedAt: `2026-10-25T08:5${index}:00.000Z`,
    readAt,
    sentence: `Bob Doe added a note to RAR-2026-00${index} · Customer portal ${index}`,
    recordNumber: `RAR-2026-00${index}`,
    recordTitle: `Customer portal ${index}`,
    destination: `/app/requests/r${index}#note-x${index}`,
  };
}

const threeUnreadTwoRead = [notification(0, null), notification(1, null), notification(2, null), notification(3, t0), notification(4, t0)];

/** A promise the test settles when it chooses, to see what shows before the server answers. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function applyRead(items: NotificationItem[], ids: readonly string[], read: boolean): NotificationItem[] {
  return items.map((item) => (ids.includes(item.documentId) ? { ...item, readAt: read ? markedAt : null } : item));
}

function MarkAllHarness({ initial }: { initial: NotificationItem[] }) {
  const [items, setItems] = useState(initial);
  const { shown } = useNotificationCount();
  const { markAll } = useMarkAllWithUndo({
    items,
    asOf: t0,
    query: visible,
    onApplied: (ids, read) => setItems((current) => applyRead(current, ids, read)),
    onReread: (page: NotificationListPage) => setItems(page.items),
  });
  return (
    <>
      <ul aria-label="Shown">
        {items.map((item) => <li data-read={item.readAt !== null} key={item.documentId}>{item.documentId}</li>)}
      </ul>
      <output data-testid="count">{shown ?? 'none'}</output>
      <button onClick={markAll} type="button">Mark all as read</button>
    </>
  );
}

const count = () => screen.getByTestId('count').textContent;
const unreadShown = () => within(screen.getByRole('list', { name: 'Shown' })).getAllByRole('listitem')
  .filter((item) => item.getAttribute('data-read') === 'false')
  .map((item) => item.textContent);

/** UI-SPEC §6.2's T7: a 403 means the session's capabilities are stale, and a refresh re-renders the shell (WD-01). */
const T7 = ['You don’t have access to notifications', {
  description: 'Refresh the page to see what you can open.',
  duration: Infinity,
  action: expect.objectContaining({ label: 'Refresh page' }),
}] as const;

/** Lets a re-read's module load and its mocked action settle. */
const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
});

/** The toast's action, as Sonner would run it on a click. */
function runToastAction(options: { action?: { label: string; onClick: (event: unknown) => void } } | undefined) {
  act(() => options?.action?.onClick(new MouseEvent('click')));
}

beforeEach(() => {
  act(() => notificationCountStore.dispatch({ type: 'reset' }));
  act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 3, asOf: t0 }));
  /* The visible list's read after a successful Undo (WD-08) keeps what is shown unless a test answers it. */
  listNotificationsAction.mockResolvedValue({ ok: false, status: 503 });
});

afterEach(() => {
  for (const mock of [markAllNotificationsReadAction, undoMarkAllNotificationsAction, markNotificationsAction, getNotificationSummaryAction, listNotificationsAction, successToast, toast.error, toast.info, toast.success, toast.dismiss, refresh]) {
    mock.mockReset();
  }
});

describe('useMarkAllWithUndo (UI-SPEC §6.1; D-19, D-29)', () => {
  it('shows every unread item read and the count 0 at once, bounded by the view’s asOf, then confirms the plural with Undo', async () => {
    const mark = deferred<unknown>();
    markAllNotificationsReadAction.mockReturnValue(mark.promise);
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);

    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));

    expect(markAllNotificationsReadAction).toHaveBeenCalledWith({ asOf: t0 });
    expect(unreadShown()).toEqual([]);
    expect(count()).toBe('0');
    expect(successToast).not.toHaveBeenCalled();

    await act(async () => mark.resolve({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } }));

    expect(successToast).toHaveBeenCalledTimes(1);
    expect(successToast).toHaveBeenCalledWith('Marked 3 notifications as read', { action: expect.objectContaining({ label: 'Undo' }) });
    expect(notificationCountStore.getSnapshot().state).toMatchObject({ unread: 0, asOf: markedAt, overlays: {} });
  });

  it('uses the singular for one', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt, unread: 0, asOf: markedAt } });
    act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 1, asOf: '2026-10-25T09:00:01.000Z' }));
    render(<MarkAllHarness initial={[notification(0, null), notification(3, t0)]} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    expect(successToast).toHaveBeenCalledWith('Marked 1 notification as read', { action: expect.objectContaining({ label: 'Undo' }) });
  });

  it('shows no toast when the server changed none (UI-D18)', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 0, markedAt: null, unread: 0, asOf: markedAt } });
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    expect(successToast).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(count()).toBe('0');
  });

  it('Undo shows the same items unread and the count back at once, sends the mark’s read time and confirms the plural', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } });
    const undo = deferred<unknown>();
    undoMarkAllNotificationsAction.mockReturnValue(undo.promise);
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    runToastAction(successToast.mock.calls[0]?.[1]);

    expect(undoMarkAllNotificationsAction).toHaveBeenCalledWith({ markedAt });
    expect(unreadShown()).toEqual(['n0', 'n1', 'n2']);
    expect(count()).toBe('3');

    await act(async () => undo.resolve({ ok: true, data: { changed: 3, markedAt: null, unread: 3, asOf: t2 } }));

    expect(successToast).toHaveBeenLastCalledWith('Marked 3 notifications as unread');
    expect(notificationCountStore.getSnapshot().state).toMatchObject({ unread: 3, asOf: t2, overlays: {} });
  });

  it('re-reads the visible list after a successful Undo, so each item shows the server’s read state (WD-08)', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } });
    const undo = deferred<unknown>();
    undoMarkAllNotificationsAction.mockReturnValue(undo.promise);
    /* n1 was marked unread and then read again by itself before Undo, so the server keeps it read with its own time. */
    const served = [notification(0, null), notification(1, '2026-10-25T09:00:07.000Z'), notification(2, null), notification(3, t0), notification(4, t0)];
    listNotificationsAction.mockResolvedValue({ ok: true, data: { items: served, pagination: { page: 1, pageSize: 25, pageCount: 1, total: 5 }, unread: 2, asOf: t3 } });
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    runToastAction(successToast.mock.calls[0]?.[1]);
    expect(listNotificationsAction, 'nothing is read before the server answers the Undo').not.toHaveBeenCalled();
    await act(async () => undo.resolve({ ok: true, data: { changed: 2, markedAt: null, unread: 2, asOf: t2 } }));

    await waitFor(() => expect(unreadShown()).toEqual(['n0', 'n2']));
    expect(listNotificationsAction).toHaveBeenCalledTimes(1);
    expect(listNotificationsAction).toHaveBeenCalledWith(visible);
    expect(count()).toBe('2');
    expect(notificationCountStore.getSnapshot().state).toMatchObject({ unread: 2, asOf: t3, overlays: {} });
  });

  it('reads nothing again after a failed Undo, and keeps what it shows when the re-read fails (WD-08)', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } });
    undoMarkAllNotificationsAction.mockResolvedValueOnce({ ok: false, status: 500 }).mockResolvedValueOnce({ ok: true, data: { changed: 3, markedAt: null, unread: 3, asOf: t2 } });
    listNotificationsAction.mockResolvedValue({ ok: false, status: 503 });
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    await act(async () => runToastAction(successToast.mock.calls[0]?.[1]));
    expect(listNotificationsAction).not.toHaveBeenCalled();

    await act(async () => runToastAction(toast.error.mock.calls[0]?.[1]));
    await waitFor(() => expect(listNotificationsAction).toHaveBeenCalledTimes(1));
    await settle();
    expect(unreadShown()).toEqual(['n0', 'n1', 'n2']);
    expect(count()).toBe('3');
    expect(toast.error, 'a failed re-read says nothing more').toHaveBeenCalledTimes(1);
  });

  it('uses the singular when Undo marks one unread', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt, unread: 0, asOf: markedAt } });
    undoMarkAllNotificationsAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt: null, unread: 1, asOf: t2 } });
    act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 1, asOf: '2026-10-25T09:00:01.000Z' }));
    render(<MarkAllHarness initial={[notification(0, null)]} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    await act(async () => runToastAction(successToast.mock.calls[0]?.[1]));

    expect(successToast).toHaveBeenLastCalledWith('Marked 1 notification as unread');
  });

  it('reverts every item and the count and shows T3 with Try again when the mark fails', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: false, status: 503 });
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    expect(unreadShown()).toEqual(['n0', 'n1', 'n2']);
    expect(count()).toBe('3');
    expect(successToast).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('We couldn’t mark your notifications as read', {
      description: 'Try again in a moment.',
      duration: Infinity,
      action: expect.objectContaining({ label: 'Try again' }),
    });
  });

  it('reverts when the mark cannot be sent at all', async () => {
    markAllNotificationsReadAction.mockRejectedValue(new Error('offline'));
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    expect(unreadShown()).toEqual(['n0', 'n1', 'n2']);
    expect(count()).toBe('3');
    expect(toast.error).toHaveBeenCalledWith('We couldn’t mark your notifications as read', expect.objectContaining({ duration: Infinity }));
  });

  it('reverts every item and the count and shows T7 with Refresh page when the mark is refused (403)', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: false, status: 403 });
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    expect(unreadShown()).toEqual(['n0', 'n1', 'n2']);
    expect(count()).toBe('3');
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(...T7);
    runToastAction(toast.error.mock.calls[0]?.[1]);
    expect(refresh, 'Refresh page re-renders the shell from the server’s word').toHaveBeenCalledTimes(1);
    expect(markAllNotificationsReadAction, 'nothing is sent again').toHaveBeenCalledTimes(1);
  });

  it('keeps them read and shows T7 with Refresh page when Undo is refused (403)', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } });
    undoMarkAllNotificationsAction.mockResolvedValue({ ok: false, status: 403 });
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    await act(async () => runToastAction(successToast.mock.calls[0]?.[1]));

    expect(unreadShown()).toEqual([]);
    expect(count()).toBe('0');
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(...T7);
    runToastAction(toast.error.mock.calls[0]?.[1]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(undoMarkAllNotificationsAction).toHaveBeenCalledTimes(1);
  });

  it('keeps them read and shows T4 with Try again when Undo fails', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } });
    undoMarkAllNotificationsAction.mockResolvedValue({ ok: false, status: 500 });
    render(<MarkAllHarness initial={threeUnreadTwoRead} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));

    await act(async () => runToastAction(successToast.mock.calls[0]?.[1]));

    expect(unreadShown()).toEqual([]);
    expect(count()).toBe('0');
    expect(successToast).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith('We couldn’t undo that', {
      description: 'Your notifications are still marked as read.',
      duration: Infinity,
      action: expect.objectContaining({ label: 'Try again' }),
    });
  });
});

function MarkHarness({ initial }: { initial: NotificationItem[] }) {
  const [items, setItems] = useState(initial);
  const { shown } = useNotificationCount();
  const { mark, status, isPending } = useMarkNotification({
    onApplied: (id, read) => setItems((current) => applyRead(current, [id], read)),
    onRemoved: (id) => setItems((current) => current.filter((item) => item.documentId !== id)),
  });
  return (
    <>
      {items.map((item) => (
        <button aria-busy={isPending(item.documentId)} key={item.documentId} onClick={() => mark(item, item.readAt === null)} type="button">
          {`${item.documentId} ${item.readAt === null ? 'unread' : 'read'}`}
        </button>
      ))}
      <p aria-live="polite" data-testid="status">{status}</p>
      <output data-testid="count">{shown ?? 'none'}</output>
    </>
  );
}

describe('useMarkNotification (UI-SPEC §6.1; UI-D18)', () => {
  it('shows the item read and the count lowered at once, busy until the server answers, then says Marked as read', async () => {
    const mark = deferred<unknown>();
    markNotificationsAction.mockReturnValue(mark.promise);
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    fireEvent.click(screen.getByRole('button', { name: 'n0 unread' }));

    expect(markNotificationsAction).toHaveBeenCalledWith({ ids: ['n0'], read: true });
    expect(screen.getByRole('button', { name: 'n0 read' })).toHaveAttribute('aria-busy', 'true');
    expect(count()).toBe('2');

    await act(async () => mark.resolve({ ok: true, data: { changed: 1, markedAt: null, unread: 2, asOf: t2 } }));

    expect(screen.getByRole('button', { name: 'n0 read' })).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByTestId('status')).toHaveTextContent('Marked as read');
    expect(notificationCountStore.getSnapshot().state).toMatchObject({ unread: 2, asOf: t2, overlays: {} });
    expect(toast.error).not.toHaveBeenCalled();
    expect(successToast).not.toHaveBeenCalled();
  });

  it('ignores a second activation while the item’s mark is in flight, and stays busy until the server answers (WD-06)', async () => {
    const mark = deferred<unknown>();
    markNotificationsAction.mockReturnValue(mark.promise);
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    fireEvent.click(screen.getByRole('button', { name: 'n0 unread' }));
    fireEvent.click(screen.getByRole('button', { name: 'n0 read' }));

    expect(markNotificationsAction, 'the second activation sends nothing').toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'n0 read' })).toHaveAttribute('aria-busy', 'true');
    expect(count()).toBe('2');

    await act(async () => mark.resolve({ ok: true, data: { changed: 1, markedAt: null, unread: 2, asOf: t2 } }));

    expect(screen.getByRole('button', { name: 'n0 read' })).toHaveAttribute('aria-busy', 'false');
    expect(screen.getByTestId('status')).toHaveTextContent('Marked as read');
    expect(count()).toBe('2');
    expect(markNotificationsAction).toHaveBeenCalledTimes(1);
  });

  it('marks a read item unread, raising the count, and says Marked as unread', async () => {
    markNotificationsAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt: null, unread: 4, asOf: t2 } });
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n3 read' })));

    expect(markNotificationsAction).toHaveBeenCalledWith({ ids: ['n3'], read: false });
    expect(screen.getByRole('button', { name: 'n3 unread' })).toBeInTheDocument();
    expect(screen.getByTestId('status')).toHaveTextContent('Marked as unread');
    expect(count()).toBe('4');
  });

  it('reverts the item and the count and shows T1 when a mark as read fails', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 500 });
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n1 unread' })));

    expect(screen.getByRole('button', { name: 'n1 unread' })).toHaveAttribute('aria-busy', 'false');
    expect(count()).toBe('3');
    expect(screen.getByTestId('status').textContent).toBe('');
    expect(toast.error).toHaveBeenCalledWith('We couldn’t mark this notification as read', {
      description: 'Try again in a moment.',
      duration: Infinity,
      action: expect.objectContaining({ label: 'Try again' }),
    });
  });

  it('reverts the item and the count and shows T7 with Refresh page when a mark is refused (403)', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 403 });
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n1 unread' })));

    expect(screen.getByRole('button', { name: 'n1 unread' })).toHaveAttribute('aria-busy', 'false');
    expect(count()).toBe('3');
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(...T7);
    runToastAction(toast.error.mock.calls[0]?.[1]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(markNotificationsAction).toHaveBeenCalledTimes(1);
  });

  it('reverts and shows T2 when a mark as unread fails', async () => {
    markNotificationsAction.mockRejectedValue(new Error('offline'));
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n4 read' })));

    expect(screen.getByRole('button', { name: 'n4 read' })).toBeInTheDocument();
    expect(count()).toBe('3');
    expect(toast.error).toHaveBeenCalledWith('We couldn’t mark this notification as unread', expect.objectContaining({ duration: Infinity }));
  });

  it('removes the item, says T6 and re-reads the count when the server no longer finds it', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
    getNotificationSummaryAction.mockResolvedValue({ ok: true, data: { unread: 2, asOf: t2 } });
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n2 unread' })));

    expect(screen.queryByRole('button', { name: /^n2 / })).toBeNull();
    expect(toast.info).toHaveBeenCalledWith('This notification is no longer available', {
      description: 'You can no longer open its record, so it has left your notifications.',
    });
    expect(toast.error).not.toHaveBeenCalled();
    await waitFor(() => expect(count()).toBe('2'));
    expect(getNotificationSummaryAction).toHaveBeenCalledTimes(1);
  });

  it('re-reads the count after T6 through the single flight: a second T6 while that read is in flight queues one more (WD-07)', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
    const first = deferred<unknown>();
    getNotificationSummaryAction.mockReturnValueOnce(first.promise).mockResolvedValue({ ok: true, data: { unread: 1, asOf: t2 } });
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n1 unread' })));
    await waitFor(() => expect(getNotificationSummaryAction).toHaveBeenCalledTimes(1));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n2 unread' })));
    await settle();
    expect(getNotificationSummaryAction, 'no read alongside the one in flight').toHaveBeenCalledTimes(1);

    await act(async () => first.resolve({ ok: true, data: { unread: 2, asOf: markedAt } }));
    await waitFor(() => expect(count()).toBe('1'));
    expect(getNotificationSummaryAction, 'exactly one more').toHaveBeenCalledTimes(2);
  });

  it('adopts nothing from T6’s count re-read once the person’s control has unmounted (WD-07)', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
    const read = deferred<unknown>();
    getNotificationSummaryAction.mockReturnValueOnce(read.promise);
    let bell!: ReturnType<typeof render>;
    await act(async () => {
      bell = render(<Suspense fallback={null}><NotificationCount part="name" summary={Promise.resolve({ unread: 3, asOf: t0 })} /></Suspense>);
    });
    render(<MarkHarness initial={threeUnreadTwoRead} />);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n1 unread' })));
    await waitFor(() => expect(getNotificationSummaryAction).toHaveBeenCalledTimes(1));
    bell.unmount();
    await act(async () => read.resolve({ ok: true, data: { unread: 9, asOf: t2 } }));
    await settle();

    expect(notificationCountStore.getSnapshot().state).toEqual(unseededNotificationCount);
  });
});

/*
 * WD-03: the development role switch changes the person without a reload, and the Toaster lives in the root layout, so
 * the previous person's toasts (Try again, Undo, T7's Refresh page) are dismissed when their control unmounts, and none
 * acts under the next person's session.
 */
describe('the notification toasts and a change of person (WD-03)', () => {
  it('dismisses the previous person’s Try again, Undo and Refresh page toasts when their control unmounts', async () => {
    toast.error.mockReturnValueOnce('toast-t3').mockReturnValueOnce('toast-t1').mockReturnValueOnce('toast-t7');
    successToast.mockReturnValueOnce('toast-undo');
    markAllNotificationsReadAction
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, data: { changed: 3, markedAt, unread: 0, asOf: markedAt } });
    markNotificationsAction.mockResolvedValueOnce({ ok: false, status: 500 }).mockResolvedValueOnce({ ok: false, status: 403 });
    let bell!: ReturnType<typeof render>;
    await act(async () => {
      bell = render(<Suspense fallback={null}><NotificationCount part="name" summary={Promise.resolve({ unread: 3, asOf: t0 })} /></Suspense>);
    });
    render(<><MarkAllHarness initial={threeUnreadTwoRead} /><MarkHarness initial={threeUnreadTwoRead} /></>);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n3 read' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'n4 read' })));
    expect(toast.error).toHaveBeenCalledTimes(3);
    expect(successToast).toHaveBeenCalledTimes(1);
    expect(toast.dismiss, 'nothing is dismissed while the same person is signed in').not.toHaveBeenCalled();

    bell.unmount();

    for (const id of ['toast-t3', 'toast-undo', 'toast-t1', 'toast-t7']) expect(toast.dismiss).toHaveBeenCalledWith(id);
    expect(toast.dismiss, 'never a dismissal of every toast').not.toHaveBeenCalledWith();
  });
});
