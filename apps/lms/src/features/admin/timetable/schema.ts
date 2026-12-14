import { z } from 'zod';
import { personIdSchema as id } from '../people/schema';
import { rollEntryInputSchema, sessionRowSchema } from '@/features/timetable/timetable-schema';
import { parseWeek, weekRange } from '@/features/timetable/timetable-model';

const instant = z.iso.datetime({ offset: true });
export const rangeSchema = z.strictObject({ from: z.iso.date(), to: z.iso.date(), classId: id.optional(), campusId: id.optional() })
  .refine(value => { const days = (Date.parse(value.to) - Date.parse(value.from)) / 86400000; return days >= 0 && days <= 42; }, 'Choose a range of at most 42 days.');
export type SessionRange = z.infer<typeof rangeSchema>;
export function parseTimetableQuery(raw: Record<string, string | string[] | undefined>, now = new Date()) {
  if (raw.week !== undefined && (typeof raw.week !== 'string' || !z.iso.date().safeParse(raw.week).success)) return undefined;
  const week = parseWeek(raw.week, now);
  const parsed = rangeSchema.safeParse({ ...(week ? weekRange(week) : {}), ...(raw.classId ? { classId: raw.classId } : {}), ...(raw.campusId ? { campusId: raw.campusId } : {}) });
  return week && parsed.success ? { week, ...parsed.data } : undefined;
}
export function timetableHref(query: { week: string; classId?: string; campusId?: string }) {
  return `/admin/timetable?${new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined) as [string, string][]).toString()}`;
}
export const adminSessionSchema = sessionRowSchema.extend({ updatedAt: instant });
export type AdminSession = z.infer<typeof adminSessionSchema>;
export const sessionsSchema = z.strictObject({ data: z.strictObject({ sessions: z.array(adminSessionSchema).max(2000) }) });
const version = { expectedUpdatedAt: instant, requestId: z.uuid(), reason: z.string().trim().min(1, 'Enter a reason of 1 to 500 characters.').max(500) };
const location = { campusId: id.optional(), room: z.string().trim().max(100).optional(), onlineLink: z.url({ protocol: /^https$/ }).max(2048).optional() };
const hasLocation = (value: { campusId?: string; room?: string; onlineLink?: string }) => Boolean((value.campusId && value.room) || value.onlineLink);
export const generateSchema = z.strictObject({ classId: id, ...version, ...location, weekday: z.number().int().min(1).max(7), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), durationMinutes: z.number().int().min(1).max(480) })
  .refine(hasLocation, { path: ['campusId'], message: 'Choose a campus and room or enter an HTTPS online link.' });
export const cancelSchema = z.strictObject({ sessionId: id, ...version, changeNote: z.string().trim().min(1, 'Enter a change note of 1 to 200 characters.').max(200) });
export const changeSchema = cancelSchema.extend({ ...location, startsAt: instant, endsAt: instant })
  .refine(hasLocation, { path: ['campusId'], message: 'Choose a campus and room or enter an HTTPS online link.' })
  .refine(value => { const duration = Date.parse(value.endsAt) - Date.parse(value.startsAt); return duration > 0 && duration <= 480 * 60000; }, { path: ['endsAt'], message: 'End time must be after start time, within eight hours.' });
export const generatedSchema = z.strictObject({ createdIds: z.array(id).max(200).refine(ids => new Set(ids).size === ids.length), skipped: z.number().int().nonnegative() });
export type TimetableWrite = 'generate' | 'cancel' | 'move' | 'make-up';
export const writeSchema = (kind: TimetableWrite) => kind === 'generate' ? generateSchema : kind === 'cancel' ? cancelSchema : changeSchema;
export const timetableCapability = (kind: 'read' | TimetableWrite) => ({ menuPath: 'Admin:Timetable', operation: kind === 'read' ? 'GET:/api/v1/lms/admin/sessions' : kind === 'generate' ? 'POST:/api/v1/lms/admin/classes/{classId}/sessions/generate' : `POST:/api/v1/lms/admin/sessions/{sessionId}/${kind === 'make-up' ? 'make_up' : kind}` });

/** The Admin correction version belongs to the roll, including its initial null value. */
export const rollCapability = (kind: 'read' | 'correct') => ({ menuPath: 'Admin:Timetable', operation: `${kind === 'read' ? 'GET' : 'PUT'}:/api/v1/lms/admin/sessions/{sessionId}/roll` });
export const correctionSchema = z.strictObject({
  sessionId: id, expectedUpdatedAt: instant.nullable(), requestId: z.uuid(), reason: version.reason,
  entries: z.array(rollEntryInputSchema).min(1, 'Mark every permitted learner before reviewing.').max(200)
    .refine(entries => new Set(entries.map(entry => entry.studentId)).size === entries.length, 'Each learner must appear once.'),
});
export type CorrectionInput = z.infer<typeof correctionSchema>;
