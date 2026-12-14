import { z } from 'zod';
import { centreInstant } from '../enrolments/model';
import { historyEventTypes, historyQuerySchema, type HistoryQuery } from './schema';
import { personHref } from './query';
const routeSchema = z.strictObject({ eventType: z.enum(historyEventTypes).optional(), from: z.iso.date().optional(), to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) });
export type HistoryFilters = z.infer<typeof routeSchema>;
export function parseHistoryFilters(params: Record<string, string | string[] | undefined>): { filters: HistoryFilters; query?: HistoryQuery; error?: string } {
  const parsed = routeSchema.safeParse(Object.fromEntries(Object.entries(params).filter(([key, value]) => key !== 'return' && value !== undefined && value !== '')));
  if (!parsed.success) return { filters: { page: 1, pageSize: 25 }, error: 'Check the history filters.' };
  const filters = parsed.data;
  if (filters.from && filters.to && filters.from > filters.to) return { filters, error: 'Choose an end date on or after the start date.' };
  const from = filters.from ? centreInstant(filters.from, '00:00') : undefined;
  const end = filters.to ? centreInstant(filters.to, '23:59') : undefined;
  const to = end ? new Date(Date.parse(end) + 59999).toISOString() : undefined;
  // Mirror the served default: a single start is bounded by now; a single end gets the preceding 30 days.
  const effectiveTo = to ?? new Date().toISOString();
  if (from && Date.parse(effectiveTo) < Date.parse(from)) return { filters, error: 'Choose an end date on or after the start date.' };
  if (from && Date.parse(effectiveTo) - Date.parse(from) > 366 * 86400000) return { filters, error: 'Choose a date range of 366 days or fewer.' };
  const query = historyQuerySchema.safeParse({ ...filters, from, to });
  return query.success ? { filters, query: query.data } : { filters, error: 'Check the history filters.' };
}
export function historyHref(id: string, back: string, filters: HistoryFilters) {
  const url = new URL(personHref(id, back, '/history'), 'https://internal.invalid');
  for (const [key, value] of (['eventType', 'from', 'to', 'page', 'pageSize'] as const).map(key => [key, filters[key]] as const)) if (value !== undefined && !(key === 'page' && value === 1) && !(key === 'pageSize' && value === 25)) url.searchParams.set(key, String(value));
  return url.pathname + url.search;
}
export const eventLabel = (value: string) => value.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
