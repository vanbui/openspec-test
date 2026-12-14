'use server';
import { revalidatePath } from 'next/cache';
import { createAdminTimetableService } from './service';
import { type TimetableWrite, writeSchema } from './schema';
async function write(kind: TimetableWrite, input: unknown) {
  const parsed = writeSchema(kind).safeParse(input);
  if (!parsed.success) return { status: 'invalid' as const, fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.') || 'form', issue.message])) };
  const result = await createAdminTimetableService({ baseUrl: process.env.LMS_API_BASE_URL }).write(kind, parsed.data);
  if (result.status === 'saved') revalidatePath('/admin/timetable', 'page');
  return result;
}
export async function generateSessions(input: unknown) { return write('generate', input); }
export async function cancelSession(input: unknown) { return write('cancel', input); }
export async function moveSession(input: unknown) { return write('move', input); }
export async function bookMakeUp(input: unknown) { return write('make-up', input); }
export async function readGenerationClass(input: unknown) {
  const { personIdSchema } = await import('../people/schema');
  const parsed = personIdSchema.safeParse(input);
  if (!parsed.success) return { status: 'not-found' as const };
  const { createClassService } = await import('../classes/service');
  return createClassService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(parsed.data);
}
export async function reloadReviewedSession(input: unknown) {
  const { z } = await import('zod');
  const { personIdSchema } = await import('../people/schema');
  const parsed = z.strictObject({ sessionId: personIdSchema, classId: personIdSchema, date: z.iso.date() }).safeParse(input);
  if (!parsed.success) return { status: 'not-found' as const };
  const { addDays } = await import('@/features/classes/class-schedule');
  const result = await createAdminTimetableService({ baseUrl: process.env.LMS_API_BASE_URL }).sessions({ from: addDays(parsed.data.date, -21), to: addDays(parsed.data.date, 21), classId: parsed.data.classId });
  if (result.status !== 'available') return result;
  const row = result.data.find(row => row.documentId === parsed.data.sessionId);
  return row ? { status: 'available' as const, data: row } : { status: 'not-found' as const };
}

export async function correctSessionRoll(input: unknown) {
  const { correctionSchema } = await import('./schema');
  const parsed = correctionSchema.safeParse(input);
  if (!parsed.success) return { status: 'invalid' as const, fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.') || 'form', issue.message])) };
  const result = await createAdminTimetableService({ baseUrl: process.env.LMS_API_BASE_URL }).correctRoll(parsed.data);
  if (result.status === 'saved') revalidatePath(`/admin/timetable/sessions/${parsed.data.sessionId}/roll`, 'page');
  return result;
}
export async function reloadSessionRoll(input: unknown) {
  const { personIdSchema } = await import('../people/schema');
  const parsed = personIdSchema.safeParse(input);
  return parsed.success ? createAdminTimetableService({ baseUrl: process.env.LMS_API_BASE_URL }).roll(parsed.data) : { status: 'not-found' as const };
}
