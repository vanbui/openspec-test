import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import type { EffectiveAccess } from '@/features/access/access-schema';
import { adminAuditCapability } from '@/features/access/route-registry';
import { createAuditService } from './service';
import { auditActions, auditPageSchema, parseAuditFilters } from './schema';
const id = 'a'.repeat(24);
const now = new Date('2026-12-12T01:00:00Z');
const access: EffectiveAccess = { displayName: 'Admin', functions: [{ name: 'Audit', menuPath: 'Admin:Audit' }], operations: [adminAuditCapability.operation] };
export const event = { documentId: id, occurredAt: '2026-12-01T01:00:00.000Z', actor: { documentId: null, displayName: 'Strapi admin #7', role: 'System' }, action: 'CLASS_CREATED',
  target: { type: 'class', documentId: id, label: 'Archived class' }, student: null, reason: null, summary: 'Class created: Archived class', changes: [{ field: 'status', before: null, after: '<script>safe text</script>' }], correlationId: null };
const page = { data: [event], pagination: { page: 1, pageSize: 25, total: 1, hasMore: false } };
let requests: Request[], respond: () => Response;
const service = (grants = access) => createAuditService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer test' }), fetch: async request => { requests.push(request); return respond(); } }, async () => ({ status: 'available', access: grants }));
beforeEach(() => { requests = []; respond = () => Response.json(page); });
describe('Audit date and query boundaries', () => {
  it('defaults to the last 30 centre days, independent of device time', () => {
    const parsed = parseAuditFilters({}, now);
    expect(parsed.filters).toEqual({ page: 1, pageSize: 25, from: '2026-11-13', to: '2026-12-12' });
    expect(parsed.query).toMatchObject({ from: '2026-11-12T13:00:00.000Z', to: '2026-12-12T12:59:59.999Z' });
    expect(parseAuditFilters({ to: '2026-12-12' }, now)).toEqual(parsed);
  });
  it('converts both daylight-saving boundaries and checks elapsed UTC limits', () => {
    expect(parseAuditFilters({ from: '2026-10-04', to: '2026-10-04' }, now).query).toMatchObject({ from: '2026-10-03T14:00:00.000Z', to: '2026-10-04T12:59:59.999Z' });
    expect(parseAuditFilters({ from: '2026-04-05', to: '2026-04-05' }, now).query).toMatchObject({ from: '2026-04-04T13:00:00.000Z', to: '2026-04-05T13:59:59.999Z' });
    expect(parseAuditFilters({ from: '2025-12-12', to: '2026-12-12' }, now).query).toBeDefined();
    expect(parseAuditFilters({ from: '2025-12-11', to: '2026-12-12' }, now).error).toBe('Choose a date range of 366 days or fewer.');
    expect(parseAuditFilters({ from: '2026-12-13', to: '2026-12-12' }, now).error).toBe('Choose an end date on or after the start date.');
  });
  it.each([{ from: '2026-02-30' }, { action: 'DELETE' }, { targetType: 'user' }, { actorId: '1' }, { studentId: 'bad' }, { targetId: 'bad' }, { q: 'ignored?' }, { correlationId: id }, { page: ['1', '2'] }, { page: ['1'] }, { pageSize: true }, { page: '0' }, { pageSize: '101' }])('rejects invalid query %j', input => {
    expect(parseAuditFilters(input, now).query).toBeUndefined();
  });
  it('accepts every approved action and exact id filter', () => {
    expect(auditActions.filter(action => !parseAuditFilters({ action, actorId: id, studentId: id, targetId: id, targetType: 'class', page: '2', pageSize: '50' }, now).query)).toEqual([]);
  });
});
describe('Immutable audit typed read', () => {
  it('sends only a private uncached GET and does not recursively write', async () => {
    expect((await service().list({}, now)).status).toBe('available');
    expect(requests).toHaveLength(1); expect(requests[0]!.method).toBe('GET');
    const url = new URL(requests[0]!.url); expect(url.pathname).toBe('/api/v1/lms/admin/audit_events');
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: '1', pageSize: '25', from: '2026-11-12T13:00:00.000Z', to: '2026-12-12T12:59:59.999Z' });
    expect(requests[0]!.cache).toBe('no-store'); expect(requests[0]!.headers.get('Cache-Control')).toBe('private, no-store');
  });
  it('requires the exact Function and operation before transport', async () => {
    expect((await service({ ...access, functions: [] }).list({}, now)).status).toBe('refused');
    expect((await service({ ...access, operations: [] }).list({}, now)).status).toBe('refused');
    expect((await service().list({ raw: 'bad' }, now)).status).toBe('not-found'); expect(requests).toEqual([]);
  });
  it.each([401, 403, 404, 429, 503])('maps %s without server details', async status => {
    respond = () => Response.json({ error: { message: 'SECRET_SENTINEL' } }, { status });
    const result = await service().list({}, now);
    expect(result.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 429: 'rate-limited', 503: 'unavailable' } as Record<number, string>)[status]);
    expect(JSON.stringify(result)).not.toContain('SECRET_SENTINEL');
  });
  it('rejects raw metadata, unapproved changes, wrong page, duplicates and unstable order', async () => {
    const newer = { ...event, documentId: 'b'.repeat(24) };
    const bodies = [{ ...page, data: [{ ...event, payload: { token: 'SECRET_SENTINEL' } }] }, { ...page, data: [{ ...event, changes: [{ field: 'token', before: null, after: 'SECRET_SENTINEL' }] }] },
      { ...page, data: [{ ...event, changes: [{ field: 'status', before: {}, after: null }] }] }, { ...page, pagination: { ...page.pagination, page: 2 } }, { ...page, data: [event, event] }, { ...page, data: [event, newer] },
      { ...page, data: [{ ...event, occurredAt: '2025-12-01T00:00:00.000Z' }] }];
    const violations: unknown[] = [];
    for (const body of bodies) { respond = () => Response.json(body); const result = await service().list({}, now); if (result.status !== 'unavailable') violations.push(result); }
    expect(violations).toEqual([]);
    respond = () => Response.json({ ...page, data: [newer, event], pagination: { ...page.pagination, total: 2 } });
    expect((await service().list({}, now)).status).toBe('available');
  });
  it('retains archived, historical and subjectless scalar DTOs', () => {
    expect(auditPageSchema.parse(page).data[0]).toEqual(event);
    expect(auditPageSchema.parse({ ...page, data: [{ ...event, actor: { ...event.actor, displayName: 'System' } }] }).data[0]!.actor.displayName).toBe('System');
  });
});

it('loads every admitted People option page and retains a failed-secondary-read state', async () => {
  const people = (pageNumber: number, hasMore: boolean) => ({ data: [{ documentId: (pageNumber === 1 ? 'a' : 'b').repeat(24), displayName: `Person ${pageNumber}`, email: `person${pageNumber}@example.test`, accountStatus: 'active', lmsRoles: ['Student'], updatedAt: '2026-12-01T00:00:00Z' }], pagination: { page: pageNumber, pageSize: 100, total: 2, hasMore } });
  const grants = { ...access, functions: [{ name: 'People', menuPath: 'Admin:People' }], operations: ['GET:/api/v1/lms/admin/people'] };
  respond = () => Response.json(people(requests.length, requests.length === 1));
  const result = await service(grants).choices();
  expect(result.status === 'available' && result.data.map(row => row.displayName)).toEqual(['Person 1', 'Person 2']);
  expect(requests.map(request => new URL(request.url).searchParams.get('page'))).toEqual(['1', '2']);
  expect((await service().choices()).status).toBe('refused');
});
