import { createReturnToValidator } from '@idambox/web-auth/return-to';
import { markingQueueQuerySchema, markingReturnQuerySchema } from '@/features/marking/marking-schema';
import { progressQuerySchema } from '@/features/progress/progress-schema';
import { writingRouteQuerySchema } from '@/features/writing/writing-schema';

const validate = createReturnToValidator({ fallback: '/dashboard', allowedRoutes: ['/marking', '/tests', '/dashboard', '/profile', '/classes', '/homework', '/submissions', '/practice', '/progress', '/announcements', '/materials', '/recordings', '/homework-videos'], excludedRoutes: ['/sign-in', '/api', '/error'] });

/** Preserve existing shell returns; journey returns require opaque ids and bounded queries. */
export function validatedReturnTo(value: string | null | undefined): string {
  const safe = validate(value);
  const url = new URL(safe, 'http://return.invalid');
  const path = url.pathname;
  if (path === '/dashboard' || path === '/profile' || path === '/classes' || /^\/classes\/[A-Za-z0-9_-]{1,128}$/.test(path)) return safe;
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
