import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, isTutorWithoutEnrolment, routeRegistry, studentCapabilityEligible } from '@/features/access/route-registry';
import { paginationModel, type RouteQuery } from '@/features/classes/classes-service';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { documentIdSchema, homeworkResponseSchema, homeworksResponseSchema, writingQuerySchema, writingRouteQuerySchema, type Homework, type WritingQuery } from './writing-schema';

export type WritingList = { homeworks: Homework[]; pagination?: { page: number; pageSize: number; pageCount: number; total: number }; stale: boolean; classId?: string };
export type WritingPageResult<T> = Result<T> | { status: 'membership-unavailable' } | { status: 'unenrolled' } | { status: 'for-students' };
export const homeworkCapability = routeRegistry.find(route => route.href === '/homework')!;

/** Construct inside one request: promise reuse never retains a caller across requests. */
export function createWritingService(options: LmsServerClientOptions) {
  const listReads = new Map<string, Promise<Result<WritingList>>>();
  const detailReads = new Map<string, Promise<Result<Homework>>>();
  function memo<T>(pending: Map<string, Promise<Result<T>>>, key: string, read: () => Promise<Result<T>>): Promise<Result<T>> {
    let promise = pending.get(key);
    if (!promise) { promise = read(); pending.set(key, promise); }
    return promise;
  }
  return {
    list(query: WritingQuery = {}): Promise<Result<WritingList>> {
      const parsed = writingQuerySchema.safeParse(query);
      if (!parsed.success) return Promise.resolve({ status: 'unavailable', reason: 'malformed' });
      const params = parsed.data;
      return memo(listReads, `list:${JSON.stringify(params)}`, async () => {
        try {
          const { data, response } = await createLmsServerClient(options).GET('/v1/lms/writing_homeworks', { params: { query: params } });
          const failure = responseFailure(response);
          if (failure) return failure;
          const body = homeworksResponseSchema.safeParse(data);
          if (!body.success || body.data.data.length > params.pageSize) return { status: 'unavailable', reason: 'malformed' };
          const pagination = body.data.meta?.pagination;
          if (pagination && (pagination.page !== params.page || pagination.pageSize !== params.pageSize
            || pagination.pageCount !== Math.ceil(pagination.total / params.pageSize)
            || body.data.data.length !== Math.min(params.pageSize, Math.max(0, pagination.total - (params.page - 1) * params.pageSize)))) return { status: 'unavailable', reason: 'malformed' };
          if (new Set(body.data.data.map(row => row.documentId)).size !== body.data.data.length) return { status: 'unavailable', reason: 'malformed' };
          return { status: 'available', data: { homeworks: body.data.data, pagination, stale: params.page > 1 && body.data.data.length === 0, classId: params.classId } };
        } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
      });
    },
    detail(homeworkId: string): Promise<Result<Homework>> {
      if (!documentIdSchema.safeParse(homeworkId).success) return Promise.resolve({ status: 'not-found' });
      return memo(detailReads, `detail:${homeworkId}`, async () => {
        try {
          const { data, response } = await createLmsServerClient(options).GET('/v1/lms/writing_homeworks/{homeworkId}', { params: { path: { homeworkId } } });
          const failure = responseFailure(response);
          if (failure) return failure;
          const body = homeworkResponseSchema.safeParse(data);
          return body.success && body.data.data.documentId === homeworkId ? { status: 'available', data: body.data.data } : { status: 'unavailable', reason: 'malformed' };
        } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
      });
    },
  };
}

const requestService = cache(() => createWritingService({ baseUrl: process.env.LMS_API_BASE_URL }));
async function writingAccess(detail: boolean): Promise<WritingPageResult<true>> {
  const shell = await getShellAccess();
  if (shell.status !== 'available') return shell.status === 'unavailable' ? { status: 'unavailable', reason: 'service' } : shell;
  if (!hasCapability(shell.access, homeworkCapability)) return { status: 'refused' };
  if (shell.membership.status === 'unavailable') return { status: 'membership-unavailable' };
  // P10-06: a Tutor who opens a Student homework URL is pointed to Marking, never to enrolment.
  if (isTutorWithoutEnrolment(shell.access, shell.membership)) return { status: 'for-students' };
  if (shell.membership.status === 'available' && !shell.membership.hasStudentEnrolment) return { status: 'unenrolled' };
  if (!studentCapabilityEligible(shell.access, shell.membership, homeworkCapability)
    || (detail && !shell.access.operations.includes('GET:/api/v1/lms/writing_homeworks/{homeworkId}'))) return { status: 'refused' };
  return { status: 'available', data: true };
}
function expire<T>(result: Result<T>, returnTo: string) {
  if (result.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(returnTo)}`);
  return result;
}
export const getHomeworkListPage = cache(async (query: RouteQuery): Promise<WritingPageResult<WritingList>> => {
  const access = await writingAccess(false);
  if (access.status !== 'available') return access;
  const parsed = writingRouteQuerySchema.safeParse(query);
  if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
  return expire(await requestService().list(parsed.data), '/homework');
});
export const getHomeworkPage = cache(async (id: string): Promise<WritingPageResult<Homework>> => {
  const access = await writingAccess(true);
  if (access.status !== 'available') return access;
  return expire(await requestService().detail(id), `/homework/${id}`);
});
export function homeworkPagination(model: WritingList) {
  const pagination = paginationModel(model.pagination, '/homework');
  if (!pagination || !model.classId) return pagination;
  const suffix = `&classId=${model.classId}`;
  return { ...pagination, previous: pagination.previous ? pagination.previous + suffix : undefined, next: pagination.next ? pagination.next + suffix : undefined };
}
export function homeworkDate(value: string | undefined) {
  return value ? `${new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value))} UTC` : undefined;
}
