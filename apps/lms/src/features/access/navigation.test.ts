// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { routeRegistry, isCurrentRoute, navigationFor, studentCapabilityEligible, hasCapability, markingCapability } from './route-registry';
import { accessSchema } from './access-schema';
import { createAccessService } from './access-service';

const access = {
  displayName: 'Linked Tutor',
  functions: [
    { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' },
    { name: 'My Classes', menuPath: 'Classes:My Classes' },
    { name: 'Profile', menuPath: 'Profile:Profile' },
  ],
  operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/me/profile'],
};

describe('effective-access navigation', () => {
  it('keeps linked Tutor classes without Student enrolment, in the common order', () => {
    expect(navigationFor(access).map(route => route.href)).toEqual(['/dashboard', '/classes', '/profile']);
  });
  it('requires exact local capability and operation keys, never names or arbitrary menu URLs', () => {
    expect(navigationFor({ ...access, functions: [{ name: 'Profile', menuPath: 'https://foreign.test' }] })).toEqual([]);
    expect(navigationFor({ ...access, operations: ['GET:/api/v1/csrm/classes'] })).toEqual([]);
    expect(navigationFor({ ...access, functions: [{ name: 'Anything', menuPath: 'Profile:Profile' }] }).map(x => x.href)).toEqual(['/profile']);
    expect(isCurrentRoute('/classes/example', '/classes')).toBe(true);
    expect(isCurrentRoute('/classes-other', '/classes')).toBe(false);
    expect(isCurrentRoute('/homework/' + 'a'.repeat(24), '/homework')).toBe(true);
    expect(isCurrentRoute('/submissions/' + 'b'.repeat(24), '/homework')).toBe(true);
    expect(isCurrentRoute('/homework/invalid', '/homework')).toBe(false);
    expect(isCurrentRoute('/homework-other', '/homework')).toBe(false);
  });
  it.each([true, false, 'unavailable', 'refused'] as const)('keeps common union navigation for membership %s and gates future Student eligibility', membership => {
    const result = typeof membership === 'boolean' ? { status: 'available' as const, hasStudentEnrolment: membership } : { status: membership };
    const capability = routeRegistry.find(x => x.menuPath === 'Homework:Homework')!;
    const union = { ...access, functions: [...access.functions, { name: 'Homework', menuPath: capability.menuPath }], operations: [...access.operations, capability.operation] };
    expect(navigationFor(union, result).map(x => x.href)).toEqual(membership === true ? ['/dashboard', '/classes', '/homework', '/profile'] : ['/dashboard', '/classes', '/profile']);
    expect(studentCapabilityEligible(union, result, capability)).toBe(membership === true);
    expect(studentCapabilityEligible(access, result, capability)).toBe(false);
  });
  it.each([
    null, {}, { data: { ...access, operations: ['same', 'same'] } },
    { data: { ...access, functions: [{ name: '', menuPath: 'Profile:Profile' }] } },
    { data: { ...access, guardianEmail: 'private' } }, { data: access, token: 'private' },
    { data: { ...access, functions: Array.from({ length: 501 }, () => access.functions[0]) } },
    { data: { ...access, operations: Array.from({ length: 1001 }, (_, i) => String(i)) } },
  ])('rejects incomplete, excessive or private effective-access shapes', value => {
    expect(accessSchema.safeParse(value).success).toBe(false);
  });
  it('request-memoizes private typed access, and isolates two independent people', async () => {
    const requests: Request[] = [];
    const fetch = async (request: Request) => {
      requests.push(request);
      return Response.json({ data: request.headers.get('authorization') === 'Bearer one' ? access : { ...access, displayName: 'Second person', functions: [access.functions[2]] } });
    };
    const one = createAccessService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer one' }), fetch });
    const two = createAccessService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer two' }), fetch });
    const [first, second, repeated] = await Promise.all([one(), two(), one()]);
    expect(repeated).toBe(first);
    expect(first.status === 'available' && navigationFor(first.access).map(x => x.href)).toEqual(['/dashboard', '/classes', '/profile']);
    expect(second.status === 'available' && navigationFor(second.access).map(x => x.href)).toEqual(['/profile']);
    expect(requests).toHaveLength(2);
    for (const request of requests) {
      expect(request.url).toBe('https://strapi.test/api/v1/me/access?application=lms');
      expect(request.cache).toBe('no-store');
      expect(request.headers.get('cache-control')).toBe('private, no-store');
    }
  });
  it.each([401, 403, 429, 503])('preserves failure semantics for %s even with a valid positive body', async status => {
    const result = await createAccessService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer one' }), fetch: async () => Response.json({ data: access }, { status, headers: { 'Retry-After': '10' } }) })();
    expect(result.status).toBe(status === 401 ? 'expired' : status === 403 ? 'refused' : status === 429 ? 'rate-limited' : 'unavailable');
    expect(result).not.toHaveProperty('access');
  });
  it('fails safely on malformed and failed reads', async () => {
    for (const fetch of [async () => Response.json({ data: { ...access, private: 'hidden' } }), async () => new Response('bad json'), async () => { throw new Error('private diagnostic'); }]) {
      expect(await createAccessService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer one' }), fetch })()).toEqual({ status: 'unavailable' });
    }
  });
});

 it('publishes Practice only with confirmed Student membership and exact capability, including deep-route current state', () => {
   const capability = routeRegistry.find(route => route.href === '/practice')!;
   const eligible = { ...access, functions: [...access.functions, { name: 'Practice', menuPath: capability.menuPath }], operations: [...access.operations, capability.operation] };
   expect(navigationFor(eligible, { status: 'available', hasStudentEnrolment: true }).map(route => route.href)).toEqual(['/dashboard', '/classes', '/practice', '/profile']);
   for (const membership of [{ status: 'unavailable' as const }, { status: 'refused' as const }, { status: 'available' as const, hasStudentEnrolment: false }]) expect(navigationFor(eligible, membership).some(route => route.href === '/practice')).toBe(false);
   expect(navigationFor({ ...eligible, operations: [] }, { status: 'available', hasStudentEnrolment: true })).toEqual([]);
   expect(isCurrentRoute('/practice/' + 'j'.repeat(24), '/practice')).toBe(true);
   expect(isCurrentRoute('/practice/invalid', '/practice')).toBe(false);
 });

it('publishes Progress between Practice and Profile only for a confirmed Student, matching mastery exactly', () => {
  const capability = routeRegistry.find(route => route.href === '/progress')!;
  const eligible = { ...access, functions: [...access.functions, { name: 'Progress', menuPath: capability.menuPath }], operations: [...access.operations, capability.operation] };
  expect(navigationFor(eligible, { status: 'available', hasStudentEnrolment: true }).map(route => route.href)).toEqual(['/dashboard', '/classes', '/progress', '/profile']);
  for (const membership of [{ status: 'unavailable' as const }, { status: 'refused' as const }, { status: 'available' as const, hasStudentEnrolment: false }]) expect(navigationFor(eligible, membership).some(route => route.href === '/progress')).toBe(false);
  expect(routeRegistry.map(route => route.href)).toEqual(['/dashboard', '/classes', '/marking', '/homework', '/tests', '/practice', '/progress', '/profile']);
  expect(isCurrentRoute('/progress/mastery', '/progress')).toBe(true);
  for (const path of ['/progress-other', '/progress/foreign', '/progress/mastery/foreign']) expect(isCurrentRoute(path, '/progress')).toBe(false);
});

it('keeps announcement details in My Classes without exposing a global feed', () => {
 expect(isCurrentRoute('/announcements/' + 'a'.repeat(24), '/classes')).toBe(true);
 expect(isCurrentRoute('/announcements/invalid', '/classes')).toBe(false);
 expect(routeRegistry.some(route => (route.href as string) === '/announcements')).toBe(false);
});

it('keeps material readers in class navigation context', () => {
  expect(isCurrentRoute('/materials/' + 'm'.repeat(24), '/classes')).toBe(true);
  expect(isCurrentRoute('/materials/invalid', '/classes')).toBe(false);
});


it.each(['materials', 'recordings', 'homework-videos'])('keeps %s in the Classes navigation context', route => {
  expect(isCurrentRoute(`/${route}/${'a'.repeat(24)}`, '/classes')).toBe(true);
  expect(isCurrentRoute(`/${route}/invalid`, '/classes')).toBe(false);
});

it('publishes Online tests between Homework and Practice only with confirmed Student capability', () => {
  const capability = routeRegistry.find(route => route.href === '/tests')!;
  const eligible = { ...access, functions: [...access.functions, { name: 'Tests', menuPath: capability.menuPath }], operations: [...access.operations, capability.operation] };
  expect(navigationFor(eligible, { status: 'available', hasStudentEnrolment: true }).map(route => route.href)).toEqual(['/dashboard', '/classes', '/tests', '/profile']);
  for (const membership of [{ status: 'unavailable' as const }, { status: 'refused' as const }, { status: 'available' as const, hasStudentEnrolment: false }]) expect(navigationFor(eligible, membership).some(route => route.href === '/tests')).toBe(false);
  expect(navigationFor({ ...eligible, operations: [] }, { status: 'available', hasStudentEnrolment: true })).toEqual([]);
  expect(isCurrentRoute('/tests/' + 't'.repeat(24), '/tests')).toBe(true);
  for (const path of ['/tests-other', '/tests/invalid']) expect(isCurrentRoute(path, '/tests')).toBe(false);
});

it('matches result and analysis only as bounded test routes', () => {
  const base = '/tests/' + 't'.repeat(24);
  for (const suffix of ['result', 'analysis']) {
    expect(isCurrentRoute(`${base}/${suffix}`, '/tests')).toBe(true);
    for (const path of [`${base}/${suffix}/extra`, `/tests/invalid/${suffix}`, `${base}/${suffix}-other`]) expect(isCurrentRoute(path, '/tests')).toBe(false);
  }
});

it('publishes Marking only with the explicit Marking capability, independent of Student membership', () => {
  const tutor = { ...access, functions: [...access.functions, { name: 'Marking', menuPath: markingCapability.menuPath }], operations: [...access.operations, markingCapability.operation] };
  expect(hasCapability(tutor, markingCapability)).toBe(true);
  expect(hasCapability({ ...tutor, operations: access.operations }, markingCapability)).toBe(false);
  expect(hasCapability(access, markingCapability)).toBe(false);
  expect(navigationFor(tutor).map(entry => entry.href)).toContain('/marking');
  expect(navigationFor({ ...tutor, operations: access.operations }).map(entry => entry.href)).not.toContain('/marking');
  expect(navigationFor(access).map(entry => entry.href)).not.toContain('/marking');
  expect(isCurrentRoute('/marking/' + 'a'.repeat(24), '/marking')).toBe(true);
  for (const path of ['/marking-other', '/marking/invalid', '/marking/' + 'a'.repeat(24) + '/edit']) expect(isCurrentRoute(path, '/marking')).toBe(false);
});
