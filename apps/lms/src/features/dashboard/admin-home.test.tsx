import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('session-ended'); }) }));
import { render, screen, within } from '@testing-library/react';
import { getShellAccess } from '@/features/access/access-service';
import * as clientModule from '@/lib/api/server-client';
import { adminEnrolmentsCapability } from '@/features/access/route-registry';
import { getAdminQueue } from '@/features/dashboard/dashboard-service';
import { createAdminEnrolmentService } from '@/features/admin/enrolments/service';
import { AdminQueueView } from '@/features/admin/enrolments/home-view';
import { adminQueues, HOME_QUEUE_SIZE, queueTotal } from '@/features/admin/enrolments/model';
import type { AdminEnrolment } from '@/features/admin/enrolments/schema';

const baseUrl = 'https://strapi.example.test/api';
const getCredentials = async () => ({ authorization: 'Bearer admin-one' });
const base = { displayName: 'Administrator One', functions: [{ name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }], operations: ['GET:/api/v1/me/access'] };
const admin = { ...base, functions: [...base.functions, { name: 'Enrolments', menuPath: adminEnrolmentsCapability.menuPath }], operations: [...base.operations, adminEnrolmentsCapability.operation] };
const admitted = (access: typeof base) => async () => ({ status: 'available' as const, access });
const row = (n: string, patch: Partial<AdminEnrolment> = {}): AdminEnrolment => ({
  documentId: n.repeat(24), firstName: 'Ana', lastName: 'Learner ' + n, campus: { documentId: 'c'.repeat(24), name: 'North' },
  enrolmentStatus: 'PENDING', lifecycleStatus: 'APPLICANT', academicPeriod: { documentId: 'p'.repeat(24), name: 'Term 1' },
  subjectLevel: { documentId: 's'.repeat(24), name: 'English · Year 5' }, lmsClass: null, provisionedUser: null,
  lifecycleChangedAt: null, updatedAt: '2026-12-01T00:00:00.000Z', contactPending: false, ...patch,
});
const page = (rows: AdminEnrolment[], total: number) => ({ data: rows, pagination: { page: 1, pageSize: HOME_QUEUE_SIZE, total, hasMore: total > rows.length } });

describe('Admin Home queues (UI21-02, UI21-03)', () => {
  it('requests each queue independently with only the approved keys and a page of five', async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json(page([row('a')], 7)));
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admitted(admin));
    const pending = await service.list({ ...adminQueues.pending.query, page: 1, pageSize: HOME_QUEUE_SIZE });
    const contact = await service.list({ ...adminQueues.contact.query, page: 1, pageSize: HOME_QUEUE_SIZE });
    expect(fetch.mock.calls.map(([request]) => request.url)).toEqual([
      baseUrl + '/v1/lms/admin/enrolments?status=PENDING&page=1&pageSize=5',
      baseUrl + '/v1/lms/admin/enrolments?contactPending=true&page=1&pageSize=5',
    ]);
    expect(pending).toMatchObject({ status: 'available', data: { total: 7, rows: [{ documentId: 'a'.repeat(24) }] } });
    expect(contact.status).toBe('available');
  });
  it('treats unknown fields and unapproved keys as failures, never forwarding them', async () => {
    const fetch = vi.fn(async () => Response.json(page([{ ...row('a'), email: 'private@example.test' } as AdminEnrolment], 1)));
    const service = createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admitted(admin));
    expect(await service.list({ status: 'PENDING' })).toEqual({ status: 'unavailable', reason: 'malformed' });
    expect(await service.list({ email: 'x' } as never)).toEqual({ status: 'not-found' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('issues no enrolment request for a restricted Admin without the enrolment read', async () => {
    const fetch = vi.fn();
    const restricted = { ...base, functions: [...base.functions, { name: 'People', menuPath: 'Admin:People' }] };
    expect(await createAdminEnrolmentService({ baseUrl, getCredentials, fetch }, admitted(restricted)).list({ status: 'PENDING' })).toEqual({ status: 'refused' });
    vi.mocked(getShellAccess).mockResolvedValue({ status: 'available', access: restricted } as never);
    const client = vi.spyOn(clientModule, 'createLmsServerClient');
    try {
      expect(await getAdminQueue('pending')).toEqual({ applicable: false });
      expect(await getAdminQueue('contact')).toEqual({ applicable: false });
      expect(client).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally { client.mockRestore(); }
  });
  it('shows distinct titles and totals, links rows to their detail and keeps status in text', () => {
    render(<>
      <AdminQueueView kind="pending" model={{ applicable: true, result: { status: 'available', data: { rows: [row('a'), row('b', { lifecycleStatus: null })], page: 1, pageSize: 5, total: 12, hasMore: true } } }} />
      <AdminQueueView kind="contact" model={{ applicable: true, result: { status: 'available', data: { rows: [row('d', { enrolmentStatus: 'APPROVED', lifecycleStatus: 'ENROLLED', contactPending: true })], page: 1, pageSize: 5, total: 1, hasMore: false } } }} />
    </>);
    const pending = screen.getByRole('region', { name: 'Pending enrolments' });
    expect(within(pending).getByText(queueTotal('pending', 12))).toBeTruthy();
    expect(within(pending).getByRole('link', { name: 'Ana Learner a' }).getAttribute('href')).toBe('/admin/enrolments/' + 'a'.repeat(24));
    expect(within(pending).getByText('Placement needs review')).toBeTruthy();
    expect(within(pending).getByRole('link', { name: 'Review pending enrolments' }).getAttribute('href')).toBe('/admin/enrolments?status=PENDING');
    const contact = screen.getByRole('region', { name: 'Family contact needed' });
    expect(within(contact).getByText(queueTotal('contact', 1))).toBeTruthy();
    expect(queueTotal('contact', 1)).not.toBe(queueTotal('pending', 1));
    expect(within(contact).getByRole('link', { name: 'Review family contact' }).getAttribute('href')).toBe('/admin/enrolments?contactPending=true');
  });
  it('renders empty, failed and not-applicable queues on their own', () => {
    const { container } = render(<>
      <AdminQueueView kind="pending" model={{ applicable: true, result: { status: 'available', data: { rows: [], page: 1, pageSize: 5, total: 0, hasMore: false } } }} />
      <AdminQueueView kind="contact" model={{ applicable: true, result: { status: 'unavailable', reason: 'network' } }} />
      <AdminQueueView kind="contact" model={{ applicable: false }} />
    </>);
    expect(screen.getByText(adminQueues.pending.empty)).toBeTruthy();
    expect(screen.getByText('We couldn’t load family contact needed.')).toBeTruthy();
    expect(container.querySelectorAll('section[aria-labelledby]')).toHaveLength(2);
  });
});
