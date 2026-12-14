import { parsePreviewQuery, previewHref } from '@/features/admin/imports/schema';
import { parsePlacementSearch, placementHref } from '@/features/admin/placement/schema';
import { parseTimetableQuery, timetableHref } from '@/features/admin/timetable/schema';
import { parseHistoryFilters, historyHref } from '@/features/admin/people/history-query';
import { classesReturn, rosterHref, invalidClassFilters, parseClassQuery } from '@/features/admin/classes/query';
import { peopleReturn } from '@/features/admin/people/query';
import { createReturnToValidator } from '@idambox/web-auth/return-to';
import { markingQueueQuerySchema, markingReturnQuerySchema } from '@/features/marking/marking-schema';
import { progressQuerySchema } from '@/features/progress/progress-schema';
import { writingRouteQuerySchema } from '@/features/writing/writing-schema';

const validate = createReturnToValidator({ fallback: '/dashboard', allowedRoutes: ['/admin/data', '/admin/placement', '/admin/timetable', '/admin/classes', '/admin/people', '/marking', '/tests', '/dashboard', '/todo', '/profile', '/classes', '/homework', '/submissions', '/practice', '/progress', '/announcements', '/materials', '/recordings', '/homework-videos', '/students', '/results', '/teaching', '/timetable', '/attendance', '/children'], excludedRoutes: ['/sign-in', '/api', '/error'] });

/** Preserve existing shell returns; journey returns require opaque ids and bounded queries. */
export function validatedReturnTo(value: string | null | undefined): string {
  const safe = validate(value);
  const url = new URL(safe, 'http://return.invalid');
  const path = url.pathname;
  if (/^\/admin\/timetable\/sessions\/[a-z0-9]{24}\/roll$/.test(path) && !url.search && !url.hash) return path;
  if ((path === '/admin/data' || path === '/admin/data/import') && !url.search && !url.hash) return path;
  if (/^\/admin\/data\/import\/[a-z0-9]{24}$/.test(path) && !url.hash) {
    if ([...url.searchParams.keys()].length !== new Set(url.searchParams.keys()).size) return '/dashboard';
    const query = parsePreviewQuery(Object.fromEntries(url.searchParams));
    return query ? (url.search ? previewHref(path.split('/').at(-1)!, query) : path) : '/dashboard';
  }
  if (path === '/admin/placement' && !url.hash) {
    if (new Set(url.searchParams.keys()).size !== [...url.searchParams.keys()].length) return '/dashboard';
    const parsed = parsePlacementSearch(Object.fromEntries(url.searchParams));
    return parsed ? placementHref(parsed.query, parsed.testPage) : '/dashboard';
  }
  if (path === '/admin/timetable' && !url.hash) {
    const params: Record<string, string | string[] | undefined> = {};
    for (const key of url.searchParams.keys()) {
      if (!['week', 'classId', 'campusId'].includes(key) || url.searchParams.getAll(key).length !== 1) return '/dashboard';
      params[key] = url.searchParams.get(key)!;
    }
    const query = parseTimetableQuery(params);
    return query ? timetableHref({ week: query.week, classId: query.classId, campusId: query.campusId }) : '/dashboard';
  }
  if (/^\/admin\/people\/[a-z0-9]{24}\/history$/.test(path) && !url.hash) {
    const params: Record<string, string | string[] | undefined> = {};
    for (const key of url.searchParams.keys()) { const values = url.searchParams.getAll(key); params[key] = values.length === 1 ? values[0] : values; }
    if (params.return !== undefined && typeof params.return !== 'string') return '/dashboard';
    const parsed = parseHistoryFilters(params);
    if (parsed.error) return '/dashboard';
    return historyHref(path.split('/')[3]!, peopleReturn(params.return), parsed.filters);
  }
  if (/^\/admin\/classes\/[a-z0-9]{24}\/roster$/.test(path) && !url.hash) {
    const params: Record<string, string> = {};
    for (const key of url.searchParams.keys()) {
      if (!['return', 'page', 'pageSize'].includes(key) || url.searchParams.getAll(key).length !== 1) return '/dashboard';
      params[key] = url.searchParams.get(key)!;
    }
    if (invalidClassFilters({ page: params.page, pageSize: params.pageSize })) return '/dashboard';
    if (!url.search) return path;
    const { page, pageSize } = parseClassQuery(params);
    return rosterHref(path.split('/')[3]!, classesReturn(params.return), { page, pageSize });
  }
  if (path === '/admin/classes' && !url.hash) return classesReturn(safe);
  if (/^\/admin\/classes\/(?:new|[a-z0-9]{24}(?:\/edit)?)$/.test(path) && !url.hash && [...url.searchParams.keys()].every(key => key === 'return') && url.searchParams.getAll('return').length <= 1) {
    const back = url.searchParams.get('return'); return `${path}${back ? `?return=${encodeURIComponent(classesReturn(back))}` : ''}`;
  }
  if (path === '/admin/people' && !url.hash) return peopleReturn(safe);
  if (/^\/admin\/people\/[a-z0-9]{24}(?:\/(?:edit|family))?$/.test(path) && !url.hash && [...url.searchParams.keys()].every(key => key === 'return') && url.searchParams.getAll('return').length <= 1) {
    const back = url.searchParams.get('return');
    return `${path}${back ? `?return=${encodeURIComponent(peopleReturn(back))}` : ''}`;
  }
  if (path === '/dashboard' || path === '/profile' || path === '/classes' || /^\/classes\/[A-Za-z0-9_-]{1,128}$/.test(path)) return safe;
  // Phase 17 Tutor pages (UI17-01): only their own bounded query keys survive a return.
  if (/^\/classes\/[a-z0-9]{24}\/homework\/[a-z0-9]{24}$/.test(path) && !url.search && !url.hash) return safe;
  if (/^\/classes\/[a-z0-9]{24}\/gradebook$/.test(path) && !url.hash && [...url.searchParams.keys()].every(key => key === 'column' || key === 'page')
    && [...url.searchParams.keys()].length === new Set(url.searchParams.keys()).size
    && (!url.searchParams.has('column') || /^[a-z0-9]{24}$/.test(url.searchParams.get('column')!)) && (!url.searchParams.has('page') || /^[1-9]\d{0,3}$/.test(url.searchParams.get('page')!))) return safe;
  if (/^\/students\/[a-z0-9]{24}$/.test(path) && !url.hash && [...url.searchParams.keys()].every(key => key === 'classId') && url.searchParams.getAll('classId').length <= 1
    && (!url.searchParams.has('classId') || /^[a-z0-9]{24}$/.test(url.searchParams.get('classId')!))) return safe;
  if (path === '/todo' && !url.search && !url.hash) return safe;
  // Phase 18 pages (P18-03): Results keeps its page; Students keeps only the follow-up filter, never a typed name.
  if (path === '/results' && !url.hash && [...url.searchParams.keys()].every(key => key === 'page') && url.searchParams.getAll('page').length <= 1
    && (!url.searchParams.has('page') || /^[1-9]\d{0,3}$/.test(url.searchParams.get('page')!))) return safe;
  if (path === '/students' && !url.hash && [...url.searchParams.keys()].every(key => key === 'followUp') && url.searchParams.getAll('followUp').length <= 1
    && (!url.searchParams.has('followUp') || url.searchParams.get('followUp') === '1')) return safe;
  if (path === '/teaching/tests' && !url.search && !url.hash) return safe;
  // Phase 19 pages (UI19-02, UI19-05, UI19-07): the week keeps a Monday date; the roll keeps nothing; attendance keeps its page and class.
  if (path === '/timetable' && !url.hash && [...url.searchParams.keys()].every(key => key === 'week') && url.searchParams.getAll('week').length <= 1
    && (!url.searchParams.has('week') || /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('week')!))) return safe;
  if (/^\/timetable\/sessions\/[a-z0-9]{24}\/roll$/.test(path) && !url.search && !url.hash) return safe;
  // Phase 20 Parent pages (UI20-01, UI20-04): the child list, a child's pages, a week, a page number; nothing else.
  if (path === '/children' && !url.search && !url.hash) return safe;
  if (/^\/children\/[a-z0-9]{24}(?:\/(?:work|progress|consents))?$/.test(path) && !url.search && !url.hash) return safe;
  if (/^\/children\/[a-z0-9]{24}\/timetable$/.test(path) && !url.hash && [...url.searchParams.keys()].every(key => key === 'week') && url.searchParams.getAll('week').length <= 1
    && (!url.searchParams.has('week') || /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('week')!))) return safe;
  if (/^\/children\/[a-z0-9]{24}\/(?:results|attendance)$/.test(path) && !url.hash && [...url.searchParams.keys()].every(key => key === 'page') && url.searchParams.getAll('page').length <= 1
    && (!url.searchParams.has('page') || /^[1-9]\d{0,3}$/.test(url.searchParams.get('page')!))) return safe;
  if (path === '/attendance' && !url.hash && [...url.searchParams.keys()].every(key => key === 'page' || key === 'classId')
    && [...url.searchParams.keys()].length === new Set(url.searchParams.keys()).size
    && (!url.searchParams.has('page') || /^[1-9]\d{0,3}$/.test(url.searchParams.get('page')!)) && (!url.searchParams.has('classId') || /^[a-z0-9]{24}$/.test(url.searchParams.get('classId')!))) return safe;
  if (/^\/(?:materials|recordings|homework-videos)\/[a-z0-9]{24}$/.test(path)) {
    const keys = [...url.searchParams.keys()];
    if (!url.hash && keys.every(key => ['classId', 'moduleId'].includes(key)) && url.searchParams.getAll('classId').length === 1 && url.searchParams.getAll('moduleId').length <= 1 && /^[a-z0-9]{24}$/.test(url.searchParams.get('classId')!) && (!url.searchParams.has('moduleId') || /^[a-z0-9]{24}$/.test(url.searchParams.get('moduleId')!))) return safe;
  }
  if (/^\/announcements\/[a-z0-9]{24}$/.test(path) && !url.hash && [...url.searchParams.keys()].every(key => key === 'classId') && url.searchParams.getAll('classId').length === 1 && /^[a-z0-9]{24}$/.test(url.searchParams.get('classId')!)) return safe;
  if (path === '/progress' || path === '/progress/mastery') {
    const query: Record<string, string | string[]> = Object.create(null);
    for (const key of url.searchParams.keys()) {
      const values = url.searchParams.getAll(key);
      query[key] = values.length === 1 ? values[0] : values;
    }
    if (!url.hash && progressQuerySchema.safeParse(query).success) return safe;
  }
  // R8 (16-11): a subject page keeps its verified level, topic and review choice; each value is an id or the review enum.
  if (/^\/practice\/[a-z0-9]{24}$/.test(path) && !url.hash) {
    const keys = [...url.searchParams.keys()];
    if (keys.length > 0 && keys.every(key => ['levelId', 'knowledgePointId', 'review'].includes(key) && url.searchParams.getAll(key).length === 1)
      && ['levelId', 'knowledgePointId'].every(key => !url.searchParams.has(key) || /^[a-z0-9]{24}$/.test(url.searchParams.get(key)!))
      && (!url.searchParams.has('review') || ['due', 'all'].includes(url.searchParams.get('review')!))) return safe;
  }
  if (path === '/practice' || /^\/practice\/[a-z0-9]{24}$/.test(path)) {
    const keys = [...url.searchParams.keys()];
    if (!url.hash && keys.every(key => key === 'page') && url.searchParams.getAll('page').length <= 1 && (!url.searchParams.has('page') || /^[1-9]\d{0,3}$/.test(url.searchParams.get('page')!))) return safe;
  }
  if (path === '/marking' || /^\/marking\/[a-z0-9]{24}$/.test(path)) {
    const query: Record<string, string | string[]> = Object.create(null);
    for (const key of url.searchParams.keys()) {
      const values = url.searchParams.getAll(key);
      query[key] = values.length === 1 ? values[0] : values;
    }
    const schema = path === '/marking' ? markingQueueQuerySchema : markingReturnQuerySchema;
    if (!url.hash && schema.safeParse(query).success) return safe;
  }
  // Plan 16-13: /announcements with an optional class id and page.
  if (path === '/announcements') {
    const keys = [...url.searchParams.keys()];
    if (!url.hash && keys.every(key => key === 'classId' || key === 'page') && keys.length === new Set(keys).size
      && (!url.searchParams.has('classId') || /^[a-z0-9]{24}$/.test(url.searchParams.get('classId')!)) && (!url.searchParams.has('page') || /^[1-9]\d{0,3}$/.test(url.searchParams.get('page')!))) return safe;
  }
  if (path === '/tests') {
    if (!url.hash && [...url.searchParams.keys()].every(key => key === 'page') && url.searchParams.getAll('page').length <= 1 && (!url.searchParams.has('page') || /^[1-9]\d{0,3}$/.test(url.searchParams.get('page')!))) return safe;
  }
  if (/^\/tests\/[a-z0-9]{24}(?:\/(?:result|analysis|preview|insights))?$/.test(path) && !url.search && !url.hash) return safe;
  if (path === '/homework') {
    const query: Record<string, string | string[]> = {};
    for (const key of url.searchParams.keys()) {
      if (!['page', 'pageSize', 'classId'].includes(key)) return '/dashboard';
      const values = url.searchParams.getAll(key);
      query[key] = values.length === 1 ? values[0] : values;
    }
    if (writingRouteQuerySchema.safeParse(query).success && !url.hash) return safe;
  }
  if (/^\/(?:homework|submissions)\/[a-z0-9]{24}$/.test(path) && !url.search && !url.hash) return safe;
  return '/dashboard';
}
