import { ENROLMENT_DECISIONS, ENROLMENT_LIFECYCLES, enrolmentQuerySchema, type EnrolmentQuery } from './schema';

export const PAGE_SIZES = [25, 50, 100] as const;
type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => typeof value === 'string' ? value : undefined;
const id = /^[a-z0-9]{24}$/;

/** URL → approved query keys only. Unknown keys and invalid values are dropped, never forwarded (UI-SPEC "Enrolment query keys"). */
export function parseEnrolmentQuery(params: Params): EnrolmentQuery {
  const status = one(params.status), lifecycle = one(params.lifecycleStatus), contact = one(params.contactPending), q = one(params.q)?.trim();
  const page = Number(one(params.page)), size = Number(one(params.pageSize));
  const query: EnrolmentQuery = {
    ...(ENROLMENT_DECISIONS.includes(status as never) ? { status: status as EnrolmentQuery['status'] } : {}),
    ...(ENROLMENT_LIFECYCLES.includes(lifecycle as never) ? { lifecycleStatus: lifecycle as EnrolmentQuery['lifecycleStatus'] } : {}),
    ...(contact === 'true' ? { contactPending: true } : contact === 'false' ? { contactPending: false } : {}),
    ...(['campusId', 'classId', 'academicPeriodId'] as const).reduce((found, key) => id.test(one(params[key]) ?? '') ? { ...found, [key]: one(params[key]) } : found, {}),
    ...(q && q.length <= 120 ? { q } : {}),
    page: Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1,
    pageSize: PAGE_SIZES.includes(size as never) ? size : 25,
  };
  return enrolmentQuerySchema.parse(query);
}

/** Internal queue href for a query; page 1 and the default size are omitted. Never an external URL. */
export function enrolmentHref(query: EnrolmentQuery, patch: Partial<EnrolmentQuery> = {}): string {
  const next = { ...query, ...patch };
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || (key === 'page' && value === 1) || (key === 'pageSize' && value === 25)) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `/admin/enrolments?${text}` : '/admin/enrolments';
}

/** A detail page's validated return state: only an internal queue href built from approved keys. */
export function returnHref(value: string | string[] | undefined): string {
  const text = one(value);
  if (!text || !text.startsWith('/admin/enrolments')) return '/admin/enrolments';
  const url = new URL(text, 'http://lms.local');
  if (url.origin !== 'http://lms.local' || url.pathname !== '/admin/enrolments') return '/admin/enrolments';
  return enrolmentHref(parseEnrolmentQuery(Object.fromEntries(url.searchParams)));
}

export function rangeLabel(page: number, pageSize: number, rows: number, total: number): string {
  if (!total || !rows) return `0 of ${total} enrolments`;
  const start = (page - 1) * pageSize + 1, end = start + rows - 1;
  return `${start}–${end} of ${total} ${total === 1 ? 'enrolment' : 'enrolments'}`;
}
