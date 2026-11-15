'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { dismissWithPerson, requestNotificationCountReread, useNotificationCount } from './notification-count';
import { notificationRefusal, type NotificationRecordName } from './notification-refusal-copy';
import {
  listNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationsAction,
  undoMarkAllNotificationsAction,
  type NotificationActionResult,
} from './notifications-actions';
import type { NotificationItem, NotificationListPage, NotificationListQuery, NotificationMarkResult } from './notifications-domain';

/*
 * The marks the notification panel and the Notifications page share (Phase 19.1 D-19, D-29; UI-SPEC §6.1, §6.2;
 * UI-D13, UI-D18). Every mark changes what the person sees and the header's one count at once, then settles with the
 * server's exact count and asOf, or reverts and says so with family T.
 *
 * Mark all as read marks read every unread notification up to the asOf of the view the person saw, so nothing that
 * arrived after it is cleared unseen; Undo marks unread exactly what that mark marked, by the single read time the
 * server returned (T-19.1-29). The server does not say which rows its Undo cleared (one read since by another path keeps
 * its own time and stays read), so after a successful Undo the visible list is read again and each item shows the
 * server's read state (WD-08, UI-05). Only the panel, loaded on demand, and the Notifications page import this module, so it
 * never ships on a route's first load (D-32).
 */

type MarkOutcome = { ok: true; data: NotificationMarkResult } | { ok: false; status: number | null };

/** Sends a mark; a failure to reach the action at all is a failed mark with no status. */
function send(action: () => Promise<NotificationActionResult<NotificationMarkResult>>): Promise<MarkOutcome> {
  return action().catch((): MarkOutcome => ({ ok: false, status: null }));
}

/** UI-SPEC §6.1: what Mark all as read and its Undo confirm, with the singular for one. */
export function markedAllMessage(changed: number, read: boolean): string {
  const noun = changed === 1 ? 'notification' : 'notifications';
  return read ? `Marked ${changed} ${noun} as read` : `Marked ${changed} ${noun} as unread`;
}

/** Keeps a notification toast with the person it was shown to, so it is dismissed when their control unmounts (WD-03). */
function withPerson(id: string | number | undefined): void {
  if (id !== undefined) dismissWithPerson(() => toast.dismiss(id));
}

/**
 * T7, for a 403 from any notification action or the mark sent on opening (UI-SPEC §6.2; WD-01): the session's
 * capabilities are stale, so Try again could only be refused again; Refresh page re-renders the shell from the server's
 * word. It persists until dismissed.
 */
export function refuseNotificationAccess(refresh: () => void): void {
  const refusal = notificationRefusal('T7');
  withPerson(toast.error(refusal.title, { description: refusal.description, duration: Infinity, action: toastAction(refusal.action ?? 'Refresh page', refresh) }));
}

/** T5, for the mark sent on opening (UI-SPEC §6.2): it names the record still unread, and persists until dismissed. */
export function refuseOpening(record: NotificationRecordName): void {
  const refusal = notificationRefusal('T5', record);
  withPerson(toast.error(refusal.title, { description: refusal.description, duration: Infinity }));
}

/**
 * A failed mark's family T danger toast, which persists until dismissed: T7 with Refresh page for a 403, and otherwise
 * the action's own code with Try again (UI-SPEC §6.2: a 400 or an unexpected failure uses T1 to T4 by action).
 */
function refuse(status: number | null, code: 'T1' | 'T2' | 'T3' | 'T4', retry: () => void, refresh: () => void): void {
  if (status === 403) {
    refuseNotificationAccess(refresh);
    return;
  }
  const refusal = notificationRefusal(code);
  withPerson(toast.error(refusal.title, { description: refusal.description, duration: Infinity, action: toastAction(refusal.action ?? 'Try again', retry) }));
}

export type MarkAllWithUndoOptions = {
  /** The notifications the person sees, each with its read state. */
  items: readonly NotificationItem[];
  /** The asOf of the read that showed them: Mark all as read clears nothing notified after it. */
  asOf: string;
  /** The visible list's query, read again after a successful Undo. */
  query: NotificationListQuery;
  /** Shows the named notifications read or unread, at once and again when a change reverts. */
  onApplied: (ids: readonly string[], read: boolean) => void;
  /** Shows the visible list as the server returned it on that read. */
  onReread: (page: NotificationListPage) => void;
};

/** Mark all as read with its Undo toast (D-19, D-29), for the panel and the Notifications page. */
export function useMarkAllWithUndo({ items, asOf, query, onApplied, onReread }: MarkAllWithUndoOptions) {
  const { shown, adopt, beginOptimistic } = useNotificationCount();
  const router = useRouter();
  const refresh = () => router.refresh();

  /* The server's word on what each visible item now is; a failed read keeps what is shown and says nothing more. */
  function reread(): void {
    void Promise.resolve().then(() => listNotificationsAction(query)).then((read) => {
      if (!read.ok) return;
      adopt({ unread: read.data.unread, asOf: read.data.asOf });
      onReread(read.data);
    }, () => undefined);
  }

  function undo(ids: readonly string[], markedAt: string, marked: number): void {
    onApplied(ids, false);
    const change = beginOptimistic(marked);
    void send(() => undoMarkAllNotificationsAction({ markedAt })).then((result) => {
      if (!result.ok) {
        change.rollback();
        onApplied(ids, true);
        refuse(result.status, 'T4', () => undo(ids, markedAt, marked), refresh);
        return;
      }
      change.settle({ unread: result.data.unread, asOf: result.data.asOf });
      if (result.data.changed > 0) withPerson(successToast(markedAllMessage(result.data.changed, false)));
      reread();
    });
  }

  function markAll(): void {
    const ids = items.filter((item) => item.readAt === null).map((item) => item.documentId);
    onApplied(ids, true);
    /* Every unread notification up to the view's asOf becomes read, the ones beyond the shown list included, so the count clears. */
    const change = beginOptimistic(-Math.max(shown ?? 0, ids.length));
    void send(() => markAllNotificationsReadAction({ asOf })).then((result) => {
      if (!result.ok) {
        change.rollback();
        onApplied(ids, false);
        refuse(result.status, 'T3', markAll, refresh);
        return;
      }
      const { changed, markedAt, unread } = result.data;
      change.settle({ unread, asOf: result.data.asOf });
      /* UI-D18: when the server changed none there is nothing to confirm or undo. */
      if (changed > 0 && markedAt !== null) {
        withPerson(successToast(markedAllMessage(changed, true), { action: toastAction('Undo', () => undo(ids, markedAt, changed)) }));
      }
    });
  }

  return { markAll };
}

export type MarkNotificationOptions = {
  /** Shows the notification read or unread, at once and again when the mark reverts. */
  onApplied: (id: string, read: boolean) => void;
  /** Takes away a notification the server no longer finds for the person (T6). */
  onRemoved?: (id: string) => void;
};

/**
 * One notification's Mark as read or Mark as unread (UI-SPEC §6.1; UI-D18), used by the Notifications page: the item
 * and the count change at once and the item is busy until the server answers; it then confirms in a polite status with
 * no toast, reverts with T1 or T2 (T7 for a 403), or, when the server no longer finds it, leaves the list with T6 and the
 * count is read again. While one item's mark is in flight, a second activation of it does nothing, so the item stays
 * busy until the server answers that one mark (UI-SPEC §6.1; WD-06).
 */
export function useMarkNotification({ onApplied, onRemoved }: MarkNotificationOptions) {
  const { beginOptimistic } = useNotificationCount();
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState<readonly string[]>([]);
  /* The ids whose mark is in flight, read at the activation itself rather than from the last render. */
  const inFlight = useRef(new Set<string>());

  function mark(item: NotificationItem, read: boolean): void {
    const id = item.documentId;
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    onApplied(id, read);
    setStatus('');
    setPending((held) => [...held, id]);
    const change = beginOptimistic(read ? -1 : 1);
    void send(() => markNotificationsAction({ ids: [id], read })).then((result) => {
      inFlight.current.delete(id);
      setPending((held) => held.filter((heldId) => heldId !== id));
      if (result.ok) {
        change.settle({ unread: result.data.unread, asOf: result.data.asOf });
        setStatus(read ? 'Marked as read' : 'Marked as unread');
        return;
      }
      change.rollback();
      if (result.status === 404) {
        onRemoved?.(id);
        const gone = notificationRefusal('T6');
        withPerson(toast.info(gone.title, { description: gone.description }));
        requestNotificationCountReread();
        return;
      }
      onApplied(id, !read);
      refuse(result.status, read ? 'T1' : 'T2', () => mark(item, read), () => router.refresh());
    });
  }

  return { mark, status, isPending: (id: string) => pending.includes(id) };
}
