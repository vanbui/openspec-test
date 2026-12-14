// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { routeRegistry, currentHref, isCurrentRoute, navigationFor, studentCapabilityEligible, hasCapability, markingCapability, previewCapability, gradebookNavigationCapability, adminEnrolmentsCapability, adminEnrolmentDetailCapability, adminAuditCapability, hasAdminFunction, type NavigationEntry } from './route-registry';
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

const grant = (base: typeof access, ...capabilities: { menuPath: string; operation: string }[]) => ({
  ...base,
  functions: [...base.functions, ...capabilities.map(capability => ({ name: capability.menuPath, menuPath: capability.menuPath }))],
  operations: [...base.operations, ...capabilities.map(capability => capability.operation)],
});
const route = (href: string) => routeRegistry.find(entry => entry.href === href)!;
const enrolled = { status: 'available' as const, hasStudentEnrolment: true };
const student = grant(access, route('/homework'), route('/tests'), route('/practice'), route('/progress'));
const tutor = grant(access, markingCapability, gradebookNavigationCapability, previewCapability);
const labels = (entries: NavigationEntry[]) => entries.map(entry => entry.label);

describe('role navigation (NAV-01, NAV-02)', () => {
  it('gives an enrolled Student Home, To do, Results, My classes, Practice and Progress, with no Profile entry', () => {
    expect(labels(navigationFor(student, enrolled))).toEqual(['Home', 'To do', 'Results', 'My classes', 'Practice', 'Progress']);
    expect(navigationFor(student, enrolled).map(entry => entry.group)).toEqual(['top', 'work', 'work', 'learn', 'learn', 'learn']);
  });
  it('gives a linked Tutor Home, Marking, Classes, Students and Tests', () => {
    for (const membership of [{ status: 'available' as const, hasStudentEnrolment: false }, { status: 'unavailable' as const }, { status: 'refused' as const }]) {
      expect(labels(navigationFor(tutor, membership))).toEqual(['Home', 'Marking', 'Classes', 'Students', 'Tests']);
    }
  });
  it('gives a person with both roles the union, with Home and the class list once', () => {
    const both = grant(student, markingCapability, gradebookNavigationCapability, previewCapability);
    expect(labels(navigationFor(both, enrolled))).toEqual(['Home', 'Marking', 'To do', 'Results', 'My classes', 'Practice', 'Progress', 'Students', 'Tests']);
  });
  it('never publishes Student work entries without confirmed enrolment, nor Tutor pages without their reads', () => {
    for (const membership of [{ status: 'unavailable' as const }, { status: 'refused' as const }, { status: 'available' as const, hasStudentEnrolment: false }]) {
      expect(labels(navigationFor(student, membership))).toEqual(['Home', 'My classes']);
    }
    expect(labels(navigationFor(grant(access, markingCapability), enrolled))).toEqual(['Home', 'Marking', 'My classes']);
    expect(labels(navigationFor(grant(access, markingCapability, gradebookNavigationCapability)))).toEqual(['Home', 'Marking', 'Classes', 'Students']);
    expect(labels(navigationFor(grant(access, route('/homework')), enrolled))).toEqual(['Home', 'To do', 'Results', 'My classes']);
  });
  it('requires exact local capability and operation keys, never names or arbitrary menu URLs', () => {
    expect(navigationFor({ ...access, functions: [{ name: 'Profile', menuPath: 'https://foreign.test' }] })).toEqual([]);
    expect(navigationFor({ ...access, operations: ['GET:/api/v1/csrm/classes'] })).toEqual([]);
    expect(navigationFor({ ...access, functions: [{ name: 'Anything', menuPath: 'Classes:My Classes' }] }).map(x => x.href)).toEqual(['/classes']);
    expect(navigationFor({ ...tutor, operations: access.operations }).map(x => x.href)).toEqual(['/dashboard', '/classes']);
  });
  it('keeps the capability registry other modules read unchanged', () => {
    expect(routeRegistry.map(entry => entry.href)).toEqual(['/dashboard', '/classes', '/marking', '/homework', '/tests', '/practice', '/progress', '/profile']);
    expect(studentCapabilityEligible(student, enrolled, route('/homework'))).toBe(true);
    expect(hasCapability(access, markingCapability)).toBe(false);
  });
});

describe('Admin navigation (UI21-01)', () => {
  const admin = { ...grant(access, adminEnrolmentsCapability, adminEnrolmentDetailCapability), functions: [{ name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'Enrolments', menuPath: adminEnrolmentsCapability.menuPath }] };
  it('gives an Admin-only person Home and Enrolments, without the learner class list', () => {
    expect(hasAdminFunction(admin)).toBe(true);
    expect(labels(navigationFor(admin))).toEqual(['Home', 'Enrolments']);
    expect(navigationFor(admin).at(-1)).toMatchObject({ group: 'admin', href: '/admin/enrolments' });
  });
  it('adds the Admin group after a Tutor person\'s own entries', () => {
    expect(labels(navigationFor(grant(tutor, adminEnrolmentsCapability)))).toEqual(['Home', 'Marking', 'Classes', 'Students', 'Tests', 'Enrolments']);
  });
  it('needs the exact Admin read, not an Admin menu path alone', () => {
    const restricted = { ...access, functions: [...access.functions, { name: 'Enrolments', menuPath: adminEnrolmentsCapability.menuPath }] };
    expect(labels(navigationFor(restricted))).not.toContain('Enrolments');
  });
  it('publishes Audit last in the Admin group, only with its own Function and read (UI21-02)', () => {
    const auditor = grant(admin, adminAuditCapability);
    expect(navigationFor(auditor).at(-1)).toEqual({ label: 'Audit', href: '/admin/audit', group: 'admin' });
    expect(currentHref('/admin/audit', navigationFor(auditor))).toBe('/admin/audit');
    expect(labels(navigationFor({ ...auditor, operations: admin.operations }))).not.toContain('Audit');
    expect(labels(navigationFor({ ...auditor, functions: admin.functions }))).not.toContain('Audit');
  });
  it('marks the queue and an enrolment detail as the Enrolments entry', () => {
    expect(currentHref('/admin/enrolments', navigationFor(admin))).toBe('/admin/enrolments');
    expect(currentHref('/admin/enrolments/' + 'a'.repeat(24), navigationFor(admin))).toBe('/admin/enrolments');
  });
});

describe('the current entry (UI18-03)', () => {
  const t = 't'.repeat(24);
  const studentEntries = navigationFor(student, enrolled);
  const tutorEntries = navigationFor(tutor);
  it.each([
    ['/dashboard', '/dashboard'], ['/todo', '/todo'], ['/homework', '/todo'], [`/homework/${t}`, '/todo'], [`/submissions/${t}`, '/todo'],
    ['/tests', '/todo'], [`/tests/${t}`, '/todo'], [`/tests/${t}/result`, '/todo'], [`/tests/${t}/analysis`, '/todo'],
    ['/results', '/results'], ['/classes', '/classes'], [`/classes/${t}`, '/classes'], ['/announcements', '/classes'], [`/announcements/${t}`, '/classes'],
    [`/materials/${t}`, '/classes'], [`/recordings/${t}`, '/classes'], [`/homework-videos/${t}`, '/classes'],
    ['/practice', '/practice'], [`/practice/${t}`, '/practice'], ['/progress', '/progress'], ['/progress/mastery', '/progress'],
    ['/profile', undefined], ['/homework/invalid', undefined], ['/tests-other', undefined], [`/tests/${t}/result/extra`, undefined],
    ['/progress/foreign', undefined], ['/classes-other', undefined], [`/materials/invalid`, undefined],
  ])('for a Student, %s belongs to %s', (path, href) => {
    expect(currentHref(path, studentEntries)).toBe(href);
  });
  it.each([
    ['/marking', '/marking'], [`/marking/${t}`, '/marking'], ['/students', '/students'], [`/students/${t}`, '/students'],
    ['/teaching/tests', '/teaching/tests'], [`/tests/${t}/preview`, '/teaching/tests'], [`/tests/${t}/insights`, '/teaching/tests'],
    [`/classes/${t}/gradebook`, '/classes'], ['/marking-other', undefined], ['/marking/invalid', undefined], [`/marking/${t}/edit`, undefined],
    [`/tests/${t}/preview/extra`, undefined],
  ])('for a Tutor, %s belongs to %s', (path, href) => {
    expect(currentHref(path, tutorEntries)).toBe(href);
  });
  it('puts Tutor test pages under the class list when the Tests entry is not shown', () => {
    expect(currentHref(`/tests/${t}/insights`, navigationFor(grant(access, markingCapability)))).toBe('/classes');
    expect(isCurrentRoute(`/tests/${t}/preview`, '/classes')).toBe(true);
  });
});

describe('effective access', () => {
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
    expect(first.status === 'available' && navigationFor(first.access).map(x => x.href)).toEqual(['/dashboard', '/classes']);
    expect(second.status === 'available' && navigationFor(second.access).map(x => x.href)).toEqual([]);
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
