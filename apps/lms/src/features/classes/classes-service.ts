import 'server-only';
import { readAllTests } from '@/features/tests/test-service';
import { testStateView } from '@/features/tests/test-state';
import type { ListedTest } from '@/features/tests/test-schema';
import { calendarDateText } from '@/lib/format';
import { isPastTerm, type ClassDates } from './class-schedule';
import type { z } from 'zod';
import { insightsOperations } from '@/features/tutor-tests/tutor-test-schema';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { getShellAccess } from '@/features/access/access-service';
import { hasStudentNavigation } from '@/features/access/membership-schema';
import { hasCapability, isTutorWithoutEnrolment, previewCapability, routeRegistry, markingCapability } from '@/features/access/route-registry';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import type { WorkKind, WorkStatus } from '@/components/page/work-list';
import { responseFailure, suppliedText, type Result } from '@/features/shell/result';
import { classesQuerySchema, classesResponseSchema, classResponseSchema, documentIdSchema, modulesQuerySchema, modulesResponseSchema, moduleSummarySchema, routeQuerySchema, type ClassSummary } from './classes-schema';

/** past and dates feed Home's Next class and the Past term label (P18-12, P18-13); they never change who can open a class. */
export type ClassCardModel = { title: string; href?: string; subjectLevel: string; period: string; schedule: string; past?: boolean; dates?: ClassDates };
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
    ...classTerm(row),
  };
}
function classTerm(row: ClassSummary): Pick<ClassCardModel, 'past' | 'dates'> {
  const dates: ClassDates = { ...(row.startDate ? { startDate: row.startDate } : {}), ...(row.endDate ? { endDate: row.endDate } : {}),
    ...(row.academicPeriod?.endDate ? { periodEndDate: row.academicPeriod.endDate } : {}) };
  return { past: isPastTerm(dates, new Date()), dates };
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
export type ModuleModel = { id?: string; classId?: string; title: string; description: string; type: string; start: string; end: string; resources: ModuleResource[] };
export type ModulesModel = { modules: ModuleModel[]; pagination?: ClassesModel['pagination']; stale: boolean };
export type ClassDetailModel = { classId?: string; summary: ClassCardModel; description: string; meeting?: string; modules: Result<ModulesModel>; studentContent?: boolean };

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

/** studentContent false: a Tutor without Student enrolment, who cannot open the Student material, announcement and homework pages. */
export type ModuleResourceAccess = { studentTests: boolean; preview: boolean; insights?: boolean; studentContent?: boolean };
const defaultResourceAccess: ModuleResourceAccess = { studentTests: true, preview: false, studentContent: true };

/** P10-01/02: an item the viewer cannot open is labelled text with a next step, never a dead-end link. */
export type ModuleResource = { key: string; title: string; type: WorkKind; statuses?: WorkStatus[]; actionLabel?: string; actionable?: boolean }
  & ({ kind: 'link'; href: string } | { kind: 'note'; note: string });
export const studentOnlyMaterialNote = 'Students open this from the class page.';
export const studentOnlyHomeworkNote = 'Student homework. Review submissions from Marking.';

type ResourceRow = { documentId?: string; title?: string };
function moduleResources(row: { documentId?: string; materials?: ResourceRow[]; classRecordings?: ResourceRow[]; homeworkVideos?: ResourceRow[]; writingHomeworks?: ResourceRow[]; onlineTests?: ResourceRow[] }, classId?: string, access: ModuleResourceAccess = defaultResourceAccess): ModuleResource[] {
  if (!classId || !row.documentId) return [];
  const studentContent = access.studentContent !== false;
  const context = `classId=${classId}&moduleId=${row.documentId}`;
  const each = (items: ResourceRow[] | undefined, build: (id: string, title: string | undefined) => ModuleResource[]) =>
    (items ?? []).flatMap(item => item.documentId ? build(item.documentId, item.title?.trim() || undefined) : []);
  return [
    ...each(row.onlineTests, (id, title) => [
      ...(access.studentTests ? [{ kind: 'link' as const, type: 'test' as const, key: `test:${id}`, title: title ?? 'Open online test', href: `/tests/${id}` }] : []),
      // A Tutor's test links are their work in the module, so on phones the module with them starts open (R2).
      ...(access.insights ? [{ kind: 'link' as const, type: 'insights' as const, key: `insights:${id}`, title: `Insights: ${title ?? 'Module test'}`, href: `/tests/${id}/insights`, actionable: true }] : []),
      ...(access.preview ? [{ kind: 'link' as const, type: 'preview' as const, key: `preview:${id}`, title: `Preview: ${title ?? 'Module test'}`, href: `/tests/${id}/preview`, actionable: true }] : []),
    ]),
    // TUT-14 (P17-19, UI17-03): Tutors open their classes' materials too; Strapi admits or refuses the read.
    ...each(row.materials, (id, title) => [{ kind: 'link' as const, type: 'material' as const, key: `material:${id}`, title: title ?? 'Open material', href: `/materials/${id}?${context}` }]),
    ...each(row.classRecordings, (id, title) => [{ kind: 'link' as const, type: 'recording' as const, key: `recording:${id}`, title: title ?? 'Open class recording', href: `/recordings/${id}?${context}` }]),
    ...each(row.homeworkVideos, (id, title) => [{ kind: 'link' as const, type: 'homework-video' as const, key: `homework-video:${id}`, title: title ?? 'Open homework video', href: `/homework-videos/${id}?${context}` }]),
    // TUT-14 (P17-20): a Tutor's homework link opens the Tutor homework page, never the Student one.
    ...each(row.writingHomeworks, (id, title) => [studentContent
      ? { kind: 'link' as const, type: 'homework' as const, key: `homework:${id}`, title: title ?? 'Open writing homework', href: `/homework/${id}` }
      : { kind: 'link' as const, type: 'homework' as const, key: `homework:${id}`, title: title ?? 'Writing homework', href: `/classes/${classId}/homework/${id}`, actionable: true }]),
  ];
}
type ModuleRow = z.infer<typeof moduleSummarySchema>;
const collectionPageSize = 100;
const moduleLimit = 1000;

/** Complete, scoped collection shared only by callers of this request-local service. */
export function createModuleCollection(options: LmsServerClientOptions) {
  const pending = new Map<string, Promise<Result<ModuleRow[]>>>();
  return (classId: string): Promise<Result<ModuleRow[]>> => {
    if (!documentIdSchema.safeParse(classId).success) return Promise.resolve({ status: 'unavailable', reason: 'malformed' });
    const read = async (): Promise<Result<ModuleRow[]>> => {
      const rows: ModuleRow[] = [], ids = new Set<string>();
      let total: number | undefined;
      try {
        for (let page = 1; page <= moduleLimit / collectionPageSize; page++) {
          const result = await createLmsServerClient(options).GET('/v1/lms/modules', { params: { query: { classId, page, pageSize: collectionPageSize } } });
          const failure = responseFailure(result.response);
          if (failure) return failure;
          const parsed = modulesResponseSchema.safeParse(result.data);
          if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
          const { data, meta } = parsed.data, p = meta?.pagination;
          if (!p || p.page !== page || p.pageSize !== collectionPageSize || p.total > moduleLimit
            || p.pageCount !== Math.ceil(p.total / collectionPageSize)
            || (total !== undefined && p.total !== total)
            || data.length !== Math.min(collectionPageSize, Math.max(0, p.total - (page - 1) * collectionPageSize))) return { status: 'unavailable', reason: 'malformed' };
          total = p.total;
          for (const row of data) {
            if (!row.documentId || ids.has(row.documentId)) return { status: 'unavailable', reason: 'malformed' };
            ids.add(row.documentId); rows.push(row);
          }
          if (page >= p.pageCount) return rows.length === total ? { status: 'available', data: rows } : { status: 'unavailable', reason: 'malformed' };
        }
        return { status: 'unavailable', reason: 'malformed' };
      } catch (error) { return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' }; }
    };
    let result = pending.get(classId);
    if (!result) { result = read(); pending.set(classId, result); }
    return result;
  };
}

/** Sort the complete authored order before applying presentation pagination. */
export function createModulesService(options: LmsServerClientOptions, resourceAccess: ModuleResourceAccess = defaultResourceAccess) {
  const collect = createModuleCollection(options);
  return async (query: { classId?: string; page?: number; pageSize?: number }): Promise<Result<ModulesModel>> => {
    const parsed = modulesQuerySchema.safeParse(query);
    if (!parsed.success || !parsed.data.classId) return { status: 'unavailable', reason: 'malformed' };
    const { classId, page, pageSize } = parsed.data;
    const result = await collect(classId);
    if (result.status !== 'available') return result;
    const ordered = [...result.data].sort((a, b) => {
      const order = (a.orderIndex ?? Infinity) - (b.orderIndex ?? Infinity);
      return (Number.isNaN(order) ? 0 : order) || (a.documentId! < b.documentId! ? -1 : a.documentId! > b.documentId! ? 1 : 0);
    });
    const rows = ordered.slice((page - 1) * pageSize, page * pageSize);
    return { status: 'available', data: {
      modules: rows.map(row => ({ id: row.documentId, classId, title: suppliedText(row.title), description: row.description?.trim() || '', type: row.moduleType === 'LESSON' ? 'Lesson' : row.moduleType === 'TEST' ? 'Test' : '', start: calendarDateText(row.startDate) ? row.startDate! : '', end: calendarDateText(row.endDate) ? row.endDate! : '', resources: moduleResources(row, classId, resourceAccess) })),
      pagination: { page, pageSize, pageCount: Math.ceil(ordered.length / pageSize), total: ordered.length },
      stale: page > 1 && rows.length === 0,
    } };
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
        return { status: 'available', data: { classId, summary: classCard(row), description: row.description?.trim() || '', meeting: safeMeetingUrl(row.zoomLink), modules: moduleResult, studentContent: resourceAccess.studentContent !== false } };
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
      // Only a Tutor without Student enrolment gets labels instead of Student links; a membership outage never relabels a Student's items.
      studentContent: !isTutorWithoutEnrolment(shell.access, shell.membership),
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
  const result = expire(await createClassDetailService({ baseUrl: process.env.LMS_API_BASE_URL }, access.resourceAccess)(classId, parsed.data, access.modulesAllowed));
  if (result.status !== 'available' || result.data.modules.status !== 'available' || !access.resourceAccess.studentTests) return result;
  // R2: each test row shares the R1 own state, joined by id through the complete own-state test read, never guessed.
  const tests = await readAllTests();
  if (tests.status === 'expired') redirect('/sign-in?reason=session-ended');
  const states = tests.status === 'available' ? new Map(tests.data.map(test => [test.documentId, test])) : undefined;
  const now = new Date();
  const modules = result.data.modules.data.modules.map(module => ({ ...module, resources: module.resources.map(resource => joinTestState(resource, states, now)) }));
  return { ...result, data: { ...result.data, modules: { ...result.data.modules, data: { ...result.data.modules.data, modules } } } };
});

/** A module test row with the R1 state; an unresolved join is Test status unavailable with no guessed action. */
export function joinTestState(resource: ModuleResource, states: ReadonlyMap<string, ListedTest> | undefined, now: Date): ModuleResource {
  if (resource.type !== 'test' || !resource.key.startsWith('test:')) return resource;
  const test = states?.get(resource.key.slice('test:'.length));
  if (!test) return { key: resource.key, title: resource.title, type: 'test', kind: 'note', note: 'We couldn’t confirm your progress on this test.',
    statuses: [{ label: 'Test status unavailable', tone: 'warning' }], actionable: false };
  const view = testStateView(test, now);
  const statuses = [view.personal, ...(view.availability ? [view.availability] : [])];
  return view.href ? { key: resource.key, title: resource.title, type: 'test', kind: 'link', href: view.href, actionLabel: view.actionLabel, statuses, actionable: view.actionable }
    : { key: resource.key, title: resource.title, type: 'test', kind: 'note', note: view.note ?? 'This test is closed.', statuses, actionable: view.actionable };
}

export const classesDashboardAllowed = cache(async () => {
  const shell = await getShellAccess();
  return shell.status === 'available' && hasCapability(shell.access, routeRegistry[0]);
});
/** 09-07 (05-UI-REVIEW Copywriting): a confirmed Tutor with no classes gets Tutor copy, not enrolment copy. */
export const classesAudience = cache(async (): Promise<'tutor' | 'student'> => {
  const shell = await getShellAccess();
  return shell.status === 'available' && hasCapability(shell.access, markingCapability) ? 'tutor' : 'student';
});
export function classesPagination(result: Result<ClassesModel>) {
  return result.status === 'available' ? paginationModel(result.data.pagination, '/classes') : undefined;
}
export function modulesPagination(result: Result<ClassDetailModel>, classId: string) {
  return result.status === 'available' && result.data.modules.status === 'available'
    ? paginationModel(result.data.modules.data.pagination, `/classes/${classId}`) : undefined;
}
