import 'server-only';

import { z } from 'zod';

import {
  createStrapiClient,
  normalizeResponseParserError,
  normalizeTransportError,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import type {
  NotificationListPage,
  NotificationListQuery,
  NotificationMarkInput,
  NotificationMarkResult,
  NotificationSummary,
} from './notifications-domain';
import {
  notificationListResponseSchema,
  notificationMarkResponseSchema,
  notificationSummaryResponseSchema,
  parseNotificationListPayload,
  parseNotificationMarkPayload,
  parseNotificationSummaryPayload,
} from './notifications-schema';

/*
 * Phase 19.1 (D-02, D-03, D-36): the caller's own notifications, through Strapi only. No call names a recipient: Strapi
 * scopes every operation to the resolved IdamBox User and refuses the service identity.
 */

export const responseParserModule = {
  modulePath: 'features/notifications/notifications-service.ts',
  mode: 'parsers' as const,
  parsers: [
    {
      label: 'notifications.listNotifications',
      component: 'NotificationListResponse',
      parser: notificationListResponseSchema,
    },
    {
      label: 'notifications.getNotificationSummary',
      component: 'NotificationSummaryResponse',
      parser: notificationSummaryResponseSchema,
    },
    {
      label: 'notifications.markNotifications',
      component: 'NotificationMarkResponse',
      parser: notificationMarkResponseSchema,
    },
  ] as const satisfies readonly ContractResponseParser[],
};

/** One page of the caller's own notifications (GET /api/v1/notifications), newest first, worded and linked by Strapi. */
export async function listNotifications(query: NotificationListQuery): Promise<TransportResult<NotificationListPage>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.GET('/v1/notifications', {
      params: { query: { view: query.view, page: query.page, pageSize: query.pageSize } },
    });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parseNotificationListPayload(data), error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('notifications.listNotifications');
    return normalizeTransportError(error);
  }
}

/** The caller's own unread count (GET /api/v1/notifications/summary). */
export async function getNotificationSummary(): Promise<TransportResult<NotificationSummary>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.GET('/v1/notifications/summary');
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parseNotificationSummaryPayload(data), error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('notifications.getNotificationSummary');
    return normalizeTransportError(error);
  }
}

/** The body Strapi reads for each mark form (D-19); the recipient is never named. */
function markBody(input: NotificationMarkInput) {
  if ('ids' in input) return { data: { ids: [...input.ids], read: input.read } };
  if ('all' in input) return { data: { all: true as const, asOf: input.asOf } };
  return { data: { undo: true as const, markedAt: input.markedAt } };
}

/** Marks the caller's own notifications by id, all up to the view they saw, or undoes that (POST /api/v1/notifications/read). */
export async function markNotifications(input: NotificationMarkInput): Promise<TransportResult<NotificationMarkResult>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.POST('/v1/notifications/read', { body: markBody(input) });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parseNotificationMarkPayload(data), error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('notifications.markNotifications');
    return normalizeTransportError(error);
  }
}
