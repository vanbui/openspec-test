'use client';

import { usePathname } from 'next/navigation';
import { use, useEffect, useRef, useSyncExternalStore } from 'react';

import type { NotificationSummary } from './notifications-domain';

/*
 * The header's one unread count (Phase 19.1 D-24, D-25, D-29; research Pattern 7; pilot ruling 2026-10-18, C-W3).
 *
 * Every value carries the server's asOf, and only a later one replaces the value held, so a summary read that began
 * before a mark committed can never overwrite that mark's result, whatever order they arrive in. Opening, marking and
 * Mark all as read change it at once through an overlay, which settles with the server's exact count or rolls back on
 * failure. A failed or refused read holds null, which shows no capsule.
 *
 * It is one module-level store read through useSyncExternalStore, not a provider, so no client store wraps the page
 * content and every page renders while the count is pending. It is written only from effects and event handlers, never
 * during render, and its server snapshot is the unseeded state, so a server render never reads a value another request
 * wrote. The panel, the marks (19.1-09) and the Notifications page (19.1-10) import this module, so every mark moves the
 * one count. This file loads on every route with the header control, so it imports no schema library and no copy.
 *
 * Besides each server render, each mark's result and the panel's read, the count is read at two event-driven points
 * (UI-SPEC §1.2; Orchestrator Confirmation): once after each client navigation the person makes, and once after the
 * stale signal, which Phase 13's silent note read sends. It is never read on a timer and never polled. A read is
 * single-flight: a change while one is in flight queues one more, never more, because Next runs Server Actions one at a
 * time and a queue of reads would hold up the person's own action (C-I3). The signal lives here rather than in the
 * domain module, because this module already ships with the control on every route (C-B5), and the action reference
 * loads on the first read, so the first load carries neither the action nor its module.
 */

export type NotificationCountState = {
  readonly unread: number | null;
  readonly asOf: string | null;
  /** Optimistic changes not yet settled, by token: −1 for an opening, for example. */
  readonly overlays: Readonly<Record<string, number>>;
};

export type NotificationCountAction =
  | { readonly type: 'adopt'; readonly unread: number; readonly asOf: string }
  | { readonly type: 'fail' }
  | { readonly type: 'overlay'; readonly token: string; readonly delta: number }
  | { readonly type: 'settle'; readonly token: string; readonly result?: NotificationSummary }
  | { readonly type: 'rollback'; readonly token: string }
  | { readonly type: 'reset' };

export const unseededNotificationCount: NotificationCountState = { unread: null, asOf: null, overlays: {} };

/** Whether `incoming` is later than the asOf held; anything is later than nothing, and nothing unreadable is later. */
function isLater(incoming: string, held: string | null): boolean {
  if (held === null) return true;
  const next = Date.parse(incoming);
  const current = Date.parse(held);
  return Number.isNaN(current) || (!Number.isNaN(next) && next > current);
}

function adopt(state: NotificationCountState, { unread, asOf }: NotificationSummary): NotificationCountState {
  return isLater(asOf, state.asOf) ? { ...state, unread, asOf } : state;
}

function withoutOverlay(state: NotificationCountState, token: string): NotificationCountState {
  if (!(token in state.overlays)) return state;
  const { [token]: _settled, ...overlays } = state.overlays;
  return { ...state, overlays };
}

export function notificationCountReducer(state: NotificationCountState, action: NotificationCountAction): NotificationCountState {
  switch (action.type) {
    case 'adopt':
      return adopt(state, action);
    case 'fail':
      return state.unread === null ? state : { ...state, unread: null };
    case 'overlay':
      return { ...state, overlays: { ...state.overlays, [action.token]: action.delta } };
    case 'settle': {
      const settled = withoutOverlay(state, action.token);
      return action.result ? adopt(settled, action.result) : settled;
    }
    case 'rollback':
      return withoutOverlay(state, action.token);
    case 'reset':
      return unseededNotificationCount;
  }
}

/** The figure to show: the count with its overlays, never below 0, or null for no capsule. */
export function shownNotificationCount(state: NotificationCountState): number | null {
  if (state.unread === null) return null;
  return Math.max(0, Object.values(state.overlays).reduce((total, delta) => total + delta, state.unread));
}

/** The store's state, and the layout promise it was last seeded from on this mount of the bell (null when none). */
type NotificationCountSnapshot = { readonly state: NotificationCountState; readonly source: object | null };

const serverSnapshot: NotificationCountSnapshot = { state: unseededNotificationCount, source: null };
let snapshot: NotificationCountSnapshot = serverSnapshot;
const listeners = new Set<() => void>();

function publish(next: NotificationCountSnapshot): void {
  if (next.state === snapshot.state && next.source === snapshot.source) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

export const notificationCountStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: (): NotificationCountSnapshot => snapshot,
  getServerSnapshot: (): NotificationCountSnapshot => serverSnapshot,
  dispatch(action: NotificationCountAction): void {
    publish({ state: notificationCountReducer(snapshot.state, action), source: action.type === 'reset' ? null : snapshot.source });
  },
};

/**
 * A layout promise's value over the state held, through the asOf rule (WD-02; T-19.1-28). `sinceReset` says the store
 * holds no seed yet since its last reset: everything it adopted since (the panel's read, a mark's result, the page's
 * read) began after the layout's read did, so a failed seed hides none of it, and only a later seed replaces it.
 */
function seededState(held: NotificationCountState, seed: NotificationSummary | null, sinceReset: boolean): NotificationCountState {
  if (seed) return notificationCountReducer(held, { type: 'adopt', ...seed });
  return sinceReset && held.asOf !== null ? held : notificationCountReducer(held, { type: 'fail' });
}

/**
 * Seeds the store from a layout promise's value, through the asOf rule. Only a mount that finds another mount's seed
 * starts from nothing; that cannot occur while each unmount resets the store, which is what keeps one person's count
 * from the next.
 */
function seedFrom(source: object, seed: NotificationSummary | null, mounting: boolean): void {
  const base = mounting && snapshot.source !== null ? unseededNotificationCount : snapshot.state;
  publish({ state: seededState(base, seed, snapshot.source === null), source });
}

/*
 * The re-read's single flight, and the person's generation. `generation` moves when the bell unmounts (a sign-out, or
 * another person's control), so a read or a mark begun for one person adopts nothing into the next person's count and
 * never holds up their reads.
 */
const refresh = { generation: 0, reading: false, queued: false };

const adoptSummary = (summary: NotificationSummary) => notificationCountStore.dispatch({ type: 'adopt', unread: summary.unread, asOf: summary.asOf });
const failRead = () => notificationCountStore.dispatch({ type: 'fail' });
let optimisticTokens = 0;

/**
 * An optimistic change to the count, applied at once: settle it with the server's result, or roll it back. A change
 * begun for one person settles into nothing once their bell has unmounted (a sign-out, or another person), so a mark
 * still in flight then never writes their count into the next person's store.
 */
function beginOptimistic(delta: number): { settle: (result?: NotificationSummary) => void; rollback: () => void } {
  optimisticTokens += 1;
  const token = `optimistic-${optimisticTokens}`;
  const { generation } = refresh;
  const dispatch = (action: NotificationCountAction) => {
    if (generation === refresh.generation) notificationCountStore.dispatch(action);
  };
  notificationCountStore.dispatch({ type: 'overlay', token, delta });
  return {
    settle: (result) => dispatch({ type: 'settle', token, ...(result ? { result } : {}) }),
    rollback: () => dispatch({ type: 'rollback', token }),
  };
}

/** The event Phase 13's silent note read sends when the count may have changed (19.1-09). */
export const NOTIFICATIONS_STALE_EVENT = 'csrm:notifications-stale';

/** Tells the header's count that it may have changed, so it reads the count once more. */
export function signalNotificationsMayHaveChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NOTIFICATIONS_STALE_EVENT));
}

function rereadSummary(): void {
  if (refresh.reading) {
    refresh.queued = true;
    return;
  }
  refresh.reading = true;
  const { generation } = refresh;
  const done = (summary: NotificationSummary | null) => {
    if (generation !== refresh.generation) return;
    refresh.reading = false;
    if (summary) adoptSummary(summary);
    else failRead();
    if (refresh.queued) {
      refresh.queued = false;
      rereadSummary();
    }
  };
  import('./notifications-actions')
    .then(({ getNotificationSummaryAction }) => getNotificationSummaryAction())
    .then((result) => done(result.ok ? result.data : null), () => done(null));
}

/*
 * The notification toasts shown to this person (Try again, Undo, Refresh page, T5's record name), each held by its
 * dismissal (WD-03). The development role switch changes the person without a reload and the Toaster lives in the root
 * layout, so when the bell unmounts (a sign-out, or another person) they are dismissed, and none acts under the next
 * person's session. Callbacks keep this module free of the toast library and of any copy.
 */
const personToasts = new Set<() => void>();

/** Keeps a toast's dismissal with the person it was shown to, until their control unmounts. */
export function dismissWithPerson(dismiss: () => void): void {
  personToasts.add(dismiss);
}

function dismissPersonToasts(): void {
  const held = [...personToasts];
  personToasts.clear();
  for (const dismiss of held) dismiss();
}

/**
 * Reads the count once more through the single flight and the generation guard, for a change the person's own action
 * revealed (T6: a mark the server no longer finds; WD-07).
 */
export function requestNotificationCountReread(): void {
  rereadSummary();
}

function stopRefreshing(): void {
  refresh.generation += 1;
  refresh.reading = false;
  refresh.queued = false;
}

/**
 * The two event-driven refresh points: after a client navigation (a pathname that differs from the one last seen; the
 * first render has the server's own read) and on the stale signal. The bell renders its count in two parts, so only
 * the `name` part runs them, and each navigation or signal reads once.
 */
function useRefreshPoints(enabled: boolean): void {
  const pathname = usePathname();
  const seen = useRef<{ pathname: string | null } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (seen.current === null) {
      seen.current = { pathname };
      return;
    }
    if (seen.current.pathname === pathname) return;
    seen.current = { pathname };
    rereadSummary();
  }, [enabled, pathname]);

  useEffect(() => {
    if (!enabled) return undefined;
    window.addEventListener(NOTIFICATIONS_STALE_EVENT, rereadSummary);
    return () => window.removeEventListener(NOTIFICATIONS_STALE_EVENT, rereadSummary);
  }, [enabled]);
}

const useSnapshot = () => useSyncExternalStore(notificationCountStore.subscribe, notificationCountStore.getSnapshot, notificationCountStore.getServerSnapshot);

/** The one count and the ways to change it, for the panel, the marks and the page. */
export function useNotificationCount() {
  const { state } = useSnapshot();
  return { shown: shownNotificationCount(state), adopt: adoptSummary, fail: failRead, beginOptimistic };
}

/** The capsule shows the exact count up to this figure, and `99+` above it (X-33). */
const CAPSULE_MAX = 99;

/**
 * The bell's count (X-33), in two parts the trigger renders each inside its own Suspense boundary with no fallback:
 * `name`, the `, {n} unread` suffix inside the label's own visually hidden text, and `capsule`, the aria-hidden figure.
 * Two parts keep the accessible name exact: a second visually hidden element would be a block whose name gains a space
 * on each side ("Notifications , 3 unread"; UI-SPEC §1.3).
 *
 * Each reads the layout's promise as its seed, and adopts it through the asOf rule, on mount as on a later layout render,
 * so a seed that arrives late never drops a later value or an overlay the store took meanwhile (WD-02). On unmount the
 * bell resets the store and moves the generation, so a sign-out or another person (19.1-07 keys the control by the
 * viewer) never shows the previous person's count, nothing begun for them writes into it, and their notification toasts
 * are dismissed. Until the store holds this
 * mount's seed, each part renders what seeding would give, or its seed alone while the store still holds another
 * mount's, so neither shows an older or another person's value. Whichever part runs first seeds; the other finds the
 * store already seeded from the same promise.
 */
export function NotificationCount({ summary, part }: { summary: Promise<NotificationSummary | null>; part: 'name' | 'capsule' }) {
  const seed = use(summary);
  const current = useSnapshot();
  const mounted = useRef(false);
  useRefreshPoints(part === 'name');

  useEffect(() => {
    if (notificationCountStore.getSnapshot().source !== summary) seedFrom(summary, seed, !mounted.current);
    mounted.current = true;
  }, [summary, seed]);

  useEffect(() => () => {
    mounted.current = false;
    stopRefreshing();
    dismissPersonToasts();
    notificationCountStore.dispatch({ type: 'reset' });
  }, []);

  let state: NotificationCountState;
  if (current.source === summary) state = current.state;
  else if (current.source === null) state = seededState(current.state, seed, true);
  else state = { ...unseededNotificationCount, unread: seed?.unread ?? null };
  const unread = shownNotificationCount(state) ?? 0;
  if (unread <= 0) return null;
  if (part === 'name') return `, ${unread} unread`;
  return <span aria-hidden="true" className="notification-count">{unread > CAPSULE_MAX ? `${CAPSULE_MAX}+` : String(unread)}</span>;
}
