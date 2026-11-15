import 'server-only';
import { insightsOperations } from '@/features/tutor-tests/tutor-test-schema';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { hasStudentNavigation } from '@/features/access/membership-schema';
import { hasCapability, previewCapability, routeRegistry } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, suppliedText, type Result } from '@/features/shell/result';
import { classesQuerySchema, classesResponseSchema, classResponseSchema, documentIdSchema, modulesQuerySchema, modulesResponseSchema, routeQuerySchema, type ClassSummary } from './classes-schema';

export type ClassCardModel = { title: string; href?: string; subjectLevel: string; period: string; schedule: string };
export type ClassesModel = {
  classes: ClassCardModel[];
  pagination?: { page: number; pageSize: number; pageCount: number; total: number };
  stale: boolean;
};

function classCard(row: ClassSummary): ClassCardModel {
  const subjectLevel = row.subjectLevel?.displayName?.trim()
    || [row.subjectLevel?.subject?.name?.trim(), row.subjectLevel?.level?.name?.trim()].filter(Boolean).join(' · ');
  return {
    title: row.className?.trim() || 'Class details',
    ...(row.documentId ? { href: `/classes/${row.documentId}` } : {}),
    subjectLevel: suppliedText(subjectLevel), period: suppliedText(row.academicPeriod?.name),
    schedule: suppliedText(row.classDayTime),
  };
}

/** Instantiate per request: identical queries share a promise, never another caller's data. */
export function createClassesService(options: LmsServerClientOptions) {
  const pending = new Map<string, Promise<Result<ClassesModel>>>();
  return (query: { page?: number; pageSize?: number } = {}): Promise<Result<ClassesModel>> => {
    const parsed = classesQuerySchema.safeParse(query);
    if (!parsed.success) return Promise.resolve({ status: 'unavailable', reason: 'malformed' });
    const params = parsed.data;
    const key = `${params.page}:${params.pageSize}`;
    const read = async (): Promise<Result<ClassesModel>> => {
      try {
        const { data, response } = await createLmsServerClient(options).GET('/v1/lms/classes', { params: { query: params } });
        const failure = responseFailure(response);
        if (failure) return failure;
        const body = classesResponseSchema.safeParse(data);
        if (!body.success || body.data.data.length > params.pageSize) return { status: 'unavailable', reason: 'malformed' };
        const pagination = body.data.meta?.pagination;
        if (pagination && (pagination.page !== params.page || pagination.pageSize !== params.pageSize)) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: {
          classes: body.data.data.map(classCard), ...(pagination ? { pagination } : {}),
          stale: params.page > 1 && body.data.data.length === 0,
        } };
      } catch (error) {
        return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' };
      }
    };
    let result = pending.get(key);
    if (!result) { result = read(); pending.set(key, result); }
    return result;
  };
}

export const getClasses = cache(async (page = 1, pageSize = 25) =>
  createClassesService({ baseUrl: process.env.LMS_API_BASE_URL })({ page, pageSize }));

export type PaginationModel = { label: string; previous?: string; next?: string };
export type ModuleModel = { id?: string; classId?: string; title: string; description: string; type: string; start: string; end: string; resources: { title: string; href: string }[] };
export type ModulesModel = { modules: ModuleModel[]; pagination?: ClassesModel['pagination']; stale: boolean };
export type ClassDetailModel = { classId?: string; summary: ClassCardModel; description: string; meeting?: string; modules: Result<ModulesModel> };

export function safeMeetingUrl(value: string | undefined): string | undefined {
  if (!value || !/^https:\/\/[^/@?#]+(?:[/?#]|$)/i.test(value) || /[\s\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function paginationModel(pagination: ClassesModel['pagination'], href: string): PaginationModel | undefined {
  if (!pagination || pagination.pageCount <= 1) return undefined;
  const { page, pageSize, pageCount } = pagination;
  const link = (target: number) => `${href}?page=${target}&pageSize=${pageSize}`;
  return { label: `Page ${page} of ${pageCount}`, ...(page > 1 ? { previous: link(page - 1) } : {}), ...(page < pageCount ? { next: link(page + 1) } : {}) };
}

function validPage(pagination: ClassesModel['pagination'], page: number, pageSize: number) {
  return !pagination || (pagination.page === page && pagination.pageSize === pageSize);
}
export type ModuleResourceAccess = { studentTests: boolean; preview: boolean; insights?: boolean };
const defaultResourceAccess: ModuleResourceAccess = { studentTests: true, preview: false };
function moduleResources(row: { documentId?: string; materials?: { documentId?: string; title?: string }[]; classRecordings?: { documentId?: string; title?: string }[]; homeworkVideos?: { documentId?: string; title?: string }[]; writingHomeworks?: { documentId?: string; title?: string }[]; onlineTests?: { documentId?: string; title?: string }[] }, classId?: string, access: ModuleResourceAccess = defaultResourceAccess) {
  if (!classId || !row.documentId) return [];
  return [
    ...((row.onlineTests ?? []).flatMap(item => item.documentId ? [
      ...(access.studentTests ? [{ title: item.title?.trim() || 'Open online test', href: `/tests/${item.documentId}` }] : []),
      ...(access.insights ? [{ title: `Insights: ${item.title?.trim() || 'Module test'}`, href: `/tests/${item.documentId}/insights` }] : []),
      ...(access.preview ? [{ title: `Preview: ${item.title?.trim() || 'Module test'}`, href: `/tests/${item.documentId}/preview` }] : []),
    ] : [])),
    ...((row.materials ?? []).flatMap(item => item.documentId ? [{ title: item.title?.trim() || 'Open material', href: `/materials/${item.documentId}?classId=${classId}&moduleId=${row.documentId}` }] : [])),
    ...((row.classRecordings ?? []).flatMap(item => item.documentId ? [{ title: item.title?.trim() || 'Open class recording', href: `/recordings/${item.documentId}?classId=${classId}&moduleId=${row.documentId}` }] : [])),
    ...((row.homeworkVideos ?? []).flatMap(item => item.documentId ? [{ title: item.title?.trim() || 'Open homework video', href: `/homework-videos/${item.documentId}?classId=${classId}&moduleId=${row.documentId}` }] : [])),
    ...((row.writingHomeworks ?? []).flatMap(item => item.documentId ? [{ title: item.title?.trim() || 'Open writing homework', href: `/homework/${item.documentId}` }] : [])),
  ];
}
function moduleDate(value: string | undefined) {
  return value ? new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value)) + ' UTC' : 'Not provided';
}

/** Same typed transport, scoped filter, bounded page; nested content never enters presentation. */
export function createModulesService(options: LmsServerClientOptions, resourceAccess: ModuleResourceAccess = defaultResourceAccess) {
  const pending = new Map<string, Promise<Result<ModulesModel>>>();
  return (query: { classId?: string; page?: number; pageSize?: number }): Promise<Result<ModulesModel>> => {
    const parsed = modulesQuerySchema.safeParse(query);
    if (!parsed.success) return Promise.resolve({ status: 'unavailable', reason: 'malformed' });
    const params = parsed.data;
    const key = JSON.stringify(params);
    const read = async (): Promise<Result<ModulesModel>> => {
      try {
        const { data, response } = await createLmsServerClient(options).GET('/v1/lms/modules', { params: { query: params } });
        const failure = responseFailure(response);
        if (failure) return failure;
        const body = modulesResponseSchema.safeParse(data);
        if (!body.success || body.data.data.length > params.pageSize || !validPage(body.data.meta?.pagination, params.page, params.pageSize)) return { status: 'unavailable', reason: 'malformed' };
        return { status: 'available', data: {
          modules: body.data.data.map(row => ({ ...(row.documentId ? { id: row.documentId } : {}), ...(params.classId ? { classId: params.classId } : {}), title: suppliedText(row.title), description: row.description?.trim() || 'No module description has been provided.', type: row.moduleType === 'LESSON' ? 'Lesson' : row.moduleType === 'TEST' ? 'Test' : 'Not provided', start: moduleDate(row.startDate), end: moduleDate(row.endDate), resources: moduleResources(row, params.classId, resourceAccess) })),
          pagination: body.data.meta?.pagination, stale: params.page > 1 && body.data.data.length === 0,
        } };
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    };
    let result = pending.get(key);
    if (!result) { result = read(); pending.set(key, result); }
    return result;
  };
}

export function createClassDetailService(options: LmsServerClientOptions, resourceAccess: ModuleResourceAccess = defaultResourceAccess) {
  const modules = createModulesService(options, resourceAccess);
  const pending = new Map<string, Promise<Result<ClassDetailModel>>>();
  return (classId: string, query: { page?: number; pageSize?: number } = {}, modulesAllowed = true): Promise<Result<ClassDetailModel>> => {
    if (!documentIdSchema.safeParse(classId).success) return Promise.resolve({ status: 'not-found' });
    const parsed = classesQuerySchema.safeParse(query);
    if (!parsed.success) return Promise.resolve({ status: 'unavailable', reason: 'malformed' });
    const key = JSON.stringify([classId, parsed.data, modulesAllowed]);
    const read = async (): Promise<Result<ClassDetailModel>> => {
      try {
        const { data, response } = await createLmsServerClient(options).GET('/v1/lms/classes/{classId}', { params: { path: { classId } } });
        const failure = responseFailure(response);
        if (failure) return failure;
        const body = classResponseSchema.safeParse(data);
        if (!body.success || (body.data.data.documentId && body.data.data.documentId !== classId)) return { status: 'unavailable', reason: 'malformed' };
        const row = body.data.data;
        const moduleResult = modulesAllowed ? await modules({ classId, ...parsed.data }) : { status: 'refused' as const };
        if (moduleResult.status === 'expired') return moduleResult;
        return { status: 'available', data: { classId, summary: classCard(row), description: row.description?.trim() || 'No class description has been provided.', meeting: safeMeetingUrl(row.zoomLink), modules: moduleResult } };
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    };
    let result = pending.get(key);
    if (!result) { result = read(); pending.set(key, result); }
    return result;
  };
}

export type RouteQuery = Record<string, string | string[] | undefined>;
async function classAccess(detail: boolean) {
  const shell = await getShellAccess();
  if (shell.status !== 'available') return shell.status === 'unavailable' ? { status: 'unavailable' as const, reason: 'service' as const } : shell;
  if (!hasCapability(shell.access, routeRegistry[1]) || (detail && !shell.access.operations.includes('GET:/api/v1/lms/classes/{classId}'))) return { status: 'refused' as const };
  const testsRoute = routeRegistry.find(route => route.href === '/tests');
  return {
    status: 'available' as const,
    resourceAccess: {
      studentTests: !!testsRoute && hasStudentNavigation(shell.membership) && hasCapability(shell.access, testsRoute),
      preview: hasCapability(shell.access, previewCapability),
      insights: insightsOperations.every(operation => hasCapability(shell.access, { menuPath: 'Tests:Test Insights', operation })),
    },
    modulesAllowed: shell.access.operations.includes('GET:/api/v1/lms/modules'),
    dashboardAllowed: hasCapability(shell.access, routeRegistry[0]),
  };
}
function expire<T>(result: Result<T>) {
  if (result.status === 'expired') redirect('/sign-in?reason=session-ended');
  return result;
}
export const getClassesPage = cache(async (query: RouteQuery = {}): Promise<Result<ClassesModel>> => {
  const access = await classAccess(false);
  if (access.status !== 'available') return access;
  const parsed = routeQuerySchema.safeParse(query);
  if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
  return expire(await getClasses(parsed.data.page, parsed.data.pageSize));
});
export const getClassPage = cache(async (classId: string, query: RouteQuery = {}): Promise<Result<ClassDetailModel>> => {
  const access = await classAccess(true);
  if (access.status !== 'available') return access;
  const parsed = routeQuerySchema.safeParse(query);
  if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
  return expire(await createClassDetailService({ baseUrl: process.env.LMS_API_BASE_URL }, access.resourceAccess)(classId, parsed.data, access.modulesAllowed));
});

export const classesDashboardAllowed = cache(async () => {
  const shell = await getShellAccess();
  return shell.status === 'available' && hasCapability(shell.access, routeRegistry[0]);
});
export function classesPagination(result: Result<ClassesModel>) {
  return result.status === 'available' ? paginationModel(result.data.pagination, '/classes') : undefined;
}
export function modulesPagination(result: Result<ClassDetailModel>, classId: string) {
  return result.status === 'available' && result.data.modules.status === 'available'
    ? paginationModel(result.data.modules.data.pagination, `/classes/${classId}`) : undefined;
}
