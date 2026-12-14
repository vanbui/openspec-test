import 'server-only';
import { cache } from 'react';
import { getShellAccess } from '@/features/access/access-service';
import type { EffectiveAccess } from '@/features/access/access-schema';
import { hasCapability, markingCapability } from '@/features/access/route-registry';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { responseFailure, type Failure, type Result } from '@/features/shell/result';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import {
  gradebookCapability, gradebookResponseSchema, insightsResponseSchema, testInsightsCapability, tutorHomeworkListSchema, tutorHomeworkOperations,
  tutorHomeworkResponseSchema, tutoredStudentCapability, tutoredStudentResponseSchema,
  type Gradebook, type TestInsights, type TutorHomework, type TutoredStudent,
} from './tutor-schema';

type Admission = () => Promise<{ status: 'available'; access: EffectiveAccess } | { status: Exclude<Failure['status'], 'available'> }>;
const malformed = { status: 'unavailable', reason: 'malformed' } as const;
const failed = (error: unknown): Failure => ({ status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' });
const valid = (value: string | undefined) => value === undefined || documentIdSchema.safeParse(value).success;

/**
 * Typed reads of the Phase 17 Tutor operations (lms-phase-17-tutor-workspace). Navigation visibility is not
 * authorization: every read still goes to Strapi, which decides; a capability check only avoids a doomed request.
 */
export function createTutorService(options: LmsServerClientOptions, admission: Admission = getShellAccess) {
  const client = () => createLmsServerClient(options);
  async function admitted(capability: (access: EffectiveAccess) => boolean): Promise<Failure | undefined> {
    const actor = await admission();
    if (actor.status !== 'available') return actor.status === 'expired' || actor.status === 'refused' ? { status: actor.status } : { status: 'unavailable', reason: 'service' };
    return capability(actor.access) ? undefined : { status: 'refused' };
  }
  const tutorHolds = (operation: string) => (access: EffectiveAccess) => hasCapability(access, markingCapability) && access.operations.includes(operation);
  return {
    /** One gradebook page; columnId narrows the cells to one column (the roster view). */
    async gradebook(classId: string, query: { page?: number; pageSize?: number; columnId?: string } = {}): Promise<Result<Gradebook>> {
      if (!valid(classId) || !valid(query.columnId)) return { status: 'not-found' };
      try {
        const denied = await admitted(access => hasCapability(access, gradebookCapability)); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/classes/{classId}/gradebook', { params: { path: { classId },
          query: { page: query.page ?? 1, pageSize: query.pageSize ?? 25, ...(query.columnId ? { columnId: query.columnId } : {}) } } });
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = gradebookResponseSchema.safeParse(data);
        if (!body.success || body.data.data.class.documentId !== classId) return malformed;
        const columns = new Set(body.data.data.columns.map(column => column.columnId));
        if (query.columnId && !columns.has(query.columnId)) return malformed;
        if (body.data.data.rows.some(row => row.cells.some(cell => !columns.has(cell.columnId)))) return malformed;
        return { status: 'available', data: body.data };
      } catch (error) { return failed(error); }
    },
    /** Every current Student of a class (complete pages), for the queue's Student filter. */
    async classStudents(classId: string): Promise<Result<{ documentId: string; displayName: string }[]>> {
      const students: { documentId: string; displayName: string }[] = [];
      for (let page = 1; page <= 20; page++) {
        const result = await this.gradebook(classId, { page, pageSize: 100 });
        if (result.status !== 'available') return result;
        students.push(...result.data.data.rows.map(row => ({ documentId: row.student.documentId, displayName: row.student.displayName?.trim() || 'Student name unavailable' })));
        if (page >= result.data.meta.pagination.pageCount) return students.length === result.data.meta.pagination.total ? { status: 'available', data: students } : malformed;
      }
      return malformed;
    },
    async student(studentId: string, classId?: string): Promise<Result<TutoredStudent>> {
      if (!valid(studentId) || !valid(classId)) return { status: 'not-found' };
      try {
        const denied = await admitted(access => hasCapability(access, tutoredStudentCapability)); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/tutor/students/{studentId}', { params: { path: { studentId }, query: classId ? { classId } : {} } });
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = tutoredStudentResponseSchema.safeParse(data);
        if (!body.success || body.data.data.student.documentId !== studentId) return malformed;
        return { status: 'available', data: body.data.data };
      } catch (error) { return failed(error); }
    },
    async insights(testId: string): Promise<Result<TestInsights>> {
      if (!valid(testId)) return { status: 'not-found' };
      try {
        const denied = await admitted(access => hasCapability(access, testInsightsCapability)); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/online_tests/{testId}/insights', { params: { path: { testId } } });
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = insightsResponseSchema.safeParse(data);
        if (!body.success || body.data.data.test.documentId !== testId
          || body.data.data.distribution.reduce((sum, bin) => sum + bin.count, 0) > body.data.data.summary.submitted) return malformed;
        return { status: 'available', data: body.data.data };
      } catch (error) { return failed(error); }
    },
    async homework(homeworkId: string): Promise<Result<TutorHomework>> {
      if (!valid(homeworkId)) return { status: 'not-found' };
      try {
        const denied = await admitted(tutorHolds(tutorHomeworkOperations.detail)); if (denied) return denied;
        const { data, response } = await client().GET('/v1/lms/writing_homeworks/{homeworkId}', { params: { path: { homeworkId } } });
        const failure = responseFailure(response); if (failure) return failure.status === 'refused' ? { status: 'not-found' } : failure;
        const body = tutorHomeworkResponseSchema.safeParse(data);
        if (!body.success || body.data.data.documentId !== homeworkId) return malformed;
        return { status: 'available', data: body.data.data };
      } catch (error) { return failed(error); }
    },
    /** Every homework of one tutored class (complete pages), for the queue's homework filter. */
    async classHomework(classId: string): Promise<Result<TutorHomework[]>> {
      if (!valid(classId)) return { status: 'not-found' };
      try {
        const denied = await admitted(tutorHolds(tutorHomeworkOperations.list)); if (denied) return denied;
        const rows: TutorHomework[] = [];
        for (let page = 1; page <= 20; page++) {
          const { data, response } = await client().GET('/v1/lms/writing_homeworks', { params: { query: { classId, page, pageSize: 100 } } });
          const failure = responseFailure(response); if (failure) return failure;
          const body = tutorHomeworkListSchema.safeParse(data);
          if (!body.success || body.data.meta.pagination.page !== page) return malformed;
          rows.push(...body.data.data);
          if (page >= body.data.meta.pagination.pageCount) return rows.length === body.data.meta.pagination.total ? { status: 'available', data: rows } : malformed;
        }
        return malformed;
      } catch (error) { return failed(error); }
    },
  };
}
const requestService = cache(() => createTutorService({ baseUrl: process.env.LMS_API_BASE_URL }));
export const getGradebook = cache((classId: string, page = 1, pageSize = 25, columnId?: string) => requestService().gradebook(classId, { page, pageSize, columnId }));
export const getClassStudents = cache((classId: string) => requestService().classStudents(classId));
export const getTutoredStudent = cache((studentId: string, classId?: string) => requestService().student(studentId, classId));
export const getTestInsights = cache((testId: string) => requestService().insights(testId));
export const getTutorHomework = cache((homeworkId: string) => requestService().homework(homeworkId));
export const getClassHomework = cache((classId: string) => requestService().classHomework(classId));
