import 'server-only';
import { cache } from 'react';
import { getShellAccess } from '@/features/access/access-service';
import type { EffectiveAccess } from '@/features/access/access-schema';
import { consentsCapability, familyCapability, hasCapability } from '@/features/access/route-registry';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { MAX_RANGE_DAYS } from '@/features/timetable/timetable-model';
import { attendanceResponseSchema, sessionsResponseSchema, type AttendancePage, type SessionRow } from '@/features/timetable/timetable-schema';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { childrenResponseSchema, consentInputSchema, consentsResponseSchema, progressResponseSchema, resultsResponseSchema, workResponseSchema,
  type ChildProgress, type ChildRow, type ConsentInput, type ConsentRow, type ResultsPage, type WorkRow } from './family-schema';

type Admission = () => Promise<{ status: 'available'; access: EffectiveAccess } | { status: Exclude<Failure['status'], 'available'> }>;
const malformed = { status: 'unavailable', reason: 'malformed' } as const;
const failed = (error: unknown): Failure => ({ status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' });
const day = /^\d{4}-\d{2}-\d{2}$/;
const id = (value: string) => documentIdSchema.safeParse(value).success;
export type ConsentSaveResult = Result<ConsentRow[]> | { status: 'conflict' } | { status: 'invalid' };

/**
 * Typed Parent reads and the consent write (lms-phase-20-families-consent items 7 to 9). Strapi decides every read
 * by the ACTIVE guardian link; a capability check only avoids a doomed request. Any refusal of a child is the page's
 * uniform 404 (QA-06), so another family's child and an unknown id look the same.
 */
export function createFamilyService(options: LmsServerClientOptions, admission: Admission = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(capability: { menuPath: string; operation: string }): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
    return hasCapability(actor.access, capability) ? undefined : { status: 'refused' };
  }
  const childFailure = (response: Response) => {
    const failure = responseFailure(response);
    return failure && failure.status === 'refused' ? { status: 'not-found' as const } : failure;
  };
  const read = (operation: string) => ({ menuPath: familyCapability.menuPath, operation });
  return {
    async children(): Promise<Result<ChildRow[]>> {
      try {
        const denied = await admitted(familyCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/me/children');
        const failure = responseFailure(response); if (failure) return failure;
        const body = childrenResponseSchema.safeParse(data);
        return body.success ? { status: 'available', data: body.data.data } : malformed;
      } catch (error) { return failed(error); }
    },
    async sessions(studentId: string, from: string, to: string): Promise<Result<SessionRow[]>> {
      const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000;
      if (!id(studentId) || !day.test(from) || !day.test(to) || !(span >= 0 && span <= MAX_RANGE_DAYS)) return { status: 'not-found' };
      try {
        const denied = await admitted(read('GET:/api/v1/lms/children/{studentId}/sessions')); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/children/{studentId}/sessions', { params: { path: { studentId }, query: { from, to } } });
        const failure = childFailure(response); if (failure) return failure;
        const body = sessionsResponseSchema.safeParse(data);
        // A Parent never receives an online link (lms-phase-20-families-consent item 8); one in the response is malformed.
        return body.success && body.data.data.every(row => row.onlineLink === null) ? { status: 'available', data: body.data.data } : malformed;
      } catch (error) { return failed(error); }
    },
    async work(studentId: string): Promise<Result<WorkRow[]>> {
      if (!id(studentId)) return { status: 'not-found' };
      try {
        const denied = await admitted(read('GET:/api/v1/lms/children/{studentId}/work')); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/children/{studentId}/work', { params: { path: { studentId } } });
        const failure = childFailure(response); if (failure) return failure;
        const body = workResponseSchema.safeParse(data);
        return body.success ? { status: 'available', data: body.data.data } : malformed;
      } catch (error) { return failed(error); }
    },
    async results(studentId: string, page = 1): Promise<Result<ResultsPage>> {
      if (!id(studentId) || !Number.isSafeInteger(page) || page < 1 || page > 1000) return { status: 'not-found' };
      try {
        const denied = await admitted(read('GET:/api/v1/lms/children/{studentId}/results')); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/children/{studentId}/results', { params: { path: { studentId }, query: { page, pageSize: 25 } } });
        const failure = childFailure(response); if (failure) return failure;
        const body = resultsResponseSchema.safeParse(data);
        return body.success && body.data.meta.pagination.page === page ? { status: 'available', data: body.data } : malformed;
      } catch (error) { return failed(error); }
    },
    async attendance(studentId: string, page = 1): Promise<Result<AttendancePage>> {
      if (!id(studentId) || !Number.isSafeInteger(page) || page < 1 || page > 1000) return { status: 'not-found' };
      try {
        const denied = await admitted(read('GET:/api/v1/lms/children/{studentId}/attendance')); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/children/{studentId}/attendance', { params: { path: { studentId }, query: { page, pageSize: 25 } } });
        const failure = childFailure(response); if (failure) return failure;
        const body = attendanceResponseSchema.safeParse(data);
        return body.success && body.data.meta.pagination.page === page ? { status: 'available', data: body.data } : malformed;
      } catch (error) { return failed(error); }
    },
    async progress(studentId: string): Promise<Result<ChildProgress>> {
      if (!id(studentId)) return { status: 'not-found' };
      try {
        const denied = await admitted(read('GET:/api/v1/lms/children/{studentId}/progress')); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/children/{studentId}/progress', { params: { path: { studentId } } });
        const failure = childFailure(response); if (failure) return failure;
        const body = progressResponseSchema.safeParse(data);
        return body.success ? { status: 'available', data: body.data.data } : malformed;
      } catch (error) { return failed(error); }
    },
    async consents(studentId: string): Promise<Result<ConsentRow[]>> {
      if (!id(studentId)) return { status: 'not-found' };
      try {
        const denied = await admitted(consentsCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/children/{studentId}/consents', { params: { path: { studentId } } });
        const failure = childFailure(response); if (failure) return failure;
        const body = consentsResponseSchema.safeParse(data);
        return body.success ? { status: 'available', data: body.data.data } : malformed;
      } catch (error) { return failed(error); }
    },
    async saveConsents(input: ConsentInput): Promise<ConsentSaveResult> {
      const parsed = consentInputSchema.safeParse(input);
      if (!parsed.success) return { status: 'invalid' };
      const { studentId, changes } = parsed.data;
      try {
        const denied = await admitted({ menuPath: consentsCapability.menuPath, operation: 'PUT:/api/v1/lms/children/{studentId}/consents' }); if (denied) return denied;
        const { data, response } = await client().PUT('/v1/lms/children/{studentId}/consents', { params: { path: { studentId } }, body: { data: changes } });
        if (response.status === 409) return { status: 'conflict' };
        if (response.status === 400) return { status: 'invalid' };
        const failure = childFailure(response); if (failure) return failure;
        const body = consentsResponseSchema.safeParse(data);
        return body.success ? { status: 'available', data: body.data.data } : malformed;
      } catch (error) { return failed(error); }
    },
  };
}
const requestService = cache(() => createFamilyService({ baseUrl: process.env.LMS_API_BASE_URL }));
export const getChildren = cache(() => requestService().children());
export const getChildSessions = cache((studentId: string, from: string, to: string) => requestService().sessions(studentId, from, to));
export const getChildWork = cache((studentId: string) => requestService().work(studentId));
export const getChildResults = cache((studentId: string, page = 1) => requestService().results(studentId, page));
export const getChildAttendance = cache((studentId: string, page = 1) => requestService().attendance(studentId, page));
export const getChildProgress = cache((studentId: string) => requestService().progress(studentId));
export const getChildConsents = cache((studentId: string) => requestService().consents(studentId));
/** Uncached: each save is its own request. */
export const saveChildConsents = (input: ConsentInput) => createFamilyService({ baseUrl: process.env.LMS_API_BASE_URL }).saveConsents(input);
