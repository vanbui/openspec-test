// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createProfileService, profileIdentity, showsLearnerDetails } from './profile-service';
import { markingCapability } from '@/features/access/route-registry';

const baseUrl = 'https://strapi.example.test/api';
const getCredentials = async () => ({ authorization: 'Bearer person-one' });
const row = {
  documentId: 'a'.repeat(24), contactPhone: '0400000000', guardianName: 'private guardian',
  guardianEmail: 'private@example.test', guardianPhone: 'private phone', enrolmentSource: 'MANUAL',
  gender: 'NON_BINARY', dateOfBirth: '2012-02-29', homeAddress: '<script>text only</script>',
  daySchool: 'School', daySchoolLevel: 'Y6', points: 0, campus: { documentId: 'b'.repeat(24), name: 'North' },
};

describe('own learner profile', () => {
  it('uses only the self route, private transport, local deduplication and allowlisted fields', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: row }));
    const read = createProfileService({ baseUrl, getCredentials, fetch });
    const [one, two] = await Promise.all([read(), read()]);
    expect(two).toBe(one);
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe(baseUrl + '/v1/lms/me/profile');
    expect(request.cache).toBe('no-store');
    expect(request.headers.get('authorization')).toBe('Bearer person-one');
    expect(request.headers.get('cache-control')).toBe('private, no-store');
    expect(one).toEqual({ status: 'available', data: [
      { label: 'Phone', value: '0400000000' }, { label: 'Gender', value: 'Non-binary' },
      { label: 'Date of birth', value: '29 February 2012' }, { label: 'Address', value: '<script>text only</script>' },
      { label: 'School', value: 'School' }, { label: 'School year', value: 'Year 6' },
      { label: 'Campus', value: 'North' }, { label: 'Points', value: '0' },
    ] });
    expect(JSON.stringify(one)).not.toMatch(/guardian|documentId|enrolmentSource|MANUAL|aaaa|bbbb|private/);
  });
  it('retains optional-field labels without inventing a profile absence', async () => {
    const result = await createProfileService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: {} }) })();
    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.data).toHaveLength(8);
      expect(result.data.every(field => field.value === 'Not provided')).toBe(true);
    }
  });
  it('uses missing-field copy for null optional fields without coercing points to zero', async () => {
    const result = await createProfileService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: { contactPhone: null, gender: null, dateOfBirth: null, homeAddress: null, daySchool: null, daySchoolLevel: null, campus: null, points: null } }) })();
    expect(result.status).toBe('available');
    if (result.status === 'available') expect(result.data.every(field => field.value === 'Not provided')).toBe(true);
  });
  it.each([['MALE', 'Male'], ['FEMALE', 'Female'], ['NON_BINARY', 'Non-binary'], ['PREFER_NOT_TO_SAY', 'Prefer not to say']])('maps only supplied enum %s', async (gender, label) => {
    expect(await createProfileService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: { gender } }) })()).toMatchObject({ data: expect.arrayContaining([{ label: 'Gender', value: label }]) });
  });
  it.each([401, 403, 404, 429, 503])('distinguishes HTTP %s from successful optional absence', async status => {
    const result = await createProfileService({ baseUrl, getCredentials, fetch: async () => Response.json({ data: row, error: 'private' }, { status, headers: { 'Retry-After': '60' } }) })();
    expect(result.status).toBe(({ 401: 'expired', 403: 'refused', 404: 'absent', 429: 'rate-limited', 503: 'unavailable' })[status]);
    expect(JSON.stringify(result)).not.toMatch(/guardian|private|aaaa/);
    if (result.status === 'rate-limited') expect(result.retryAt).toBeGreaterThan(Date.now());
  });
  it.each([null, {}, { data: null }, { data: [] }, { data: { gender: 'UNKNOWN' } }, { data: { dateOfBirth: '2011-02-29' } }, { data: { daySchoolLevel: 'Y13' } }, { data: { points: 1.5 } }, { data: { campus: { name: 12 } } }, { data: { secret: 'private' } }])('fails closed for malformed success', async body => {
    expect(await createProfileService({ baseUrl, getCredentials, fetch: async () => Response.json(body) })()).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('separates malformed JSON, network failure, configuration and missing credentials from absence', async () => {
    expect(await createProfileService({ baseUrl, getCredentials, fetch: async () => new Response('bad json') })()).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(await createProfileService({ baseUrl, getCredentials, fetch: async () => { throw Error('private token'); } })()).toEqual({ status: 'unavailable', reason: 'network' });
    expect(await createProfileService({ baseUrl: undefined, getCredentials })()).toMatchObject({ status: 'unavailable' });
    expect(await createProfileService({ baseUrl, getCredentials: async () => undefined })()).toMatchObject({ status: 'unavailable' });
  });
  it('isolates identities and subsequent requests', async () => {
    const fetch = async (request: Request) => Response.json({ data: { daySchool: request.headers.get('authorization') === 'Bearer person-one' ? 'First school' : 'Second school' } });
    const [one, two] = await Promise.all([
      createProfileService({ baseUrl, getCredentials, fetch })(),
      createProfileService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer person-two' }), fetch })(),
    ]);
    expect(one).toMatchObject({ data: expect.arrayContaining([{ label: 'School', value: 'First school' }]) });
    expect(two).toMatchObject({ data: expect.arrayContaining([{ label: 'School', value: 'Second school' }]) });
    expect(await createProfileService({ baseUrl, getCredentials, fetch: async () => Response.json({}, { status: 403 }) })()).toEqual({ status: 'refused' });
    expect(profileIdentity({ displayName: 'One', email: 'one@example.test', expires: 'private' }, 'Display One')).toEqual([
      { label: 'Signed in as', value: 'One' }, { label: 'Email', value: 'one@example.test' }, { label: 'Display name', value: 'Display One' },
    ]);
  });
});

describe('Profile audience (P10-04)', () => {
  const access = (tutor: boolean) => ({ displayName: 'Person', functions: tutor ? [{ name: 'Marking', menuPath: markingCapability.menuPath }] : [], operations: tutor ? [markingCapability.operation] : [] });
  it('hides learner details only from a Tutor without Student enrolment', () => {
    expect(showsLearnerDetails(access(true), { status: 'available', hasStudentEnrolment: false })).toBe(false);
    expect(showsLearnerDetails(access(true), { status: 'unavailable' })).toBe(false);
    expect(showsLearnerDetails(access(true), { status: 'available', hasStudentEnrolment: true })).toBe(true);
    expect(showsLearnerDetails(access(false), { status: 'available', hasStudentEnrolment: false })).toBe(true);
    expect(showsLearnerDetails(access(false), { status: 'available', hasStudentEnrolment: true })).toBe(true);
  });
});
