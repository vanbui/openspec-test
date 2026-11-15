import { describe, expect, it } from 'vitest';

import { notificationRefusal } from './notification-refusal-copy';

/*
 * Phase 19.1 (D-29; UI-SPEC §6.2): the Notifications refusal family T, word for word. It lives in its feature module,
 * which only the on-demand panel modules and the Notifications page read, so the shared refusal copy that ships on the
 * request page does not grow (pilot ruling 2026-10-18, C-B5).
 */
describe('notificationRefusal (family T, UI-SPEC §6.2)', () => {
  it.each([
    ['T1', 'We couldn’t mark this notification as read', 'Try again in a moment.', 'danger', 'Try again'],
    ['T2', 'We couldn’t mark this notification as unread', 'Try again in a moment.', 'danger', 'Try again'],
    ['T3', 'We couldn’t mark your notifications as read', 'Try again in a moment.', 'danger', 'Try again'],
    ['T4', 'We couldn’t undo that', 'Your notifications are still marked as read.', 'danger', 'Try again'],
    ['T6', 'This notification is no longer available', 'You can no longer open its record, so it has left your notifications.', 'info', null],
    ['T7', 'You don’t have access to notifications', 'Refresh the page to see what you can open.', 'danger', 'Refresh page'],
  ] as const)('%s holds the exact title, description, tone and action', (code, title, description, tone, action) => {
    expect(notificationRefusal(code)).toEqual({ title, description, tone, action });
  });

  it('T5 names the record still unread, with no action', () => {
    expect(notificationRefusal('T5', { recordNumber: 'RAR-2026-0042', recordTitle: 'Customer portal rollout' })).toEqual({
      title: 'We couldn’t mark a notification as read',
      description: 'RAR-2026-0042 · Customer portal rollout is still unread in your notifications.',
      tone: 'danger',
      action: null,
    });
  });

  it('T6 is info toned, and every other code is danger toned', () => {
    expect(notificationRefusal('T6').tone).toBe('info');
    for (const code of ['T1', 'T2', 'T3', 'T4', 'T7'] as const) expect(notificationRefusal(code).tone).toBe('danger');
    expect(notificationRefusal('T5', { recordNumber: 'RAR-1', recordTitle: 'A' }).tone).toBe('danger');
  });
});
