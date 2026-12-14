import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createPeopleService } from './service';
import { personDetailSchema, profileInputSchema, tutorInputSchema, type PersonDetail } from './schema';
import { adminPeopleCapability, adminPersonCapability, adminPeopleWriteCapability, navigationFor, currentHref } from '@/features/access/route-registry';
import { parsePeopleQuery, peopleHref, peopleReturn } from './query';
import { validatedReturnTo } from '@/lib/auth/return-to';
const id = 'a'.repeat(24), other = 'b'.repeat(24), stamp = '2026-12-01T01:00:00.000Z';
export const person: PersonDetail = { documentId: id, displayName: '<script>Long name</script>', email: 'person@example.test', accountStatus: 'active', lmsRoles: ['Student'], updatedAt: stamp,
  learnerProfile: { updatedAt: stamp, contactPhone: '0123', daySchoolLevel: 'Y5' } };
const { learnerProfile: _profile, ...summary } = person;
const reviewed = { personId: id, expectedUpdatedAt: stamp, requestId: '12345678-1234-4234-8234-123456789abc' };
const capabilities = [adminPeopleCapability, adminPersonCapability, ...(['profile', 'grant', 'revoke'] as const).map(adminPeopleWriteCapability)];
const access = { displayName: 'Admin', functions: [{ name: 'People', menuPath: 'Admin:People' }], operations: capabilities.map(cap => cap.operation) };
let requests: Request[], response: () => Response;
const reader = (grants = access) => createPeopleService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer test' }), fetch: async request => { requests.push(request); return response(); } }, async () => ({ status: 'available', access: grants }));
beforeEach(() => { requests = []; response = () => Response.json({ data: person }); });
describe('People typed boundary', () => {
  it('reads approved filters only, private and uncached, and validates the page', async () => {
    response = () => Response.json({ data: [summary], pagination: { page: 2, pageSize: 25, total: 26, hasMore: false } });
    expect((await reader().list({ page: 2, pageSize: 25, q: 'exact@example.test', role: 'Tutor', campusId: other })).status).toBe('available');
    const url = new URL(requests[0]!.url);
    expect(url.pathname).toBe('/api/v1/lms/admin/people');
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: '2', pageSize: '25', q: 'exact@example.test', role: 'Tutor', campusId: other });
    expect(requests[0]!.headers.get('Cache-Control')).toBe('private, no-store'); expect(requests[0]!.cache).toBe('no-store');
  });
  it.each([403, 404, 401, 429, 503])('maps HTTP %s without disclosing raw server errors', async status => {
    response = () => Response.json({ error: { message: 'private secret' } }, { status });
    const result = await reader().detail(id);
    expect(result.status).toBe(({ 403: 'refused', 404: 'not-found', 401: 'expired', 429: 'rate-limited', 503: 'unavailable' } as Record<number, string>)[status]);
    expect(JSON.stringify(result)).not.toContain('private secret');
  });
  it('rejects foreign, extra, arbitrary Role and malformed DTOs', async () => {
    for (const data of [{ ...person, documentId: other }, { ...person, externalSubject: 'private' }, { ...person, lmsRoles: ['Security Analyst'] }, { ...person, learnerProfile: { updatedAt: stamp, points: 20 } }]) {
      response = () => Response.json({ data }); expect(await reader().detail(id)).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
    expect(personDetailSchema.parse({ ...person, learnerProfile: null }).learnerProfile).toBeNull();
  });
  it('refuses malformed parameters and missing exact grants before transport', async () => {
    expect((await reader().detail('invalid')).status).toBe('not-found');
    expect((await reader({ ...access, operations: [adminPeopleCapability.operation] }).detail(id)).status).toBe('refused');
    expect((await reader({ ...access, functions: [] }).profile({ ...reviewed, profile: { contactPhone: 'new' } })).status).toBe('refused');
    expect(requests).toHaveLength(0);
  });
  it('sends only the named allowed profile fields and its reviewed profile version', async () => {
    expect((await reader().profile({ ...reviewed, profile: { contactPhone: '456', daySchoolLevel: 'Y5' } })).status).toBe('saved');
    expect(requests[0]!.method).toBe('PUT'); expect(new URL(requests[0]!.url).pathname).toBe(`/api/v1/lms/admin/people/${id}/learner_profile`);
    expect(await requests[0]!.json()).toEqual({ data: { expectedUpdatedAt: stamp, requestId: reviewed.requestId, profile: { contactPhone: '456', daySchoolLevel: 'Y5' } } });
    for (const profile of [{}, { email: 'identity@example.test' }, { roles: [] }, { daySchoolLevel: '5' }, { gender: 'OTHER' }, { contactPhone: 'x'.repeat(41) }, { dateOfBirth: '2026-02-30' }]) expect(profileInputSchema.safeParse({ ...reviewed, profile }).success).toBe(false);
    expect((await reader().profile({ ...reviewed, profile: { contactPhone: 'new' }, reason: 'forged' })).status).toBe('invalid');
  });
  it.each(['grant', 'revoke'] as const)('issues only %s Tutor, never arbitrary Role or identity writes', async kind => {
    response = () => Response.json({ data: summary });
    expect((await reader()[kind]({ ...reviewed, reason: 'Reviewed' })).status).toBe('saved');
    expect(requests[0]!.method).toBe('POST'); expect(new URL(requests[0]!.url).pathname).toBe(`/api/v1/lms/admin/people/${id}/tutor_role${kind === 'revoke' ? '/revoke' : ''}`);
    expect(await requests[0]!.json()).toEqual({ data: { expectedUpdatedAt: stamp, requestId: reviewed.requestId, reason: 'Reviewed' } });
    expect(tutorInputSchema.safeParse({ ...reviewed, reason: 'Reviewed', roleId: other }).success).toBe(false);
  });
  it.each(['STALE_WRITE', 'SELF_ADMINISTRATION_REFUSED', 'PERSON_INELIGIBLE', 'REQUEST_REPLAY_CONFLICT'])('reads consumed error body conflict %s safely', async code => {
    response = () => Response.json({ error: { details: { code }, message: 'private' } }, { status: 409 });
    expect(await reader().grant({ ...reviewed, reason: 'Reviewed' })).toEqual({ status: 'conflict', code });
  });
  it('never labels an unknown transport or malformed success as saved', async () => {
    response = () => { throw new Error('private'); }; expect(await reader().grant({ ...reviewed, reason: 'Reviewed' })).toEqual({ status: 'uncertain' });
    response = () => Response.json({ data: { ...summary, documentId: other } }); expect(await reader().grant({ ...reviewed, reason: 'Reviewed' })).toEqual({ status: 'conflict', code: 'STALE_WRITE' });
    response = () => Response.json({}, { status: 503 }); expect(await reader().profile({ ...reviewed, profile: { contactPhone: 'new' } })).toEqual({ status: 'uncertain' });
  });
  it('shows People only for its exact menu/read grant and owns the created nested routes', () => {
    const entries = navigationFor(access);
    expect(entries).toContainEqual({ label: 'People', href: '/admin/people', group: 'admin' });
    for (const path of ['/admin/people', `/admin/people/${id}`, `/admin/people/${id}/edit`]) expect(currentHref(path, entries)).toBe('/admin/people');
    expect(navigationFor({ ...access, functions: [] })).not.toContainEqual(expect.objectContaining({ href: '/admin/people' }));
    expect(navigationFor({ ...access, operations: [adminPersonCapability.operation] })).not.toContainEqual(expect.objectContaining({ href: '/admin/people' }));
  });
  it('validates URL filters, pagination and local return state', () => {
    const query = parsePeopleQuery({ q: ' name ', role: 'Tutor', campusId: other, page: '2', pageSize: '50', roles: 'forged' });
    expect(query).toEqual({ q: 'name', role: 'Tutor', campusId: other, page: 2, pageSize: 50 });
    expect(peopleReturn(peopleHref(query))).toBe(peopleHref(query));
    expect(parsePeopleQuery({ role: 'Security Analyst', campusId: 'bad', page: '-1', pageSize: '500', q: ['one', 'two'] })).toEqual({ page: 1, pageSize: 25 });
    for (const value of ['https://evil.test', '//evil.test', '/admin/people/other', '/admin/people#secret']) expect(peopleReturn(value)).toBe('/admin/people');
    expect(validatedReturnTo(`/admin/people/${id}/edit?return=${encodeURIComponent(peopleHref(query))}`)).toBe(`/admin/people/${id}/edit?return=${encodeURIComponent(peopleHref(query))}`);
  });
});

describe('Family and scoped history transport', () => {
  const operations = ['GET:/api/v1/lms/admin/people/{personId}/family', 'GET:/api/v1/lms/admin/people/{personId}/history', 'POST:/api/v1/lms/admin/people/{personId}/guardians', 'POST:/api/v1/lms/admin/guardian_links/{linkId}/revoke', 'POST:/api/v1/lms/admin/people/{personId}/consents'];
  const grants = { ...access, operations };
  const family = { student: summary, links: [], consents: ['AI_MARKING', 'MEDIA', 'COMMUNICATION'].map(kind => ({ kind, status: 'NOT_GIVEN', recordedAt: null, recordedVia: null })) };
  beforeEach(() => { response = () => Response.json({ data: family }); });
  it('requires each exact read and write operation plus the People Function', async () => {
    for (const service of [reader(), reader({ ...grants, functions: [] })]) {
      expect((await service.family(id)).status).toBe('refused'); expect((await service.history(id, { page: 1, pageSize: 25 })).status).toBe('refused');
      expect((await service.linkGuardian({ ...reviewed, guardianEmail: 'guardian@example.test', relationship: 'PARENT', reason: 'Form checked' })).status).toBe('refused');
    }
    expect(requests).toHaveLength(0);
  });
  it('reads the closed Family DTO, rejects leaked/duplicate consent fields and wrong learner', async () => {
    expect((await reader(grants).family(id)).status).toBe('available'); expect(requests[0]!.cache).toBe('no-store');
    for (const data of [{ ...family, payload: {} }, { ...family, student: { ...summary, documentId: other } }, { ...family, consents: Array(3).fill(family.consents[0]) }]) {
      response = () => Response.json({ data }); expect((await reader(grants).family(id)).status).toBe('unavailable');
    }
  });
  it.each(['linkGuardian', 'revokeGuardian', 'recordConsent'] as const)('sends %s through only its served operation, retaining reviewed identity', async kind => {
    const input = kind === 'revokeGuardian' ? { linkId: other, expectedUpdatedAt: stamp, requestId: reviewed.requestId, reason: 'Form checked' } : { ...reviewed, reason: 'Form checked', ...(kind === 'linkGuardian' ? { guardianEmail: 'guardian@example.test', relationship: 'PARENT' } : { kind: 'MEDIA', status: 'WITHDRAWN' }) };
    if (kind === 'revokeGuardian') response = () => Response.json({ data: { ...family, links: [{ documentId: other, guardian: summary, relationship: 'PARENT', status: 'REVOKED', source: 'CENTRE', linkedAt: stamp, revokedAt: stamp, updatedAt: stamp }] } });
    expect((await reader(grants)[kind](input)).status).toBe('saved');
    const { personId: _personId, linkId: _linkId, ...body } = input as Record<string, unknown>;
    expect(await requests[0]!.json()).toEqual({ data: body });
    expect(new URL(requests[0]!.url).pathname).toBe(kind === 'revokeGuardian' ? `/api/v1/lms/admin/guardian_links/${other}/revoke` : `/api/v1/lms/admin/people/${id}/${kind === 'linkGuardian' ? 'guardians' : 'consents'}`);
    expect((await reader(grants)[kind]({ ...input, roles: ['Parent'] })).status).toBe('invalid');
  });
  it.each(['GUARDIAN_ALREADY_LINKED', 'LINK_NOT_ACTIVE', 'SELF_ADMINISTRATION_REFUSED', 'PERSON_INELIGIBLE', 'REQUEST_REPLAY_CONFLICT'])('reads consumed family error %s without exposing raw error', async code => {
    response = () => Response.json({ error: { details: { code }, message: 'secret' } }, { status: 409 });
    expect(await reader(grants).recordConsent({ ...reviewed, reason: 'Form checked', kind: 'MEDIA', status: 'GIVEN' })).toEqual({ status: 'conflict', code });
  });
  it.each([401, 403, 404, 500])('keeps family read/write status %s safe', async status => {
    response = () => Response.json({ error: { message: 'secret' } }, { status });
    const read = await reader(grants).family(id), write = await reader(grants).recordConsent({ ...reviewed, reason: 'Form checked', kind: 'MEDIA', status: 'GIVEN' });
    expect(read.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 500: 'unavailable' })[status]);
    expect(write.status).toBe(status === 500 ? 'uncertain' : read.status); expect(JSON.stringify([read, write])).not.toContain('secret');
  });
  it('binds history to the path and validates filters, pagination and safe events before rendering', async () => {
    response = () => Response.json({ data: [], pagination: { page: 2, pageSize: 25, total: 0, hasMore: false } });
    expect((await reader(grants).history(id, { eventType: 'CONSENT_RECORDED', page: 2, pageSize: 25 })).status).toBe('available');
    expect(new URL(requests[0]!.url).searchParams.get('eventType')).toBe('CONSENT_RECORDED');
    expect((await reader(grants).history(id, { page: 2, pageSize: 25, studentId: other } as never)).status).toBe('not-found');
    expect((await reader(grants).history(id, { page: 2, pageSize: 25, eventType: 'FORGED' } as never)).status).toBe('not-found');
    response = () => Response.json({ data: [{ payload: 'secret' }], pagination: { page: 2, pageSize: 25, total: 1, hasMore: false } });
    expect((await reader(grants).history(id, { page: 2, pageSize: 25 })).status).toBe('unavailable');
  });
});
