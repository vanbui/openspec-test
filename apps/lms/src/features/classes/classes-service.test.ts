// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('session-ended'); }) }));
import { getShellAccess } from '@/features/access/access-service';
import { getDashboard } from '@/features/dashboard/dashboard-service';
import * as classesService from './classes-service';
import * as clientModule from '@/lib/api/server-client';
import { createClassesService } from './classes-service';
import { routeQuerySchema } from './classes-schema';
import { isCurrentRoute, previewCapability } from '@/features/access/route-registry';

const baseUrl = 'https://strapi.example.test/api';
const getCredentials = async () => ({ authorization: 'Bearer person-one' });
const id = 'a'.repeat(24);
const row = { documentId: id, className: 'Maths', classDayTime: 'Monday', students: [{ displayName: 'private student' }], modules: [{ title: 'private module' }] };

describe('scoped classes', () => {
  it('requests only a bounded scoped page, preserves order, redacts and deduplicates locally', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: [row, { className: 'Second' }] }));
    const read = createClassesService({ baseUrl, getCredentials, fetch });
    const [one, two] = await Promise.all([read({ pageSize: 6 }), read({ pageSize: 6 })]);
    expect(two).toBe(one);
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe(baseUrl + '/v1/lms/classes?page=1&pageSize=6');
    expect(request.cache).toBe('no-store');
    expect(request.headers.get('cache-control')).toBe('private, no-store');
    expect(one).toEqual({ status: 'available', data: { stale: false, classes: [
      { title: 'Maths', href: '/classes/' + id, subjectLevel: 'Not provided', period: 'Not provided', schedule: 'Monday', past: false, dates: {} },
      { title: 'Second', subjectLevel: 'Not provided', period: 'Not provided', schedule: 'Not provided', past: false, dates: {} },
    ] } });
    expect(JSON.stringify(one)).not.toMatch(/private|students|modules|documentId/);
  });
  it('uses supplied metadata and safe fallback titles without exposing identifiers', async () => {
    const result = await createClassesService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: [{ documentId: id, className: ' ', subjectLevel: { subject: { name: 'English' }, level: { name: 'Year 5' } }, academicPeriod: { name: 'Term 1' } }] }) })();
    expect(result).toMatchObject({ data: { classes: [{ title: 'Class details', subjectLevel: 'English · Year 5', period: 'Term 1' }] } });
  });
  it('marks a class whose term ended as past, keeping its dates for Home (P18-13)', async () => {
    const result = await createClassesService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: [
      { documentId: id, className: 'Old', academicPeriod: { name: 'Term 1', endDate: '2020-04-10T00:00:00.000Z' } },
      { className: 'Current', startDate: '2020-01-01T00:00:00.000Z', academicPeriod: { name: 'Term 4', endDate: '2999-12-20T00:00:00.000Z' } },
    ] }) })();
    expect(result).toMatchObject({ data: { classes: [{ title: 'Old', past: true, dates: { periodEndDate: '2020-04-10T00:00:00.000Z' } },
      { title: 'Current', past: false, dates: { startDate: '2020-01-01T00:00:00.000Z', periodEndDate: '2999-12-20T00:00:00.000Z' } }] } });
  });
  it.each([401, 403, 404, 429, 503])('preserves HTTP %s instead of empty success', async status => {
    const result = await createClassesService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: [row], error: 'private' }, { status }) })();
    expect(result.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'not-found', 429: 'rate-limited', 503: 'unavailable' })[status]);
    expect(JSON.stringify(result)).not.toContain('private');
  });
  it.each([null, {}, { data: null }, { data: [{ documentId: '../private' }] }, { data: [{ subjectLevel: { displayName: 3 } }] }, { data: [{ classDayTime: null }] }, { data: [], meta: { pagination: {} } }])('rejects malformed responses', async body => {
    expect(await createClassesService({ baseUrl, getCredentials, fetch: async () => Response.json(body) })()).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('distinguishes successful empty from a stale page', async () => {
    const read = createClassesService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: [] }) });
    expect(await read()).toMatchObject({ status: 'available', data: { classes: [], stale: false } });
    expect(await read({ page: 2 })).toMatchObject({ status: 'available', data: { classes: [], stale: true } });
  });
  it('rejects invalid queries without transport and overfull pages', async () => {
    const fetch = vi.fn(async () => Response.json({ data: Array.from({ length: 7 }, () => row) }));
    const read = createClassesService({ baseUrl, getCredentials, fetch });
    for (const query of [{ page: 0 }, { pageSize: 101 }, { page: 1.5 }]) expect(await read(query)).toMatchObject({ status: 'unavailable' });
    expect(fetch).not.toHaveBeenCalled();
    expect(await read({ pageSize: 6 })).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('isolates overlapping callers and never caches earlier success after failure', async () => {
    const fetch = async (request: Request) => Response.json({ data: [{ className: request.headers.get('authorization') === 'Bearer person-one' ? 'First' : 'Second' }] });
    const [one, two] = await Promise.all([
      createClassesService({ baseUrl, getCredentials, fetch })(),
      createClassesService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer person-two' }), fetch })(),
    ]);
    expect(one).toMatchObject({ data: { classes: [{ title: 'First' }] } });
    expect(two).toMatchObject({ data: { classes: [{ title: 'Second' }] } });
    expect(await createClassesService({ baseUrl, getCredentials, fetch: async () => { throw Error('private'); } })()).toEqual({ status: 'unavailable', reason: 'network' });
    expect(await createClassesService({ baseUrl, getCredentials, fetch: async () => new Response('bad json') })()).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
});

describe('dashboard consumer of scoped classes', () => {
  const shell = (classesAllowed: boolean, profileAllowed = false, displayName = 'Learner') => ({
    status: 'available' as const, session: { displayName: 'Session identity' }, navigation: [],
    membership: { status: 'available' as const, hasStudentEnrolment: false },
    access: { displayName, functions: [
      { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' },
      ...(classesAllowed ? [{ name: 'Classes', menuPath: 'Classes:My Classes' }] : []),
      ...(profileAllowed ? [{ name: 'Profile', menuPath: 'Profile:Profile' }] : []),
    ], operations: ['GET:/api/v1/me/access', ...(classesAllowed ? ['GET:/api/v1/lms/classes'] : []), ...(profileAllowed ? ['GET:/api/v1/lms/me/profile'] : [])] },
  });
  it('requests one bounded page of classes, using access display name and grants independently of enrolment', async () => {
    vi.mocked(getShellAccess).mockResolvedValue(shell(true, true));
    const getClasses = vi.spyOn(classesService, 'getClasses').mockResolvedValue({ status: 'available', data: { classes: [], stale: false } });
    try {
      expect(await getDashboard()).toMatchObject({ status: 'available', data: { greeting: 'Welcome back, Learner', intro: 'Here’s your week.', role: { student: false, tutor: false } } });
      expect(getClasses).toHaveBeenCalledExactlyOnceWith(1, 25);
    } finally { getClasses.mockRestore(); }
  });
  it('does not request classes without a class grant or infer a display name from session identity', async () => {
    vi.mocked(getShellAccess).mockResolvedValue(shell(false, false, ' '));
    const getClasses = vi.spyOn(classesService, 'getClasses');
    try {
      expect(await getDashboard()).toEqual({ status: 'available', data: { greeting: 'Welcome back', intro: 'Here’s your week.', role: { student: false, tutor: false }, classes: undefined, dashboardAllowed: true } });
      expect(getClasses).not.toHaveBeenCalled();
    } finally { getClasses.mockRestore(); }
  });
  it('preserves class failure as a section failure while retaining the greeting', async () => {
    vi.mocked(getShellAccess).mockResolvedValue(shell(true, true));
    const getClasses = vi.spyOn(classesService, 'getClasses').mockResolvedValue({ status: 'refused' });
    try {
      expect(await getDashboard()).toMatchObject({ status: 'available', data: { greeting: 'Welcome back, Learner', classes: { status: 'refused' } } });
    } finally { getClasses.mockRestore(); }
  });
  it('does not return private page data after class transport reports session expiry', async () => {
    vi.mocked(getShellAccess).mockResolvedValue(shell(true));
    const getClasses = vi.spyOn(classesService, 'getClasses').mockResolvedValue({ status: 'expired' });
    try { await expect(getDashboard()).rejects.toThrow('session-ended'); }
    finally { getClasses.mockRestore(); }
  });
  it('does not fetch classes when access is refused or unavailable', async () => {
    const getClasses = vi.spyOn(classesService, 'getClasses');
    try {
      vi.mocked(getShellAccess).mockResolvedValue({ status: 'refused' });
      expect(await getDashboard()).toEqual({ status: 'refused' });
      vi.mocked(getShellAccess).mockResolvedValue({ status: 'unavailable' });
      expect(await getDashboard()).toEqual({ status: 'unavailable', reason: 'service' });
      expect(getClasses).not.toHaveBeenCalled();
    } finally { getClasses.mockRestore(); }
  });
});

describe('class detail and module boundary', () => {
  const options = { baseUrl, getCredentials };
  it.each(['../secret', '123', 'A'.repeat(24), '', 'a'.repeat(25)])('rejects malformed target %s before transport', async target => {
    const fetch = vi.fn();
    expect(await classesService.createClassDetailService({ ...options, fetch })(target)).toEqual({ status: 'not-found' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([403, 404, 429, 503, 401])('does not request modules or retain class data on HTTP %s', async status => {
    const fetch = vi.fn(async () => Response.json({ data: { className: 'Foreign secret' } }, { status, headers: { 'Retry-After': '0' } }));
    const result = await classesService.createClassDetailService({ ...options, fetch })(id);
    expect(result.status).toBe(({ 403: 'refused', 404: 'not-found', 429: 'rate-limited', 503: 'unavailable', 401: 'expired' })[status]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toContain('Foreign secret');
  });
  it('authorizes class before modules, applies authored order and strips nested content and identifiers', async () => {
    const requests: Request[] = [];
    const fetch = vi.fn(async (request: Request) => {
      requests.push(request);
      if (request.url.includes('/classes/')) return Response.json({ data: { ...row, description: '<script>plain text</script>\nSecond paragraph', zoomLink: 'https://meeting.example.test/join' } });
      return Response.json({ data: [
        { documentId: 'b'.repeat(24), title: 'First in API', orderIndex: 10, moduleType: 'TEST', materials: [{ secret: 'nested private' }] },
        { documentId: 'c'.repeat(24), title: 'Second in API', orderIndex: 1, startDate: '2026-11-11T10:00:00Z' },
      ], meta: { pagination: { page: 1, pageSize: 100, total: 2, pageCount: 1 } } });
    });
    const read = classesService.createClassDetailService({ ...options, fetch });
    const [one, two] = await Promise.all([read(id), read(id)]);
    expect(one).toBe(two);
    expect(requests.map(r => r.url)).toEqual([baseUrl + '/v1/lms/classes/' + id, baseUrl + '/v1/lms/modules?classId=' + id + '&page=1&pageSize=100']);
    for (const request of requests) { expect(request.cache).toBe('no-store'); expect(request.headers.get('cache-control')).toBe('private, no-store'); }
    expect(one).toMatchObject({ status: 'available', data: { description: '<script>plain text</script>\nSecond paragraph', meeting: 'https://meeting.example.test/join', modules: { data: { modules: [{ title: 'Second in API' }, { title: 'First in API', type: 'Test' }] } } } });
    expect(JSON.stringify(one)).not.toMatch(/nested private|private student|private module|documentId|orderIndex|materials/);
  });
  it.each([403, 404, 429, 503])('preserves authorized header on module HTTP %s', async status => {
    const fetch = async (request: Request) => request.url.includes('/classes/') ? Response.json({ data: row }) : Response.json({ private: 'hidden' }, { status });
    const result = await classesService.createClassDetailService({ ...options, fetch })(id);
    expect(result).toMatchObject({ status: 'available', data: { summary: { title: 'Maths' }, modules: { status: ({ 403: 'refused', 404: 'not-found', 429: 'rate-limited', 503: 'unavailable' })[status] } } });
    expect(JSON.stringify(result)).not.toContain('hidden');
  });
  it('propagates subordinate expiry without retaining authorized content', async () => {
    const fetch = async (request: Request) => request.url.includes('/classes/') ? Response.json({ data: row }) : new Response(null, { status: 401 });
    expect(await classesService.createClassDetailService({ ...options, fetch })(id)).toEqual({ status: 'expired' });
  });
  it('never requests modules without their operation grant', async () => {
    const fetch = vi.fn(async () => Response.json({ data: row }));
    expect(await classesService.createClassDetailService({ ...options, fetch })(id, {}, false)).toMatchObject({ data: { modules: { status: 'refused' } } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([{ data: null }, { data: { ...row, documentId: 'b'.repeat(24) } }, { data: { unknown: 'secret' } }])('rejects malformed or mismatched detail without modules', async data => {
    const fetch = vi.fn(async () => Response.json(data));
    expect(await classesService.createClassDetailService({ ...options, fetch })(id)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('isolates two users and the classId filter across simultaneous detail calls', async () => {
    const otherId = 'b'.repeat(24);
    const fetch = async (request: Request) => {
      const first = request.headers.get('authorization') === 'Bearer person-one';
      const ownId = first ? id : otherId;
      if (request.url.includes('/classes/')) return request.url.endsWith(ownId) ? Response.json({ data: { documentId: ownId, className: first ? 'First own' : 'Second own' } }) : new Response(null, { status: 404 });
      expect(new URL(request.url).searchParams.get('classId')).toBe(ownId);
      return Response.json({ data: [{ documentId: 'm'.repeat(24), title: first ? 'First module' : 'Second module' }], meta: { pagination: { page: 1, pageSize: 100, total: 1, pageCount: 1 } } });
    };
    const one = classesService.createClassDetailService({ ...options, fetch });
    const two = classesService.createClassDetailService({ ...options, getCredentials: async () => ({ authorization: 'Bearer person-two' }), fetch });
    const results = await Promise.all([one(id), two(otherId), one(otherId), two(id)]);
    expect(results[0]).toMatchObject({ data: { summary: { title: 'First own' }, modules: { data: { modules: [{ title: 'First module' }] } } } });
    expect(results[1]).toMatchObject({ data: { summary: { title: 'Second own' } } });
    expect(results.slice(2)).toEqual([{ status: 'not-found' }, { status: 'not-found' }]);
  });
});

describe('module pagination and validation', () => {
  it('validates optional filter and bounded page before transport', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: [], meta: { pagination: { page: 1, pageSize: 100, total: 0, pageCount: 0 } } }));
    const read = classesService.createModulesService({ baseUrl, getCredentials, fetch });
    for (const query of [{ classId: '../private' }, { page: 0 }, { pageSize: 101 }, { page: 1.5 }]) expect(await read(query)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(fetch).not.toHaveBeenCalled();
    expect(await read({ classId: id, page: 2, pageSize: 100 })).toMatchObject({ data: { modules: [], stale: true } });
    expect(fetch.mock.calls[0]![0].url).toBe(baseUrl + '/v1/lms/modules?classId=' + id + '&page=1&pageSize=100');
  });
  it.each([{ data: null }, { data: [{ moduleType: 'UNKNOWN' }] }, { data: [{ startDate: 'invalid' }] }, { data: [], meta: { pagination: { page: 2, pageSize: 25, pageCount: 2, total: 26 } } }, { data: Array.from({ length: 26 }, () => ({})) }])('rejects malformed module success', async body => {
    expect(await classesService.createModulesService({ baseUrl, getCredentials, fetch: async () => Response.json(body) })({ classId: id })).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('retains empty and one module as distinct successful results with optional-field copy', async () => {
    for (const data of [[], [{ documentId: 'm'.repeat(24) }]]) {
      const result = await classesService.createModulesService({ baseUrl, getCredentials, fetch: async () => Response.json({ data, meta: { pagination: { page: 1, pageSize: 100, total: data.length, pageCount: data.length ? 1 : 0 } } }) })({ classId: id });
      expect(result).toMatchObject({ status: 'available', data: { stale: false, modules: data.map(() => ({ title: 'Not provided', description: '', type: '', start: '', end: '' })) } });
    }
  });
});

describe('meeting and query presentation', () => {
  it.each([undefined, '', 'javascript:alert(1)', 'data:text/plain,secret', '//host.test', '/meeting', 'http://host.test', 'https://user:password@host.test', 'https://host.test\\secret', 'https://host.test/has space', 'https:///host.test', 'https://@host.test'])('omits unsafe URL %s', value => {
    expect(classesService.safeMeetingUrl(value)).toBeUndefined();
  });
  it('accepts a supplied absolute HTTPS meeting destination', () => {
    expect(classesService.safeMeetingUrl('https://meeting.example.test/join?room=one')).toBe('https://meeting.example.test/join?room=one');
  });
  it('renders useful server pagination only with supplied multi-page metadata', () => {
    expect(classesService.paginationModel(undefined, '/classes')).toBeUndefined();
    expect(classesService.paginationModel({ page: 1, pageSize: 25, pageCount: 1, total: 1 }, '/classes')).toBeUndefined();
    expect(classesService.paginationModel({ page: 2, pageSize: 25, pageCount: 3, total: 51 }, '/classes')).toEqual({ label: 'Page 2 of 3', previous: '/classes?page=1&pageSize=25', next: '/classes?page=3&pageSize=25' });
  });
});


describe('external route queries', () => {
  it.each([{ page: '0' }, { pageSize: '101' }, { page: '1.5' }, { page: ['1', '2'] }, { page: '1e2' }, { page: '9007199254740992' }, { page: '-1' }, { page: '' }])('rejects invalid query without throwing', query => {
    expect(routeQuerySchema.safeParse(query).success).toBe(false);
  });
  it('uses defaults and ignores unrelated inputs rather than forwarding filters', () => {
    expect(routeQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(routeQuerySchema.parse({ page: '2', pageSize: '100', populate: '*', classId: id })).toEqual({ page: 2, pageSize: 100 });
  });
});

describe('server route admission', () => {
  const shell = (operations: string[], classesAllowed = true) => ({
    status: 'available' as const, session: { displayName: 'Session identity' }, navigation: [],
    membership: { status: 'available' as const, hasStudentEnrolment: false },
    access: { displayName: 'Supplied identity', functions: classesAllowed ? [{ name: 'Classes', menuPath: 'Classes:My Classes' }] : [], operations },
  });
  it('requires both class capability and operation even without enrolment', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: [] }));
    const originalClient = clientModule.createLmsServerClient;
    const client = vi.spyOn(clientModule, 'createLmsServerClient').mockImplementation(options => originalClient({ ...options, baseUrl, getCredentials, fetch }));
    try {
      vi.mocked(getShellAccess).mockResolvedValue(shell(['GET:/api/v1/lms/classes'], false));
      expect(await classesService.getClassesPage()).toEqual({ status: 'refused' });
      vi.mocked(getShellAccess).mockResolvedValue(shell([]));
      expect(await classesService.getClassesPage()).toEqual({ status: 'refused' });
      expect(client).not.toHaveBeenCalled();
      vi.mocked(getShellAccess).mockResolvedValue(shell(['GET:/api/v1/lms/classes']));
      expect(await classesService.getClassesPage({ page: '2', pageSize: '100' })).toMatchObject({ status: 'available' });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0]![0].url).toBe(baseUrl + '/v1/lms/classes?page=2&pageSize=100');
    } finally { client.mockRestore(); }
  });
  it('requires the detail operation and preserves access refusal/failure before requesting records', async () => {
    vi.mocked(getShellAccess).mockResolvedValue(shell(['GET:/api/v1/lms/classes']));
    expect(await classesService.getClassPage(id)).toEqual({ status: 'refused' });
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'refused' });
    expect(await classesService.getClassPage(id)).toEqual({ status: 'refused' });
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'unavailable' });
    expect(await classesService.getClassPage(id)).toEqual({ status: 'unavailable', reason: 'service' });
  });
  it('rejects invalid query before requesting records and redirects expired lists', async () => {
    vi.mocked(getShellAccess).mockResolvedValue(shell(['GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}']));
    const fetch = vi.fn(async () => new Response(null, { status: 401 }));
    const originalClient = clientModule.createLmsServerClient;
    const client = vi.spyOn(clientModule, 'createLmsServerClient').mockImplementation(options => originalClient({ ...options, baseUrl, getCredentials, fetch }));
    try {
      expect(await classesService.getClassesPage({ page: ['1', '2'] })).toEqual({ status: 'unavailable', reason: 'malformed' });
      expect(await classesService.getClassPage(id, { pageSize: '101' })).toEqual({ status: 'unavailable', reason: 'malformed' });
      expect(client).not.toHaveBeenCalled();
      await expect(classesService.getClassesPage()).rejects.toThrow('session-ended');
    } finally { client.mockRestore(); }
  });
});

const modulePage = (data: unknown[]) => ({ data, meta: { pagination: { page: 1, pageSize: 100, total: data.length, pageCount: Math.ceil(data.length / 100) } } });

it('retains validated parent and module identifiers for contextual discovery', async () => {
  const moduleId = 'm'.repeat(24);
  const result = await classesService.createClassDetailService({ baseUrl, getCredentials, fetch: async request => Response.json(request.url.includes('/classes/') ? { data: row } : modulePage([{ documentId: moduleId, title: 'Lesson' }])) })(id);
  expect(result).toMatchObject({ data: { classId: id, modules: { data: { modules: [{ id: moduleId, classId: id }] } } } });
});


it('launches module test links and scoped media without private sources', async () => {
  const moduleId = 'm'.repeat(24), recordingId = 'r'.repeat(24), videoId = 'v'.repeat(24);
  const fetch = async () => Response.json(modulePage([{ documentId: moduleId, classRecordings: [{ documentId: recordingId, title: 'Lesson recording', playbackUrl: 'private-list-source' }], homeworkVideos: [{ documentId: videoId, title: 'Walkthrough' }], onlineTests: [{ documentId: 't'.repeat(24), title: 'Future test' }] }]));
  const scoped = await classesService.createModulesService({ baseUrl, getCredentials, fetch })({ classId: id });
  expect(scoped).toMatchObject({ data: { modules: [{ resources: [
    { title: 'Future test', href: `/tests/${'t'.repeat(24)}` },
    { title: 'Lesson recording', href: `/recordings/${recordingId}?classId=${id}&moduleId=${moduleId}` },
    { title: 'Walkthrough', href: `/homework-videos/${videoId}?classId=${id}&moduleId=${moduleId}` },
  ] }] } });
  expect(JSON.stringify(scoped)).not.toMatch(/private-list-source/);
  expect(await classesService.createModulesService({ baseUrl, getCredentials, fetch })({})).toEqual({ status: 'unavailable', reason: 'malformed' });
});

it('links a Tutor to their class materials and the Tutor homework page (TUT-14, superseding P10-01/02)', async () => {
  const moduleId = 'm'.repeat(24), materialId = 'a'.repeat(24), homeworkId = 'h'.repeat(24), testId = 't'.repeat(24);
  const fetch = async () => Response.json(modulePage([{ documentId: moduleId,
    materials: [{ documentId: materialId, title: 'Reading guide' }, { documentId: 'b'.repeat(24), title: 'Reading guide' }],
    writingHomeworks: [{ documentId: homeworkId, title: 'Narrative été <b>' }],
    onlineTests: [{ documentId: testId, title: 'Quiz' }] }]));
  const tutor = await classesService.createModulesService({ baseUrl, getCredentials, fetch }, { studentTests: false, preview: true, insights: true, studentContent: false })({ classId: id });
  expect(tutor).toMatchObject({ data: { modules: [{ resources: [
    { kind: 'link', key: `insights:${testId}`, href: `/tests/${testId}/insights` },
    { kind: 'link', key: `preview:${testId}`, href: `/tests/${testId}/preview` },
    { kind: 'link', key: `material:${materialId}`, title: 'Reading guide', href: `/materials/${materialId}?classId=${id}&moduleId=${moduleId}` },
    { kind: 'link', key: `material:${'b'.repeat(24)}`, title: 'Reading guide', href: `/materials/${'b'.repeat(24)}?classId=${id}&moduleId=${moduleId}` },
    { kind: 'link', key: `homework:${homeworkId}`, title: 'Narrative été <b>', href: `/classes/${id}/homework/${homeworkId}` },
  ] }] } });
  const student = await classesService.createModulesService({ baseUrl, getCredentials, fetch }, { studentTests: true, preview: false, studentContent: true })({ classId: id });
  expect(student).toMatchObject({ data: { modules: [{ resources: [
    { kind: 'link', href: `/tests/${testId}` },
    { kind: 'link', href: `/materials/${materialId}?classId=${id}&moduleId=${moduleId}` },
    { kind: 'link', href: `/materials/${'b'.repeat(24)}?classId=${id}&moduleId=${moduleId}` },
    { kind: 'link', href: `/homework/${homeworkId}` },
  ] }] } });
  const empty = await classesService.createModulesService({ baseUrl, getCredentials, fetch: async () => Response.json(modulePage([{ documentId: moduleId }])) }, { studentTests: false, preview: true, studentContent: false })({ classId: id });
  expect(empty).toMatchObject({ data: { modules: [{ resources: [] }] } });
});

it('offers only scoped Tutor previews without enrolment and preserves mixed-role Student links', async () => {
  const testId = 't'.repeat(24), moduleId = 'm'.repeat(24);
  const fetch = vi.fn(async (_request: Request) => Response.json(modulePage([{ documentId: moduleId, onlineTests: [{ documentId: testId, title: 'Synthetic test' }] }])));
  for (const studentTests of [false, true]) {
    const result = await classesService.createModulesService({ baseUrl, getCredentials, fetch }, { preview: true, studentTests })({ classId: id });
    expect(result).toMatchObject({ data: { modules: [{ resources: [
      ...(studentTests ? [{ title: 'Synthetic test', href: `/tests/${testId}` }] : []),
      { title: 'Preview: Synthetic test', href: `/tests/${testId}/preview` },
    ] }] } });
  }
  const denied = await classesService.createModulesService({ baseUrl, getCredentials, fetch }, { preview: false, studentTests: false })({ classId: id });
  expect(denied).toMatchObject({ data: { modules: [{ resources: [] }] } });
  const unscoped = await classesService.createModulesService({ baseUrl, getCredentials, fetch }, { preview: true, studentTests: false })({});
  expect(unscoped).toEqual({ status: 'unavailable', reason: 'malformed' });
  expect(fetch.mock.calls.every(([request]) => request.method === 'GET' && new URL(request.url).pathname === '/api/v1/lms/modules')).toBe(true);
});

it('resolves preview links from the current Function and operation independently of Student membership', async () => {
  const testId = 't'.repeat(24), moduleId = 'm'.repeat(24);
  const originalClient = clientModule.createLmsServerClient;
  // R2 joins each module test to the complete own-state test list (lms-phase-16-student-clarity item 1).
  const tests = { data: [{ documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', ownAttempt: { state: 'NOT_STARTED' } }], meta: { pagination: { page: 1, pageSize: 100, total: 1, pageCount: 1 } } };
  const fetch = vi.fn(async (request: Request) => Response.json(request.url.includes('/classes/') ? { data: row } : request.url.includes('/online_tests') ? tests : modulePage([{ documentId: moduleId, onlineTests: [{ documentId: testId }] }])));
  const client = vi.spyOn(clientModule, 'createLmsServerClient').mockImplementation(options => originalClient({ ...options, baseUrl, getCredentials, fetch }));
  try {
    for (const enrolled of [false, true]) for (const functionGranted of [false, true]) for (const operationGranted of [false, true]) {
      vi.mocked(getShellAccess).mockResolvedValue({
        status: 'available', session: { displayName: 'Current person' }, navigation: [], membership: { status: 'available', hasStudentEnrolment: enrolled },
        access: {
          displayName: 'Current person',
          functions: [{ name: 'Classes', menuPath: 'Classes:My Classes' }, { name: 'Tests', menuPath: 'Tests:Online Tests' }, ...(functionGranted ? [{ name: 'Preview', menuPath: previewCapability.menuPath }] : [])],
          operations: ['GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules', 'GET:/api/v1/lms/online_tests', ...(operationGranted ? [previewCapability.operation] : [])],
        },
      });
      const result = await classesService.getClassPage(id);
      expect(result.status).toBe('available');
      if (result.status === 'available' && result.data.modules.status === 'available') {
        const links = result.data.modules.data.modules[0].resources.map(resource => resource.kind === 'link' ? resource.href : undefined);
        expect(links.includes(`/tests/${testId}/preview`)).toBe(functionGranted && operationGranted);
        expect(links.includes(`/tests/${testId}`)).toBe(enrolled);
      } else throw new Error('Expected authorized modules');
    }
    expect(isCurrentRoute(`/tests/${testId}/preview`, '/classes')).toBe(true);
    expect(isCurrentRoute(`/tests/${testId}/preview`, '/todo')).toBe(false);
    expect(isCurrentRoute(`/tests/${testId}/insights`, '/classes')).toBe(true);
    expect(isCurrentRoute(`/tests/${testId}/preview/extra`, '/classes')).toBe(false);
  } finally { client.mockRestore(); }
});

it('offers insights only for returned test identities inside current class/module scope', async () => {
  const testId = 't'.repeat(24), moduleId = 'm'.repeat(24);
  const fetch = vi.fn(async (_request: Request) => Response.json(modulePage([{ documentId: moduleId, onlineTests: [{ documentId: testId, title: 'Scoped evidence' }, { title: 'No identity' }] }])));
  for (const insights of [false, true]) {
    const result = await classesService.createModulesService({ baseUrl, getCredentials, fetch }, { preview: false, studentTests: false, insights })({ classId: id });
    expect(result).toMatchObject({ data: { modules: [{ resources: insights ? [{ title: 'Insights: Scoped evidence', href: `/tests/${testId}/insights` }] : [] }] } });
  }
  expect(await classesService.createModulesService({ baseUrl, getCredentials, fetch }, { preview: false, studentTests: false, insights: true })({})).toEqual({ status: 'unavailable', reason: 'malformed' });
});

it('requires the insights Function and both current aggregate operations for class discovery without preview or enrolment', async () => {
  const testId = 't'.repeat(24);
  const originalClient = clientModule.createLmsServerClient;
  const fetch = vi.fn(async (request: Request) => Response.json(request.url.includes('/classes/') ? { data: row } : modulePage([{ documentId: 'm'.repeat(24), onlineTests: [{ documentId: testId }] }])));
  const client = vi.spyOn(clientModule, 'createLmsServerClient').mockImplementation(options => originalClient({ ...options, baseUrl, getCredentials, fetch }));
  try {
    for (const functionGranted of [false, true]) for (const grants of [[], ['GET:/api/v1/lms/online_tests/{testId}/score_stats'], ['GET:/api/v1/lms/online_tests/{testId}/kp_cohort'], ['GET:/api/v1/lms/online_tests/{testId}/score_stats', 'GET:/api/v1/lms/online_tests/{testId}/kp_cohort']]) {
      vi.mocked(getShellAccess).mockResolvedValue({ status: 'available', session: { displayName: 'Tutor' }, navigation: [], membership: { status: 'available', hasStudentEnrolment: false }, access: {
        displayName: 'Tutor', functions: [{ name: 'Classes', menuPath: 'Classes:My Classes' }, ...(functionGranted ? [{ name: 'Insights', menuPath: 'Tests:Test Insights' }] : [])],
        operations: ['GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules', ...grants],
      } });
      const result = await classesService.getClassPage(id);
      if (result.status !== 'available' || result.data.modules.status !== 'available') throw new Error('Expected scoped module');
      expect(result.data.modules.data.modules[0].resources.map(resource => resource.kind === 'link' ? resource.href : undefined)).toEqual(functionGranted && grants.length === 2 ? [`/tests/${testId}/insights`] : []);
    }
  } finally { client.mockRestore(); }
});


describe('complete authored module collection', () => {
  const moduleId = (n: number) => n.toString(36).padStart(24, '0');
  type Row = { documentId?: string; title?: string; orderIndex?: number };
  const transport = (rows: Row[], change?: (body: { data: Row[]; meta: { pagination: { page: number; pageSize: number; pageCount: number; total: number } } }, page: number) => void) => vi.fn(async (request: Request) => {
    const query = new URL(request.url).searchParams, page = Number(query.get('page')), pageSize = Number(query.get('pageSize'));
    expect(query.get('classId')).toBe(id);
    const body = { data: rows.slice((page - 1) * pageSize, page * pageSize), meta: { pagination: { page, pageSize, total: rows.length, pageCount: Math.ceil(rows.length / pageSize) } } };
    change?.(body, page);
    return Response.json(body);
  });
  it('sorts across backend pages before display paging, preserves zero, ties and missing order', async () => {
    const rows: Row[] = Array.from({ length: 103 }, (_, n) => ({ documentId: moduleId(n), orderIndex: 20 }));
    rows[100].orderIndex = 0; rows[101].orderIndex = 1; delete rows[102].orderIndex;
    const fetch = transport(rows), read = classesService.createModulesService({ baseUrl, getCredentials, fetch });
    const [first, second] = await Promise.all([read({ classId: id, pageSize: 2 }), read({ classId: id, page: 2, pageSize: 2 })]);
    expect(first).toMatchObject({ data: { modules: [{ id: moduleId(100) }, { id: moduleId(101) }], pagination: { pageCount: 52, total: 103 } } });
    expect(second).toMatchObject({ data: { modules: [{ id: moduleId(0) }, { id: moduleId(1) }] } });
    expect(await read({ classId: id, page: 52, pageSize: 2 })).toMatchObject({ data: { modules: [{ id: moduleId(102) }] } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it.each([1000, 1001])('bounds a complete %s-record collection', async count => {
    const fetch = transport(Array.from({ length: count }, (_, n) => ({ documentId: moduleId(n) })));
    const result = await classesService.createModulesService({ baseUrl, getCredentials, fetch })({ classId: id });
    expect(result.status).toBe(count === 1000 ? 'available' : 'unavailable');
    expect(fetch).toHaveBeenCalledTimes(count === 1000 ? 10 : 1);
  });
  it.each(['duplicate', 'missing-id', 'total', 'pageCount', 'page', 'pageSize', 'short', 'no-pagination'] as const)('rejects %s instead of a misleading partial order', async mode => {
    const fetch = transport(Array.from({ length: 101 }, (_, n) => ({ documentId: moduleId(n) })), (body, page) => {
      if (page !== 2) return;
      if (mode === 'duplicate') body.data[0].documentId = moduleId(0);
      if (mode === 'missing-id') delete body.data[0].documentId;
      if (mode === 'total') body.meta.pagination.total++;
      if (mode === 'pageCount') body.meta.pagination.pageCount++;
      if (mode === 'page') body.meta.pagination.page++;
      if (mode === 'pageSize') body.meta.pagination.pageSize--;
      if (mode === 'short') body.data = [];
      if (mode === 'no-pagination') Reflect.deleteProperty(body, 'meta');
    });
    expect(await classesService.createModulesService({ baseUrl, getCredentials, fetch })({ classId: id })).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('retains the admitted class summary after an intermediate page fails', async () => {
    const pages = transport(Array.from({ length: 101 }, (_, n) => ({ documentId: moduleId(n) })));
    const fetch = async (request: Request) => request.url.includes('/classes/') ? Response.json({ data: row }) : new URL(request.url).searchParams.get('page') === '2' ? new Response(null, { status: 503 }) : pages(request);
    expect(await classesService.createClassDetailService({ baseUrl, getCredentials, fetch })(id)).toMatchObject({ status: 'available', data: { summary: { title: 'Maths' }, modules: { status: 'unavailable', reason: 'service' } } });
  });
});
