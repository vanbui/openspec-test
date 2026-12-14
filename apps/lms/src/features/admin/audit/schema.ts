import { z } from 'zod';
import { auditEventSchema, historyEventTypes, personIdSchema } from '../people/schema';
import { paginationSchema } from '../enrolments/schema';
import { centreInstant } from '../enrolments/model';
import { centreDate } from '@/features/classes/class-schedule';

export const auditActions = historyEventTypes;
export const targetTypes = ['enrolment', 'learner-profile', 'class', 'session', 'placement', 'import-preview', 'export', 'event-log'] as const;
export const changeFields = ['enrolmentStatus', 'lifecycleStatus', 'classId', 'academicPeriodId', 'subjectLevelId', 'trialSessionId', 'placementAssignmentId',
  'campusId', 'personId', 'guardianId', 'learnerId', 'roleId', 'tutorIds', 'studentIds', 'status', 'startsAt', 'endsAt', 'consentKind', 'consentStatus',
  'daySchoolLevel', 'gender', 'points', 'className', 'reason', 'decisionEventId', 'channel', 'contactedAt', 'contactOutcome'] as const;
const selectors = { actorId: personIdSchema.optional(), action: z.enum(auditActions).optional(), targetType: z.enum(targetTypes).optional(),
  targetId: personIdSchema.optional(), studentId: personIdSchema.optional() };
const pageNumber = z.union([z.number(), z.string().regex(/^[1-9]\d*$/)]).pipe(z.coerce.number<string | number>().int().min(1));
export const auditFiltersSchema = z.strictObject({ ...selectors, from: z.iso.date().optional(), to: z.iso.date().optional(),
  page: pageNumber.pipe(z.number().max(100000)).default(1), pageSize: pageNumber.pipe(z.number().max(100)).default(25) });
export type AuditFilters = z.infer<typeof auditFiltersSchema>;
export const auditQuerySchema = z.strictObject({ ...selectors, from: z.iso.datetime(), to: z.iso.datetime(), page: z.number().int().min(1).max(100000), pageSize: z.number().int().min(1).max(100) })
  .refine(q => Date.parse(q.to) >= Date.parse(q.from) && Date.parse(q.to) - Date.parse(q.from) <= 366 * 86400000);
export const safeEventSchema = auditEventSchema.extend({ changes: z.array(z.strictObject({ field: z.enum(changeFields), before: z.string().max(500).nullable(), after: z.string().max(500).nullable() })) });
export const auditPageSchema = z.strictObject({ data: z.array(safeEventSchema), pagination: paginationSchema });
export type AuditPage = z.infer<typeof auditPageSchema>;
export type SafeEvent = z.infer<typeof safeEventSchema>;
export const actionLabel = (value: string) => value.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
export function auditHref(filters: AuditFilters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value !== undefined) params.set(key, String(value));
  return `/admin/audit?${params}`;
}
/** Date controls are centre calendar days; elapsed UTC duration is checked after conversion. */
export function parseAuditFilters(input: Record<string, unknown>, now = new Date()): { filters: AuditFilters; query?: z.infer<typeof auditQuerySchema>; error?: string } {
  const parsed = auditFiltersSchema.safeParse(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== '' && value !== undefined)));
  if (!parsed.success) return { filters: { page: 1, pageSize: 25 }, error: 'Check the audit filters.' };
  const filters = parsed.data;
  const endDay = filters.to ?? centreDate(now);
  const prior = new Date(`${endDay}T12:00:00Z`); prior.setUTCDate(prior.getUTCDate() - 29);
  filters.to = endDay;
  filters.from ??= prior.toISOString().slice(0, 10);
  const from = centreInstant(filters.from, '00:00');
  const end = centreInstant(filters.to, '23:59');
  if (!from || !end) return { filters, error: 'Check the audit filters.' };
  const to = new Date(Date.parse(end) + 59999).toISOString();
  if (from > to) return { filters, error: 'Choose an end date on or after the start date.' };
  if (Date.parse(to) - Date.parse(from) > 366 * 86400000) return { filters, error: 'Choose a date range of 366 days or fewer.' };
  return { filters, query: auditQuerySchema.parse({ ...filters, from, to }) };
}
