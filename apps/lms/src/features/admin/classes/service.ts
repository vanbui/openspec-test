import 'server-only';
import { z } from 'zod';
import { getShellAccess } from '@/features/access/access-service';
import type { AccessResult } from '@/features/access/access-schema';
import { hasCapability, adminClassTutorsCapability, adminRosterCapability, adminClassesCapability, adminClassCapability, adminClassWriteCapability, adminReferencesCapability } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { personIdSchema } from '../people/schema';
import { paginationSchema } from '../enrolments/schema';
import { classPageQuerySchema, tutorQuerySchema, tutorAssignmentSchema, referencePageSchema, rosterPageSchema, type ClassPageQuery, type TutorQuery, type ReferencePage, type RosterPage, classSchema, classPageSchema, classQuerySchema, createClassSchema, updateClassSchema, referenceReadSchema, type AdminClass, type ClassPage, type ClassQuery, type Reference } from './schema';
export type ClassWriteResult = { status: 'saved'; data: AdminClass } | { status: 'invalid'; fields: Record<string, string> }
  | { status: 'conflict'; code: 'STALE_WRITE' | 'CLASS_REFERENCES_IMMUTABLE' | 'REQUEST_REPLAY_CONFLICT' | 'SELF_ADMINISTRATION_REFUSED' | 'PERSON_INELIGIBLE' }
  | { status: 'uncertain' } | Exclude<Failure, { status: 'unavailable' }>;
export function createClassService(options: LmsServerClientOptions, admission: () => Promise<AccessResult> = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(capability: { menuPath: string; operation: string }): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
    return hasCapability(actor.access, capability) ? undefined : { status: 'refused' };
  }
  async function write(kind: 'create' | 'update' | 'tutors', input: unknown): Promise<ClassWriteResult> {
    const parsed = (kind === 'create' ? createClassSchema : kind === 'tutors' ? tutorAssignmentSchema : updateClassSchema).safeParse(input);
    if (!parsed.success) return { status: 'invalid', fields: Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.') || 'form', issue.message])) };
    try {
      const denied = await admitted(kind === 'tutors' ? adminClassTutorsCapability : adminClassWriteCapability(kind)); if (denied) return denied.status === 'unavailable' ? { status: 'uncertain' } : denied;
      const value = parsed.data;
      const sent = kind === 'tutors' && 'tutorIds' in value
        ? await client().PUT('/v1/lms/admin/classes/{classId}/tutors', { params: { path: { classId: value.classId } }, body: { data: { expectedUpdatedAt: value.expectedUpdatedAt, requestId: value.requestId, tutorIds: value.tutorIds, reason: value.reason } } })
        : 'classId' in value
        ? await client().PUT('/v1/lms/admin/classes/{classId}', { params: { path: { classId: value.classId } }, body: { data: (({ classId: _id, ...body }) => body)(value) } })
        : await client().POST('/v1/lms/admin/classes', { body: { data: value as z.infer<typeof createClassSchema> } });
      if (sent.response.status === 409) {
        const code = (sent.error as { error?: { details?: { code?: string } } })?.error?.details?.code;
        return { status: 'conflict', code: code === 'CLASS_REFERENCES_IMMUTABLE' || code === 'REQUEST_REPLAY_CONFLICT' || code === 'SELF_ADMINISTRATION_REFUSED' || code === 'PERSON_INELIGIBLE' ? code : 'STALE_WRITE' };
      }
      if (sent.response.status === 400) return { status: 'invalid', fields: { form: kind === 'tutors' ? 'Review your Tutor selection and reason. A selected Tutor may no longer be eligible.' : 'Check the highlighted fields. Dates must lie inside the academic period and the online link must use HTTPS.' } };
      const failure = sent.response.status === 201 && kind === 'create' ? undefined : responseFailure(sent.response); if (failure) return failure.status === 'unavailable' ? { status: 'uncertain' } : failure;
      const body = classSchema.safeParse(sent.data?.data);
      return body.success && sent.response.status === (kind === 'create' ? 201 : 200) && (!('classId' in value) || body.data.documentId === value.classId)
        ? { status: 'saved', data: body.data } : { status: 'uncertain' };
    } catch { return { status: 'uncertain' }; }
  }
  return {
    async tutorCandidates(input: TutorQuery): Promise<Result<ReferencePage>> {
      const query = tutorQuerySchema.safeParse(input); if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminReferencesCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/references', { params: { query: { kind: 'tutors', ...query.data } } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = referencePageSchema.safeParse(data);
        return body.success && body.data.pagination.page === query.data.page && body.data.pagination.pageSize === query.data.pageSize && new Set(body.data.data.map(row => row.documentId)).size === body.data.data.length && (!body.data.pagination.hasMore || body.data.data.length > 0)
          ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async roster(classId: string, input: ClassPageQuery): Promise<Result<RosterPage>> {
      const query = classPageQuerySchema.safeParse(input); if (!personIdSchema.safeParse(classId).success || !query.success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminRosterCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/classes/{classId}/roster', { params: { path: { classId }, query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = rosterPageSchema.safeParse(data);
        return body.success && body.data.pagination.page === query.data.page && body.data.pagination.pageSize === query.data.pageSize && new Set(body.data.data.map(row => row.studentId)).size === body.data.data.length && (!body.data.pagination.hasMore || body.data.data.length > 0)
          ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    setTutors: (input: unknown) => write('tutors', input),
    async list(input: ClassQuery): Promise<Result<ClassPage>> {
      const query = classQuerySchema.safeParse(input); if (!query.success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminClassesCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/classes', { params: { query: query.data } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = classPageSchema.safeParse(data);
        return body.success && body.data.pagination.page === query.data.page && body.data.pagination.pageSize === query.data.pageSize ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async detail(classId: string): Promise<Result<AdminClass>> {
      if (!personIdSchema.safeParse(classId).success) return { status: 'not-found' };
      try {
        const denied = await admitted(adminClassCapability); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/admin/classes/{classId}', { params: { path: { classId } } });
        const failure = responseFailure(response); if (failure) return failure;
        const body = classSchema.safeParse(data?.data);
        return body.success && body.data.documentId === classId ? { status: 'available', data: body.data } : { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    async references(kind: 'campuses' | 'academicPeriods' | 'subjectLevels'): Promise<Result<Reference[]>> {
      try {
        const denied = await admitted(adminReferencesCapability); if (denied) return denied;
        const rows: Reference[] = [];
        for (let page = 1; page <= 10000; page++) {
          const { data, response } = await client().GET('/v1/lms/admin/references', { params: { query: { kind, page, pageSize: 100 } } });
          const failure = responseFailure(response); if (failure) return failure;
          const body = z.strictObject({ data: z.array(referenceReadSchema), pagination: paginationSchema }).safeParse(data);
          if (!body.success || body.data.pagination.page !== page || body.data.pagination.pageSize !== 100 || (body.data.pagination.hasMore && !body.data.data.length)) return { status: 'unavailable', reason: 'malformed' };
          rows.push(...body.data.data);
          if (!body.data.pagination.hasMore) return new Set(rows.map(row => row.documentId)).size === rows.length ? { status: 'available', data: rows } : { status: 'unavailable', reason: 'malformed' };
        }
        return { status: 'unavailable', reason: 'malformed' };
      } catch { return { status: 'unavailable', reason: 'network' }; }
    },
    create: (input: unknown) => write('create', input), update: (input: unknown) => write('update', input),
  };
}
