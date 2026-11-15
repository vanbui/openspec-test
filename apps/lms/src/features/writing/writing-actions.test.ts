// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
vi.mock('@/lib/auth/session-adapter', () => ({ actionReloadPath: vi.fn(async () => null), readPrivateToken: vi.fn(async () => null) }));
import { getShellAccess } from '@/features/access/access-service';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { createSubmissionService, writingIdentity } from './submission-service';
import { saveWritingDraft, submitWriting } from './writing-actions';

const homeworkId = 'h'.repeat(24), submissionId = 's'.repeat(24), foreign = 'f'.repeat(24);
const operations = ['GET:/api/v1/lms/writing_homeworks', 'GET:/api/v1/lms/writing_homeworks/{homeworkId}', 'GET:/api/v1/lms/writing_submissions/{submissionId}', 'POST:/api/v1/lms/writing_submissions', 'PUT:/api/v1/lms/writing_submissions/{submissionId}', 'POST:/api/v1/lms/writing_submissions/{submissionId}/submit'];
const input = { homeworkId, scope: 'scope', text: 'latest text' };
const row = (id = submissionId, text = input.text, status: 'DRAFT' | 'SUBMITTED' = 'DRAFT') => ({ documentId: id, submissionText: text, submissionStatus: status, writingHomework: { documentId: homeworkId } });
function fixture() {
  let links = [submissionId];
  let stored = row();
  let responseStatus = 200;
  let lost = false;
  let persisted = true;
  let media = false;
  let malformed = false;
  const requests: Request[] = [];
  const bodies: unknown[] = [];
  const identity = vi.fn(async () => ({ scope: input.scope, operations }));
  const fetch = vi.fn(async (request: Request): Promise<Response> => {
    requests.push(request);
    if (request.method !== 'GET') {
      bodies.push(await request.json());
      if (persisted) {
        if (request.url.endsWith('/submit')) stored = { ...stored, submissionStatus: 'SUBMITTED' };
        else stored = row();
      }
      if (lost) throw new TypeError('lost response');
      if (responseStatus !== 200) return Response.json({}, { status: responseStatus });
      return Response.json({ data: malformed ? { ...stored, submissionText: 'stale' } : stored });
    }
    if (request.url.includes('/writing_homeworks/')) return Response.json({ data: { documentId: homeworkId, promptText: 'Prompt', ...(media ? { promptImage: {} } : {}), submissions: links.map(documentId => ({ documentId, submissionStatus: 'DRAFT', writingHomework: { documentId: homeworkId } })) } });
    return Response.json({ data: stored });
  });
  const service = createSubmissionService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer current' }), fetch }, identity);
  return { service, requests, bodies, fetch, identity, setLinks: (ids: string[]) => { links = ids; }, setStored: (value: ReturnType<typeof row>) => { stored = value; }, setStatus: (value: number) => { responseStatus = value; }, lose: () => { lost = true; }, noPersist: () => { persisted = false; }, media: () => { media = true; }, malformed: () => { malformed = true; } };
}
beforeEach(() => vi.clearAllMocks());
describe('validated writing mutation boundary', () => {
  it('opens own writing without any mutation and projects only approved editor fields', async () => {
    const f = fixture();
    expect(await f.service.load(submissionId)).toEqual({ scope: input.scope, feedback: { status: 'unreleased' }, writing: { documentId: submissionId, submissionText: input.text, submissionStatus: 'DRAFT', homeworkId } });
    expect(f.requests.every(request => request.method === 'GET')).toBe(true);
  });
  it('creates explicitly and updates submissionText alone with current bearer/no-store', async () => {
    const f = fixture();
    expect((await f.service.mutate(input, 'save')).status).toBe('saved');
    expect((await f.service.mutate({ ...input, submissionId }, 'save')).status).toBe('saved');
    expect(f.bodies).toEqual([{ data: { homeworkId, submissionText: input.text } }, { data: { submissionText: input.text } }]);
    expect(f.requests.filter(request => request.method !== 'GET').map(request => request.method)).toEqual(['POST', 'PUT']);
    for (const request of f.requests) {
      expect(request.headers.get('authorization')).toBe('Bearer current'); expect(request.cache).toBe('no-store');
    }
  });
  it.each([{ ...input, text: 'x'.repeat(100001) }, { ...input, submissionId: '../foreign' }, { ...input, submissionStatus: 'SUBMITTED' }, { ...input, student: foreign }])('refuses invalid input before transport', async value => {
    const f = fixture(); expect((await f.service.mutate(value, 'save')).status).toBe('failed'); expect(f.fetch).not.toHaveBeenCalled();
  });
  it('rejects session replacement before any read or write', async () => {
    const f = fixture(); expect((await f.service.mutate({ ...input, scope: 'another-session' }, 'save')).status).toBe('replaced'); expect(f.fetch).not.toHaveBeenCalled();
  });
  it.each(operations.filter(op => op !== 'GET:/api/v1/lms/writing_homeworks'))('refuses missing operation %s at its boundary', async operation => {
    const f = fixture(); f.identity.mockResolvedValue({ scope: input.scope, operations: operations.filter(op => op !== operation) });
    const transition = operation.includes('/submit') ? 'submit' : 'save';
    const submission = operation.startsWith('PUT:') || transition === 'submit' ? submissionId : undefined;
    expect((await f.service.mutate({ ...input, submissionId: submission }, transition)).status).toBe('refused');
    expect(f.fetch).not.toHaveBeenCalled();
  });
  it('never reads foreign text or mutates an id absent from own homework links', async () => {
    const f = fixture();
    for (const transition of ['save', 'submit'] as const) expect((await f.service.mutate({ ...input, submissionId: foreign }, transition)).status).toBe('refused');
    expect(f.requests.every(request => request.url.includes('/writing_homeworks/'))).toBe(true);
    f.setLinks([]);
    expect(await f.service.load(submissionId)).toBeUndefined();
  });
  it('rejects a combined-role foreign submission even when a Tutor read returns it', async () => {
    const requests: Request[] = [];
    const service = createSubmissionService({ baseUrl: 'https://strapi.test/api', getCredentials: async () => ({ authorization: 'Bearer combined' }), fetch: async request => {
      requests.push(request);
      return Response.json({ data: request.url.includes('/writing_homeworks/')
        ? { documentId: homeworkId, promptText: 'Prompt', submissions: [{ documentId: foreign, student: { documentId: 't'.repeat(24) }, submissionText: 'Foreign private writing' }] }
        : { ...row(foreign, 'Foreign private writing'), student: { documentId: 't'.repeat(24) } } });
    } }, async () => ({ scope: input.scope, operations }));
    expect(await service.load(foreign)).toBeUndefined();
    expect((await service.mutate({ ...input, submissionId: foreign }, 'save')).status).toBe('refused');
    expect((await service.mutate({ ...input, submissionId: foreign }, 'submit')).status).toBe('refused');
    expect(requests.every(request => request.method === 'GET')).toBe(true);
  });
  it('rejects mismatched detail identity and parent', async () => {
    const f = fixture(); f.setStored(row(foreign));
    expect(await f.service.load(submissionId)).toBeUndefined();
    expect((await f.service.mutate({ ...input, submissionId }, 'save')).status).toBe('refused');
  });
  it('blocks missing essential media', async () => {
    const f = fixture(); f.media();
    expect((await f.service.mutate(input, 'save')).status).toBe('failed'); expect(f.bodies).toHaveLength(0);
  });
  it('requires explicit recovery choice after ambiguous creation, including multiple candidates', async () => {
    const f = fixture(); f.lose(); f.setLinks([submissionId, foreign]);
    const result = await f.service.mutate(input, 'save');
    expect(result).toEqual({ status: 'recovery', candidates: [submissionId, foreign].map(documentId => ({ documentId, submissionStatus: 'DRAFT' })) });
    expect(await f.service.mutate({ ...input, recover: true }, 'save')).toEqual(result);
    expect(f.bodies).toHaveLength(1);
  });
  it('never blindly creates again when reconciliation has no candidates', async () => {
    const f = fixture(); f.lose(); f.setLinks([]);
    expect(await f.service.mutate(input, 'save')).toEqual({ status: 'recovery', candidates: [] });
    expect(await f.service.mutate({ ...input, recover: true }, 'save')).toEqual({ status: 'recovery', candidates: [] });
    expect(f.bodies).toHaveLength(1);
  });
  it('accepts a lost update only after scoped exact-text readback', async () => {
    const f = fixture(); f.lose();
    expect((await f.service.mutate({ ...input, submissionId }, 'save')).status).toBe('saved');
    f.setStored(row(submissionId, 'previous')); f.noPersist();
    expect((await f.service.mutate({ ...input, submissionId }, 'save')).status).toBe('failed');
  });
  it('does not acknowledge stale mutation response without current readback', async () => {
    const f = fixture(); f.malformed(); f.noPersist(); f.setStored(row(submissionId, 'previous'));
    expect((await f.service.mutate({ ...input, submissionId }, 'save')).status).toBe('failed');
  });
  it.each([401, 403, 404])('does not replay a refused/expired write (%s)', async status => {
    const f = fixture(); f.setStatus(status);
    expect((await f.service.mutate({ ...input, submissionId }, 'save')).status).toBe(status === 401 ? 'expired' : 'refused');
    expect(f.bodies).toHaveLength(1);
  });
  it('submits only acknowledged exact nonblank text through the dedicated empty body', async () => {
    const f = fixture();
    expect((await f.service.mutate({ ...input, text: 'newer', submissionId }, 'submit')).status).toBe('failed');
    expect((await f.service.mutate({ ...input, text: ' ', submissionId }, 'submit')).status).toBe('failed');
    expect(f.bodies).toHaveLength(0);
    expect((await f.service.mutate({ ...input, submissionId }, 'submit')).status).toBe('submitted');
    expect(f.bodies).toEqual([{ data: {} }]);
    expect(f.requests.some(request => request.method === 'POST' && request.url.endsWith('/submit'))).toBe(true);
  });
  it('reconciles a lost submit and acknowledges already-submitted without another transition', async () => {
    const f = fixture(); f.lose();
    expect((await f.service.mutate({ ...input, submissionId }, 'submit')).status).toBe('submitted');
    expect((await f.service.mutate({ ...input, submissionId }, 'submit')).status).toBe('submitted');
    expect(f.bodies).toHaveLength(1);
  });
  it('does not claim submission after an unpersisted timeout', async () => {
    const f = fixture(); f.lose(); f.noPersist();
    expect((await f.service.mutate({ ...input, submissionId }, 'submit')).status).toBe('failed');
  });
  it('never edits submitted writing or acknowledges different submitted text', async () => {
    const f = fixture(); f.setStored(row(submissionId, 'previous', 'SUBMITTED'));
    expect((await f.service.mutate({ ...input, submissionId }, 'save')).status).toBe('refused');
    expect((await f.service.mutate({ ...input, submissionId }, 'submit')).status).toBe('failed');
    expect(f.bodies).toHaveLength(0);
  });
  it('rejects malformed route ids without transport', async () => {
    const f = fixture(); expect(await f.service.load('../foreign')).toBeUndefined(); expect(f.fetch).not.toHaveBeenCalled();
  });
});
describe('server action entry points', () => {
  it('binds identical display names to distinct authenticated subjects and cookie generations', async () => {
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'available', session: { displayName: 'Student' }, access: { displayName: 'Student', functions: [{ name: 'Homework', menuPath: 'Homework:Homework' }], operations }, navigation: [], membership: { status: 'available', hasStudentEnrolment: true } });
    vi.mocked(readPrivateToken).mockResolvedValue({ sub: 'one', jti: 'first-session' });
    const one = await writingIdentity();
    vi.mocked(readPrivateToken).mockResolvedValue({ sub: 'two', jti: 'first-session' });
    const two = await writingIdentity();
    vi.mocked(readPrivateToken).mockResolvedValue({ sub: 'one', jti: 'replacement-session' });
    const replacement = await writingIdentity();
    expect(one?.scope).toBeDefined(); expect(one?.scope).not.toEqual(two?.scope); expect(one?.scope).not.toEqual(replacement?.scope);
    vi.mocked(readPrivateToken).mockResolvedValue(null);
    expect(await writingIdentity()).toBeUndefined();
  });

  it.each([saveWritingDraft, submitWriting])('validates direct calls', async action => {
    expect((await action({ ...input, text: 'x'.repeat(100001) })).status).toBe('failed');
    expect(getShellAccess).not.toHaveBeenCalled();
  });
  it('refuses unavailable access and revoked membership', async () => {
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'refused' });
    expect(await writingIdentity()).toBeUndefined();
    expect((await saveWritingDraft(input)).status).toBe('refused');
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'available', session: { displayName: 'Student', email: 'student@test' }, access: { displayName: 'Student', functions: [{ name: 'Homework', menuPath: 'Homework:Homework' }], operations }, navigation: [], membership: { status: 'available', hasStudentEnrolment: false } });
    expect((await submitWriting({ ...input, submissionId })).status).toBe('refused');
  });
});

it.each([200, 401, 403])('rechecks required raster bytes before writing (file status %s)', async status => {
  const scope = 'c'.repeat(64), fileId = 'p'.repeat(24);
  const fetch = vi.fn(async (request: Request) => {
    if (request.url.includes('/files/')) return new Response(new Uint8Array([1, 2, 3]), { status, headers: { 'Content-Type': 'image/png' } });
    if (request.url.includes('/writing_homeworks/')) return Response.json({ data: { documentId: homeworkId, promptText: 'Prompt', promptImage: { documentId: fileId }, submissions: [{ documentId: submissionId, submissionStatus: 'DRAFT', writingHomework: { documentId: homeworkId } }] } });
    return Response.json({ data: row() });
  });
  const service = createSubmissionService({ baseUrl: 'https://strapi.test/api', fetch, getCredentials: async () => ({ authorization: 'Bearer current' }) }, async () => ({ scope, operations: [...operations, 'GET:/api/v1/lms/files/{fileId}'] }));
  const result = await service.mutate({ ...input, scope, submissionId }, 'save');
  expect(result.status).toBe(status === 200 ? 'saved' : status === 401 ? 'expired' : 'refused');
  expect(fetch.mock.calls.filter(([request]) => request.method !== 'GET')).toHaveLength(status === 200 ? 1 : 0);
  expect(fetch.mock.calls.find(([request]) => request.url.includes('/files/'))?.[0].headers.get('authorization')).toBe('Bearer current');
});
