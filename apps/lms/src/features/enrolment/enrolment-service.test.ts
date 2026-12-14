// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
import { createEnrolmentService } from './enrolment-service';
import { createLmsPublicClient } from '@/lib/api/public-client';
import { readEnrolmentValues, stateForOutcome, validateEnrolment } from './enrolment-state';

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
    if (url.pathname === '/api/v1/lms/enrolments') return Response.json({ accepted: true });
    return Response.json({}, { status: 404 });
  });
}

const valid = { firstName: ' Ada ', lastName: 'Lovelace', contactEmail: 'ada@example.test', contactPhone: '', guardianName: '',
  guardianEmail: '', guardianPhone: '', campus: north };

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
    const checked = validateEnrolment(valid);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(await createEnrolmentService({ baseUrl, fetch }).submit(checked.form)).toEqual({ status: 'submitted' });
    const request = fetch.mock.calls[0]![0];
    expect(request.method).toBe('POST');
    expect(request.headers.get('authorization')).toBeNull();
    expect(await request.json()).toEqual({ data: { firstName: 'Ada', lastName: 'Lovelace', contactEmail: 'ada@example.test', campus: north } });
  });

  it('maps submit failures without echoing details', async () => {
    const checked = validateEnrolment(valid);
    if (!checked.ok) throw new Error('fixture');
    const submit = (status: number) => createEnrolmentService({ baseUrl, fetch: fixture({ '/api/v1/lms/enrolments': () => new Response('{}', { status }) }) }).submit(checked.form);
    expect(await submit(400)).toEqual({ status: 'invalid' });
    expect((await submit(429)).status).toBe('rate-limited');
    expect(await submit(503)).toEqual({ status: 'unavailable' });
    expect(await submit(403)).toEqual({ status: 'unavailable' });
  });

  it('passes the client address through to the reads and the submit', async () => {
    const fetch = fixture();
    const service = createEnrolmentService({ baseUrl, fetch, clientAddress: '203.0.113.7' });
    await service.choices();
    const checked = validateEnrolment(valid);
    if (!checked.ok) throw new Error('Expected a valid form');
    await service.submit(checked.form);
    const requests = fetch.mock.calls.map(([request]) => request as Request);
    expect(requests.map(r => new URL(r.url).pathname)).toEqual(['/api/v1/lms/public/campuses', '/api/v1/lms/public/classes', '/api/v1/lms/enrolments']);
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

describe('enrolment form state', () => {
  it('reads only contract fields and reports the first error per field', () => {
    const form = new FormData();
    form.set('firstName', '');
    form.set('contactEmail', 'not-an-email');
    form.set('campus', '');
    form.set('enrolmentStatus', 'APPROVED');
    const values = readEnrolmentValues(form);
    expect(Object.keys(values)).toEqual(['firstName', 'contactEmail', 'campus']);
    const checked = validateEnrolment(values);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.errors).toEqual({ firstName: 'Enter a first name.', lastName: expect.any(String), contactEmail: 'Enter a valid email address.', campus: 'Choose a campus.' });
  });

  it('accepts optional guardian details and refuses an invalid guardian email', () => {
    expect(validateEnrolment({ ...valid, guardianEmail: 'guardian@example.test', guardianName: 'Byron' }).ok).toBe(true);
    const bad = validateEnrolment({ ...valid, guardianEmail: 'nope' });
    expect(bad.ok ? undefined : bad.errors.guardianEmail).toBe('Enter a valid guardian email address.');
    const long = validateEnrolment({ ...valid, firstName: 'x'.repeat(121) });
    expect(long.ok ? undefined : long.errors.firstName).toBe('Use 120 characters or fewer.');
  });

  it('never carries contact details into the confirmation', () => {
    expect(stateForOutcome({ status: 'submitted' }, { contactEmail: 'ada@example.test' })).toEqual({ status: 'submitted', learner: '' });
    // ENR-06: only the stored learner's name is confirmed, never the contact details.
    expect(stateForOutcome({ status: 'submitted' }, { firstName: '  Freya ', lastName: 'Lindqvist', contactEmail: 'ada@example.test' })).toEqual({ status: 'submitted', learner: 'Freya Lindqvist' });
    expect(stateForOutcome({ status: 'unavailable' }, { contactEmail: 'ada@example.test' })).toEqual({ status: 'unavailable', values: { contactEmail: 'ada@example.test' } });
  });
});
