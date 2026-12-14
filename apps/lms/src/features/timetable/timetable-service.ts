import 'server-only';
import { cache } from 'react';
import { getShellAccess } from '@/features/access/access-service';
import type { EffectiveAccess } from '@/features/access/access-schema';
import { attendanceCapability, hasCapability, rollCapability, timetableCapability } from '@/features/access/route-registry';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { MAX_RANGE_DAYS } from './timetable-model';
import { attendanceResponseSchema, rollInputSchema, rollResponseSchema, sessionsResponseSchema, type AttendancePage, type Roll, type RollInput, type SessionRow } from './timetable-schema';

type Admission = () => Promise<{ status: 'available'; access: EffectiveAccess } | { status: Exclude<Failure['status'], 'available'> }>;
const malformed = { status: 'unavailable', reason: 'malformed' } as const;
const failed = (error: unknown): Failure => ({ status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' });
const valid = (value: string | undefined) => value === undefined || documentIdSchema.safeParse(value).success;
const day = /^\d{4}-\d{2}-\d{2}$/;
export type RollSaveResult = Result<Roll> | { status: 'conflict' } | { status: 'closed' } | { status: 'invalid' };

/**
 * Typed reads and the roll write of the Phase 19 timetable (lms-phase-19-timetable-attendance). Navigation visibility
 * is not authorization: Strapi decides every read; a capability check only avoids a doomed request.
 */
export function createTimetableService(options: LmsServerClientOptions, admission: Admission = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(capability: { menuPath: string; operation: string }): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
    return hasCapability(actor.access, capability) ? undefined : { status: 'refused' };
  }
  return {
    async sessions(from: string, to: string, classId?: string): Promise<Result<SessionRow[]>> {
      const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000;
      if (!day.test(from) || !day.test(to) || !(span >= 0 && span <= MAX_RANGE_DAYS) || !valid(classId)) return { status: 'not-found' };
      try {
        const denied = await admitted(timetableCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/sessions', { params: { query: { from, to, ...(classId ? { classId } : {}) } } });
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = sessionsResponseSchema.safeParse(data);
        if (!body.success || (classId && body.data.data.some(row => row.class.documentId !== classId))) return malformed;
        return { status: 'available', data: body.data.data };
      } catch (error) { return failed(error); }
    },
    async roll(sessionId: string): Promise<Result<Roll>> {
      if (!valid(sessionId)) return { status: 'not-found' };
      try {
        const denied = await admitted(rollCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/sessions/{sessionId}/roll', { params: { path: { sessionId } } });
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = rollResponseSchema.safeParse(data);
        if (!body.success || body.data.data.session.documentId !== sessionId) return malformed;
        return { status: 'available', data: body.data.data };
      } catch (error) { return failed(error); }
    },
    async saveRoll(input: RollInput): Promise<RollSaveResult> {
      const parsed = rollInputSchema.safeParse(input);
      if (!parsed.success) return { status: 'invalid' };
      const { sessionId, expectedUpdatedAt, entries } = parsed.data;
      try {
        const denied = await admitted({ menuPath: rollCapability.menuPath, operation: 'PUT:/api/v1/lms/sessions/{sessionId}/roll' }); if (denied) return denied;
        const { data, error, response } = await client().PUT('/v1/lms/sessions/{sessionId}/roll', { params: { path: { sessionId } },
          body: { data: { expectedUpdatedAt, entries: entries.map(entry => ({ studentId: entry.studentId, status: entry.status,
            absenceReason: entry.absenceReason ?? null, note: entry.note?.trim() ? entry.note.trim() : null })) } } });
        if (response.status === 409) {
          const code = (error as { error?: { details?: { code?: unknown } } } | undefined)?.error?.details?.code;
          return code === 'ROLL_CHANGED' ? { status: 'conflict' } : { status: 'closed' };
        }
        if (response.status === 400 || response.status === 422) return { status: 'invalid' };
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = rollResponseSchema.safeParse(data);
        if (!body.success || body.data.data.session.documentId !== sessionId) return malformed;
        return { status: 'available', data: body.data.data };
      } catch (error) { return failed(error); }
    },
    async attendance(page = 1, classId?: string): Promise<Result<AttendancePage>> {
      if (!Number.isSafeInteger(page) || page < 1 || page > 1000 || !valid(classId)) return { status: 'not-found' };
      try {
        const denied = await admitted(attendanceCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/attendance', { params: { query: { page, pageSize: 25, ...(classId ? { classId } : {}) } } });
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = attendanceResponseSchema.safeParse(data);
        if (!body.success || body.data.meta.pagination.page !== page) return malformed;
        return { status: 'available', data: body.data };
      } catch (error) { return failed(error); }
    },
  };
}
const requestService = cache(() => createTimetableService({ baseUrl: process.env.LMS_API_BASE_URL }));
export const getSessions = cache((from: string, to: string, classId?: string) => requestService().sessions(from, to, classId));
export const getRoll = cache((sessionId: string) => requestService().roll(sessionId));
export const getOwnAttendance = cache((page = 1, classId?: string) => requestService().attendance(page, classId));
/** Uncached: each save is its own request. */
export const saveRoll = (input: RollInput) => createTimetableService({ baseUrl: process.env.LMS_API_BASE_URL }).saveRoll(input);
