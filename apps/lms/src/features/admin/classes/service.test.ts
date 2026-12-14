import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createClassService } from './service';
import { classSchema, createClassSchema, updateClassSchema } from './schema';
import { adminClassesCapability, adminClassCapability, adminClassWriteCapability, adminReferencesCapability, navigationFor, currentHref } from '@/features/access/route-registry';
import { classHref, classesHref, classesReturn, parseClassQuery, invalidClassFilters } from './query';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { classDraft, initialClassValues } from './form-model';
import { id, other, stamp, row, fields, requestId } from './test-data';
const capabilities = [adminClassesCapability, adminClassCapability, adminReferencesCapability, adminClassWriteCapability('create'), adminClassWriteCapability('update')];
const access = { displayName: 'Admin', functions: [{ name: 'Classes', menuPath: 'Admin:Classes' }, { name: 'Enrolments', menuPath: 'Admin:Enrolments' }], operations: capabilities.map(cap => cap.operation) };
let requests: Request[], response: () => Response;
const reader = (grants = access) => createClassService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer test' }), fetch: async request => { requests.push(request); return response(); } }, async () => ({ status: 'available', access: grants }));
beforeEach(() => { requests = []; response = () => Response.json({ data: row }); });
describe('Class typed boundary', () => {
  it('retains optional academic-period instants and nulls without widening nested class references', async () => {
    const dates = { startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-04-01T00:00:00.000Z' };
    const periods = [{ documentId: id, name: 'Dated term', ...dates }, { documentId: other, name: 'Undated term', startDate: null, endDate: null }];
    const pagination = { page: 1, pageSize: 100, total: 2, hasMore: false };
    response = () => Response.json({ data: periods, pagination });
    expect(await reader().references('academicPeriods')).toEqual({ status: 'available', data: periods });
    expect(new URL(requests[0]!.url).searchParams.get('kind')).toBe('academicPeriods');
    const campus = [{ documentId: id, name: 'Campus' }];
    response = () => Response.json({ data: campus, pagination: { ...pagination, total: 1 } });
    expect(await reader().references('campuses')).toEqual({ status: 'available', data: campus });
    for (const startDate of ['2026-01-01', 'invalid', 123]) {
      response = () => Response.json({ data: [{ ...periods[0], startDate }], pagination: { ...pagination, total: 1 } });
      expect((await reader().references('academicPeriods')).status).toBe('unavailable');
    }
    expect(classSchema.safeParse({ ...row, academicPeriod: { ...row.academicPeriod, ...dates } }).success).toBe(false);
  });
  it('reads the exact bounded filters without sorting the server page, private/no-store', async () => {
    const data = [row, { ...row, documentId: other, className: 'A' }];
    response = () => Response.json({ data, pagination: { page: 2, pageSize: 25, total: 27, hasMore: false } });
    const query = { page: 2, pageSize: 25 as const, campusId: other, academicPeriodId: row.academicPeriod.documentId, subjectLevelId: row.subjectLevel.documentId, q: 'Class' };
    expect(await reader().list(query)).toEqual({ status: 'available', data: { data, pagination: { page: 2, pageSize: 25, total: 27, hasMore: false } } });
    expect(new URL(requests[0]!.url).pathname).toBe('/api/v1/lms/admin/classes');
    expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual(Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value)])));
    expect(requests[0]!.cache).toBe('no-store'); expect(requests[0]!.headers.get('Cache-Control')).toBe('private, no-store');
  });
  it.each([401, 403, 404, 429, 503])('preserves HTTP %s and suppresses raw errors', async status => {
    response = () => Response.json({ error: { message: 'secret' } }, { status });
    const read = await reader().detail(id), write = await reader().update({ classId: id, expectedUpdatedAt: stamp, requestId, className: 'New' });
    expect(read.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 429: 'rate-limited', 503: 'unavailable' })[status]);
    expect(write.status).toBe(status === 503 ? 'uncertain' : read.status); expect(JSON.stringify([read, write])).not.toContain('secret');
  });
  it('requires exact Function and operation for all reads/writes before transport', async () => {
    const service = reader({ ...access, operations: [] });
    expect((await service.list({ page: 1, pageSize: 25 })).status).toBe('refused'); expect((await service.detail(id)).status).toBe('refused');
    expect((await service.references('campuses')).status).toBe('refused'); expect((await service.create({ ...fields, requestId })).status).toBe('refused');
    expect((await service.update({ classId: id, expectedUpdatedAt: stamp, requestId, className: 'new' })).status).toBe('refused');
    expect((await reader({ ...access, functions: [] }).detail(id)).status).toBe('refused'); expect(requests).toHaveLength(0);
  });
  it('requires matching admitted detail ids and strict DTOs without private content or incomplete refs', async () => {
    expect((await reader().detail('invalid')).status).toBe('not-found'); expect(requests).toHaveLength(0);
    for (const data of [{ ...row, documentId: other }, { ...row, students: [] }, { ...row, campus: null }, { ...row, tutors: [{ secret: true }] }, { ...row, studentCount: -1 }]) {
      response = () => Response.json({ data }); expect((await reader().detail(id)).status).toBe('unavailable');
    }
    expect(classSchema.safeParse(row).success).toBe(true);
  });
  it('creates with 201 and updates with 200 using only approved operational envelopes', async () => {
    response = () => Response.json({ data: row }, { status: 201 });
    expect((await reader().create({ ...fields, requestId })).status).toBe('saved'); expect(requests[0]!.method).toBe('POST');
    expect(await requests[0]!.json()).toEqual({ data: { ...fields, requestId } });
    response = () => Response.json({ data: row });
    expect((await reader().update({ classId: id, expectedUpdatedAt: stamp, requestId, description: 'New' })).status).toBe('saved');
    expect(requests[1]!.method).toBe('PUT'); expect(new URL(requests[1]!.url).pathname).toBe(`/api/v1/lms/admin/classes/${id}`);
    expect(await requests[1]!.json()).toEqual({ data: { expectedUpdatedAt: stamp, requestId, description: 'New' } });
  });
  it('refuses nested relations, empty changes and invalid fields without transport', async () => {
    for (const extra of [{ students: [] }, { tutors: [] }, { modules: [] }, { campus: { connect: [other] } }, { coverImage: 1 }, { className: '' }, { className: 'x'.repeat(121) }, { description: 'x'.repeat(501) }, { zoomLink: 'http://meeting.test' }, { zoomLink: 'javascript:alert(1)' }, { startDate: '2026-02-30' }, { startDate: '2026-02-02', endDate: '2026-02-01' }, { startDate: '2026-02-02', endDate: '2026-02-02' }]) {
      expect(createClassSchema.safeParse({ ...fields, ...extra, requestId }).success).toBe(false);
      expect((await reader().create({ ...fields, ...extra, requestId })).status).toBe('invalid');
    }
    expect(updateClassSchema.safeParse({ classId: id, expectedUpdatedAt: stamp, requestId }).success).toBe(false);
    expect(requests).toHaveLength(0);
  });
  it.each(['STALE_WRITE', 'CLASS_REFERENCES_IMMUTABLE', 'REQUEST_REPLAY_CONFLICT', 'SELF_ADMINISTRATION_REFUSED'])('uses returned conflict %s after body consumption', async code => {
    response = () => Response.json({ error: { message: 'secret', details: { code } } }, { status: 409 });
    expect(await reader().update({ classId: id, expectedUpdatedAt: stamp, requestId, campusId: other })).toEqual({ status: 'conflict', code });
  });
  it('treats lost transport, wrong status or malformed success as unknown, and 400 as editable invalid', async () => {
    for (const reply of [() => { throw new Error('secret'); }, () => Response.json({ data: row }), () => Response.json({ data: {} }, { status: 201 })]) {
      response = reply; expect(await reader().create({ ...fields, requestId })).toEqual({ status: 'uncertain' });
    }
    response = () => Response.json({}, { status: 400 }); expect((await reader().create({ ...fields, requestId })).status).toBe('invalid');
    response = () => Response.json({ data: { ...row, documentId: other } }); expect((await reader().update({ classId: id, expectedUpdatedAt: stamp, requestId, className: 'New' })).status).toBe('uncertain');
  });
  it('reads all reference pages and rejects malformed pagination/duplicates', async () => {
    let page = 0; response = () => Response.json({ data: [{ documentId: ++page === 1 ? id : other, name: `Campus ${page}` }], pagination: { page, pageSize: 100, total: 2, hasMore: page === 1 } });
    expect(await reader().references('campuses')).toEqual({ status: 'available', data: [{ documentId: id, name: 'Campus 1' }, { documentId: other, name: 'Campus 2' }] });
    expect(new URL(requests[1]!.url).searchParams.get('page')).toBe('2');
    response = () => Response.json({ data: [], pagination: { page: 1, pageSize: 100, total: 1, hasMore: true } }); expect((await reader().references('campuses')).status).toBe('unavailable');
  });
  it('sends only changed fields even when existing date/URL values are legacy', () => {
    const legacy = { ...row, zoomLink: 'http://old.test', startDate: '2025-01-01', endDate: '2025-01-01' };
    expect(classDraft({ ...initialClassValues(legacy), className: 'New' }, legacy)).toEqual({ data: { className: 'New' }, errors: {} });
    expect(classDraft(initialClassValues(row), row).errors.form).toBeTruthy();
  });
  it('owns only implemented Classes routes, grants and bounded return/filter URLs', () => {
    const entries = navigationFor(access); expect(entries).toContainEqual({ label: 'Admin classes', href: '/admin/classes', group: 'admin' });
    for (const path of ['/admin/classes', '/admin/classes/new', `/admin/classes/${id}`, `/admin/classes/${id}/edit`]) expect(currentHref(path, entries)).toBe('/admin/classes');
    expect(navigationFor({ ...access, functions: [] })).not.toContainEqual(expect.objectContaining({ href: '/admin/classes' }));
    const query = parseClassQuery({ campusId: other, page: '2', q: ' Class ', pageSize: '50' }), back = classesHref(query);
    for (const params of [{ campusId: 'bad' }, { subjectLevelId: 'foreign' }, { page: ['1', '2'] }, { pageSize: '500' }, { academicPeriodId: 'https://evil.test' }]) expect(invalidClassFilters(params)).toBe(true);
    expect(invalidClassFilters({ campusId: other, page: '2', q: 'Class' })).toBe(false);
    expect(query).toEqual({ campusId: other, page: 2, q: 'Class', pageSize: 50 }); expect(classesReturn(back)).toBe(back);
    for (const path of ['https://evil.test', '//evil.test', '/admin/classes/new', '/admin/classes#hash']) expect(classesReturn(path)).toBe('/admin/classes');
    expect(validatedReturnTo(classHref(id, back, '/edit'))).toBe(classHref(id, back, '/edit'));
    expect(validatedReturnTo(`/admin/classes/${id}/roster`)).toBe(`/admin/classes/${id}/roster`);
  });
});

describe('Tutor assignment and roster typed boundary', () => {
  const grant = { ...access, operations: [...access.operations, 'PUT:/api/v1/lms/admin/classes/{classId}/tutors', 'GET:/api/v1/lms/admin/classes/{classId}/roster'] };
  const input = { classId: id, expectedUpdatedAt: stamp, requestId, tutorIds: [other], reason: 'Reviewed Tutor change' };
  const pagination = { page: 1, pageSize: 25, total: 0, hasMore: false };
  it('writes zero or twenty distinct Tutors through the exact reviewed envelope', async () => {
    for (const tutorIds of [[], Array.from({ length: 20 }, (_, index) => String(index).padStart(24, '0'))]) {
      expect((await reader(grant).setTutors({ ...input, tutorIds })).status).toBe('saved');
      const sent = requests.at(-1)!; expect(sent.method).toBe('PUT'); expect(new URL(sent.url).pathname).toBe(`/api/v1/lms/admin/classes/${id}/tutors`);
      expect(await sent.json()).toEqual({ data: { expectedUpdatedAt: stamp, requestId, reason: input.reason, tutorIds } });
    }
  });
  it('rejects 21, duplicates, invalid ids, nested writes and empty/overlong reasons before transport', async () => {
    for (const patch of [{ tutorIds: Array.from({ length: 21 }, (_, i) => String(i).padStart(24, '0')) }, { tutorIds: [other, other] }, { tutorIds: ['invalid'] }, { students: [] }, { reason: '' }, { reason: ' ' }, { reason: 'x'.repeat(501) }]) expect((await reader(grant).setTutors({ ...input, ...patch })).status).toBe('invalid');
    expect(requests).toHaveLength(0);
  });
  it('checks each exact operation without piggybacking on class update or detail', async () => {
    expect((await reader().setTutors(input)).status).toBe('refused'); expect((await reader().roster(id, { page: 1, pageSize: 25 })).status).toBe('refused');
    expect((await reader({ ...grant, functions: [] }).setTutors(input)).status).toBe('refused'); expect(requests).toHaveLength(0);
  });
  it.each(['SELF_ADMINISTRATION_REFUSED', 'STALE_WRITE', 'REQUEST_REPLAY_CONFLICT', 'PERSON_INELIGIBLE'])('retains returned conflict %s after error body consumption', async code => {
    response = () => Response.json({ error: { details: { code } } }, { status: 409 }); expect(await reader(grant).setTutors(input)).toEqual({ status: 'conflict', code });
  });
  it('handles invalid selection, foreign targets and uncertain writes without claiming success', async () => {
    response = () => Response.json({}, { status: 400 }); expect((await reader(grant).setTutors(input)).status).toBe('invalid');
    response = () => Response.json({}, { status: 404 }); expect((await reader(grant).setTutors(input)).status).toBe('not-found');
    response = () => { throw Error('lost'); }; expect((await reader(grant).setTutors(input)).status).toBe('uncertain');
  });
  it('uses only paginated searchable approved Tutor references and validates returned pages', async () => {
    response = () => Response.json({ data: [{ documentId: other, name: 'Tutor' }], pagination: { ...pagination, page: 2, total: 26 } });
    expect((await reader().tutorCandidates({ page: 2, pageSize: 25, q: ' Tutor ' })).status).toBe('available');
    expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual({ kind: 'tutors', page: '2', pageSize: '25', q: 'Tutor' });
    response = () => Response.json({ data: [], pagination: { ...pagination, hasMore: true } }); expect((await reader().tutorCandidates({ page: 1, pageSize: 25 })).status).toBe('unavailable');
    response = () => Response.json({ data: [{ documentId: other, name: 'Tutor', email: 'private@test.com' }], pagination }); expect((await reader().tutorCandidates({ page: 1, pageSize: 25 })).status).toBe('unavailable');
  });
  it('accepts empty and safe legacy rosters, refuses malformed DTOs and validates pagination', async () => {
    const legacy = { studentId: other, displayName: '<script>Learner</script>', enrolmentId: null, lifecycleStatus: null, yearLevel: null, campus: row.campus, period: row.academicPeriod };
    response = () => Response.json({ data: [], pagination }); expect((await reader(grant).roster(id, { page: 1, pageSize: 25 })).status).toBe('available');
    response = () => Response.json({ data: [legacy], pagination: { ...pagination, total: 1 } }); expect((await reader(grant).roster(id, { page: 1, pageSize: 25 })).status).toBe('available');
    for (const data of [[{ ...legacy, contactEmail: 'private@example.test' }], [{ ...legacy, enrolmentId: 'invalid' }], [{ ...legacy, lifecycleStatus: 'UNKNOWN' }], [legacy, legacy]]) {
      response = () => Response.json({ data, pagination }); expect((await reader(grant).roster(id, { page: 1, pageSize: 25 })).status).toBe('unavailable');
    }
    response = () => Response.json({ data: [], pagination: { ...pagination, page: 2 } }); expect((await reader(grant).roster(id, { page: 1, pageSize: 25 })).status).toBe('unavailable');
  });
  it('distinguishes malformed/foreign ids, denied and expired roster reads', async () => {
    expect((await reader(grant).roster('malformed', { page: 1, pageSize: 25 })).status).toBe('not-found'); expect(requests).toHaveLength(0);
    for (const [status, expected] of [[404, 'not-found'], [403, 'refused'], [401, 'expired']] as const) { response = () => Response.json({}, { status }); expect((await reader(grant).roster(id, { page: 1, pageSize: 25 })).status).toBe(expected); }
  });
});
