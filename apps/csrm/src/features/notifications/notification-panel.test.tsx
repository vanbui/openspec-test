/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense, useRef, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NavigationGuardProvider, useLeaveGuard } from '@/components/csrm/navigation-guard';
import { bottomSheetMotion, sheetOverlayMotion } from '@/features/attachments/sheet-motion';
import { installTestResizeObserver } from '@/test/layout-stubs';
import { NotificationCount, notificationCountStore, useNotificationCount } from './notification-count';
import type { NotificationItem, NotificationListPage } from './notifications-domain';

/*
 * Phase 19.1 (D-16, D-17, D-19, D-26, D-29; UI-SPEC §3, §4; X-34, X-35): the panel the header control opens and the
 * items in it. A stand-in for next/link keeps the installed link.js order: the click calls onClick with the event, then,
 * unless that prevented it or a modifier key asks for a new tab, calls onNavigate with an object holding only
 * preventDefault(), and navigates unless that was called. The Server Actions and the toaster are mocked.
 */
const navigations = vi.hoisted(() => [] as string[]);
const push = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
const listNotificationsAction = vi.hoisted(() => vi.fn());
const markNotificationsAction = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() }));
const markAllNotificationsReadAction = vi.hoisted(() => vi.fn());
const undoMarkAllNotificationsAction = vi.hoisted(() => vi.fn());
const successToast = vi.hoisted(() => vi.fn());

vi.mock('next/link', () => ({
  default: ({ children, href, onClick, onNavigate, prefetch: _prefetch, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      {...props}
      href={href}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        let prevented = false;
        onNavigate?.({ preventDefault: () => { prevented = true; } });
        if (!prevented) navigations.push(href);
      }}
    >
      {children}
    </a>
  ),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }), usePathname: () => '/app' }));
vi.mock('./notifications-actions', () => ({
  listNotificationsAction,
  markNotificationsAction,
  markAllNotificationsReadAction,
  undoMarkAllNotificationsAction,
  getNotificationSummaryAction: vi.fn(),
}));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/components/ui/success-toast', () => ({ successToast }));

const { NotificationPanelFrame } = await import('./notification-panel');

const asOf = '2026-10-25T09:00:00.000Z';

function notification(index: number, overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    documentId: `n${index}`,
    kind: 'request-assigned',
    notifiedAt: `2026-10-25T08:${String(59 - index).padStart(2, '0')}:00.000Z`,
    readAt: index < 3 ? null : '2026-10-25T08:59:30.000Z',
    sentence: `Bob Doe assigned you a request: RAR-2026-00${index} · Customer portal ${index}`,
    recordNumber: `RAR-2026-00${index}`,
    recordTitle: `Customer portal ${index}`,
    destination: `/app/review/requests/r${index}`,
    ...overrides,
  };
}

function pageOf(items: NotificationItem[], unread: number, total = items.length): NotificationListPage {
  return { items, pagination: { page: 1, pageSize: 10, pageCount: Math.ceil(total / 10), total }, unread, asOf };
}

const tenNewestFirst = Array.from({ length: 10 }, (_, index) => notification(index));

/* The width the panel chooses its frame by (UI-SPEC §4.1); jsdom has no matchMedia. */
function stubWidth(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 768px') ? width >= 768 : false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function CountProbe() {
  const { shown } = useNotificationCount();
  return <output data-testid="count">{shown ?? 'none'}</output>;
}

const onOpenChange = vi.fn();

function Harness({ open = true }: { open?: boolean }) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={anchorRef} type="button">Notifications</button>
      <button type="button">Elsewhere</button>
      <NotificationPanelFrame anchorRef={anchorRef} onOpenChange={onOpenChange} open={open} panelId="notification-panel" />
      <CountProbe />
    </>
  );
}

/* The header control's own open state, so closing really closes the frame and returns focus to the control. */
function OpenableHarness() {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(true);
  return (
    <>
      <button ref={anchorRef} type="button">Notifications</button>
      <NotificationPanelFrame anchorRef={anchorRef} onOpenChange={setOpen} open={open} panelId="notification-panel" />
      <CountProbe />
    </>
  );
}

async function openPanel(ui = <Harness />) {
  render(ui);
  const panel = await screen.findByRole('dialog', { name: 'Notifications' });
  await waitFor(() => expect(within(panel).getByRole('list', { name: 'Latest notifications' })).not.toHaveAttribute('aria-busy'));
  return panel;
}

const count = () => screen.getByTestId('count').textContent;

beforeEach(() => {
  installTestResizeObserver();
  stubWidth(1440);
  navigations.length = 0;
  act(() => notificationCountStore.dispatch({ type: 'reset' }));
  listNotificationsAction.mockResolvedValue({ ok: true, data: pageOf(tenNewestFirst, 3, 14) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const mock of [
    push,
    refresh,
    listNotificationsAction,
    markNotificationsAction,
    markAllNotificationsReadAction,
    undoMarkAllNotificationsAction,
    successToast,
    onOpenChange,
    toast.error,
    toast.success,
    toast.info,
    toast.dismiss,
  ]) mock.mockReset();
});

describe('the populated panel (UI-SPEC §4.2; X-35)', () => {
  it('reads the latest ten and shows the title, the unread figure, the items newest first and the footer', async () => {
    const panel = await openPanel();

    expect(listNotificationsAction).toHaveBeenCalledWith({ view: 'all', page: 1, pageSize: 10 });
    expect(within(panel).getByRole('heading', { level: 2, name: 'Notifications' })).toHaveAttribute('tabindex', '-1');
    const figure = within(panel).getByRole('link', { name: '3 unread notifications' });
    expect(figure).toHaveTextContent(/^3 unread$/);
    expect(figure).toHaveAttribute('href', '/app/notifications?view=unread');

    const items = within(within(panel).getByRole('list', { name: 'Latest notifications' })).getAllByRole('listitem');
    expect(items).toHaveLength(10);
    expect(items.map((item) => within(item).getByRole('link').getAttribute('href'))).toEqual(tenNewestFirst.map((item) => item.destination));
    tenNewestFirst.forEach((item, index) => expect(items[index]).toHaveTextContent(item.sentence));

    expect(within(panel).getByRole('link', { name: 'View all notifications' })).toHaveAttribute('href', '/app/notifications');
  });

  it('adopts the list’s unread count and asOf into the one count', async () => {
    await openPanel();
    expect(count()).toBe('3');
    expect(notificationCountStore.getSnapshot().state).toMatchObject({ unread: 3, asOf });
  });

  it('shows an item as one block link holding the sentence, its time and, while unread, New', async () => {
    const panel = await openPanel();
    const [unread] = within(panel).getAllByRole('listitem');
    const link = within(unread).getByRole('link');

    expect(link.textContent).toContain(tenNewestFirst[0].sentence);
    expect(link.querySelector('time')).toHaveAttribute('dateTime', tenNewestFirst[0].notifiedAt);
    expect(within(link).getByText('New')).toBeInTheDocument();
    expect(unread).toHaveAttribute('data-unread', '');

    const read = within(panel).getAllByRole('listitem')[5];
    expect(within(read).queryByText('New')).toBeNull();
    expect(read).not.toHaveAttribute('data-unread');
  });

  it('renders a sentence holding markup as text (T-19.1-25)', async () => {
    const sentence = 'Bob Doe added a note to a request: RAR-2026-0099 · <b>Bold</b><img src=x onerror=alert(1)>';
    listNotificationsAction.mockResolvedValue({ ok: true, data: pageOf([notification(0, { kind: 'note-added', sentence })], 1) });
    const panel = await openPanel();

    expect(within(panel).getByRole('listitem')).toHaveTextContent(sentence);
    expect(panel.querySelector('b')).toBeNull();
    expect(panel.querySelector('img')).toBeNull();
  });
});

describe('opening an item (UI-SPEC §4.5; D-19)', () => {
  it('marks it read and lowers the count at once, closes the panel and navigates to its destination', async () => {
    markNotificationsAction.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const panel = await openPanel();
    const [first] = within(panel).getAllByRole('listitem');

    await user.click(within(first).getByRole('link'));

    expect(markNotificationsAction).toHaveBeenCalledWith({ ids: ['n0'], read: true });
    expect(count()).toBe('2');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(navigations).toEqual(['/app/review/requests/r0']);
  });

  it('adopts the mark’s exact count when it settles', async () => {
    markNotificationsAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt: null, unread: 7, asOf: '2026-10-25T09:00:30.000Z' } });
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(within(panel).getAllByRole('listitem')[0]).getByRole('link'));

    await waitFor(() => expect(count()).toBe('7'));
  });

  it('restores the item and the count and shows T5 naming the record when the mark fails', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 500 });
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(within(panel).getAllByRole('listitem')[1]).getByRole('link'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('We couldn’t mark a notification as read', expect.objectContaining({
      description: 'RAR-2026-001 · Customer portal 1 is still unread in your notifications.',
      duration: Infinity,
    })));
    expect(count()).toBe('3');
  });

  it('restores the item and the count and shows T7 with Refresh page, not T5, when the mark sent on opening is refused (403)', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 403 });
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(within(panel).getAllByRole('listitem')[1]).getByRole('link'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith('You don’t have access to notifications', {
      description: 'Refresh the page to see what you can open.',
      duration: Infinity,
      action: expect.objectContaining({ label: 'Refresh page' }),
    });
    expect(count()).toBe('3');
    act(() => toast.error.mock.calls[0]?.[1]?.action?.onClick(new MouseEvent('click')));
    expect(refresh, 'Refresh page re-renders the shell from the server’s word').toHaveBeenCalledTimes(1);
  });

  it('dismisses the T5 toast, which names the previous person’s record, when their control unmounts (WD-03)', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 500 });
    toast.error.mockReturnValueOnce('toast-t5');
    let bell!: ReturnType<typeof render>;
    await act(async () => {
      bell = render(<Suspense fallback={null}><NotificationCount part="name" summary={Promise.resolve({ unread: 3, asOf })} /></Suspense>);
    });
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(within(panel).getAllByRole('listitem')[1]).getByRole('link'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.dismiss).not.toHaveBeenCalled();

    bell.unmount();

    expect(toast.dismiss).toHaveBeenCalledWith('toast-t5');
  });

  it('restores the count silently when the notification is no longer available (UI-D19)', async () => {
    markNotificationsAction.mockResolvedValue({ ok: false, status: 404 });
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(within(panel).getAllByRole('listitem')[0]).getByRole('link'));

    await waitFor(() => expect(count()).toBe('3'));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('marks nothing when a read item is opened, and still closes and navigates', async () => {
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(within(panel).getAllByRole('listitem')[5]).getByRole('link'));

    expect(markNotificationsAction).not.toHaveBeenCalled();
    expect(count()).toBe('3');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(navigations).toEqual(['/app/review/requests/r5']);
  });
});

describe('Mark all as read in the panel (UI-SPEC §4.2, §4.4, §6.1; D-19, D-29; UI-D13, UI-D17)', () => {
  const later = '2026-10-25T09:00:07.000Z';

  it('sits in the status row after the unread figure while anything is unread', async () => {
    const panel = await openPanel();
    const status = within(panel).getByRole('link', { name: '3 unread notifications' }).parentElement!;
    const button = within(status).getByRole('button', { name: 'Mark all as read' });
    expect(button).toHaveAttribute('type', 'button');
  });

  it('shows every item read and the count cleared at once, bounded by the list’s asOf, and moves focus to the title', async () => {
    markAllNotificationsReadAction.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const panel = await openPanel();
    const title = within(panel).getByRole('heading', { level: 2, name: 'Notifications' });

    await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }));

    expect(markAllNotificationsReadAction).toHaveBeenCalledWith({ asOf });
    expect(count()).toBe('0');
    expect(within(panel).queryByText('New')).toBeNull();
    expect(within(panel).getByText('No unread notifications')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Mark all as read' }), 'the button leaves').toBeNull();
    expect(title, 'UI-D13: focus moves to the panel title').toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('confirms with the X-14 toast and Undo, and Undo shows the same items unread and the count back', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 3, markedAt: later, unread: 0, asOf: later } });
    undoMarkAllNotificationsAction.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledWith('Marked 3 notifications as read', { action: expect.objectContaining({ label: 'Undo' }) }));

    act(() => successToast.mock.calls[0]?.[1]?.action?.onClick(new MouseEvent('click')));

    expect(undoMarkAllNotificationsAction).toHaveBeenCalledWith({ markedAt: later });
    expect(count()).toBe('3');
    expect(within(panel).getAllByText('New')).toHaveLength(3);
    expect(within(panel).getByRole('button', { name: 'Mark all as read' })).toBeInTheDocument();
  });

  it('keeps an item opened in a new tab read through Mark all as read and its Undo, as the server does (UI-05, WD-08)', async () => {
    const reread = { ...pageOf([notification(0, { readAt: '2026-10-25T09:00:03.000Z' }), ...tenNewestFirst.slice(1)], 2, 14), asOf: '2026-10-25T09:00:12.000Z' };
    listNotificationsAction.mockResolvedValueOnce({ ok: true, data: pageOf(tenNewestFirst, 3, 14) }).mockResolvedValueOnce({ ok: true, data: reread });
    markNotificationsAction.mockResolvedValue({ ok: true, data: { changed: 1, markedAt: null, unread: 2, asOf: '2026-10-25T09:00:03.000Z' } });
    markAllNotificationsReadAction.mockResolvedValue({ ok: true, data: { changed: 2, markedAt: later, unread: 0, asOf: later } });
    let answerUndo!: (value: unknown) => void;
    undoMarkAllNotificationsAction.mockReturnValue(new Promise((resolve) => { answerUndo = resolve; }));
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.keyboard('[ControlLeft>]');
    await user.click(within(within(panel).getAllByRole('listitem')[0]).getByRole('link'));
    await user.keyboard('[/ControlLeft]');
    await waitFor(() => expect(count()).toBe('2'));
    await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));

    act(() => successToast.mock.calls[0]?.[1]?.action?.onClick(new MouseEvent('click')));

    const first = () => within(panel).getAllByRole('listitem')[0];
    expect(first(), 'the panel knew it was opened, so Undo does not show it unread').not.toHaveAttribute('data-unread');
    expect(within(panel).getAllByText('New')).toHaveLength(2);

    await act(async () => answerUndo({ ok: true, data: { changed: 2, markedAt: null, unread: 2, asOf: '2026-10-25T09:00:11.000Z' } }));

    await waitFor(() => expect(listNotificationsAction).toHaveBeenCalledTimes(2));
    expect(listNotificationsAction).toHaveBeenLastCalledWith({ view: 'all', page: 1, pageSize: 10 });
    await waitFor(() => expect(count()).toBe('2'));
    expect(first()).not.toHaveAttribute('data-unread');
    expect(within(panel).getAllByText('New')).toHaveLength(2);
    expect(within(panel).getByRole('link', { name: '2 unread notifications' })).toBeInTheDocument();
  });

  /*
   * 19.1-09 decision 5 (pilot, 2026-10-25; UI-SPEC §4.4 amendment, 2026-10-26): below 768px the modal sheet makes the
   * toaster inert, so Mark all as read closes the sheet first and focus returns to the header control; then the X-14
   * toast appears with its Undo reachable.
   */
  it('below 768px closes the sheet first and returns focus to the control, then the X-14 toast offers Undo', async () => {
    stubWidth(375);
    let answer!: (value: unknown) => void;
    markAllNotificationsReadAction.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    undoMarkAllNotificationsAction.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const panel = await openPanel(<OpenableHarness />);

    await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' }), 'the sheet closes first').toBeNull());
    expect(screen.getByRole('button', { name: 'Notifications' }), 'focus returns to the control').toHaveFocus();
    expect(markAllNotificationsReadAction).toHaveBeenCalledWith({ asOf });
    expect(count()).toBe('0');
    expect(successToast, 'the toast follows the server’s answer').not.toHaveBeenCalled();

    await act(async () => answer({ ok: true, data: { changed: 3, markedAt: later, unread: 0, asOf: later } }));

    expect(successToast).toHaveBeenCalledWith('Marked 3 notifications as read', { action: expect.objectContaining({ label: 'Undo' }) });
    act(() => successToast.mock.calls[0]?.[1]?.action?.onClick(new MouseEvent('click')));
    expect(undoMarkAllNotificationsAction).toHaveBeenCalledWith({ markedAt: later });
    expect(count()).toBe('3');
  });

  it('reverts everything and shows T3 when the mark fails', async () => {
    markAllNotificationsReadAction.mockResolvedValue({ ok: false, status: 500 });
    const user = userEvent.setup();
    const panel = await openPanel();

    await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('We couldn’t mark your notifications as read', expect.objectContaining({ duration: Infinity })));
    expect(count()).toBe('3');
    expect(within(panel).getAllByText('New')).toHaveLength(3);
    expect(within(panel).getByRole('button', { name: 'Mark all as read' })).toBeInTheDocument();
  });
});

describe('the panel’s states (UI-SPEC §4.3; D-26, D-29)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows nothing for 300ms, then four skeleton items in a busy list', async () => {
    vi.useFakeTimers();
    listNotificationsAction.mockReturnValue(new Promise(() => {}));
    render(<Harness />);
    await act(async () => {});
    const panel = screen.getByRole('dialog', { name: 'Notifications' });

    expect(panel.querySelector('[aria-busy="true"]')).toBeNull();
    act(() => vi.advanceTimersByTime(299));
    expect(panel.querySelector('[aria-busy="true"]')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    const list = within(panel).getByRole('list', { name: 'Latest notifications' });
    expect(list).toHaveAttribute('aria-busy', 'true');
    expect(list.querySelectorAll('.notification-item-skeleton')).toHaveLength(4);
  });

  it('shows the first-use state with no action and no footer when there are none', async () => {
    listNotificationsAction.mockResolvedValue({ ok: true, data: pageOf([], 0) });
    render(<Harness />);
    const panel = await screen.findByRole('dialog', { name: 'Notifications' });

    const heading = await within(panel).findByRole('heading', { level: 3, name: 'No notifications yet' });
    // 19.1-08 decision 7 (pilot, 2026-10-25): the compact shared state, not a panel-local block.
    const state = heading.closest('[data-slot="state"]');
    expect(state, 'the shared EmptyState').not.toBeNull();
    expect(state).toHaveAttribute('data-state-kind', 'empty');
    expect(state).toHaveClass('p-4', 'text-left');
    expect(within(state as HTMLElement).getByText('You’ll be told here when a request, questionnaire or risk assessment needs you.')).toBeInTheDocument();
    expect(within(state as HTMLElement).queryByRole('link')).toBeNull();
    expect(within(panel).queryByRole('link', { name: 'View all notifications' })).toBeNull();
    expect(within(panel).queryAllByRole('button')).toEqual([]);
  });

  it('shows No unread notifications and the items as read when all are read', async () => {
    const allRead = tenNewestFirst.map((item) => ({ ...item, readAt: '2026-10-25T08:59:30.000Z' }));
    listNotificationsAction.mockResolvedValue({ ok: true, data: pageOf(allRead, 0) });
    const panel = await openPanel();

    expect(within(panel).getByText('No unread notifications')).toBeInTheDocument();
    expect(within(panel).queryByRole('link', { name: /unread notifications$/ })).toBeNull();
    expect(within(panel).queryByText('New')).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Mark all as read' }), 'UI-D17: hidden, not disabled, when nothing is unread').toBeNull();
    expect(within(panel).getByRole('link', { name: 'View all notifications' })).toBeInTheDocument();
  });

  it('shows the error state, hides the capsule, and Try again re-reads the list and the count', async () => {
    act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 4, asOf: '2026-10-25T08:00:00.000Z' }));
    listNotificationsAction.mockResolvedValueOnce({ ok: false, status: 503 });
    const user = userEvent.setup();
    render(<Harness />);
    const panel = await screen.findByRole('dialog', { name: 'Notifications' });

    expect(await within(panel).findByRole('heading', { name: 'We couldn’t load notifications' })).toBeInTheDocument();
    expect(count()).toBe('none');
    await user.click(within(panel).getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(within(panel).getAllByRole('listitem')).toHaveLength(10));
    expect(listNotificationsAction).toHaveBeenCalledTimes(2);
    expect(count()).toBe('3');
  });

  it('shows T7 with Refresh page on a 403', async () => {
    listNotificationsAction.mockResolvedValue({ ok: false, status: 403 });
    const user = userEvent.setup();
    render(<Harness />);
    const panel = await screen.findByRole('dialog', { name: 'Notifications' });

    expect(await within(panel).findByRole('heading', { name: 'You don’t have access to notifications' })).toBeInTheDocument();
    expect(within(panel).getByText('Refresh the page to see what you can open.')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Refresh page' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

/* A page with unsaved answers: the leave guard blocks every guarded link (Phase 10 D-12). */
function UnsavedAnswers() {
  useLeaveGuard(true, 'failed');
  return null;
}

describe('the leave guard and new tabs (UI-SPEC §4.5; D-19; T-19.1-27)', () => {
  it('opens the leave dialog above the panel; Keep answering returns focus to the item and leaves it unread', async () => {
    const user = userEvent.setup();
    const panel = await openPanel(<NavigationGuardProvider><UnsavedAnswers /><Harness /></NavigationGuardProvider>);
    const item = within(panel).getAllByRole('listitem')[0];
    const link = within(item).getByRole('link');

    await user.click(link);

    const warning = await screen.findByRole('alertdialog', { name: 'Leave this questionnaire?' });
    // The modal warning hides what lies beneath it from assistive technology; the panel stays open beneath it.
    expect(screen.getByRole('dialog', { name: 'Notifications', hidden: true })).toBeInTheDocument();
    expect(markNotificationsAction).not.toHaveBeenCalled();
    expect(count()).toBe('3');

    await user.click(within(warning).getByRole('button', { name: 'Keep answering' }));

    await waitFor(() => expect(link).toHaveFocus());
    expect(item).toHaveAttribute('data-unread', '');
    expect(markNotificationsAction).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(navigations).toEqual([]);
  });

  it('marks it, closes the panel and opens it when the person chooses Leave questionnaire', async () => {
    markNotificationsAction.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const panel = await openPanel(<NavigationGuardProvider><UnsavedAnswers /><Harness /></NavigationGuardProvider>);

    await user.click(within(within(panel).getAllByRole('listitem')[0]).getByRole('link'));
    const warning = await screen.findByRole('alertdialog', { name: 'Leave this questionnaire?' });
    await user.click(within(warning).getByRole('button', { name: 'Leave questionnaire' }));

    expect(markNotificationsAction).toHaveBeenCalledWith({ ids: ['n0'], read: true });
    expect(count()).toBe('2');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(push).toHaveBeenCalledWith('/app/review/requests/r0');
  });

  it('marks it read on a Ctrl click without closing the panel or navigating', async () => {
    markNotificationsAction.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const panel = await openPanel();
    const item = within(panel).getAllByRole('listitem')[0];

    await user.keyboard('[ControlLeft>]');
    await user.click(within(item).getByRole('link'));
    await user.keyboard('[/ControlLeft]');

    expect(markNotificationsAction).toHaveBeenCalledWith({ ids: ['n0'], read: true });
    expect(count()).toBe('2');
    expect(item).not.toHaveAttribute('data-unread');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(navigations).toEqual([]);
  });

  it.each([
    ['Meta', 'MetaLeft'],
    ['Shift', 'ShiftLeft'],
  ] as const)('marks it read on a %s click without closing the panel or navigating (D-29)', async (_modifier, key) => {
    markNotificationsAction.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    const panel = await openPanel();
    const item = within(panel).getAllByRole('listitem')[0];

    await user.keyboard(`[${key}>]`);
    await user.click(within(item).getByRole('link'));
    await user.keyboard(`[/${key}]`);

    expect(markNotificationsAction).toHaveBeenCalledWith({ ids: ['n0'], read: true });
    expect(count()).toBe('2');
    expect(item).not.toHaveAttribute('data-unread');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(navigations).toEqual([]);
  });

  it('marks it read on a middle click without closing the panel', async () => {
    markNotificationsAction.mockReturnValue(new Promise(() => {}));
    const panel = await openPanel();
    const item = within(panel).getAllByRole('listitem')[1];

    fireEvent(within(item).getByRole('link'), new window.MouseEvent('auxclick', { bubbles: true, button: 1 }));

    expect(markNotificationsAction).toHaveBeenCalledWith({ ids: ['n1'], read: true });
    expect(count()).toBe('2');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe('focus and the keyboard (UI-SPEC §4.4; D-26, D-29)', () => {
  it('moves focus to the title on open, then tabs through the unread figure, Mark all as read, each item and View all notifications', async () => {
    const user = userEvent.setup();
    const panel = await openPanel();
    const title = within(panel).getByRole('heading', { level: 2, name: 'Notifications' });
    await waitFor(() => expect(title).toHaveFocus());

    await user.tab();
    expect(within(panel).getByRole('link', { name: '3 unread notifications' })).toHaveFocus();
    await user.tab();
    expect(within(panel).getByRole('button', { name: 'Mark all as read' })).toHaveFocus();
    for (const item of within(panel).getAllByRole('listitem')) {
      await user.tab();
      expect(within(item).getByRole('link')).toHaveFocus();
    }
    await user.tab();
    expect(within(panel).getByRole('link', { name: 'View all notifications' })).toHaveFocus();
  });

  it('closes the popover when focus moves outside it', async () => {
    const panel = await openPanel();
    expect(panel).toBeInTheDocument();

    act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus());

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    await openPanel();

    await user.keyboard('{Escape}');

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  /* UI-13 (UI-SPEC §4.4, "Escape: closes the panel and returns focus to the control"), for the popover and the sheet. */
  it.each([1440, 375])('at %ipx Escape closes the frame and returns focus to the control', async (width) => {
    stubWidth(width);
    const user = userEvent.setup();
    const panel = await openPanel(<OpenableHarness />);
    await waitFor(() => expect(within(panel).getByRole('heading', { level: 2, name: 'Notifications' })).toHaveFocus());

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveFocus();
  });

  it('is a modal sheet below 768px whose Close comes first and whose focus stays inside', async () => {
    stubWidth(375);
    const user = userEvent.setup();
    const panel = await openPanel();
    const title = within(panel).getByRole('heading', { level: 2, name: 'Notifications' });
    await waitFor(() => expect(title).toHaveFocus());

    await user.tab();
    const close = within(panel).getByRole('button', { name: 'Close' });
    expect(close).toHaveFocus();
    await user.tab();
    expect(within(panel).getByRole('link', { name: '3 unread notifications' })).toHaveFocus();

    within(panel).getByRole('link', { name: 'View all notifications' }).focus();
    await user.tab();
    expect(panel.contains(document.activeElement)).toBe(true);

    await user.click(close);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  /*
   * F4 (19.1-UI-REVIEW; UI-SPEC Color: the dominant --color-bg-surface is for the "popover, sheet, page card"): the phone
   * sheet is on the surface colour, as the popover and the frame shown before the code arrives are, not the page colour.
   */
  it('puts the phone sheet on the surface colour, not the page colour', async () => {
    stubWidth(375);
    const panel = await openPanel();

    expect(panel).toHaveClass('notification-panel-sheet', 'bg-surface');
    expect(panel).not.toHaveClass('bg-background');
  });
});

/*
 * UI-06 (D-29; UI-SPEC Motion; pilot ruling 2026-10-25): motion from the direction's existing tokens. The phone sheet
 * takes the drawer motion through sheet-motion.ts, with the overlay's fade (only the fade under reduced motion); the
 * popover enters in --duration-base on --ease-out-expo and leaves in --duration-fast on --ease-in, by opacity and a 4px
 * translate; the item's hover fill eases in --duration-micro on --ease-standard. The popover and hover rules sit behind
 * motion-safe in CSRM's own stylesheet. jsdom runs no animation, so the stylesheet's declarations are read.
 */
describe('motion (UI-06)', () => {
  const globals = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8');
  /* The motion-safe block that holds the panel's rules: each such block runs to the next closing brace at column 0. */
  const motionSafe = globals
    .split('@media (prefers-reduced-motion: no-preference) {')
    .slice(1)
    .map((chunk) => chunk.slice(0, chunk.indexOf('\n}')))
    .find((block) => block.includes('.notification-panel-popover')) ?? '';

  it('slides the phone sheet with the drawer motion and fades its overlay', async () => {
    stubWidth(375);
    const panel = await openPanel();

    for (const token of bottomSheetMotion.split(' ')) expect(panel, token).toHaveClass(token);
    const overlay = document.querySelector('[data-slot="sheet-overlay"]');
    expect(overlay, 'the sheet’s overlay').not.toBeNull();
    for (const token of sheetOverlayMotion.split(' ')) expect(overlay, token).toHaveClass(token);
  });

  it('gives the popover its motion, 180ms in and 120ms out, by opacity and a 4px translate, behind motion-safe', async () => {
    const panel = await openPanel();

    expect(panel).toHaveClass('notification-panel-popover');
    expect(motionSafe).toMatch(/\.notification-panel-popover\[data-state="open"\] \{\s*animation: notification-popover-in var\(--duration-base\) var\(--ease-out-expo\);\s*\}/);
    expect(motionSafe).toMatch(/\.notification-panel-popover\[data-state="closed"\] \{\s*animation: notification-popover-out var\(--duration-fast\) var\(--ease-in\) forwards;\s*\}/);
    expect(globals).toMatch(/@keyframes notification-popover-in \{\s*from \{\s*opacity: 0;\s*transform: translateY\(-4px\);\s*\}\s*\}/);
    expect(globals).toMatch(/@keyframes notification-popover-out \{\s*to \{\s*opacity: 0;\s*transform: translateY\(-4px\);\s*\}\s*\}/);
  });

  it('eases the item’s hover fill in --duration-micro on --ease-standard, behind motion-safe', () => {
    expect(motionSafe).toMatch(/\.notification-item-link \{\s*transition: background-color var\(--duration-micro\) var\(--ease-standard\);\s*\}/);
  });
});
