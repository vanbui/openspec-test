import { describe, expect, it, vi, beforeEach } from 'vitest';
vi.mock('server-only', () => ({}));
const refresh = vi.fn(), push = vi.fn(), send = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }));
vi.mock('./actions', () => ({ placeEnrolment: (input: unknown) => send(input), bookTrial: (input: unknown) => send(input), completeTrial: (input: unknown) => send(input),
  withdrawEnrolment: (input: unknown) => send(input), reenrolEnrolment: (input: unknown) => send(input), transferEnrolment: (input: unknown) => send(input), sendPasswordSetup: (input: unknown) => send(input) }));
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { LifecycleControls } from './forms';
import { canRecordAttendance, lifecycleActions, lifecycleClassChoices, passwordOutcomeCopy, trialChoices } from './lifecycle';
import { createAdminEnrolmentService } from './service';
import { lifecycleKinds, type AdminEnrolmentDetail, type ClassOption, type LifecycleKind, type SessionOption } from './schema';
import { adminEnrolmentWriteCapability } from '@/features/access/route-registry';

const A = 'a'.repeat(24), C = 'c'.repeat(24), S = 's'.repeat(24), P = 'p'.repeat(24);
const ref = (documentId: string, name = documentId) => ({ documentId, name });
const row = (lifecycleStatus: AdminEnrolmentDetail['lifecycleStatus'] = 'WAITLIST'): AdminEnrolmentDetail => ({
  documentId: A, firstName: 'Ana', lastName: 'Learner', campus: ref(C, 'North'), enrolmentStatus: 'APPROVED', lifecycleStatus,
  academicPeriod: ref(P, 'Term 1'), subjectLevel: ref(S), lmsClass: null, provisionedUser: { documentId: 'u'.repeat(24), displayName: 'Ana Learner' },
  lifecycleChangedAt: null, updatedAt: '2026-12-01T00:00:00.000Z', contactPending: true, contactEmail: 'ana@example.test', contactPhone: null,
  guardianName: null, guardianEmail: null, guardianPhone: null, familyEnrolmentId: null, dateOfBirth: null, yearLevel: 'Y5', daySchool: null,
  requestedConsents: null, childHasOwnEmail: true, predecessorId: null, trial: null, placement: null, pendingContacts: [],
});
const cls: ClassOption = { documentId: 'k'.repeat(24), className: 'English A', campus: ref(C), academicPeriod: ref(P), subjectLevel: ref(S) };
const session: SessionOption = { documentId: 't'.repeat(24), class: { ...ref(cls.documentId, 'English A'), subjectLevelName: 'English' }, campus: ref(C),
  startsAt: '2026-12-08T00:00:00Z', endsAt: '2026-12-08T01:00:00Z', status: 'SCHEDULED' };
const input = { enrolmentId: A, expectedUpdatedAt: row().updatedAt, requestId: '0b6f3c1e-2a4d-4c8e-9f10-1234567890ab' };
const bodies = { place: { classId: cls.documentId, reason: 'Ready' }, bookTrial: { sessionId: session.documentId, reason: 'Ready' }, completeTrial: { outcome: 'CANCELLED', reason: 'Ready' },
  withdraw: { reason: 'Ready' }, reenrol: { targetClassId: cls.documentId, reason: 'Ready' }, transfer: { targetClassId: cls.documentId, reason: 'Ready' }, passwordSetup: {} };
const baseUrl = 'https://strapi.example.test/api';
const admission = (kind?: LifecycleKind) => async () => ({ status: 'available' as const, access: { displayName: 'Administrator', functions: kind ? [{ name: 'Admin', menuPath: 'Admin:Enrolments' }] : [], operations: kind ? [adminEnrolmentWriteCapability(kind).operation] : [] } });
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });

describe('lifecycle services and admission', () => {
  it('paginates target classes and drops incomplete legacy references without dropping other campuses', async () => {
    const cap = { menuPath: 'Admin:Classes', operation: 'GET:/api/v1/lms/admin/classes' };
    const admit = async () => ({ status: 'available' as const, access: { displayName: 'Admin', functions: [{ name: cap.menuPath, menuPath: cap.menuPath }], operations: [cap.operation] } });
    const fetch = vi.fn(async (request: Request) => {
      const page = Number(new URL(request.url).searchParams.get('page'));
      return Response.json({ data: page === 1 ? [{ ...cls, campus: null }] : [cls], pagination: { page, pageSize: 100, total: 2, hasMore: page === 1 } });
    });
    const service = createAdminEnrolmentService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer admin' }), fetch }, admit);
    expect(await service.targetClasses()).toEqual({ status: 'available', data: [cls] });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('reads sessions through the approved timetable grant, with a bounded date range and strict date validation', async () => {
    const admit = async () => ({ status: 'available' as const, access: { displayName: 'Admin', functions: [{ name: 'Admin:Timetable', menuPath: 'Admin:Timetable' }], operations: ['GET:/api/v1/lms/admin/sessions'] } });
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: { sessions: [session] } }));
    const service = createAdminEnrolmentService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer admin' }), fetch }, admit);
    expect(await service.sessions('2026-12-07')).toEqual({ status: 'available', data: [session] });
    expect(fetch.mock.calls[0]![0].url).toContain('from=2026-11-22&to=2026-12-22');
    expect(await service.sessions('2026-02-30')).toEqual({ status: 'not-found' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each(lifecycleKinds)('%s validates and sends only its approved operation with the reviewed version', async kind => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ data: kind === 'passwordSetup' ? { passwordSetup: 'failed' } : { enrolment: row(), successor: null, eventIds: [] } }));
    const service = createAdminEnrolmentService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer administrator' }), fetch }, admission(kind));
    expect((await service[kind]({ ...input, ...bodies[kind] })).status).toBe(kind === 'passwordSetup' ? 'password-saved' : 'saved');
    const request = fetch.mock.calls[0]![0];
    expect(request.url).toBe(`${baseUrl}${adminEnrolmentWriteCapability(kind).operation.slice('POST:/api'.length).replace('{enrolmentId}', A)}`);
    expect(await request.json()).toEqual({ data: { expectedUpdatedAt: input.expectedUpdatedAt, requestId: input.requestId, ...bodies[kind] } });
    expect((await service[kind]({ ...input, ...bodies[kind], accountEmail: 'different@example.test' })).status).toBe('invalid');
    expect((await createAdminEnrolmentService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer administrator' }), fetch }, admission())[kind]({ ...input, ...bodies[kind] })).status).toBe('refused');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each(['SELF_ADMINISTRATION_REFUSED', 'CONTACT_BACKLOG_FULL', 'STALE_WRITE', 'TRIAL_NOT_FINISHED', 'PASSWORD_SETUP_UNAVAILABLE', 'PASSWORD_SETUP_THROTTLED'])('reads %s from consumed error and never guesses success', async code => {
    const fetch = vi.fn(async () => Response.json({ error: { details: { code } } }, { status: 409 }));
    expect(await createAdminEnrolmentService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer administrator' }), fetch }, admission('withdraw')).withdraw({ ...input, ...bodies.withdraw })).toEqual({ status: 'conflict', code });
  });
  it('does not issue dependent reads without classes or timetable grants', async () => {
    const fetch = vi.fn();
    const service = createAdminEnrolmentService({ baseUrl, getCredentials: async () => ({ authorization: 'Bearer administrator' }), fetch }, admission('bookTrial'));
    expect(await service.targetClasses()).toEqual({ status: 'refused' });
    expect(await service.sessions()).toEqual({ status: 'refused' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('lifecycle decisions remain explicit', () => {
  it.each([
    ['WAITLIST', ['place', 'bookTrial', 'withdraw', 'passwordSetup']], ['TRIAL', ['completeTrial', 'withdraw', 'passwordSetup']],
    ['PLACEMENT', ['withdraw', 'passwordSetup']], ['ENROLLED', ['transfer', 'withdraw', 'reenrol', 'passwordSetup']],
    ['WITHDRAWN', ['reenrol']], ['TRANSFERRED', ['reenrol']], ['REJECTED', []], ['APPLICANT', []], [null, []],
  ] as const)('%s exposes only source-state actions', (state, actions) => { expect(lifecycleActions(row(state))).toEqual(actions); });
  it('separates transfer period/subject from cross-campus eligibility and re-enrolment', () => {
    const south = { ...cls, documentId: 'b'.repeat(24), campus: ref('b'.repeat(24)) };
    const later = { ...cls, documentId: 'l'.repeat(24), academicPeriod: ref('l'.repeat(24), 'Later term') };
    const source = { ...row('ENROLLED'), lmsClass: ref(cls.documentId) };
    expect(lifecycleClassChoices('transfer', source, [cls, south, later])).toEqual([south]);
    expect(lifecycleClassChoices('reenrol', source, [cls, south, later])).toEqual([later]);
    expect(lifecycleClassChoices('place', row(), [cls, south, later])).toEqual([cls]);
  });
  it('only books future matching sessions; all attendance time states fail closed', () => {
    const now = Date.parse('2026-12-07T00:00:00Z');
    expect(trialChoices(row(), [cls], [session, { ...session, status: 'CANCELLED' }, { ...session, campus: ref(A) }], now)).toEqual([session]);
    const trial = { ...row('TRIAL'), trial: { sessionId: session.documentId, outcome: null } };
    expect(canRecordAttendance(trial, [session], now)).toBe(false);
    expect(canRecordAttendance(trial, [session], Date.parse(session.endsAt))).toBe(true);
    expect(canRecordAttendance(trial, [{ ...session, status: 'CANCELLED' }], Date.parse(session.endsAt))).toBe(false);
    expect(canRecordAttendance(trial, [], Date.parse(session.endsAt))).toBe(false);
  });
  it('renders no actions for review-needed legacy and read-only rejected records', () => {
    const { rerender } = render(<LifecycleControls enrolment={row(null)} options={{ targets: [], sessions: [] }} can={{ withdraw: true, reenrol: true }} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<LifecycleControls enrolment={row('REJECTED')} options={{ targets: [], sessions: [] }} can={{ withdraw: true, reenrol: true }} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('explains a missing dependent grant and keeps withdrawal available', () => {
    render(<LifecycleControls enrolment={row()} options={{ targets: 'unavailable', sessions: 'unavailable' }} can={{ place: true, withdraw: true }} />);
    expect(screen.getByRole('button', { name: 'Place in class' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Withdraw enrolment' })).toBeEnabled();
    expect(screen.getByText(/Class or timetable choices are unavailable/)).toBeVisible();
  });
  it.each(['ATTENDED', 'NO_SHOW', 'CANCELLED'] as const)('confirms trial outcome %s explicitly, keeping place separate', async outcome => {
    send.mockResolvedValue({ status: 'saved', data: { enrolment: row(), successor: null, eventIds: [] } });
    render(<LifecycleControls enrolment={{ ...row('TRIAL'), trial: { sessionId: session.documentId, outcome: null } }}
      options={{ targets: [], sessions: [{ ...session, endsAt: '2020-01-01T00:00:00Z' }] }} can={{ completeTrial: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Record trial outcome' }));
    const dialog = within(screen.getByRole('alertdialog'));
    fireEvent.click(dialog.getByRole('radio', { name: { ATTENDED: 'Attended', NO_SHOW: 'Did not attend', CANCELLED: 'Cancelled' }[outcome] }));
    fireEvent.change(dialog.getByLabelText('Reason for the family'), { target: { value: 'Supervised outcome' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Record trial outcome' }));
    await waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ outcome, reason: 'Supervised outcome', expectedUpdatedAt: row().updatedAt })));
    expect(screen.queryByRole('button', { name: 'Place in class' })).not.toBeInTheDocument();
  });
  it('future trial attendance is disabled but supervised cancellation remains available', () => {
    render(<LifecycleControls enrolment={{ ...row('TRIAL'), trial: { sessionId: session.documentId, outcome: null } }}
      options={{ targets: [], sessions: [{ ...session, endsAt: '2099-01-01T00:00:00Z' }] }} can={{ completeTrial: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Record trial outcome' }));
    expect(screen.getByRole('radio', { name: /^Attended$/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Did not attend' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Cancelled' })).toBeEnabled();
  });
  it.each(['place', 'transfer', 'reenrol'] as const)('%s confirms the exact destination and navigates only after a saved successor', async kind => {
    const target = kind === 'reenrol' ? { ...cls, academicPeriod: ref('l'.repeat(24), 'Later term') } : cls;
    const source = { ...row(kind === 'place' ? 'WAITLIST' : 'ENROLLED'), lmsClass: kind === 'place' ? null : ref('x'.repeat(24)) };
    const successor = kind === 'place' ? null : { ...row('APPLICANT'), documentId: 'n'.repeat(24), predecessorId: A };
    send.mockResolvedValue({ status: 'saved', data: { enrolment: source, successor, eventIds: [] } });
    const title = { place: 'Place in class', transfer: 'Transfer enrolment', reenrol: 'Create re-enrolment' }[kind];
    render(<LifecycleControls enrolment={source} options={{ targets: [target], sessions: [] }} can={{ [kind]: true }} />);
    fireEvent.click(screen.getByRole('button', { name: title }));
    const dialog = within(screen.getByRole('alertdialog'));
    fireEvent.change(dialog.getByRole('combobox'), { target: { value: target.documentId } });
    fireEvent.change(dialog.getByLabelText('Reason for the family'), { target: { value: 'Reviewed destination' } });
    fireEvent.click(dialog.getByRole('button', { name: title }));
    await waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ [kind === 'place' ? 'classId' : 'targetClassId']: target.documentId, reason: 'Reviewed destination' })));
    if (successor) await waitFor(() => expect(push).toHaveBeenCalledWith(`/admin/enrolments/${successor.documentId}`));
    else expect(push).not.toHaveBeenCalled();
  });
  it('unknown password retry preserves exact body and requestId; failed delivery never changes contact', async () => {
    send.mockResolvedValueOnce({ status: 'uncertain' }).mockResolvedValueOnce({ status: 'password-saved', data: { passwordSetup: 'failed' } });
    render(<LifecycleControls enrolment={row()} options={{ targets: [], sessions: [] }} can={{ passwordSetup: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send password setup' }));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.queryByLabelText('Reason for the family')).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Send password setup' }));
    await screen.findByRole('button', { name: 'Retry this change' });
    fireEvent.click(screen.getByRole('button', { name: 'Retry this change' }));
    await screen.findByText('Password setup was not sent. Check the account setup, then try again.');
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    expect(Object.keys(send.mock.calls[0]![0]).sort()).toEqual(['enrolmentId', 'expectedUpdatedAt', 'requestId']);
    expect(push).not.toHaveBeenCalled();
    expect(row().contactPending).toBe(true);
    expect(passwordOutcomeCopy('sent')).toBe('Password setup sent.');
  });
  it.each(['SELF_ADMINISTRATION_REFUSED', 'CONTACT_BACKLOG_FULL', 'STALE_WRITE'])('%s retains the reason and dialog', async code => {
    send.mockResolvedValue({ status: 'conflict', code });
    render(<LifecycleControls enrolment={row()} options={{ targets: [], sessions: [] }} can={{ withdraw: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw enrolment' }));
    const dialog = within(screen.getByRole('alertdialog'));
    fireEvent.change(dialog.getByLabelText('Reason for the family'), { target: { value: 'Keep my draft' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Withdraw enrolment' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(dialog.getByLabelText('Reason for the family')).toHaveValue('Keep my draft');
    expect(refresh).not.toHaveBeenCalled();
  });
});
