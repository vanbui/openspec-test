/** @vitest-environment jsdom */

import { act, render, screen, waitFor } from '@testing-library/react';
import { Suspense, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * 19.1-09: the count's two event-driven refresh points read the summary through its Server Action, mocked here, after a
 * client navigation (usePathname, mocked with a pathname the test moves) and after the stale signal.
 */
const pathname = vi.hoisted(() => ({ current: '/app' }));
const getNotificationSummaryAction = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('./notifications-actions', () => ({ getNotificationSummaryAction, listNotificationsAction: vi.fn(), markNotificationsAction: vi.fn() }));

import { NotificationTrigger } from '@/components/shell/notification-trigger';
import {
  NOTIFICATIONS_STALE_EVENT,
  NotificationCount,
  notificationCountReducer,
  notificationCountStore,
  shownNotificationCount,
  signalNotificationsMayHaveChanged,
  unseededNotificationCount,
  useNotificationCount,
  type NotificationCountState,
} from './notification-count';
import type { NotificationSummary } from './notifications-domain';

/*
 * Phase 19.1 (D-24, D-25, D-29; research Pattern 7; pilot ruling 2026-10-18, C-W3): the header's one count. Every value
 * carries the server's asOf and only a later one replaces it; optimistic changes apply at once and roll back on failure;
 * a failed or refused read shows no capsule. It is one module-level store read through useSyncExternalStore, with no
 * provider, and its server snapshot is the unseeded state. The bell's count reseeds on every mount, so one person's count
 * never shows to the next on a shared browser (Phase 11's identityKey pattern).
 */

const t0 = '2026-10-25T09:00:00.000Z';
const t1 = '2026-10-25T09:00:05.000Z';
const t2 = '2026-10-25T09:00:10.000Z';

const seeded = (unread: number, asOf: string): NotificationCountState => ({ unread, asOf, overlays: {} });

beforeEach(() => {
  pathname.current = '/app';
  act(() => notificationCountStore.dispatch({ type: 'reset' }));
});

afterEach(() => {
  getNotificationSummaryAction.mockReset();
  vi.useRealTimers();
});

describe('notificationCountReducer', () => {
  it('adopts a value when it holds none, and only a later asOf replaces what it holds', () => {
    const first = notificationCountReducer(unseededNotificationCount, { type: 'adopt', unread: 3, asOf: t1 });
    expect(first).toEqual(seeded(3, t1));
    expect(notificationCountReducer(first, { type: 'adopt', unread: 9, asOf: t0 })).toBe(first);
    expect(notificationCountReducer(first, { type: 'adopt', unread: 9, asOf: t1 })).toBe(first);
    expect(notificationCountReducer(first, { type: 'adopt', unread: 1, asOf: t2 })).toEqual(seeded(1, t2));
  });

  it('shows an overlay at once and restores the count when it rolls back', () => {
    const held = seeded(3, t1);
    const opened = notificationCountReducer(held, { type: 'overlay', token: 'open-1', delta: -1 });
    expect(shownNotificationCount(opened)).toBe(2);
    const restored = notificationCountReducer(opened, { type: 'rollback', token: 'open-1' });
    expect(shownNotificationCount(restored)).toBe(3);
    expect(restored.overlays).toEqual({});
  });

  it('drops the overlay and adopts the server’s result when it settles', () => {
    const opened = notificationCountReducer(seeded(3, t1), { type: 'overlay', token: 'open-1', delta: -1 });
    const settled = notificationCountReducer(opened, { type: 'settle', token: 'open-1', result: { unread: 2, asOf: t2 } });
    expect(settled).toEqual(seeded(2, t2));
    const late = notificationCountReducer(opened, { type: 'settle', token: 'open-1', result: { unread: 7, asOf: t0 } });
    expect(late).toEqual(seeded(3, t1));
    expect(notificationCountReducer(opened, { type: 'settle', token: 'open-1' })).toEqual(seeded(3, t1));
  });

  it('shows no capsule after a failed read and never a figure below zero', () => {
    expect(shownNotificationCount(notificationCountReducer(seeded(3, t1), { type: 'fail' }))).toBeNull();
    expect(shownNotificationCount(unseededNotificationCount)).toBeNull();
    const twice = notificationCountReducer(
      notificationCountReducer(seeded(1, t1), { type: 'overlay', token: 'a', delta: -1 }),
      { type: 'overlay', token: 'b', delta: -1 },
    );
    expect(shownNotificationCount(twice)).toBe(0);
  });

  it('returns to the unseeded state on reset', () => {
    const opened = notificationCountReducer(seeded(3, t1), { type: 'overlay', token: 'open-1', delta: -1 });
    expect(notificationCountReducer(opened, { type: 'reset' })).toEqual(unseededNotificationCount);
  });
});

describe('the module-level store', () => {
  it('keeps its server snapshot unseeded whatever the client store holds', () => {
    act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 4, asOf: t1 }));
    expect(notificationCountStore.getSnapshot().state).toEqual(seeded(4, t1));
    expect(notificationCountStore.getServerSnapshot().state).toEqual(unseededNotificationCount);
  });
});

/* The bell as 19.1-07 renders it: the suffix inside the label's own visually hidden text, the capsule beside it. */
function Bell({ summary }: { summary: Promise<NotificationSummary | null> }) {
  return (
    <button type="button">
      <span className="sr-only">
        Notifications
        <Suspense fallback={null}><NotificationCount part="name" summary={summary} /></Suspense>
      </span>
      <Suspense fallback={null}><NotificationCount part="capsule" summary={summary} /></Suspense>
    </button>
  );
}

/* Something the panel or a mark would do: change the count optimistically, then settle or roll back. */
let optimistic: ReturnType<typeof useNotificationCount> | null = null;
function Marks() {
  optimistic = useNotificationCount();
  return null;
}

const summaryOf = (unread: number, asOf: string): Promise<NotificationSummary | null> => Promise.resolve({ unread, asOf });
const bell = () => screen.getByRole('button', { name: /^Notifications/ });
const capsule = () => bell().querySelector('.notification-count');

describe('NotificationCount', () => {
  it('names the exact count after the label and shows it in the aria-hidden capsule', async () => {
    await act(async () => { render(<Bell summary={summaryOf(120, t1)} />); });

    expect(bell()).toHaveAccessibleName('Notifications, 120 unread');
    expect(capsule()).toHaveTextContent(/^99\+$/);
    expect(capsule()).toHaveAttribute('aria-hidden', 'true');
  });

  it('moves with an optimistic change at once and back on rollback', async () => {
    await act(async () => { render(<><Bell summary={summaryOf(3, t1)} /><Marks /></>); });
    let change: { settle: (result?: NotificationSummary) => void; rollback: () => void } | undefined;
    act(() => { change = optimistic?.beginOptimistic(-1); });
    expect(bell()).toHaveAccessibleName('Notifications, 2 unread');
    act(() => change?.rollback());
    expect(bell()).toHaveAccessibleName('Notifications, 3 unread');
    act(() => { change = optimistic?.beginOptimistic(-1); });
    act(() => change?.settle({ unread: 0, asOf: t2 }));
    expect(bell()).toHaveAccessibleName('Notifications');
    expect(capsule()).toBeNull();
  });

  it('shows no capsule when the read failed or was refused, and after fail()', async () => {
    await act(async () => { render(<><Bell summary={Promise.resolve(null)} /><Marks /></>); });
    expect(bell()).toHaveAccessibleName('Notifications');
    act(() => optimistic?.adopt({ unread: 5, asOf: t1 }));
    expect(bell()).toHaveAccessibleName('Notifications, 5 unread');
    act(() => optimistic?.fail());
    expect(bell()).toHaveAccessibleName('Notifications');
    expect(capsule()).toBeNull();
  });

  it('adopts each later layout promise through the asOf rule', async () => {
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(<Bell summary={summaryOf(3, t1)} />); });
    expect(bell()).toHaveAccessibleName('Notifications, 3 unread');

    await act(async () => { view.rerender(<Bell summary={summaryOf(5, t2)} />); });
    expect(bell()).toHaveAccessibleName('Notifications, 5 unread');

    // A layout render whose read began before the value held: the store keeps the later value.
    await act(async () => { view.rerender(<Bell summary={summaryOf(1, t0)} />); });
    expect(bell()).toHaveAccessibleName('Notifications, 5 unread');
  });

  it('never renders the previous person’s count after an identity change or a sign-out', async () => {
    const seen: string[] = [];
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(<Bell key="jane" summary={summaryOf(5, t2)} />); });
    expect(bell()).toHaveAccessibleName('Notifications, 5 unread');

    const observer = new MutationObserver(() => seen.push(view.container.textContent ?? ''));
    observer.observe(view.container, { childList: true, subtree: true, characterData: true });

    // Another person (another searchKey remounts the control), whose own read began earlier than Jane's last value.
    await act(async () => { view.rerender(<Bell key="maya" summary={summaryOf(2, t0)} />); });
    expect(bell()).toHaveAccessibleName('Notifications, 2 unread');
    expect(capsule()).toHaveTextContent(/^2$/);

    // A person whose read is still pending sees no figure at all.
    await act(async () => { view.rerender(<Bell key="ann" summary={new Promise<NotificationSummary | null>(() => {})} />); });
    expect(bell()).toHaveAccessibleName('Notifications');
    expect(capsule()).toBeNull();
    observer.disconnect();
    expect(seen.filter((text) => text.includes('5'))).toEqual([]);

    // Signing out unmounts the control and leaves the store unseeded.
    view.unmount();
    expect(notificationCountStore.getSnapshot().state).toEqual(unseededNotificationCount);
  });

  /*
   * WD-02 (T-19.1-28): the layout's read begins before anything this person does in the mount, so what the store adopted
   * since its reset (the panel's read, a mark's result, the page's read) is never older than the seed.
   */
  it('keeps a later value and its overlays that the store adopted before a late seed arrived', async () => {
    act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 8, asOf: t2 }));
    act(() => notificationCountStore.dispatch({ type: 'overlay', token: 'open-1', delta: -1 }));
    await act(async () => { render(<Bell summary={summaryOf(1, t0)} />); });
    expect(bell()).toHaveAccessibleName('Notifications, 7 unread');
    expect(notificationCountStore.getSnapshot().state).toEqual({ unread: 8, asOf: t2, overlays: { 'open-1': -1 } });
  });

  it('adopts a late seed that is later than the value the store adopted before it', async () => {
    act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 8, asOf: t0 }));
    await act(async () => { render(<Bell summary={summaryOf(1, t2)} />); });
    expect(bell()).toHaveAccessibleName('Notifications, 1 unread');
    expect(notificationCountStore.getSnapshot().state).toEqual(seeded(1, t2));
  });

  it('hides none of what the store adopted before a late seed whose read failed', async () => {
    act(() => notificationCountStore.dispatch({ type: 'adopt', unread: 0, asOf: t2 }));
    await act(async () => { render(<><Bell summary={Promise.resolve(null)} /><Marks /></>); });
    expect(notificationCountStore.getSnapshot().state).toEqual(seeded(0, t2));
    act(() => { optimistic?.beginOptimistic(1); });
    expect(bell()).toHaveAccessibleName('Notifications, 1 unread');
  });

  it('adopts nothing into the next person’s count from a mark that settles after the previous person’s control unmounted', async () => {
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(<><Bell key="jane" summary={summaryOf(5, t1)} /><Marks /></>); });
    let change: { settle: (result?: NotificationSummary) => void; rollback: () => void } | undefined;
    act(() => { change = optimistic?.beginOptimistic(-1); });

    // Jane signs out while her mark is in flight; it settles, and then Maya signs in with a read that began earlier.
    await act(async () => { view.rerender(<Marks />); });
    act(() => change?.settle({ unread: 0, asOf: t3 }));
    expect(notificationCountStore.getSnapshot().state).toEqual(unseededNotificationCount);
    await act(async () => { view.rerender(<><Bell key="maya" summary={summaryOf(2, t2)} /><Marks /></>); });
    expect(bell()).toHaveAccessibleName('Notifications, 2 unread');
  });
});

/*
 * 19.1-09 (D-24, D-25; UI-SPEC §1.2; Orchestrator Confirmation; research Pitfalls 8 and 9): besides each server render,
 * each mark's result and the panel's read, the count is read once after each client navigation and once after the stale
 * signal Phase 13's silent note read sends; never on a timer. A read is single-flight: a change while one is in flight
 * queues one more, never more. Only a later asOf replaces the count, and a failed read hides the capsule. The bell
 * renders its count in two parts, so the refresh points live in one of them: each navigation or signal reads once.
 */
const t3 = '2026-10-25T09:00:15.000Z';
const t4 = '2026-10-25T09:00:20.000Z';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

const readOf = (unread: number, asOf: string) => ({ ok: true, data: { unread, asOf } });

/** Lets a re-read's module load and its mocked action settle. */
const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
});

/** A client navigation: the pathname moves and the shell re-renders the control. */
async function navigate(view: ReturnType<typeof render>, to: string, ui: () => ReactElement) {
  pathname.current = to;
  await act(async () => { view.rerender(ui()); });
}

describe('the refresh points (19.1-09; D-25)', () => {
  it('reads the summary once after each client navigation, never on the first render, from the trigger as the header renders it', async () => {
    getNotificationSummaryAction.mockResolvedValueOnce(readOf(4, t2)).mockResolvedValueOnce(readOf(6, t3));
    const summary = summaryOf(3, t1);
    const ui = () => <NotificationTrigger summary={summary} />;
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(ui()); });
    await settle();
    expect(getNotificationSummaryAction, 'the server render already read it').not.toHaveBeenCalled();
    expect(bell()).toHaveAccessibleName('Notifications, 3 unread');

    await navigate(view, '/app/review/requests', ui);
    await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications, 4 unread'));
    await settle();
    expect(getNotificationSummaryAction, 'one read for the two parts of the count').toHaveBeenCalledTimes(1);

    await act(async () => { view.rerender(ui()); });
    await settle();
    expect(getNotificationSummaryAction, 'a render without a navigation reads nothing').toHaveBeenCalledTimes(1);

    await navigate(view, '/app', ui);
    await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications, 6 unread'));
    await settle();
    expect(getNotificationSummaryAction).toHaveBeenCalledTimes(2);
  });

  it('queues exactly one more read when the person navigates twice while one is in flight', async () => {
    const first = deferred<unknown>();
    getNotificationSummaryAction.mockReturnValueOnce(first.promise).mockResolvedValue(readOf(7, t3));
    const summary = summaryOf(3, t1);
    const ui = () => <Bell summary={summary} />;
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(ui()); });

    await navigate(view, '/app/requests', ui);
    await waitFor(() => expect(getNotificationSummaryAction).toHaveBeenCalledTimes(1));
    await navigate(view, '/app/review/requests', ui);
    await navigate(view, '/app/notifications', ui);
    await settle();
    expect(getNotificationSummaryAction, 'nothing more while one is in flight').toHaveBeenCalledTimes(1);

    await act(async () => first.resolve(readOf(5, t2)));
    await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications, 7 unread'));
    await settle();
    expect(getNotificationSummaryAction, 'exactly one more').toHaveBeenCalledTimes(2);
  });

  it('ignores a read whose asOf is older than a mark’s result already adopted', async () => {
    const read = deferred<unknown>();
    getNotificationSummaryAction.mockReturnValueOnce(read.promise);
    const summary = summaryOf(3, t1);
    const ui = () => <><Bell summary={summary} /><Marks /></>;
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(ui()); });
    await navigate(view, '/app/requests', ui);
    await waitFor(() => expect(getNotificationSummaryAction).toHaveBeenCalledTimes(1));

    act(() => optimistic?.beginOptimistic(-1).settle({ unread: 2, asOf: t3 }));
    expect(bell()).toHaveAccessibleName('Notifications, 2 unread');
    await act(async () => read.resolve(readOf(3, t2)));
    await settle();

    expect(bell()).toHaveAccessibleName('Notifications, 2 unread');
  });

  it('hides the capsule when a re-read fails or cannot be sent, and shows a later read again', async () => {
    getNotificationSummaryAction
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce(readOf(4, t3))
      .mockRejectedValueOnce(new Error('offline'));
    const summary = summaryOf(3, t1);
    const ui = () => <Bell summary={summary} />;
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(ui()); });

    await navigate(view, '/app/requests', ui);
    await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications'));
    expect(capsule()).toBeNull();

    await navigate(view, '/app', ui);
    await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications, 4 unread'));

    await navigate(view, '/app/requests', ui);
    await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications'));
    expect(capsule()).toBeNull();
  });

  it('never reads on a timer: ten minutes with no navigation and no signal read nothing', async () => {
    vi.useFakeTimers();
    getNotificationSummaryAction.mockResolvedValue(readOf(9, t3));
    await act(async () => { render(<NotificationTrigger summary={summaryOf(3, t1)} />); });

    await act(async () => { vi.advanceTimersByTime(10 * 60_000); });

    expect(getNotificationSummaryAction).not.toHaveBeenCalled();
    expect(bell()).toHaveAccessibleName('Notifications, 3 unread');
  });

  it('dispatches csrm:notifications-stale on the signal, and the mounted trigger re-reads once', async () => {
    getNotificationSummaryAction.mockResolvedValue(readOf(2, t3));
    const heard = vi.fn();
    window.addEventListener('csrm:notifications-stale', heard);
    try {
      await act(async () => { render(<NotificationTrigger summary={summaryOf(3, t1)} />); });

      act(() => signalNotificationsMayHaveChanged());

      expect(NOTIFICATIONS_STALE_EVENT).toBe('csrm:notifications-stale');
      expect(heard).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications, 2 unread'));
      await settle();
      expect(getNotificationSummaryAction, 'one read for the two parts of the count').toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('csrm:notifications-stale', heard);
    }
  });

  it('stops listening for the signal once the control unmounts', async () => {
    getNotificationSummaryAction.mockResolvedValue(readOf(2, t3));
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(<Bell summary={summaryOf(3, t1)} />); });
    view.unmount();

    act(() => signalNotificationsMayHaveChanged());
    await settle();

    expect(getNotificationSummaryAction).not.toHaveBeenCalled();
  });

  it('adopts nothing into the next person’s count from a read that began before the person changed', async () => {
    const janesRead = deferred<unknown>();
    getNotificationSummaryAction.mockReturnValueOnce(janesRead.promise).mockResolvedValue(readOf(1, t4));
    const jane = summaryOf(5, t1);
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(<Bell key="jane" summary={jane} />); });
    pathname.current = '/app/requests';
    await act(async () => { view.rerender(<Bell key="jane" summary={jane} />); });
    await waitFor(() => expect(getNotificationSummaryAction).toHaveBeenCalledTimes(1));

    // Another person (another searchKey remounts the control) while Jane's read is still in flight.
    const maya = summaryOf(2, t0);
    await act(async () => { view.rerender(<Bell key="maya" summary={maya} />); });
    await act(async () => janesRead.resolve(readOf(9, t3)));
    await settle();
    expect(bell()).toHaveAccessibleName('Notifications, 2 unread');

    // Maya's own navigation reads her count at once, not queued behind Jane's read.
    pathname.current = '/app';
    await act(async () => { view.rerender(<Bell key="maya" summary={maya} />); });
    await waitFor(() => expect(bell()).toHaveAccessibleName('Notifications, 1 unread'));
  });
});
