import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const send = vi.fn(), refresh = vi.fn(), familyRead = vi.fn(), historyRead = vi.fn(), detail = vi.fn();
vi.mock('./actions', () => ({ linkGuardian: (value: unknown) => send(value), revokeGuardian: (value: unknown) => send(value), recordConsent: (value: unknown) => send(value) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }), notFound: () => { throw new Error('document-404'); } }));
vi.mock('./page-data', () => ({ peopleService: () => ({ family: familyRead, history: historyRead, detail }), familyPermissions: async () => ({ link: false, consent: false, revoke: false, family: true, history: true }), checkPeopleSession: vi.fn() }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import FamilyPage from '@/app/(protected)/admin/people/[personId]/family/page';
import HistoryPage from '@/app/(protected)/admin/people/[personId]/history/page';
import { FamilyView } from './family-view';
import { HistoryView, SafeEvents } from './history-view';
import { FamilyForm } from './family-forms';
import { familyControls } from './family-model';
import { parseHistoryFilters, historyHref } from './history-query';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { auditEventSchema, type Family, type AuditEvent } from './schema';
const id = 'a'.repeat(24), guardianId = 'b'.repeat(24), stamp = '2026-12-01T01:00:00.000Z';
const student = { documentId: id, displayName: '<script>Learner</script>', email: 'learner@example.test', accountStatus: 'active' as const, lmsRoles: ['Student' as const], updatedAt: stamp };
const family: Family = { student, links: [{ documentId: 'c'.repeat(24), guardian: { ...student, documentId: guardianId, email: 'guardian@example.test', displayName: 'Guardian', lmsRoles: ['Parent'] }, relationship: 'PARENT', status: 'ACTIVE', source: 'CENTRE', linkedAt: stamp, revokedAt: null, updatedAt: stamp }],
  consents: ['AI_MARKING', 'MEDIA', 'COMMUNICATION'].map(kind => ({ kind, status: 'NOT_GIVEN', recordedAt: null, recordedVia: null })) as Family['consents'] };
const event: AuditEvent = { documentId: 'd'.repeat(24), occurredAt: stamp, actor: { documentId: null, displayName: 'Strapi admin #12', role: 'CentreStaff' }, action: 'CONSENT_RECORDED', target: { type: 'event-log', documentId: 'd'.repeat(24), label: '<script>Archived learner</script>' }, student: { documentId: id, displayName: student.displayName }, reason: '<img src=x>paper checked', summary: 'Consent recorded', changes: [{ field: 'consentStatus', before: null, after: 'GIVEN' }], correlationId: null };
const can = { link: true, revoke: true, consent: true };
beforeEach(() => { vi.clearAllMocks(); send.mockResolvedValue({ status: 'saved', data: family }); });
function open(kind: 'link' | 'revoke' | 'consent') {
  render(<FamilyForm kind={kind} family={family} version={stamp} link={family.links[0]} />);
  fireEvent.click(screen.getByRole('button', { name: kind === 'link' ? 'Link a guardian' : kind === 'revoke' ? 'Revoke guardian link' : 'Record consent' }));
  const dialog = within(screen.getByRole('alertdialog'));
  if (kind === 'link') { fireEvent.change(dialog.getByLabelText('Guardian email'), { target: { value: 'guardian@example.test' } }); fireEvent.change(dialog.getByLabelText('Relationship'), { target: { value: 'PARENT' } }); }
  if (kind === 'consent') { expect(dialog.getByRole('radio', { name: 'Give consent' })).not.toBeChecked(); fireEvent.change(dialog.getByLabelText('Consent kind'), { target: { value: 'MEDIA' } }); fireEvent.click(dialog.getByRole('radio', { name: 'Withdraw consent' })); }
  fireEvent.change(dialog.getByLabelText(kind === 'link' ? 'Reason for linking' : kind === 'revoke' ? 'Reason for revoking' : 'Paper verification note'), { target: { value: 'Paper checked' } });
  fireEvent.click(dialog.getByRole('button', { name: /^Review / })); return dialog;
}
describe('Family evidence and confirmation', () => {
  it('separates current consents and revoked evidence, escapes identity and links only admitted history', () => {
    const revoked = { ...family.links[0]!, documentId: 'e'.repeat(24), status: 'REVOKED' as const, revokedAt: stamp };
    const { container } = render(<FamilyView family={{ ...family, links: [...family.links, revoked] }} version={stamp} can={can} back="/admin/people?page=2" history />);
    expect(screen.getByText('Show revoked links')).toBeVisible(); expect(screen.getAllByText('Not recorded')).toHaveLength(3);
    expect(screen.getByText('A Tutor reviews and decides each mark before it is shared.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'View consent history' })).toHaveAttribute('href', expect.stringContaining('eventType=CONSENT_RECORDED'));
    expect(screen.getByRole('link', { name: 'Return to People' })).toHaveAttribute('href', '/admin/people?page=2'); expect(container.querySelector('script')).toBeNull();
  });
  it('has explicit empty and partial-read states and no controls for absent grants', () => {
    render(<FamilyView family={{ ...family, links: [] }} can={{ link: false, revoke: false, consent: false }} back="/admin/people" />);
    expect(screen.getByText('No guardians linked to this learner.')).toBeVisible(); expect(screen.queryByRole('button')).toBeNull(); expect(screen.queryByRole('link', { name: 'History' })).toBeNull();
  });
  it('explains learner and active guardian self refusals independently', () => {
    expect(familyControls(family, { ...can, selfEmail: student.email })).toMatchObject({ linkSelf: true, consentSelf: true });
    expect(familyControls(family, { ...can, selfEmail: family.links[0]!.guardian.email }, family.links[0])).toMatchObject({ linkSelf: false, consentSelf: true, revokeSelf: true });
    render(<FamilyForm kind="revoke" family={family} link={family.links[0]} self />); expect(screen.queryByRole('button')).toBeNull(); expect(screen.getByText(/Ask another authorised/)).toBeVisible();
  });
  it.each(['link', 'revoke', 'consent'] as const)('reviews %s before writing with the correct version and safe fields', async kind => {
    const dialog = open(kind); expect(send).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: kind === 'link' ? 'Link guardian' : kind === 'revoke' ? 'Revoke guardian link' : 'Record consent' }));
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(send.mock.calls[0]![0]).toMatchObject({ expectedUpdatedAt: stamp, reason: 'Paper checked', ...(kind === 'revoke' ? { linkId: family.links[0]!.documentId } : { personId: id }) });
    expect(send.mock.calls[0]![0]).not.toHaveProperty('roles'); expect(await screen.findByText(kind === 'link' ? 'Guardian linked.' : kind === 'revoke' ? 'Guardian link revoked.' : 'Consent recorded.')).toBeVisible();
  });
  it('retries an uncertain consent with exactly the same body, without an optimistic success', async () => {
    send.mockResolvedValueOnce({ status: 'uncertain' }); const dialog = open('consent'); fireEvent.click(dialog.getByRole('button', { name: 'Record consent' }));
    await screen.findByRole('button', { name: 'Retry this change' }); expect(screen.queryByText('Consent recorded.')).toBeNull();
    expect(dialog.getByLabelText('Paper verification note')).toHaveValue('Paper checked');
    fireEvent.click(screen.getByRole('button', { name: 'Retry this change' })); await screen.findByText('Consent recorded.'); expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
  });
  it('retains a stale draft, names family reload, and requires explicit discard', async () => {
    send.mockResolvedValue({ status: 'conflict', code: 'STALE_WRITE' }); const dialog = open('link'); fireEvent.click(dialog.getByRole('button', { name: 'Link guardian' }));
    await screen.findByText("This family's records changed while you were editing. Reload them before trying again.");
    expect(dialog.getByLabelText('Guardian email')).toHaveValue('guardian@example.test'); fireEvent.click(screen.getByRole('button', { name: 'Reload family' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave without saving?' })).toBeVisible(); expect(send).toHaveBeenCalledOnce();
  });
  it.each(['expired', 'refused', 'not-found'])('removes actionable controls after %s', async status => {
    send.mockResolvedValue({ status }); const dialog = open('consent'); fireEvent.click(dialog.getByRole('button', { name: 'Record consent' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Record consent' })).toBeNull()); expect(refresh).toHaveBeenCalled();
  });
  it('starts a fresh request after cancelling a known conflict', async () => {
    send.mockResolvedValueOnce({ status: 'conflict', code: 'PERSON_INELIGIBLE' }); const dialog = open('link'); fireEvent.click(dialog.getByRole('button', { name: 'Link guardian' }));
    await screen.findByText(/No eligible account matches/); fireEvent.click(dialog.getByRole('button', { name: 'Keep guardians unchanged' }));
    fireEvent.click(screen.getByRole('button', { name: 'Link a guardian' })); const next = within(screen.getByRole('alertdialog'));
    fireEvent.change(next.getByLabelText('Guardian email'), { target: { value: 'other@example.test' } }); fireEvent.change(next.getByLabelText('Relationship'), { target: { value: 'GUARDIAN' } }); fireEvent.change(next.getByLabelText('Reason for linking'), { target: { value: 'New evidence' } });
    fireEvent.click(next.getByRole('button', { name: 'Review guardian link' })); expect(next.getByRole('button', { name: 'Link guardian' })).toBeEnabled(); fireEvent.click(next.getByRole('button', { name: 'Link guardian' }));
    await screen.findByText('Guardian linked.'); expect(send.mock.calls[1]![0].requestId).not.toBe(send.mock.calls[0]![0].requestId);
  });
  it('validates before review and focuses the error summary', async () => {
    render(<FamilyForm kind="consent" family={family} version={stamp} />); fireEvent.click(screen.getByRole('button', { name: 'Record consent' })); fireEvent.click(screen.getByRole('button', { name: 'Review consent' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(send).not.toHaveBeenCalled();
  });
});
describe('Safe learner history', () => {
  it('renders only safe scalars, legacy actors, references and retention inside the disclosure', () => {
    const { container } = render(<HistoryView personId={id} back="/admin/people" filters={{ page: 1, pageSize: 25 }} page={{ data: [event], pagination: { page: 1, pageSize: 25, total: 1, hasMore: false } }} />);
    expect(screen.getByText('Strapi admin #12')).toBeVisible(); expect(container.querySelector('script')).toBeNull(); expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(/Record-opening history is kept for 24 months/).closest('details')).not.toHaveAttribute('open');
    fireEvent.click(screen.getByText('Show changes')); expect(screen.getByText(/Before: Not recorded/)).toBeVisible();
    for (const key of ['payload', 'dedupeKey', 'token', 'replayDigest']) expect(auditEventSchema.safeParse({ ...event, [key]: 'private' }).success).toBe(false);
  });
  it('retains related events without claiming the whole transaction is on this page', () => {
    const row = { ...event, correlationId: '12345678-1234-4234-8234-123456789abc' }; render(<SafeEvents events={[row, { ...row, documentId: 'e'.repeat(24), actor: { ...event.actor, displayName: 'System' } }]} />);
    expect(screen.getAllByText(/Related events may also be on other pages/)).toHaveLength(2); expect(screen.getByText('System')).toBeVisible();
  });
  it('uses centre day boundaries and rejects reversed, long, forged and duplicate filters', () => {
    expect(parseHistoryFilters({ from: '2026-12-01', to: '2026-12-01' }).query).toMatchObject({ from: '2026-11-30T13:00:00.000Z', to: '2026-12-01T12:59:59.999Z' });
    expect(parseHistoryFilters({ from: '2026-12-02', to: '2026-12-01' }).error).toBe('Choose an end date on or after the start date.');
    expect(parseHistoryFilters({ from: '2024-01-01', to: '2026-01-01' }).error).toBe('Choose a date range of 366 days or fewer.');
    for (const value of [{ studentId: id }, { eventType: 'FORGED' }, { from: '2026-02-30' }, { page: ['1', '2'] }]) expect(parseHistoryFilters(value).error).toBeTruthy();
    const url = historyHref(id, '/admin/people?page=2', { page: 3, pageSize: 25, eventType: 'CONSENT_RECORDED' }); expect(validatedReturnTo(url)).toBe(url);
    expect(validatedReturnTo(`/admin/people/${id}/family?return=%2Fadmin%2Fpeople`)).toContain('/family');
    expect(validatedReturnTo(`/admin/people/${id}/history?studentId=${guardianId}`)).toBe('/dashboard');
  });
  it.each([FamilyPage, HistoryPage])('refuses direct pages without learner leakage, and preserves document 404', async page => {
    familyRead.mockResolvedValue({ status: 'refused' }); historyRead.mockResolvedValue({ status: 'refused' });
    const props = { params: Promise.resolve({ personId: id }), searchParams: Promise.resolve({}) };
    render(await page(props)); expect(screen.queryByText(student.displayName)).toBeNull(); expect(screen.getByText('You don’t have access to this page. Ask the centre to check your access.')).toBeVisible();
    familyRead.mockResolvedValue({ status: 'not-found' }); historyRead.mockResolvedValue({ status: 'not-found' }); await expect(page(props)).rejects.toThrow('document-404');
  });
});
