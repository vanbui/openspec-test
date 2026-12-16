// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
import { createEnrolmentService } from './enrolment-service';
import { createLmsPublicClient } from '@/lib/api/public-client';
import { PRIVACY_NOTICE_VERSION, familyFormSchema } from './enrolment-schema';

const baseUrl = 'https://strapi.example.test/api';
const north = 'a'.repeat(24), south = 'b'.repeat(24), classOne = 'c'.repeat(24), foreign = 'd'.repeat(24);

function fixture(overrides: Partial<Record<string, () => Response>> = {}) {
  return vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const handler = overrides[url.pathname];
    if (handler) return handler();
    if (url.pathname === '/api/v1/lms/public/campuses') {
      return Response.json({ data: [{ documentId: north, name: 'North' }, { documentId: south }],
        meta: { pagination: { page: 1, pageSize: 100, pageCount: 1, total: 2 } } });
    }
    if (url.pathname === '/api/v1/lms/public/classes') {
      return Response.json({ data: [{ documentId: classOne, className: 'Year 6 Maths', campus: north }, { documentId: foreign, className: 'Hidden', campus: 'e'.repeat(24) }] });
    }
    if (url.pathname === '/api/v1/lms/family_enrolments') return Response.json({ accepted: true });
    return Response.json({}, { status: 404 });
  });
}

const consents = { AI_MARKING: true, MEDIA: false, COMMUNICATION: true };
const valid = familyFormSchema.parse({
  guardian: { firstName: ' Grace ', lastName: 'Hopper', email: 'grace@example.test', phone: '', relationship: 'PARENT' },
  campus: north, privacyAccepted: true,
  children: [{ firstName: ' Ada ', lastName: 'Lovelace', email: '', dateOfBirth: '2015-03-01', yearLevel: 'Y5', daySchool: '', consents }],
});

describe('public enrolment service', () => {
  it('reads campuses and classes anonymously and keeps labels and ids only', async () => {
    const fetch = fixture();
    const result = await createEnrolmentService({ baseUrl, fetch }).choices();
    expect(result).toEqual({ status: 'available', data: {
      campuses: [{ id: north, name: 'North' }, { id: south, name: 'Unnamed campus' }],
      classes: [{ id: classOne, name: 'Year 6 Maths', campusId: north }], classesTruncated: false,
    } });
    for (const [request] of fetch.mock.calls) {
      expect(request.headers.get('authorization')).toBeNull();
      expect(request.headers.get('x-lms-dev-identity')).toBeNull();
      expect(request.cache).toBe('no-store');
    }
  });

  it('maps refusals and malformed bodies to unavailable or rate-limited states', async () => {
    const limited = await createEnrolmentService({ baseUrl, fetch: fixture({ '/api/v1/lms/public/campuses': () => new Response('{}', { status: 429, headers: { 'Retry-After': '30' } }) }) }).choices();
    expect(limited.status).toBe('rate-limited');
    const malformed = await createEnrolmentService({ baseUrl, fetch: fixture({ '/api/v1/lms/public/classes': () => Response.json({ data: [{ documentId: 'bad' }] }) }) }).choices();
    expect(malformed).toEqual({ status: 'unavailable', reason: 'malformed' });
    const network = await createEnrolmentService({ baseUrl, fetch: async () => { throw new TypeError('offline'); } }).choices();
    expect(network).toEqual({ status: 'unavailable', reason: 'network' });
  });

  it('sends exactly the contract fields without empty values and returns a uniform outcome', async () => {
    const fetch = fixture();
    expect(await createEnrolmentService({ baseUrl, fetch }).submitFamily(valid)).toEqual({ status: 'submitted' });
    const request = fetch.mock.calls[0]![0];
    expect(request.method).toBe('POST');
    expect(request.headers.get('authorization')).toBeNull();
    expect(await request.json()).toEqual({ data: {
      guardian: { firstName: 'Grace', lastName: 'Hopper', email: 'grace@example.test', relationship: 'PARENT' },
      campus: north, privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
      children: [{ firstName: 'Ada', lastName: 'Lovelace', dateOfBirth: '2015-03-01', yearLevel: 'Y5', consents }],
    } });
  });

  it('maps submit failures without echoing details', async () => {
    const submit = (status: number) => createEnrolmentService({ baseUrl, fetch: fixture({ '/api/v1/lms/family_enrolments': () => new Response('{}', { status }) }) }).submitFamily(valid);
    expect(await submit(400)).toEqual({ status: 'invalid' });
    expect((await submit(429)).status).toBe('rate-limited');
    expect(await submit(503)).toEqual({ status: 'unavailable' });
    expect(await submit(403)).toEqual({ status: 'unavailable' });
  });

  it('passes the client address through to the reads and the submit', async () => {
    const fetch = fixture();
    const service = createEnrolmentService({ baseUrl, fetch, clientAddress: '203.0.113.7' });
    await service.choices();
    await service.submitFamily(valid);
    const requests = fetch.mock.calls.map(([request]) => request as Request);
    expect(requests.map(r => new URL(r.url).pathname)).toEqual(['/api/v1/lms/public/campuses', '/api/v1/lms/public/classes', '/api/v1/lms/family_enrolments']);
    for (const request of requests) expect(request.headers.get('x-forwarded-for')).toBe('203.0.113.7');
  });
  it('keeps the first 1000 classes in server order and reports truncation instead of failing', async () => {
    const rows = (count: number) => Array.from({ length: count }, (_, index) => ({ documentId: index.toString(16).padStart(24, '0'), className: `Class ${index}`, campus: north }));
    for (const [count, truncated] of [[1000, false], [1001, true], [1500, true]] as const) {
      const fetch = fixture({ '/api/v1/lms/public/classes': () => Response.json({ data: rows(count) }) });
      const result = await createEnrolmentService({ baseUrl, fetch }).choices();
      expect(result.status).toBe('available');
      if (result.status !== 'available') continue;
      expect(result.data.classesTruncated).toBe(truncated);
      expect(result.data.classes).toHaveLength(Math.min(count, 1000));
      expect(result.data.classes[0].name).toBe('Class 0');
    }
  });
  it('drops classes with no campus or an unlisted campus; a malformed row is still unavailable', async () => {
    const fetch = fixture({ '/api/v1/lms/public/classes': () => Response.json({ data: [{ documentId: classOne, className: 'Linked', campus: north }, { documentId: foreign, className: 'Loose' }, { documentId: 'e'.repeat(24), className: 'Elsewhere', campus: 'f'.repeat(24) }] }) });
    const result = await createEnrolmentService({ baseUrl, fetch }).choices();
    expect(result.status === 'available' && result.data.classes).toEqual([{ id: classOne, name: 'Linked', campusId: north }]);
    const broken = fixture({ '/api/v1/lms/public/classes': () => Response.json({ data: [{ documentId: classOne, className: 'Linked', campus: north, zoomLink: 'x' }] }) });
    expect((await createEnrolmentService({ baseUrl, fetch: broken }).choices()).status).toBe('unavailable');
  });
  it('refuses any operation outside the public allowlist', async () => {
    const fetch = vi.fn(async () => Response.json({}));
    await expect(createLmsPublicClient({ baseUrl, fetch }).GET('/v1/lms/me/profile')).rejects.toThrow(/public LMS operations/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
