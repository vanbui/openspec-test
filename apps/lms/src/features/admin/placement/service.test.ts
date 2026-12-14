import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createPlacementService } from './service';
import { assignmentSchema, placementCapabilities, parsePlacementSearch, placementHref, deliveryMessage } from './schema';
import { navigationFor, currentHref } from '@/features/access/route-registry';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { assignment, assignments, tests, query, enrolment, id, enrolmentId, testId, stamp, requestId } from './test-data';
const access = { displayName: 'Admin', functions: [{ name: 'Placement', menuPath: 'Admin:Placement' }], operations: Object.values(placementCapabilities).map(cap => cap.operation) };
let requests: Request[], respond: () => Response;
const service = (grants = access) => createPlacementService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer test' }), fetch: async request => { requests.push(request); return respond(); } }, async () => ({ status: 'available', access: grants }));
const reviewed = { expectedUpdatedAt: stamp, requestId };
const inputs = {
  assign: { enrolmentId, testId, ...reviewed, reason: 'Reviewed placement.' }, send: { assignmentId: id, ...reviewed },
  revoke: { assignmentId: id, ...reviewed, reason: 'Reviewed placement.' }, complete: { enrolmentId, assignmentId: id, ...reviewed, reason: 'Reviewed placement.' },
};
beforeEach(() => { requests = []; respond = () => Response.json({ data: assignment }); });
describe('approved placement transport', () => {
  it.each(['assign', 'send', 'revoke', 'complete'] as const)('sends the exact %s envelope and validates its target', async kind => {
    respond = () => Response.json({ data: kind === 'send' ? { assignmentId: id, delivery: 'not-configured' } : kind === 'complete' ? { enrolment, successor: null, eventIds: [] } : assignment });
    expect((await service()[kind](inputs[kind])).status).toBe(kind === 'send' ? 'sent' : 'saved');
    const request = requests[0]!; const { enrolmentId: _lead, assignmentId: _assignment, ...body } = inputs[kind] as typeof inputs.complete & { testId?: string };
    if (kind === 'complete') Object.assign(body, { assignmentId: id });
    expect(await request.json()).toEqual({ data: body });
    expect(request.method).toBe('POST');
    const suffix = kind === 'assign' ? `enrolments/${enrolmentId}/placement_assignments` : kind === 'complete' ? `enrolments/${enrolmentId}/placement_complete` : `placement_assignments/${id}/${kind === 'send' ? 'exam_link' : 'revoke'}`;
    expect(new URL(request.url).pathname).toBe(`/api/v1/lms/admin/${suffix}`);
    respond = () => Response.json({ data: kind === 'send' ? { assignmentId: testId, delivery: 'sent' } : kind === 'complete' ? { enrolment: { ...enrolment, documentId: testId }, successor: null, eventIds: [] } : { ...assignment, documentId: testId, enrolmentId: testId } });
    expect(await service()[kind](inputs[kind])).toEqual({ status: 'uncertain' });
  });
  it('uses only approved paginated list and picker filters, never a question read', async () => {
    respond = () => Response.json({ ...assignments, pagination: { ...assignments.pagination, page: 2 } });
    expect((await service().list({ ...query, testId, page: 2 })).status).toBe('available');
    expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual({ enrolmentId, testId, page: '2', pageSize: '25' });
    respond = () => Response.json({ ...tests, pagination: { ...tests.pagination, page: 3 } });
    expect((await service().tests({ subjectLevelId: tests.data[0]!.subjectLevel.documentId, page: 3, pageSize: 25 })).status).toBe('available');
    expect(new URL(requests[1]!.url).pathname).toBe('/api/v1/lms/admin/placement_tests');
    expect(new URL(requests[1]!.url).searchParams.get('page')).toBe('3');
  });
  it('blocks only a missing operation or function; list survives missing picker grants', async () => {
    const grants = { ...access, operations: [placementCapabilities.list.operation] }; respond = () => Response.json(assignments);
    expect((await service(grants).list(query)).status).toBe('available'); expect((await service(grants).tests({ page: 1, pageSize: 25 })).status).toBe('refused');
    expect((await service(grants).send(inputs.send)).status).toBe('refused'); expect(requests).toHaveLength(1);
    expect((await service({ ...access, functions: [] }).list(query)).status).toBe('refused');
  });
  it('refuses malformed ids before transport and preserves foreign/missing 404', async () => {
    expect((await service().assign({ ...inputs.assign, enrolmentId: 'bad' })).status).toBe('invalid');
    expect((await service().list({ ...query, enrolmentId: '../foreign' })).status).toBe('not-found'); expect(requests).toHaveLength(0);
    respond = () => Response.json({}, { status: 404 }); expect((await service().list(query)).status).toBe('not-found');
    expect((await service().send(inputs.send)).status).toBe('not-found');
  });
  it.each(['STALE_STATE', 'REQUEST_ID_REUSED', 'SELF_ADMINISTRATION_REFUSED', 'CONTACT_BACKLOG_FULL'])('reads %s from the returned error, after openapi-fetch consumed the body', async code => {
    respond = () => Response.json({ error: { details: { code } } }, { status: 409 });
    expect(await service().send(inputs.send)).toEqual({ status: 'conflict', code });
  });
  it('replays identical requests and leaves unknown delivery uncertain', async () => {
    respond = () => Response.json({ data: { assignmentId: id, delivery: 'unknown' } });
    expect((await service().send(inputs.send)).status).toBe('uncertain');
    expect((await service().send(inputs.send)).status).toBe('uncertain');
    expect(await requests[0]!.text()).toBe(await requests[1]!.text());
    respond = () => { throw new Error('lost response'); }; expect((await service().revoke(inputs.revoke)).status).toBe('uncertain');
  });
  it('rejects private fields, wrong filters, duplicate rows and incomplete pagination', async () => {
    for (const page of [{ ...assignments, data: [{ ...assignment, token: 'secret' }] }, { ...assignments, data: [{ ...assignment, enrolmentId: testId }] }, { ...assignments, data: [assignment, assignment] }, { ...assignments, pagination: { ...assignments.pagination, page: 2 } }, { data: [], pagination: { ...assignments.pagination, hasMore: true } }]) {
      respond = () => Response.json(page); expect(await service().list(query)).toEqual({ status: 'unavailable', reason: 'malformed' });
    }
    for (const extra of [{ testType: 'MODULE' }, { deliveryMode: 'OFFLINE' }, { questions: [] }]) {
      respond = () => Response.json({ ...tests, data: [{ ...tests.data[0], ...extra }] }); expect((await service().tests({ page: 1, pageSize: 25 })).status).toBe('unavailable');
    }
    expect(assignmentSchema.safeParse({ ...assignment, score: 10 }).success).toBe(false);
  });
  it('validates the required nullable closed released result', () => {
    const result = { score: 73, maxScore: 100, submittedAt: stamp };
    expect(assignmentSchema.parse({ ...assignment, result }).result).toEqual(result);
    expect(assignmentSchema.parse(assignment).result).toBeNull();
    const { result: _result, ...missing } = assignment;
    expect(assignmentSchema.safeParse(missing).success).toBe(false);
    for (const invalid of [{ ...result, answers: [] }, { ...result, isCorrect: true }, { ...result, attemptId: id },
      { ...result, score: null }, { ...result, score: 72.5 }, { ...result, score: -1 }, { ...result, score: 101 },
      { ...result, maxScore: 99 }, { ...result, submittedAt: 'invalid' }]) {
      expect(assignmentSchema.safeParse({ ...assignment, result: invalid }).success).toBe(false);
    }
  });
  it.each(['sent', 'failed', 'not-configured'] as const)('keeps the literal delivery result %s', async delivery => {
    respond = () => Response.json({ data: { assignmentId: id, delivery } }); expect(await service().send(inputs.send)).toEqual({ status: 'sent', data: { assignmentId: id, delivery } });
  });
  it('reports the stub/absent-provider outcome literally and never claims contact or placement', () => {
    expect(deliveryMessage('not-configured')).toBe('Simulated send — no email was delivered.');
    for (const delivery of ['sent', 'failed', 'not-configured'] as const) expect(deliveryMessage(delivery)).not.toMatch(/family.*told|learner.*placed/i);
  });
  it('validates contextual URLs, exact navigation and sign-in returns', () => {
    const href = placementHref({ ...query, testId, page: 2 }, 3);
    expect(validatedReturnTo(href)).toBe(href);
    expect(parsePlacementSearch({ enrolmentId, testId, page: '2', testPage: '3' })).toEqual({ query: { ...query, testId, page: 2 }, testPage: 3 });
    for (const search of [{ q: 'invented' }, { enrolmentId: ['a', 'b'] }, { page: '0' }, { testPage: 'no' }]) expect(parsePlacementSearch(search)).toBeUndefined();
    expect(validatedReturnTo('/admin/placement?testPage=2&testPage=3')).toBe('/dashboard');
    expect(navigationFor(access)).toContainEqual({ label: 'Placement', href: '/admin/placement', group: 'admin' });
    expect(currentHref('/admin/placement', navigationFor(access))).toBe('/admin/placement');
    expect(navigationFor({ ...access, operations: [] })).toHaveLength(0);
  });
});
