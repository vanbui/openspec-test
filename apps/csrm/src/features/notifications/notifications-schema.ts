import { z } from 'zod';

import {
  isInAppNotificationDestination,
  NOTIFICATION_KINDS,
  NOTIFICATION_PAGE_SIZES,
  type NotificationListPage,
  type NotificationMarkResult,
  type NotificationPageSize,
  type NotificationSummary,
  type NotificationView,
} from './notifications-domain';

/*
 * Phase 19.1 (D-02, D-03, D-17): the closed parsers of the notification responses, exactly as the specification declares
 * them. Every object is strict, so a key the contract does not declare (a recipient above all) fails the parse, and a
 * destination is accepted only as one of the in-app page shapes, so a server fault can never yield an outside link.
 * Phase 17.2 (D-17, D-18): the closed kind list (`NOTIFICATION_KINDS`, kept in the schema-free `notifications-domain.ts`
 * so client components may import it) holds `contest-point-raised`, `contest-point-answered`, `contest-point-replied`
 * and `assessment-returned`, and the destination check accepts a contest point's `#point-{k}` on an assessment page.
 */

const isoInstantSchema = z.iso.datetime({ offset: true });

const pageSizeSchema = z.union(NOTIFICATION_PAGE_SIZES.map((size) => z.literal(size)) as [
  z.ZodLiteral<10>,
  z.ZodLiteral<25>,
  z.ZodLiteral<50>,
]);

export const notificationSchema = z.object({
  documentId: z.string().min(1).max(255),
  kind: z.enum(NOTIFICATION_KINDS),
  notifiedAt: isoInstantSchema,
  readAt: isoInstantSchema.nullable(),
  sentence: z.string(),
  recordNumber: z.string(),
  recordTitle: z.string(),
  destination: z.string().refine(isInAppNotificationDestination, { message: 'The notification destination is not an in-app page.' }),
}).strict();

const notificationListMetaSchema = z.object({
  pagination: z.object({
    page: z.number().int().min(1),
    pageSize: pageSizeSchema,
    pageCount: z.number().int().min(0),
    total: z.number().int().min(0),
  }).strict(),
  unread: z.number().int().min(0),
  asOf: isoInstantSchema,
}).strict();

export const notificationListResponseSchema = z.object({
  data: z.array(notificationSchema).max(50),
  meta: notificationListMetaSchema,
}).strict();

export const notificationSummarySchema = z.object({
  unread: z.number().int().min(0),
  asOf: isoInstantSchema,
}).strict();

export const notificationSummaryResponseSchema = z.object({ data: notificationSummarySchema }).strict();

export const notificationMarkResultSchema = z.object({
  changed: z.number().int().min(0),
  markedAt: isoInstantSchema.nullable(),
  unread: z.number().int().min(0),
  asOf: isoInstantSchema,
}).strict();

export const notificationMarkResponseSchema = z.object({ data: notificationMarkResultSchema }).strict();

/** The page the contract accepts: a whole number from 1 to 10,000. */
const MAX_NOTIFICATION_PAGE = 10_000;

/** The URL query the Notifications page reads (D-27; UI-SPEC §5.2): the view, the page and its size. */
export type NotificationListUrlQuery = { view: NotificationView; page: number; size: NotificationPageSize };

const firstValue = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);

function readPage(value: unknown): number {
  const text = firstValue(value);
  if (typeof text !== 'string' || !/^[1-9][0-9]{0,4}$/.test(text)) return 1;
  const page = Number(text);
  return page <= MAX_NOTIFICATION_PAGE ? page : 1;
}

function readSize(value: unknown): NotificationPageSize {
  const text = firstValue(value);
  return NOTIFICATION_PAGE_SIZES.find((size) => String(size) === text) ?? 25;
}

/**
 * The Notifications page's closed URL query (T-19.1-31): `view=unread` gives the Unread view and anything else All; `page`
 * is a whole number from 1 to 10,000 and `size` one of 10, 25 or 50, and any other value falls back to 1 and 25. Every
 * other parameter is dropped, so only the view, the page and its size reach the service. It accepts any non-null object,
 * because `next dev` resolves searchParams to a Proxy that `z.record` refuses (as the alerts query does).
 */
export const notificationListUrlQuerySchema = z.looseObject({}).transform((params: Record<string, unknown>): NotificationListUrlQuery => ({
  view: firstValue(params.view) === 'unread' ? 'unread' : 'all',
  page: readPage(params.page),
  size: readSize(params.size),
}));

export function parseNotificationListPayload(payload: unknown): NotificationListPage {
  const { data, meta } = notificationListResponseSchema.parse(payload);
  return { items: data, pagination: meta.pagination, unread: meta.unread, asOf: meta.asOf };
}

export function parseNotificationSummaryPayload(payload: unknown): NotificationSummary {
  return notificationSummaryResponseSchema.parse(payload).data;
}

export function parseNotificationMarkPayload(payload: unknown): NotificationMarkResult {
  return notificationMarkResponseSchema.parse(payload).data;
}
