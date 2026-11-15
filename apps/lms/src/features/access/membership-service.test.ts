// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createMembershipService } from './membership-service';
import { hasStudentNavigation, membershipSchema } from './membership-schema';

const baseUrl = 'https://strapi.example.test/api';
const getCredentials = async () => ({ authorization: 'Bearer person-one' });
const malformed: unknown[] = [undefined, null, {}, [], true, { data: {} },
  { data: { hasStudentEnrolment: 'true' } }, { data: { hasStudentEnrolment: 1 } },
  { data: { hasStudentEnrolment: null } }, { data: { hasStudentEnrolment: true, studentClassIds: ['private'] } },
  { data: { hasStudentEnrolment: true }, roles: ['Tutor'] }];

describe('self membership', () => {
  it.each([true, false])('preserves the exact boolean %s and uses private no-store typed transport', async value => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: { hasStudentEnrolment: value } }));
    const read = createMembershipService({ baseUrl, getCredentials, fetch });
    const [one, two] = await Promise.all([read(), read()]);
    expect(one).toEqual({ status: 'available', hasStudentEnrolment: value });
    expect(two).toBe(one);
    expect(hasStudentNavigation(one)).toBe(value);
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe(baseUrl + '/v1/lms/me/membership');
    expect(request.headers.get('authorization')).toBe('Bearer person-one');
    expect(request.headers.get('cache-control')).toBe('private, no-store');
    expect(request.cache).toBe('no-store');
  });
  it.each(malformed.map((value, index) => ({ value, index })))('rejects malformed or private fields $index', async ({ value }) => {
    expect(membershipSchema.safeParse(value).success).toBe(false);
    const result = await createMembershipService({ baseUrl, getCredentials,
      fetch: async () => new Response(JSON.stringify(value) ?? '', { headers: { 'content-type': 'application/json' } }) })();
    expect(result).toEqual({ status: 'unavailable' });
    expect(hasStudentNavigation(result)).toBe(false);
  });
  it.each([401, 403, 400, 404, 409, 429, 503])('fails closed on HTTP %s even with a positive body', async status => {
    const result = await createMembershipService({ baseUrl, getCredentials,
      fetch: async () => Response.json({ data: { hasStudentEnrolment: true } }, { status }) })();
    expect(result).toEqual({ status: status === 401 ? 'expired' : status === 403 ? 'refused' : 'unavailable' });
    expect(hasStudentNavigation(result)).toBe(false);
  });
  it('treats bad JSON, failed transport, missing credentials and invalid configuration as unavailable', async () => {
    for (const options of [
      { baseUrl, getCredentials, fetch: async () => new Response('not json') },
      { baseUrl, getCredentials, fetch: async () => { throw new Error('private transport detail'); } },
      { baseUrl, getCredentials: async () => undefined },
      { baseUrl: undefined, getCredentials },
    ]) {
      const result = await createMembershipService(options)();
      expect(result).toEqual({ status: 'unavailable' });
      expect(hasStudentNavigation(result)).toBe(false);
    }
  });
  it('never shares results or credentials between overlapping requests or reuses an earlier positive result', async () => {
    const seen: string[] = [];
    const fetch = vi.fn(async (request: Request) => {
      const token = request.headers.get('authorization')!;
      seen.push(token);
      await Promise.resolve();
      return Response.json({ data: { hasStudentEnrolment: token === 'Bearer person-one' } });
    });
    const first = createMembershipService({ baseUrl, getCredentials, fetch });
    const second = createMembershipService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer person-two' }), fetch });
    const [one, two] = await Promise.all([first(), second(), first(), second()]);
    expect(one).toEqual({ status: 'available', hasStudentEnrolment: true });
    expect(two).toEqual({ status: 'available', hasStudentEnrolment: false });
    expect(seen.sort()).toEqual(['Bearer person-one', 'Bearer person-two']);
    const failed = await createMembershipService({ baseUrl, getCredentials, fetch: async () => { throw new Error('outage'); } })();
    expect(failed).toEqual({ status: 'unavailable' });
    expect(hasStudentNavigation(failed)).toBe(false);
  });
});
