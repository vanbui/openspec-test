import { classQuerySchema, type ClassQuery } from './schema';
type Params = Record<string, string | string[] | undefined>;
export function parseClassQuery(params: Params): ClassQuery {
  const one = (key: string) => typeof params[key] === 'string' ? params[key] as string : undefined;
  const q = one('q')?.trim(), page = Number(one('page')), size = Number(one('pageSize'));
  return classQuerySchema.parse({ ...(q && q.length <= 120 ? { q } : {}),
    ...Object.fromEntries(['campusId', 'academicPeriodId', 'subjectLevelId'].flatMap(key => /^[a-z0-9]{24}$/.test(one(key) ?? '') ? [[key, one(key)]] : [])),
    page: Number.isInteger(page) && page > 0 && page <= 10000 ? page : 1, pageSize: [25, 50, 100].includes(size) ? size : 25 });
}
export function classesHref(query: ClassQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && !(key === 'page' && value === 1) && !(key === 'pageSize' && value === 25)) params.set(key, String(value));
  return `/admin/classes${params.size ? `?${params}` : ''}`;
}
export function classesReturn(value: unknown): string {
  if (typeof value !== 'string' || !/^\/admin\/classes(?:\?|$)/.test(value)) return '/admin/classes';
  try { const url = new URL(value, 'https://internal.invalid'); if (url.hash) return '/admin/classes';
    const params: Params = {}; for (const key of url.searchParams.keys()) { const values = url.searchParams.getAll(key); params[key] = values.length === 1 ? values[0] : values; }
    return classesHref(parseClassQuery(params));
  } catch { return '/admin/classes'; }
}
export const classHref = (id: string, back: string, suffix = '') => `/admin/classes/${id}${suffix}?return=${encodeURIComponent(classesReturn(back))}`;
/** Supplied malformed filters must not silently broaden a collection read. */
export function invalidClassFilters(params: Params): boolean {
  for (const key of ['q', 'campusId', 'academicPeriodId', 'subjectLevelId', 'page', 'pageSize']) {
    const value = params[key]; if (value === undefined || value === '') continue;
    if (typeof value !== 'string') return true;
    if (key === 'q' ? value.trim().length > 120 : key === 'page' ? !/^[1-9]\d{0,3}$/.test(value) && value !== '10000' : key === 'pageSize' ? !['25', '50', '100'].includes(value) : !/^[a-z0-9]{24}$/.test(value)) return true;
  }
  return false;
}

export function rosterHref(id: string, back: string, query: { page: number; pageSize: number }): string {
  return `${classHref(id, back, '/roster')}&page=${query.page}&pageSize=${query.pageSize}`;
}
