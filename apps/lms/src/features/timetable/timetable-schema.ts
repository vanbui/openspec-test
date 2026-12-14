import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
import { documentIdSchema } from '@/features/classes/classes-schema';

/* lms-phase-19-timetable-attendance items 3 to 6: strict parses of the approved timetable reads and the roll write. */
const instant = z.iso.datetime({ offset: true });
const count = z.number().int().safe().nonnegative();
const named = z.strictObject({ documentId: documentIdSchema, name: z.string() });
export const attendanceStatuses = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as const;
export const absenceReasons = ['SICK', 'FAMILY', 'APPOINTMENT', 'TRAVEL', 'OTHER'] as const;
const status = z.enum(attendanceStatuses);
const reason = z.enum(absenceReasons).nullable();

export const sessionRowSchema = z.strictObject({
  documentId: documentIdSchema,
  class: z.strictObject({ documentId: documentIdSchema, name: z.string(), subjectLevelName: z.string().nullable() }),
  startsAt: instant, endsAt: instant, status: z.enum(['SCHEDULED', 'CANCELLED']), kind: z.enum(['REGULAR', 'MAKE_UP']),
  campus: named.nullable(), room: z.string().nullable(), onlineLink: z.url({ protocol: /^https$/ }).nullable(),
  makeUpForStartsAt: instant.nullable(), originalStartsAt: instant.nullable(), changeNote: z.string().nullable(),
}) satisfies z.ZodType<components['schemas']['LmsSessionRow']>;
export type SessionRow = z.infer<typeof sessionRowSchema>;
export const sessionsResponseSchema = z.strictObject({ data: z.array(sessionRowSchema).max(2000) });

export const rollEntrySchema = z.strictObject({
  student: z.strictObject({ documentId: documentIdSchema, displayName: z.string().optional() }),
  attendance: z.strictObject({ status, absenceReason: reason, note: z.string().nullable(), recordedAt: instant }).nullable(),
});
export const rollResponseSchema = z.strictObject({ data: z.strictObject({
  session: sessionRowSchema, rollOpen: z.boolean(), updatedAt: instant.nullable(), entries: z.array(rollEntrySchema).max(500),
}) }) satisfies z.ZodType<components['schemas']['LmsSessionRollResponse']>;
export type Roll = z.infer<typeof rollResponseSchema>['data'];

export const rollEntryInputSchema = z.strictObject({
  studentId: documentIdSchema, status, absenceReason: reason.optional(), note: z.string().max(200).nullable().optional(),
}).refine(entry => (entry.status === 'ABSENT' || entry.status === 'EXCUSED') === (entry.absenceReason != null), { message: 'reason' });
export const rollInputSchema = z.strictObject({
  sessionId: documentIdSchema, expectedUpdatedAt: instant.nullable(), entries: z.array(rollEntryInputSchema).min(1).max(200),
});
export type RollInput = z.infer<typeof rollInputSchema>;

export const attendanceResponseSchema = z.strictObject({
  data: z.array(z.strictObject({ sessionId: documentIdSchema, startsAt: instant, endsAt: instant, class: named, status, absenceReason: reason })).max(100),
  meta: z.strictObject({
    pagination: z.strictObject({ page: count.min(1), pageSize: count.min(1).max(100), pageCount: count, total: count }),
    counts: z.strictObject({ present: count, late: count, absent: count, excused: count, notRecorded: count }),
  }),
}) satisfies z.ZodType<components['schemas']['LmsListOwnAttendanceResponse']>;
export type AttendancePage = z.infer<typeof attendanceResponseSchema>;
