/*
 * Phase 19.1 (D-29; UI-SPEC §6.2), family T: what a failed or refused mark, Undo, opening or read tells the person.
 * Only the notification centre's on-demand modules (the panel, the item, the marks hooks), its Server Actions and the
 * Notifications page import this module, so its sentences never ship on a route's first load; the shared
 * `lib/api/refusal-copy.ts`, which ships on the request page through the notes thread, never imports it and does not
 * grow (pilot ruling 2026-10-18, C-B5; Phase 16 family R and Phase 19 family S precedent). Plain and zod-free, with no
 * directive, so Server Actions and client components can share it.
 *
 * A danger toast persists until dismissed; T6 is info toned. A 400 or an unexpected failure uses T1 to T4 by action.
 */

export type NotificationRefusalCode = 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7';

export type NotificationRefusalTone = 'danger' | 'info';

/** A family T toast: its title, its description, its tone and its one action, or none. */
export type NotificationRefusal = {
  readonly title: string;
  readonly description: string;
  readonly tone: NotificationRefusalTone;
  readonly action: 'Try again' | 'Refresh page' | null;
};

/** The record a notification is about, as the server names it (D-16): `{identifier} · {name}` (X-4). */
export type NotificationRecordName = { readonly recordNumber: string; readonly recordTitle: string };

const TRY_AGAIN_SOON = 'Try again in a moment.';

const family: Readonly<Record<Exclude<NotificationRefusalCode, 'T5'>, NotificationRefusal>> = {
  T1: { title: 'We couldn’t mark this notification as read', description: TRY_AGAIN_SOON, tone: 'danger', action: 'Try again' },
  T2: { title: 'We couldn’t mark this notification as unread', description: TRY_AGAIN_SOON, tone: 'danger', action: 'Try again' },
  T3: { title: 'We couldn’t mark your notifications as read', description: TRY_AGAIN_SOON, tone: 'danger', action: 'Try again' },
  T4: { title: 'We couldn’t undo that', description: 'Your notifications are still marked as read.', tone: 'danger', action: 'Try again' },
  T6: {
    title: 'This notification is no longer available',
    description: 'You can no longer open its record, so it has left your notifications.',
    tone: 'info',
    action: null,
  },
  T7: { title: 'You don’t have access to notifications', description: 'Refresh the page to see what you can open.', tone: 'danger', action: 'Refresh page' },
};

/** Family T's copy for `code`; T5, the mark sent on opening, names the record that is still unread. */
export function notificationRefusal(code: 'T5', record: NotificationRecordName): NotificationRefusal;
export function notificationRefusal(code: Exclude<NotificationRefusalCode, 'T5'>): NotificationRefusal;
export function notificationRefusal(code: NotificationRefusalCode, record?: NotificationRecordName): NotificationRefusal {
  if (code !== 'T5') return family[code];
  return {
    title: 'We couldn’t mark a notification as read',
    description: `${record?.recordNumber ?? ''} · ${record?.recordTitle ?? ''} is still unread in your notifications.`,
    tone: 'danger',
    action: null,
  };
}
