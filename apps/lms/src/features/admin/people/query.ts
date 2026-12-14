import { LMS_ROLES, peopleQuerySchema, type PeopleQuery } from './schema';
type Params = Record<string, string | string[] | undefined>;
export function parsePeopleQuery(params: Params): PeopleQuery {
  const one = (key: string) => typeof params[key] === 'string' ? params[key] as string : undefined;
  const q = one('q')?.trim(), role = one('role'), campusId = one('campusId'), page = Number(one('page')), size = Number(one('pageSize'));
  return peopleQuerySchema.parse({ ...(q && q.length <= 120 ? { q } : {}), ...(LMS_ROLES.includes(role as never) ? { role } : {}),
    ...(/^[a-z0-9]{24}$/.test(campusId ?? '') ? { campusId } : {}), page: Number.isInteger(page) && page > 0 && page <= 10000 ? page : 1,
    pageSize: [25, 50, 100].includes(size) ? size : 25 });
}
export function peopleHref(query: PeopleQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && !(key === 'page' && value === 1) && !(key === 'pageSize' && value === 25)) params.set(key, String(value));
  return `/admin/people${params.size ? `?${params}` : ''}`;
}
export function peopleReturn(value: unknown): string {
  if (typeof value !== 'string' || !/^\/admin\/people(?:\?|$)/.test(value)) return '/admin/people';
  try { const url = new URL(value, 'https://internal.invalid'); if (url.hash) return '/admin/people';
    const params: Params = {}; for (const key of url.searchParams.keys()) { const values = url.searchParams.getAll(key); params[key] = values.length === 1 ? values[0] : values; }
    return peopleHref(parsePeopleQuery(params));
  } catch { return '/admin/people'; }
}
export const personHref = (personId: string, back: string, suffix = '') => `/admin/people/${personId}${suffix}?return=${encodeURIComponent(peopleReturn(back))}`;
export const isCandidateQuery = (query: PeopleQuery) => query.role === 'Tutor' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(query.q ?? '');
