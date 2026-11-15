'use server';

import { z } from 'zod';

import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import type { TransportResult } from '@/lib/api/transport/server-client';
import {
  NOTIFICATION_MARK_IDS_MAX,
  NOTIFICATION_VIEWS,
  type NotificationListPage,
  type NotificationMarkResult,
  type NotificationSummary,
} from './notifications-domain';
import { getNotificationSummary, listNotifications, markNotifications } from './notifications-service';

/*
 * Phase 19.1 (D-02, D-03, D-19; T-19.1-26): the notification centre's Server Actions. An action is a public POST, so
 * each validates its input with a closed schema before anything is read, reads the session, and calls only the typed
 * service, which names no recipient: Strapi scopes every operation to the resolved IdamBox User and authorises it.
 * None revalidates, sets a cookie or refreshes (UI-SPEC §6.1): a mark returns the exact unread count and its asOf, which
 * the header's count adopts, and a read changes nothing. A failure returns its status alone, never the served message:
 * the panel, the item and the marks choose family T's words or the panel's error state by that status, a 403 included
 * (T7), so the words are chosen in one place (WD-01, WD-04).
 */

export type NotificationActionResult<T> = { ok: true; data: T } | { ok: false; status: number | null };

/* D-03: the list's closed query, written out so the bounds read at the boundary. */
const listInputSchema = z.object({
  view: z.enum(NOTIFICATION_VIEWS),
  page: z.number().int().min(1).max(10_000),
  pageSize: z.union([z.literal(10), z.literal(25), z.literal(50)]),
}).strict();

/* D-19: a mark by id names 1 to 50 distinct ids of 1 to 255 characters. */
const markInputSchema = z.object({
  ids: z.array(z.string().min(1).max(255)).min(1).max(NOTIFICATION_MARK_IDS_MAX).refine((ids) => new Set(ids).size === ids.length),
  read: z.boolean(),
}).strict();

const isoInstant = z.iso.datetime({ offset: true });

/* D-19 (19.1-09): Mark all as read is bounded by the asOf of the view the person saw, and its Undo names that mark's read time. */
const markAllInputSchema = z.object({ asOf: isoInstant }).strict();
const undoMarkAllInputSchema = z.object({ markedAt: isoInstant }).strict();

const refused = (status: number | null): { ok: false; status: number | null } => ({ ok: false, status });

/** A service call's data, or its failure's status alone. */
function failure<T>(result: TransportResult<T>): NotificationActionResult<T> {
  if (result.error === null) return { ok: true, data: result.data };
  return refused(result.error.status ?? null);
}

async function signedIn(): Promise<boolean> {
  return (await getSessionAdapter().current()) !== null;
}

/** One page of the caller's own notifications, newest first (the panel reads the latest ten). */
export async function listNotificationsAction(input: unknown): Promise<NotificationActionResult<NotificationListPage>> {
  const parsed = listInputSchema.safeParse(input);
  if (!parsed.success) return refused(400);
  if (!(await signedIn())) return refused(401);
  return failure(await listNotifications(parsed.data));
}

/** The caller's own unread count, at the server's time of the read. */
export async function getNotificationSummaryAction(): Promise<NotificationActionResult<NotificationSummary>> {
  if (!(await signedIn())) return refused(401);
  return failure(await getNotificationSummary());
}

/** Marks the caller's own notifications read or unread by id, returning the exact unread count after the change. */
export async function markNotificationsAction(input: unknown): Promise<NotificationActionResult<NotificationMarkResult>> {
  const parsed = markInputSchema.safeParse(input);
  if (!parsed.success) return refused(400);
  if (!(await signedIn())) return refused(401);
  return failure(await markNotifications(parsed.data));
}

/** Marks read every unread notification of the caller's up to the asOf of the view they saw (D-19). */
export async function markAllNotificationsReadAction(input: unknown): Promise<NotificationActionResult<NotificationMarkResult>> {
  const parsed = markAllInputSchema.safeParse(input);
  if (!parsed.success) return refused(400);
  if (!(await signedIn())) return refused(401);
  return failure(await markNotifications({ all: true, asOf: parsed.data.asOf }));
}

/** Marks unread exactly the notifications one Mark all as read marked, by the single read time it returned (D-19). */
export async function undoMarkAllNotificationsAction(input: unknown): Promise<NotificationActionResult<NotificationMarkResult>> {
  const parsed = undoMarkAllInputSchema.safeParse(input);
  if (!parsed.success) return refused(400);
  if (!(await signedIn())) return refused(401);
  return failure(await markNotifications({ undo: true, markedAt: parsed.data.markedAt }));
}
