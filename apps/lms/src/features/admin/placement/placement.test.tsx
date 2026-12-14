import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const assign = vi.fn(), send = vi.fn(), revoke = vi.fn(), refresh = vi.fn(), getPage = vi.fn(), listRead = vi.fn(), testsRead = vi.fn(), detailRead = vi.fn(), shell = vi.fn(), session = vi.fn();
vi.mock('./actions', () => ({ completePlacement: vi.fn(), assignPlacement: (input: unknown) => assign(input), sendExamLink: (input: unknown) => send(input), revokePlacement: (input: unknown) => revoke(input) }));
vi.mock('./service', () => ({ createPlacementService: () => ({ list: listRead, tests: testsRead }) }));
vi.mock('../enrolments/service', () => ({ createAdminEnrolmentService: () => ({ detail: detailRead }) }));
vi.mock('@/features/access/access-service', () => ({ getShellAccess: () => shell() }));
vi.mock('@/lib/auth/session-adapter', () => ({ currentSession: () => session() }));
vi.mock('./page-data', () => ({ getPlacementPage: (...args: unknown[]) => getPage(...args) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }), redirect: (path: string) => { throw new Error(`redirect:${path}`); }, notFound: () => { throw new Error('document-404'); } }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PlacementForm, consequences } from './assignment-form';
import { PlacementView } from './placement-view';
import PlacementPage from '@/app/(protected)/admin/placement/(list)/page';
import { SELF_REFUSAL, UNCERTAIN } from '../people/reviewed-write';
import { canAssignPlacement, knownSelf, rowControls } from './model';
import { placementCapabilities, STALE_PLACEMENT } from './schema';
import { assignment, assignments, tests, can, enrolment, query, id, stamp, enrolmentId, testId } from './test-data';
import type { PlacementPageModel } from './page-data';
const model = (): PlacementPageModel => ({ assignments: { status: 'available', data: assignments }, enrolment: { status: 'available', data: enrolment }, tests: { status: 'available', data: tests }, can, canComplete: true, self: false });
const lead = { documentId: enrolmentId, updatedAt: stamp, displayName: 'Placement learner' };
beforeEach(() => { vi.clearAllMocks(); assign.mockResolvedValue({ status: 'saved', data: assignment }); send.mockResolvedValue({ status: 'sent', data: { assignmentId: id, delivery: 'not-configured' } }); revoke.mockResolvedValue({ status: 'saved', data: { ...assignment, revokedAt: stamp } }); });
async function openAssign() {
  fireEvent.change(screen.getByRole('combobox', { name: 'Test (required)' }), { target: { value: testId } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Reason (required)' }), { target: { value: 'Reviewed reason' } });
  fireEvent.click(screen.getByRole('button', { name: 'Assign placement test' }));
  return screen.findByRole('alertdialog');
}
it('shows safe assignment state with centre time, context, literal attempt and no token or questions', () => {
  const { container } = render(<PlacementView model={model()} query={query} testPage={1} />);
  expect(screen.getByRole('region', { name: 'Placement assignments' })).toHaveAttribute('tabindex', '0');
  expect(screen.getByText('Second campus · 2027 Term 1 · Year 5 Maths')).toBeVisible();
  expect(screen.getByText('Not started')).toBeVisible(); expect(screen.getByText('Not sent')).toBeVisible();
  expect(screen.getAllByText('<script>Entrance test</script>').length).toBeGreaterThan(0); expect(container.querySelector('script')).toBeNull();
  expect(container.textContent).not.toMatch(/token|questions|score \d|password/i);
  expect(screen.queryByRole('button', { name: 'Complete placement' })).toBeNull();
});
it('shows independent empty list and picker outcomes', () => {
  const data = model(); data.assignments = { status: 'available', data: { ...assignments, data: [] } }; data.tests = { status: 'available', data: { ...tests, data: [] } };
  render(<PlacementView model={data} query={query} testPage={1} />);
  expect(screen.getByText('No placement tests assigned yet.')).toBeVisible(); expect(screen.getByText('No eligible placement tests are available. Ask the centre to check the setup.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Review waitlisted enrolments' })).toBeVisible();
});
it.each(['refused', 'unavailable'] as const)('keeps list/send/revoke available when dependent reads are %s', status => {
  const data = model(); data.tests = status === 'refused' ? { status } : { status, reason: 'service' }; data.can = { ...can, tests: false };
  render(<PlacementView model={data} query={query} testPage={1} />);
  expect(screen.getByRole('table')).toBeVisible(); expect(screen.getByRole('button', { name: 'Send exam link' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Revoke placement' })).toBeVisible(); expect(screen.queryByRole('button', { name: 'Assign placement test' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Retry placement tests' })).toBeVisible();
});
it('preserves enrolment/test context across independent list and picker pages', () => {
  const data = model(); data.assignments = { status: 'available', data: { ...assignments, pagination: { ...assignments.pagination, page: 2, hasMore: true } } }; data.tests = { status: 'available', data: { ...tests, pagination: { ...tests.pagination, page: 3, hasMore: true } } };
  render(<PlacementView model={data} query={{ ...query, testId, page: 2 }} testPage={3} />);
  expect(screen.getByRole('link', { name: 'Next tests' }).getAttribute('href')).toContain(`enrolmentId=${enrolmentId}&testId=${testId}&page=2&testPage=4`);
  expect(screen.getByRole('link', { name: 'Next assignments' }).getAttribute('href')).toContain('page=3&testPage=3');
});
it('does not fabricate a lifecycle link for a legacy assignment', () => {
  const data = model(); data.enrolment = undefined; data.tests = undefined; data.assignments = { status: 'available', data: { ...assignments, data: [{ ...assignment, enrolmentId: null, purpose: 'ENTRANCE' }] } };
  render(<PlacementView model={data} query={{ page: 1, pageSize: 25 }} testPage={1} />);
  expect(screen.queryByRole('link', { name: 'Review enrolment' })).toBeNull();
});
it('hides write controls for revoked rows and send on submitted work', () => {
  const data = model(); data.enrolment = undefined; data.assignments = { status: 'available', data: { ...assignments, data: [{ ...assignment, revokedAt: stamp }] } };
  const { rerender } = render(<PlacementView model={data} query={query} testPage={1} />);
  expect(screen.getByText('Revoked')).toBeVisible(); expect(screen.queryByRole('button', { name: 'Send exam link' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Revoke placement' })).toBeNull();
  data.assignments = { status: 'available', data: { ...assignments, data: [{ ...assignment, attempt: 'SUBMITTED' }] } }; rerender(<PlacementView model={data} query={query} testPage={1} />);
  expect(screen.getByText('Submitted')).toBeVisible(); expect(screen.queryByRole('button', { name: 'Send exam link' })).toBeNull();
});
it('shows known self refusal with no action, while nonself writes remain reviewable', () => {
  render(<PlacementForm kind="send" assignment={assignment} self />); expect(screen.getByRole('alert')).toHaveTextContent(SELF_REFUSAL); expect(screen.queryByRole('button')).toBeNull();
});
it('validates and focuses a summary before opening assignment confirmation', async () => {
  render(<PlacementForm kind="assign" enrolment={lead} tests={tests} />); fireEvent.click(screen.getByRole('button', { name: 'Assign placement test' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(screen.queryByRole('alertdialog')).toBeNull(); expect(assign).not.toHaveBeenCalled();
});
it('assigns only after separate review with the enrolment version and required reason', async () => {
  render(<PlacementForm kind="assign" enrolment={lead} tests={tests} />); const dialog = await openAssign();
  expect(assign).not.toHaveBeenCalled(); expect(dialog).toHaveTextContent(consequences.assign); expect(dialog).toHaveTextContent('Reviewed reason');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Assign placement test' }));
  await screen.findByText('Placement test assigned.'); expect(assign).toHaveBeenCalledWith({ enrolmentId, testId, reason: 'Reviewed reason', expectedUpdatedAt: stamp, requestId: expect.any(String) }); expect(send).not.toHaveBeenCalled();
});
it('retains the exact request, frozen reason/test and identity after an unknown assignment result', async () => {
  assign.mockResolvedValueOnce({ status: 'uncertain' }); render(<PlacementForm kind="assign" enrolment={lead} tests={tests} />); const dialog = await openAssign();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Assign placement test' })); await screen.findByText(UNCERTAIN);
  expect(screen.getByRole('combobox', { name: 'Test (required)', hidden: true })).toBeDisabled();
  expect(within(dialog).getByRole('button', { name: 'Keep placement unchanged' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry this change' })); await screen.findByText('Placement test assigned.');
  expect(assign).toHaveBeenCalledTimes(2); expect(assign.mock.calls[0]![0]).toEqual(assign.mock.calls[1]![0]);
});
it.each(['send', 'revoke'] as const)('requires an independent %s confirmation using the assignment version', async kind => {
  render(<PlacementForm kind={kind} assignment={assignment} />);
  const name = kind === 'send' ? 'Send exam link' : 'Revoke placement';
  if (kind === 'revoke') fireEvent.change(screen.getByRole('textbox', { name: 'Reason (required)' }), { target: { value: 'Reviewed revocation' } });
  fireEvent.click(screen.getByRole('button', { name })); const dialog = await screen.findByRole('alertdialog');
  expect(dialog).toHaveTextContent(consequences[kind]); expect(send).not.toHaveBeenCalled(); expect(revoke).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name }));
  await screen.findByText(kind === 'send' ? 'Simulated send — no email was delivered.' : 'Placement revoked.');
  expect((kind === 'send' ? send : revoke).mock.calls[0]![0]).toEqual({ assignmentId: id, expectedUpdatedAt: stamp, requestId: expect.any(String), ...(kind === 'revoke' ? { reason: 'Reviewed revocation' } : {}) });
  expect(screen.queryByText(/family.*told|learner.*placed/i)).toBeNull();
});
it.each(['STALE_STATE', 'REQUEST_ID_REUSED', 'SELF_ADMINISTRATION_REFUSED'] as const)('requires fresh review for %s and never retries a self refusal', async code => {
  send.mockResolvedValue({ status: 'conflict', code }); render(<PlacementForm kind="send" assignment={assignment} />);
  fireEvent.click(screen.getByRole('button', { name: 'Send exam link' })); fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send exam link' }));
  await screen.findByText(code === 'SELF_ADMINISTRATION_REFUSED' ? SELF_REFUSAL : STALE_PLACEMENT);
  expect(screen.queryByRole('button', { name: 'Retry this change' })).toBeNull(); expect(screen.getByRole('button', { name: 'Send exam link' })).toBeDisabled();
  if (code === 'SELF_ADMINISTRATION_REFUSED') expect(screen.getByRole('link', { name: 'Return to Admin Home' })).toBeVisible();
});
it('treats a refused read as access unavailable, never as empty', () => {
  const data = model(); data.assignments = { status: 'refused' }; render(<PlacementView model={data} query={query} testPage={1} />);
  expect(screen.getByText('Your account does not have access to this page. If you expected access, contact your learning centre.')).toBeVisible(); expect(screen.queryByText('No placement tests assigned yet.')).toBeNull();
});
it('rejects invalid filters before reads and preserves explicit not-found outcomes', async () => {
  await expect(PlacementPage({ searchParams: Promise.resolve({ enrolmentId: 'bad' }) })).rejects.toThrow('document-404'); expect(getPage).not.toHaveBeenCalled();
  for (const failed of ['assignments', 'enrolment', 'tests'] as const) { const data = model(); data[failed] = { status: 'not-found' }; getPage.mockResolvedValue(data);
    await expect(PlacementPage({ searchParams: Promise.resolve({ enrolmentId }) })).rejects.toThrow('document-404'); }
});
it('keeps a confirmed assignment acknowledgment mounted when a refreshed lead moves to Placement', async () => {
  const { rerender } = render(<PlacementForm kind="assign" enrolment={lead} tests={tests} />); const dialog = await openAssign();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Assign placement test' })); await screen.findByText('Placement test assigned.');
  rerender(<PlacementForm kind="assign" enrolment={lead} available={false} />);
  expect(screen.getByText('Placement test assigned.')).toHaveFocus();
});
it('keeps the known-self and eligibility rules outside JSX, without treating them as authorization', () => {
  expect(canAssignPlacement(enrolment)).toBe(true);
  expect(knownSelf(enrolment, ' LEARNER@EXAMPLE.TEST ')).toBe(true); expect(knownSelf(enrolment, 'another@example.test')).toBe(false);
  for (const row of [{ ...enrolment, lifecycleStatus: 'APPLICANT' as const }, { ...enrolment, childHasOwnEmail: false }, { ...enrolment, subjectLevel: null }, { ...enrolment, provisionedUser: null }]) expect(canAssignPlacement(row)).toBe(false);
  expect(rowControls(assignment, can, true, { status: 'available', data: enrolment }).self).toBe(true);
});
it.each(['refused', 'unavailable'] as const)('retains assignments when the enrolment context read is %s', async status => {
  const actual = await vi.importActual<typeof import('./page-data')>('./page-data');
  shell.mockResolvedValue({ status: 'available', access: { displayName: 'Admin', functions: [{ name: 'Placement', menuPath: 'Admin:Placement' }], operations: Object.values(placementCapabilities).map(cap => cap.operation) } });
  session.mockResolvedValue({ email: 'admin@example.test' }); listRead.mockResolvedValue({ status: 'available', data: assignments }); detailRead.mockResolvedValue(status === 'refused' ? { status } : { status, reason: 'network' });
  const data = await actual.getPlacementPage(query, 1);
  expect(data.assignments.status).toBe('available'); expect(testsRead).not.toHaveBeenCalled();
  render(<PlacementView model={data} query={query} testPage={1} />); expect(screen.getByRole('table')).toBeVisible();
  expect(screen.getByText('The enrolment context is unavailable. Assignment needs an enrolment you can review. Existing assignments remain available.')).toBeVisible();
});
it('loads only the stored subject-level test page and retains context on an ended session', async () => {
  const actual = await vi.importActual<typeof import('./page-data')>('./page-data');
  shell.mockResolvedValue({ status: 'available', access: { displayName: 'Admin', functions: [{ name: 'Placement', menuPath: 'Admin:Placement' }], operations: Object.values(placementCapabilities).map(cap => cap.operation) } });
  session.mockResolvedValue({ email: enrolment.contactEmail.toUpperCase() }); listRead.mockResolvedValue({ status: 'available', data: assignments }); detailRead.mockResolvedValue({ status: 'available', data: enrolment }); testsRead.mockResolvedValue({ status: 'available', data: tests });
  const data = await actual.getPlacementPage(query, 3); expect(data.self).toBe(true);
  expect(testsRead).toHaveBeenCalledWith({ subjectLevelId: enrolment.subjectLevel!.documentId, page: 3, pageSize: 25 });
  listRead.mockResolvedValue({ status: 'expired' });
  await expect(actual.getPlacementPage(query, 3)).rejects.toThrow(`redirect:/sign-in?reason=session-ended&returnTo=${encodeURIComponent(`/admin/placement?enrolmentId=${enrolmentId}&testPage=3`)}`);
});

it('shows the row-bound released score and human completion only with its independent grant', () => {
  const data = model(); const row = { ...assignment, attempt: 'SUBMITTED' as const, result: { score: 0, maxScore: 100 as const, submittedAt: stamp } };
  data.assignments = { status: 'available', data: { ...assignments, data: [row] } };
  data.enrolment = { status: 'available', data: { ...enrolment, lifecycleStatus: 'PLACEMENT', placement: { assignmentId: id, attemptStatus: 'SUBMITTED' } } };
  const { rerender } = render(<PlacementView model={data} query={query} testPage={1} />);
  expect(screen.getByText('Score: 0 / 100')).toBeVisible(); expect(screen.getByRole('button', { name: 'Complete placement' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Review enrolment and class decision' })).toHaveAttribute('href', `/admin/enrolments/${enrolmentId}`);
  rerender(<PlacementView model={{ ...data, canComplete: false }} query={query} testPage={1} />);
  expect(screen.queryByRole('button', { name: 'Complete placement' })).toBeNull();
});
