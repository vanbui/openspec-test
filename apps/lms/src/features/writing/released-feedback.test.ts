import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
vi.mock('@/lib/auth/session-adapter', () => ({ actionReloadPath: vi.fn(), readPrivateToken: vi.fn() }));
import { ownWritingResponseSchema, releasedFeedback } from './released-feedback';
import { createSubmissionService } from './submission-service';
const id = 's'.repeat(24), parent = 'h'.repeat(24), criterion = 'c'.repeat(24);
const row = { documentId: id, submissionText: 'Own writing', submissionStatus: 'SUBMITTED', writingHomework: { documentId: parent, criteria: [{ documentId: criterion, name: 'Reasoning' }] } };
const at = '2026-11-12T09:00:00Z';
const parse = (data: unknown) => ownWritingResponseSchema.safeParse({ data });
describe('strict own released projection', () => {
  it('represents unreleased writing with no score placeholder', () => {
    const parsed = parse(row); expect(parsed.success).toBe(true);
    if (parsed.success) expect(releasedFeedback(parsed.data.data)).toEqual({ status: 'unreleased' });
  });
  it.each(['tutorFeedback', 'tutorCorrection', 'finalScore', 'tutorRubric', 'markedAt'])('refuses unreleased %s, including null', key => {
    expect(parse({ ...row, [key]: null }).success).toBe(false);
  });
  it.each(['aiDraftFeedback', 'aiDraftCorrection', 'aiDraftRubric', 'published', 'publishedBy', 'student', 'unexpected'])('refuses unexpected %s even after release', key => {
    expect(parse({ ...row, releasedAt: at, [key]: 'private' }).success).toBe(false);
  });
  it.each([0, null, undefined])('preserves released score %s without inventing a maximum', finalScore => {
    const parsed = parse({ ...row, releasedAt: at, finalScore }); expect(parsed.success).toBe(true);
    if (parsed.success) expect(releasedFeedback(parsed.data.data)).toMatchObject({ status: 'released', score: finalScore });
  });
  it('maps supplied reviewed rubric labels, preserves plain text and rejects nested extras', () => {
    const reviewed = { ...row, releasedAt: at, tutorFeedback: '<script>plain text</script>', tutorRubric: [{ criterionId: criterion, points: 0 }] };
    const parsed = parse(reviewed); expect(parsed.success).toBe(true);
    if (parsed.success) expect(releasedFeedback(parsed.data.data)).toMatchObject({ feedback: reviewed.tutorFeedback, rubric: [{ label: 'Reasoning', points: 0 }] });
    expect(parse({ ...reviewed, tutorRubric: [{ criterionId: criterion, points: 0, draft: 'private' }] }).success).toBe(false);
    expect(parse({ ...reviewed, writingHomework: { ...row.writingHomework, module: { private: true } } }).success).toBe(false);
  });
  it.each([
    { releasedAt: '' }, { releasedAt: 'yesterday' }, { releasedAt: at, submissionStatus: 'DRAFT' },
    { releasedAt: at, finalScore: -1 }, { releasedAt: at, finalScore: '0' }, { releasedAt: at, tutorRubric: '[]' },
  ])('fails closed on malformed released data %j', patch => { expect(parse({ ...row, ...patch }).success).toBe(false); });
});
describe('fresh scoped server read', () => {
  const operations = ['GET:/api/v1/lms/writing_submissions/{submissionId}', 'GET:/api/v1/lms/writing_homeworks/{homeworkId}'];
  const actor = async () => ({ scope: 'scope', operations });
  it('reads anew for publish/reset/revocation with current bearer and no-store, without mutation', async () => {
    let state: 'unreleased' | 'released' | 'refused' = 'unreleased';
    const requests: Request[] = [];
    const service = createSubmissionService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer current' }), fetch: async request => {
      requests.push(request);
      if (state === 'refused') return Response.json({}, { status: 403 });
      return Response.json(request.url.includes('writing_homeworks') ? { data: { documentId: parent, submissions: [{ documentId: id }] } } : { data: { ...row, ...(state === 'released' ? { releasedAt: at, finalScore: 0 } : {}) } });
    } }, actor);
    expect((await service.load(id))?.feedback).toEqual({ status: 'unreleased' });
    state = 'released'; expect((await service.load(id))?.feedback).toMatchObject({ status: 'released', score: 0 });
    state = 'unreleased'; expect((await service.load(id))?.feedback).toEqual({ status: 'unreleased' });
    state = 'refused'; expect(await service.load(id)).toBeUndefined();
    expect(requests).toHaveLength(7);
    for (const request of requests) { expect(request.method).toBe('GET'); expect(request.cache).toBe('no-store'); expect(request.headers.get('authorization')).toBe('Bearer current'); }
  });
  it.each(['unexpected', 'foreign', 'malformed', 'scope'])('refuses %s response without retaining marks', async mode => {
    const service = createSubmissionService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer current' }), fetch: async request => {
      if (request.url.includes('writing_homeworks')) return Response.json({ data: { documentId: parent, submissions: [] } });
      if (mode === 'malformed') return new Response('{', { headers: { 'content-type': 'application/json' } });
      return Response.json({ data: { ...row, releasedAt: at, finalScore: 0, ...(mode === 'unexpected' ? { secret: true } : mode === 'foreign' ? { documentId: 'f'.repeat(24) } : {}) } });
    } }, actor);
    expect(await service.load(id)).toBeUndefined();
  });
});
