// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn(), createAccessService: vi.fn() }));
vi.mock('@/lib/auth/session-adapter', () => ({ readPrivateToken: vi.fn(), currentSession: vi.fn(), privateAccessToken: vi.fn() }));
import { currentSession, privateAccessToken, readPrivateToken } from '@/lib/auth/session-adapter';
import { createAccessService } from '@/features/access/access-service';
import { markingIdentity, createMarkingWorkspaceService, type MarkingAdmission } from './marking-service';
import { markingDetailCapability, markingSaveCapability } from '@/features/access/route-registry';
import { tutorMarkingResponseSchema } from './marking-schema';
const id = 's'.repeat(24), criterionId = 'c'.repeat(24);
const revision = '2026-11-13T01:00:00.000Z', next = '2026-11-13T01:00:01.000Z';
const row = { documentId: id, submissionText: 'A synthetic essay.', submissionStatus: 'SUBMITTED', updatedAt: revision,
  student: { documentId: 'p'.repeat(24), displayName: 'Synthetic Learner' }, published: false,
  writingHomework: { documentId: 'h'.repeat(24), promptText: 'Tell a story.', criteria: [{ documentId: criterionId, name: 'Ideas', tiers: [{ points: 0, description: 'Develop ideas.' }, { points: 2, description: 'Clear ideas.' }] }] } };
const access = { displayName: 'Synthetic Tutor', functions: [{ name: 'Workspace', menuPath: markingDetailCapability.menuPath }], operations: [markingDetailCapability.operation, markingSaveCapability.operation] };
const actor = { status: 'available' as const, data: { scope: 'scope', access } };
const admission: MarkingAdmission = async () => actor;
const input = { submissionId: id, scope: 'scope', expectedUpdatedAt: revision, tutorFeedback: '', tutorCorrection: 'Reviewed.', tutorRubric: [{ criterionId, points: 0 }], finalScore: 0 };
const options = { baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer fixture' }) };
function service(detail: unknown = row, status = 200, ack?: unknown, identity = admission) {
  const requests: Request[] = [];
  const fetch = vi.fn(async (request: Request) => { requests.push(request); return Response.json({ data: request.method === 'PUT' ? ack ?? { ...row, ...input, submissionId: undefined, scope: undefined, expectedUpdatedAt: undefined, updatedAt: next, markedAt: next } : detail }, { status: request.method === 'PUT' ? status : 200 }); });
  return { ...createMarkingWorkspaceService({ ...options, fetch }, identity), requests, fetch };
}
describe('manual marking action boundary', () => {
  it('reads private/no-store and saves only reviewed fields with a newer acknowledged revision and zero', async () => {
    const s = service();
    const result = await s.save(input);
    expect(result.status).toBe('available');
    const write = s.requests.find(r => r.method === 'PUT')!;
    expect(write.url).toBe(`https://strapi.test/api/v1/lms/writing_submissions/${id}/marking`);
    expect(await write.json()).toEqual({ data: { expectedUpdatedAt: revision, tutorFeedback: '', tutorCorrection: 'Reviewed.', tutorRubric: input.tutorRubric, finalScore: 0 } });
    for (const request of s.requests) { expect(request.cache).toBe('no-store'); expect(request.headers.get('cache-control')).toBe('private, no-store'); }
    expect(result).toMatchObject({ data: { updatedAt: next, finalScore: 0 } });
  });
  it('keeps null separate from zero on read and accepts incomplete saving without a fabricated final score', async () => {
    expect(tutorMarkingResponseSchema.parse({ data: { ...row, tutorFeedback: null, finalScore: 0 } }).data).toMatchObject({ tutorFeedback: null, finalScore: 0 });
    const partial = { ...input, tutorRubric: [], finalScore: undefined };
    const s = service(row, 200, { ...row, tutorFeedback: '', tutorCorrection: 'Reviewed.', tutorRubric: [], updatedAt: next, markedAt: next });
    expect((await s.save(partial)).status).toBe('available');
    expect((await s.requests[1].json()).data).not.toHaveProperty('finalScore');
  });
  it.each([ { student: undefined, published: undefined }, { documentId: 'x'.repeat(24) }, { private: 'secret' } ])('rejects owner-first, wrong-ID and widened detail before writing', async patch => {
    const s = service({ ...row, ...patch }); expect((await s.save(input)).status).not.toBe('available'); expect(s.requests.every(r => r.method === 'GET')).toBe(true);
  });
  it.each([{ tutorFeedback: 'x'.repeat(100001) }, { aiDraftFeedback: 'injected' }, { published: true }, { scope: 'other' }, { tutorRubric: [{ criterionId, points: 1 }] }, { tutorRubric: [{ criterionId, points: 0 }, { criterionId, points: 0 }] }, { finalScore: 2 }])('refuses invalid fields or rubric choices', async patch => {
    const s = service(); expect((await s.save({ ...input, ...patch })).status).not.toBe('available'); expect(s.requests.some(r => r.method === 'PUT')).toBe(false);
  });
  it.each([{ updatedAt: next }, { published: true }, { submissionStatus: 'DRAFT' }])('refuses stale or closed records', async patch => {
    const s = service({ ...row, ...patch }); expect((await s.save(input)).status).toBe('conflict'); expect(s.requests).toHaveLength(1);
  });
  it.each([401, 403, 409, 503])('distinguishes response status %s', async status => {
    const s = service(row, status); expect((await s.save(input)).status).toBe(status === 401 ? 'expired' : status === 403 ? 'refused' : status === 409 ? 'conflict' : 'unavailable');
  });
  it.each([{ ...row, updatedAt: next }, { ...row, updatedAt: revision, ...input }, { ...row, updatedAt: next, tutorFeedback: 'different' }])('never acknowledges a malformed or mismatched saved snapshot', async ack => {
    expect((await service(row, 200, ack).save(input)).status).not.toBe('available');
  });
  it('rechecks current capabilities and context after reads and before writes', async () => {
    for (const deniedAt of [1, 2, 3, 4, 5]) {
      let calls = 0;
      const identity: MarkingAdmission = async () => ++calls >= deniedAt ? { status: 'refused' } : actor;
      const s = service(row, 200, undefined, identity);
      expect((await s.save(input)).status).toBe('refused');
      if (deniedAt <= 4) expect(s.requests.some(r => r.method === 'PUT')).toBe(false);
    }
  });
  it('requires both Function and exact operation and isolates caller-owned services', async () => {
    for (const patch of [{ functions: [] }, { operations: [markingDetailCapability.operation] }]) {
      const s = service(row, 200, undefined, async () => ({ ...actor, data: { ...actor.data, access: { ...access, ...patch } } }));
      expect((await s.save(input)).status).toBe('refused'); expect(s.fetch).not.toHaveBeenCalled();
    }
    const one = service(), two = service({ ...row, submissionText: 'Other synthetic essay.' });
    expect(await one.load(id)).not.toEqual(await two.load(id));
  });
  it('validates opaque IDs and strict refresh input before transport', async () => {
    const s = service(); expect((await s.load('wrong')).status).toBe('refused');
    expect((await s.refresh({ submissionId: id, scope: 'scope', extra: true })).status).toBe('refused'); expect(s.fetch).not.toHaveBeenCalled();
  });
});


describe('fresh marking identity', () => {
  it('reads current access for every admission and fails closed after revocation', async () => {
    vi.mocked(readPrivateToken).mockResolvedValue({ sub: 'person', jti: 'session' });
    vi.mocked(privateAccessToken).mockReturnValue('fixture');
    vi.mocked(currentSession).mockResolvedValue({ displayName: 'Tutor' });
    const read = vi.fn().mockResolvedValueOnce({ status: 'available', access }).mockResolvedValue({ status: 'refused' });
    vi.mocked(createAccessService).mockImplementation(() => read);
    expect((await markingIdentity()).status).toBe('available');
    expect((await markingIdentity()).status).toBe('refused');
    expect(createAccessService).toHaveBeenCalledTimes(2);
  });
  it('reports an expired session before any private transport', async () => {
    vi.mocked(readPrivateToken).mockResolvedValue({ sub: 'person', jti: 'session' });
    vi.mocked(privateAccessToken).mockReturnValue(null);
    expect(await markingIdentity()).toEqual({ status: 'expired' });
  });
});

const reviewed = { ...row, tutorFeedback: 'Persisted', tutorCorrection: '', tutorRubric: [{ criterionId, points: 0 }], finalScore: 0, markedAt: revision };
const released = { ...reviewed, published: true, releasedAt: next, updatedAt: next };
function lifecycle(detail: unknown = reviewed, response: unknown = released, status = 200, identity?: MarkingAdmission) {
  const requests: Request[] = [];
  const allowed: MarkingAdmission = async () => ({ ...actor, data: { ...actor.data, access: { ...access, operations: [...access.operations, 'POST:/api/v1/lms/writing_submissions/{submissionId}/publish', 'POST:/api/v1/lms/writing_submissions/{submissionId}/reset'] } } });
  const fetch = vi.fn(async (request: Request) => { requests.push(request); return Response.json({ data: request.method === 'POST' ? response : detail }, { status: request.method === 'POST' ? status : 200 }); });
  return { ...createMarkingWorkspaceService({ ...options, fetch }, identity ?? allowed), requests, fetch, allowed };
}
const transitionInput = { submissionId: id, scope: 'scope', expectedUpdatedAt: revision };
describe('publish and reset boundary', () => {
  it('publishes only persisted reviewed zero with the expected revision and private caller transport', async () => {
    const s = lifecycle(); expect((await s.publish(transitionInput)).status).toBe('available');
    const post = s.requests.find(r => r.method === 'POST')!;
    expect(post.url).toBe(`https://strapi.test/api/v1/lms/writing_submissions/${id}/publish`);
    expect(await post.json()).toEqual({ data: { expectedUpdatedAt: revision } });
    expect(post.cache).toBe('no-store'); expect(post.headers.get('authorization')).toBe('Bearer fixture');
  });
  it('resets published work only after a cleared acknowledgement retaining the submitted essay', async () => {
    const s = lifecycle({ ...reviewed, published: true, releasedAt: revision }, { ...row, updatedAt: next });
    expect((await s.reset(transitionInput)).status).toBe('available');
    expect(s.requests.find(r => r.method === 'POST')!.url).toContain('/reset');
  });
  it.each(['publish', 'reset'] as const)('requires an exact current %s capability and caller scope', async action => {
    const denied = lifecycle(reviewed, released, 200, admission);
    expect((await denied[action](transitionInput)).status).toBe('refused'); expect(denied.fetch).not.toHaveBeenCalled();
    const s = lifecycle(); expect((await s[action]({ ...transitionInput, scope: 'other' })).status).toBe('refused'); expect(s.fetch).not.toHaveBeenCalled();
  });
  it.each(['publish', 'reset'] as const)('rejects widened %s inputs before transport', async action => {
    const s = lifecycle(); expect((await s[action]({ ...transitionInput, published: true })).status).toBe('refused'); expect(s.fetch).not.toHaveBeenCalled();
  });
  it.each([{ finalScore: 2 }, { tutorRubric: [] }, { markedAt: null }, { published: true }, { updatedAt: next }])('refuses incomplete, stale or already published marking before a new release', async patch => {
    const s = lifecycle({ ...reviewed, ...patch }); expect((await s.publish(transitionInput)).status).toBe('conflict');
    expect(s.requests.every(r => r.method === 'GET')).toBe(true);
  });
  it.each([401, 403, 409, 503])('preserves transition refusal status %s without retrying', async status => {
    const s = lifecycle(reviewed, released, status);
    expect((await s.publish(transitionInput)).status).toBe(status === 401 ? 'expired' : status === 403 ? 'refused' : status === 409 ? 'conflict' : 'unavailable');
    expect(s.requests.filter(r => r.method === 'POST')).toHaveLength(1);
  });
  it.each([{ tutorFeedback: 'Changed' }, { finalScore: 2 }, { submissionText: 'Changed' }, { student: undefined }, { releasedAt: undefined }])('does not acknowledge a mismatched or unsafe release', async patch => {
    expect((await lifecycle(reviewed, { ...released, ...patch }).publish(transitionInput)).status).not.toBe('available');
  });
  it.each([{ tutorFeedback: 'Still present' }, { finalScore: 0 }, { tutorRubric: [{ criterionId, points: 0 }] }, { aiDraftFeedback: 'Stale suggestion' }, { published: true }])('does not acknowledge uncleared reset content', async patch => {
    expect((await lifecycle(reviewed, { ...row, updatedAt: next, ...patch }).reset(transitionInput)).status).not.toBe('available');
  });
  it('rechecks admission and operation after the deciding read and response', async () => {
    for (const deniedAt of [1, 2, 3, 4, 5]) {
      const allowed = lifecycle().allowed; let calls = 0;
      const s = lifecycle(reviewed, released, 200, async () => ++calls >= deniedAt ? { status: 'refused' } : allowed());
      expect((await s.publish(transitionInput)).status).toBe('refused');
      if (deniedAt <= 4) expect(s.requests.every(r => r.method === 'GET')).toBe(true);
    }
  });
  it('never treats owner-first detail as a Tutor transition', async () => {
    const { student: _student, published: _published, ...owner } = row;
    const s = lifecycle(owner); expect((await s.reset(transitionInput)).status).toBe('refused');
    expect(s.requests.every(r => r.method === 'GET')).toBe(true);
  });
  it('returns only admitted operation controls and no server record data', async () => {
    expect(await lifecycle().controls({ submissionId: id, scope: 'scope' })).toEqual({ status: 'available', data: { publish: true, reset: true, suggest: false } });
    expect(await lifecycle(reviewed, released, 200, admission).controls({ submissionId: id, scope: 'scope' })).toEqual({ status: 'available', data: { publish: false, reset: false, suggest: false } });
  });
});

it('fresh reauthorization compares an admitted record with the current session scope without a mutation', async () => {
  const s = lifecycle();
  expect((await s.refresh({ submissionId: id, scope: 'old-session' })).status).toBe('refused');
  expect(await s.reauthorize({ submissionId: id, scope: 'old-session' })).toMatchObject({ status: 'available', data: { scope: 'scope', row: reviewed } });
  expect(s.requests.every(r => r.method === 'GET')).toBe(true);
});

describe('AI suggestion request boundary', () => {
  const job = { documentId: 'j'.repeat(24), status: 'pending', createdAt: revision, completedAt: null };
  const feedbackAccess = { ...access, operations: [...access.operations, 'POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs',
    'GET:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest'] };
  const allowed: MarkingAdmission = async () => ({ status: 'available', data: { scope: 'scope', access: feedbackAccess } });
  function feedbackService(status: number, body: unknown, identity: MarkingAdmission = allowed) {
    const requests: Request[] = [];
    const fetch = vi.fn(async (request: Request) => { requests.push(request); return Response.json(body, { status }); });
    return { ...createMarkingWorkspaceService({ ...options, fetch }, identity), requests };
  }
  it('sends exactly the approved empty or retry body and distinguishes 202 from 200', async () => {
    const created = feedbackService(202, { data: job });
    expect(await created.requestFeedback({ submissionId: id, scope: 'scope' })).toEqual({ status: 'available', data: { job, created: true } });
    expect(created.requests).toHaveLength(1);
    const [request] = created.requests;
    expect([request!.method, request!.url]).toEqual(['POST', `https://strapi.test/api/v1/lms/writing_submissions/${id}/ai_feedback_jobs`]);
    expect(await request!.json()).toEqual({ data: {} });
    const retried = feedbackService(200, { data: { ...job, status: 'processing' } });
    expect(await retried.requestFeedback({ submissionId: id, scope: 'scope', retryOfJobId: 'r'.repeat(24) }))
      .toEqual({ status: 'available', data: { job: { ...job, status: 'processing' }, created: false } });
    expect(await retried.requests[0]!.json()).toEqual({ data: { retryOfJobId: 'r'.repeat(24) } });
  });
  it.each([[409, 'conflict'], [503, 'unavailable'], [403, 'refused'], [401, 'expired']])('maps request status %s', async (status, expected) => {
    expect((await feedbackService(status, { error: { status, name: 'Error', message: 'Refused' } }).requestFeedback({ submissionId: id, scope: 'scope' })).status).toBe(expected);
  });
  it.each([{ data: { ...job, status: 'failed' } }, { data: { ...job, attempts: 1 } }, { data: { ...job, completedAt: undefined } }, { data: null }])('never accepts a widened or invented summary', async body => {
    expect(await feedbackService(202, body).requestFeedback({ submissionId: id, scope: 'scope' })).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('refuses without the request capability or with malformed input, before any network call', async () => {
    const withoutGrant = feedbackService(202, { data: job }, admission);
    expect((await withoutGrant.requestFeedback({ submissionId: id, scope: 'scope' })).status).toBe('refused');
    for (const raw of [{ submissionId: id, scope: 'scope', retryOfJobId: 'short' }, { submissionId: id, scope: 'scope', force: true }, { submissionId: id, scope: 'other' }]) {
      const s = feedbackService(202, { data: job });
      expect((await s.requestFeedback(raw)).status).toBe('refused');
      expect(s.requests).toHaveLength(0);
    }
  });
  it('reads latest status with GET only and keeps a no-job answer distinct', async () => {
    const none = feedbackService(200, { data: null });
    expect(await none.feedbackStatus({ submissionId: id, scope: 'scope' })).toEqual({ status: 'available', data: null });
    expect(none.requests.map(r => r.method)).toEqual(['GET']);
    expect(none.requests[0]!.url).toBe(`https://strapi.test/api/v1/lms/writing_submissions/${id}/ai_feedback_jobs/latest`);
    expect((await feedbackService(200, { data: { ...job, payload: {} } }).feedbackStatus({ submissionId: id, scope: 'scope' })).status).toBe('unavailable');
  });
});
