import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), redirect: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const approve = vi.fn();
vi.mock('./actions', () => ({ approveEnrolment: (input: unknown) => approve(input), rejectEnrolment: vi.fn(), recordFamilyContact: vi.fn(), placeEnrolment: vi.fn(), bookTrial: vi.fn(), completeTrial: vi.fn(), withdrawEnrolment: vi.fn(), reenrolEnrolment: vi.fn(), transferEnrolment: vi.fn(), sendPasswordSetup: vi.fn() }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { adminClassesCapability, adminEnrolmentDetailCapability, adminEnrolmentWriteCapability } from '@/features/access/route-registry';
import { createAdminEnrolmentService } from './service';
import { centreInstant, conflictCopy, REVIEW_NEEDED_DETAIL, STALE, UNCERTAIN } from './model';
import { enrolmentHref, parseEnrolmentQuery, rangeLabel, returnHref } from './query';
import { EnrolmentQueueView, EnrolmentDetailView } from './view';
import type { AdminEnrolmentDetail } from './schema';

const baseUrl = 'https://strapi.example.test/api';
const getCredentials = async () => ({ authorization: 'Bearer admin-one' });
const A = 'a'.repeat(24), E = 'e'.repeat(24);
const ref = (c: string, name: string) => ({ documentId: c.repeat(24), name });
const detail = (patch: Partial<AdminEnrolmentDetail> = {}): AdminEnrolmentDetail => ({
  documentId: A, firstName: 'Ana', lastName: 'Learner', campus: ref('c', 'North'), enrolmentStatus: 'PENDING', lifecycleStatus: 'APPLICANT',
  academicPeriod: ref('p', 'Term 1'), subjectLevel: ref('s', 'English Year 5'), lmsClass: null, provisionedUser: null, lifecycleChangedAt: null,
  updatedAt: '2026-12-01T00:00:00.000Z', contactPending: false, contactEmail: 'ana@example.test', contactPhone: null, guardianName: 'Gia Learner',
  guardianEmail: 'gia@example.test', guardianPhone: '0400 000 000', familyEnrolmentId: null, dateOfBirth: '2015-03-02', yearLevel: '5', daySchool: null,
  requestedConsents: { AI_MARKING: true, MEDIA: false, COMMUNICATION: true }, childHasOwnEmail: true, predecessorId: null, trial: null, placement: null,
  pendingContacts: [], ...patch,
});
const grants = (...capabilities: { menuPath: string; operation: string }[]) => async () => ({ status: 'available' as const, access: {
  displayName: 'Administrator One', functions: capabilities.map(c => ({ name: c.menuPath, menuPath: c.menuPath })), operations: capabilities.map(c => c.operation) } });
const admin = grants(adminEnrolmentDetailCapability, adminClassesCapability, adminEnrolmentWriteCapability('approve'), adminEnrolmentWriteCapability('reject'), adminEnrolmentWriteCapability('contact'));
const reviewed = { enrolmentId: A, expectedUpdatedAt: '2026-12-01T00:00:00.000Z', requestId: '0b6f3c1e-2a4d-4c8e-9f10-1234567890ab' };
const json = (body: unknown, status = 200) => Response.json(body, { status });

describe('Admin enrolment service (UI21-04)', () => {
  it('reads one detail strictly, rejecting unknown fields and a different record', async () => {
    const fetch = vi.fn(async (_request: Request) => json({ data: detail() }));
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admin);
    expect(await service.detail(A)).toMatchObject({ status: 'available', data: { documentId: A } });
    expect(fetch.mock.calls[0]![0].url).toBe(`${baseUrl}/v1/lms/admin/enrolments/${A}`);
    fetch.mockImplementationOnce(async () => json({ data: { ...detail(), token: 'secret' } }));
    expect(await service.detail(A)).toEqual({ status: 'unavailable', reason: 'malformed' });
    fetch.mockImplementationOnce(async () => json({ data: detail({ documentId: E }) }));
    expect(await service.detail(A)).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(await service.detail('../people')).toEqual({ status: 'not-found' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('lists classes only for the stored campus, term and subject level, and none without a campus', async () => {
    const own = { documentId: 'k'.repeat(24), className: 'Maths A', campus: ref('c', 'North'), academicPeriod: ref('p', 'Term 1'), subjectLevel: ref('s', 'English Year 5'), tutors: [] };
    const fetch = vi.fn(async (_request: Request) => json({ data: [own, { ...own, documentId: 'z'.repeat(24), campus: ref('x', 'South') }], pagination: {} }));
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admin);
    const result = await service.classOptions(detail());
    expect(result).toEqual({ status: 'available', data: [{ documentId: own.documentId, className: 'Maths A', campus: own.campus, academicPeriod: own.academicPeriod, subjectLevel: own.subjectLevel }] });
    expect(new URL(fetch.mock.calls[0]![0].url).searchParams.get('campusId')).toBe('c'.repeat(24));
    expect(await service.classOptions(detail({ campus: null }))).toEqual({ status: 'available', data: [] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('sends the reviewed body with its request identity, and only the class for a class destination', async () => {
    const fetch = vi.fn(async (_request: Request) => json({ data: { enrolment: detail(), successor: null, eventIds: [E] } }));
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admin);
    expect(await service.approve({ ...reviewed, destination: 'WAITLIST', reason: 'Ready' })).toMatchObject({ status: 'invalid' });
    expect((await service.approve({ ...reviewed, destination: 'WAITLIST', classId: 'k'.repeat(24), academicPeriodId: 'p'.repeat(24), subjectLevelId: 's'.repeat(24), reason: ' Ready ' })).status).toBe('saved');
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe(`${baseUrl}/v1/lms/admin/enrolments/${A}/approve`);
    expect(await request.json()).toEqual({ data: { expectedUpdatedAt: reviewed.expectedUpdatedAt, requestId: reviewed.requestId, destination: 'WAITLIST', academicPeriodId: 'p'.repeat(24), subjectLevelId: 's'.repeat(24), reason: 'Ready' } });
  });
  it('maps refusals to safe codes, transport failures to an uncertain outcome, and validates before sending', async () => {
    const fetch = vi.fn<(request: Request) => Promise<Response>>();
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admin);
    fetch.mockResolvedValueOnce(json({ data: null, error: { status: 409, name: 'ConflictError', message: 'x', details: { code: 'SELF_ADMINISTRATION_REFUSED' } } }, 409));
    expect(await service.reject({ ...reviewed, reason: 'No place' })).toEqual({ status: 'conflict', code: 'SELF_ADMINISTRATION_REFUSED' });
    fetch.mockResolvedValueOnce(json({ data: null, error: { status: 409, name: 'ConflictError', message: 'x', details: { code: 'SOMETHING_NEW' } } }, 409));
    expect(await service.reject({ ...reviewed, reason: 'No place' })).toEqual({ status: 'conflict', code: 'STALE_WRITE' });
    fetch.mockRejectedValueOnce(new TypeError('socket'));
    expect(await service.reject({ ...reviewed, reason: 'No place' })).toEqual({ status: 'uncertain' });
    fetch.mockResolvedValueOnce(json({}, 503));
    expect(await service.reject({ ...reviewed, reason: 'No place' })).toEqual({ status: 'uncertain' });
    expect(await service.reject({ ...reviewed, reason: '   ' })).toEqual({ status: 'invalid', fields: { reason: 'Enter a reason for the family.' } });
    expect(await service.reject({ ...reviewed, reason: 'x'.repeat(501) })).toEqual({ status: 'invalid', fields: { reason: 'Use 500 characters or fewer.' } });
    expect(await service.recordContact({ ...reviewed, decisionEventId: E, channel: 'EMAIL', contactedAt: '2026-12-02T00:00:00.000Z', outcome: 'Told' }))
      .toMatchObject({ status: 'invalid', fields: { sendReference: expect.stringContaining('completed decision email') } });
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  it('reads one bounded page of references under the references grant only', async () => {
    const fetch = vi.fn(async (_request: Request) => json({ data: [ref('p', 'Term 1')], pagination: { page: 1, pageSize: 100, total: 1, hasMore: false } }));
    expect(await createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admin).references('academicPeriods')).toEqual({ status: 'refused' });
    const withReferences = grants(adminEnrolmentDetailCapability, { menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/references' });
    expect(await createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, withReferences).references('academicPeriods')).toEqual({ status: 'available', data: [ref('p', 'Term 1')] });
    expect(fetch.mock.calls.map(([request]) => request.url)).toEqual([`${baseUrl}/v1/lms/admin/references?kind=academicPeriods&page=1&pageSize=100`]);
  });
  it('accepts the dates served with academic periods in the waitlist choices and the queue filter', async () => {
    const withReferences = grants(adminEnrolmentDetailCapability, { menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/references' });
    const page = (extra: object) => vi.fn(async (_request: Request) => json({ data: [{ ...ref('p', 'Term 1'), ...extra }, { ...ref('q', 'Term 2'), startDate: null, endDate: null }],
      pagination: { page: 1, pageSize: 100, total: 2, hasMore: false } }));
    const served = createAdminEnrolmentService({ baseUrl, getCredentials, fetch: page({ startDate: '2027-01-28T00:00:00.000Z', endDate: '2027-04-09T00:00:00.000Z' }) }, withReferences);
    const expected = { status: 'available', data: [ref('p', 'Term 1'), ref('q', 'Term 2')] };
    expect(await served.references('academicPeriods')).toEqual(expected);
    expect(await served.filterOptions('academicPeriods')).toEqual(expected);
    const unknown = createAdminEnrolmentService({ baseUrl, getCredentials, fetch: page({ internal: true }) }, withReferences);
    expect(await unknown.references('academicPeriods')).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('issues no write without the exact write operation', async () => {
    const fetch = vi.fn();
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, grants(adminEnrolmentDetailCapability));
    expect(await service.approve({ ...reviewed, destination: 'WAITLIST', academicPeriodId: 'p'.repeat(24), subjectLevelId: 's'.repeat(24), reason: 'Ready' })).toEqual({ status: 'refused' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('enrolment queue state (UI-SPEC query keys)', () => {
  it('keeps only approved keys and bounded values, and builds internal hrefs', () => {
    const query = parseEnrolmentQuery({ status: 'PENDING', contactPending: 'true', q: ' Ana ', page: '2', pageSize: '50', email: 'x@example.test', classId: 'bad' });
    expect(query).toEqual({ status: 'PENDING', contactPending: true, q: 'Ana', page: 2, pageSize: 50 });
    expect(enrolmentHref(query, { page: 1 })).toBe('/admin/enrolments?status=PENDING&contactPending=true&q=Ana&pageSize=50');
    expect(parseEnrolmentQuery({ page: '-1', pageSize: '7', lifecycleStatus: 'ARCHIVED' })).toEqual({ page: 1, pageSize: 25 });
  });
  it('accepts only an internal queue return state', () => {
    expect(returnHref('/admin/enrolments?status=REJECTED&token=x')).toBe('/admin/enrolments?status=REJECTED');
    expect(returnHref('https://evil.example/admin/enrolments')).toBe('/admin/enrolments');
    expect(returnHref('//evil.example/admin/enrolments')).toBe('/admin/enrolments');
    expect(returnHref('/admin/people')).toBe('/admin/enrolments');
  });
  it('labels ranges and converts centre time across daylight saving', () => {
    expect(rangeLabel(2, 25, 3, 28)).toBe('26–28 of 28 enrolments');
    expect(rangeLabel(1, 25, 1, 1)).toBe('1–1 of 1 enrolment');
    expect(centreInstant('2026-12-07', '09:30')).toBe('2026-12-06T22:30:00.000Z');
    expect(centreInstant('2026-06-07', '09:30')).toBe('2026-06-06T23:30:00.000Z');
    expect(centreInstant('2026-02-30', '09:30')).toBeUndefined();
  });
  it('uses the exact refusal copy and recovery', () => {
    expect(conflictCopy('STALE_WRITE')).toEqual({ message: STALE, recovery: 'reload' });
    expect(conflictCopy('SELF_ADMINISTRATION_REFUSED').recovery).toBe('home');
    expect(conflictCopy('CONTACT_BACKLOG_FULL').recovery).toBe('contact');
  });
});

describe('enrolment detail (UI21-04)', () => {
  const can = { approve: true, reject: true, contact: true };
  it('shows decision, lifecycle and contact separately, and approval only for a pending Applicant', () => {
    render(<EnrolmentDetailView enrolment={detail()} classes={[]} can={can} back="/admin/enrolments" />);
    expect(screen.getByText('Application: Pending')).toBeTruthy();
    expect(screen.getByText('Lifecycle: Applicant')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Review approval' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reject enrolment' })).toBeTruthy();
  });
  it('never infers Applicant for a legacy row and offers no decision for it', () => {
    render(<EnrolmentDetailView enrolment={detail({ lifecycleStatus: null })} classes={[]} can={can} back="/admin/enrolments" />);
    expect(screen.getByText('Lifecycle: Placement needs review')).toBeTruthy();
    expect(screen.getByText(REVIEW_NEEDED_DETAIL)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Review approval' })).toBeNull();
  });
  it('refuses approval for a family child without their own email, and hides controls without the write grants', () => {
    const { unmount } = render(<EnrolmentDetailView enrolment={detail({ familyEnrolmentId: 'f'.repeat(24), childHasOwnEmail: false })} classes={[]} can={can} back="/admin/enrolments" />);
    expect(screen.getByText(/needs their own email before approval/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Review approval' })).toBeNull();
    unmount();
    render(<EnrolmentDetailView enrolment={detail()} classes={[]} can={{ approve: false, reject: false, contact: false }} back="/admin/enrolments" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('keeps every outstanding decision contact, in full, with its own record action', () => {
    const long = 'Reason '.repeat(70).trim();
    render(<EnrolmentDetailView back="/admin/enrolments" can={can} classes={[]} enrolment={detail({ enrolmentStatus: 'REJECTED', lifecycleStatus: 'REJECTED', contactPending: true, pendingContacts: [
      { decisionEventId: E, action: 'ENROLMENT_REJECTED', createdAt: '2026-12-02T01:00:00.000Z', summary: 'Enrolment rejected', reason: long, recipient: { name: 'Gia Learner', phone: '0400 000 000', email: null } },
    ] })} />);
    const panel = screen.getByRole('region', { name: 'Decision saved — family contact needed' });
    expect(within(panel).getByText('Contact needed')).toBeTruthy();
    expect(within(panel).getByText(`Reason: ${long}`)).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Record family contact' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Review approval' })).toBeNull();
  });
  it('keeps the dialog open with the same request identity across an unknown outcome, then closes on success', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    approve.mockReset();
    approve.mockResolvedValueOnce({ status: 'uncertain' }).mockResolvedValueOnce({ status: 'saved', data: {} });
    render(<EnrolmentDetailView enrolment={detail({ academicPeriod: null, subjectLevel: null })} classes={[]} can={can} back="/admin/enrolments"
      references={{ academicPeriods: [ref('p', 'Term 1')], subjectLevels: [ref('s', 'English Year 5')] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Review approval' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Approve enrolment' });
    expect(within(dialog).getByRole('radio', { name: 'Class' }).hasAttribute('disabled')).toBe(true);
    expect(within(dialog).getByText('No eligible classes are available. Ask the centre to check the setup.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Waitlist' }));
    fireEvent.change(within(dialog).getByLabelText('Academic period'), { target: { value: 'p'.repeat(24) } });
    fireEvent.change(within(dialog).getByLabelText('Subject level'), { target: { value: 's'.repeat(24) } });
    fireEvent.change(within(dialog).getByLabelText('Reason for the family'), { target: { value: 'Welcome' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve onto waitlist' }));
    await within(dialog).findByText(UNCERTAIN);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry this change' }));
    await waitFor(() => expect(approve).toHaveBeenCalledTimes(2));
    const [first, second] = approve.mock.calls.map(([input]) => input as { requestId: string; reason: string });
    expect(second).toEqual(first);
    expect(first!.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(first).toMatchObject({ destination: 'WAITLIST', academicPeriodId: 'p'.repeat(24), subjectLevelId: 's'.repeat(24), reason: 'Welcome' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByText('Enrolment approved.')).toBeTruthy();
  });
});


describe('enrolment queue reference filters', () => {
  it('paginates approved references and classes and refuses without each exact grant', async () => {
    const references = grants({ menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/references' });
    const fetch = vi.fn(async (request: Request) => {
      const page = Number(new URL(request.url).searchParams.get('page'));
      return json({ data: [ref(page === 1 ? 'c' : 'd', page === 1 ? 'North' : 'South')], pagination: { page, pageSize: 100, total: 2, hasMore: page === 1 } });
    });
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, references);
    expect(await service.filterOptions('campuses')).toEqual({ status: 'available', data: [ref('c', 'North'), ref('d', 'South')] });
    expect(fetch.mock.calls.map(([request]) => new URL(request.url).searchParams.get('kind'))).toEqual(['campuses', 'campuses']);
    expect(await service.filterOptions('classes')).toEqual({ status: 'refused' });
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockImplementationOnce(async () => json({ data: [{ documentId: A, className: 'Class A' }], pagination: { page: 1, pageSize: 100, total: 1, hasMore: false } }));
    expect(await createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admin).filterOptions('classes')).toEqual({ status: 'available', data: [{ documentId: A, name: 'Class A' }] });
    fetch.mockImplementationOnce(async () => json({ data: [], pagination: { page: 1, pageSize: 100, total: 1, hasMore: true } }));
    expect(await service.filterOptions('academicPeriods')).toEqual({ status: 'unavailable', reason: 'malformed' });
  });
  it('renders named option lists and preserves an unavailable selected filter without exposing its id as a label', () => {
    render(<EnrolmentQueueView query={{ campusId: 'c'.repeat(24), academicPeriodId: 'p'.repeat(24) }}
      page={{ rows: [], page: 1, pageSize: 25, total: 0, hasMore: false }}
      options={{ campuses: [ref('c', 'North'), ref('d', 'South')], classes: [ref('k', 'Class A')], academicPeriods: 'unavailable' }} />);
    expect(screen.getByLabelText('Campus').querySelectorAll('option')).toHaveLength(3);
    expect(screen.getByLabelText('Class').textContent).toContain('Class A');
    expect(screen.getByLabelText('Academic period').hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Academic period filters are unavailable.')).toBeTruthy();
    const form = screen.getByRole('form', { name: 'Filter enrolments' }) as HTMLFormElement;
    expect(new FormData(form).get('campusId')).toBe('c'.repeat(24));
    expect(new FormData(form).get('academicPeriodId')).toBe('p'.repeat(24));
  });
});
