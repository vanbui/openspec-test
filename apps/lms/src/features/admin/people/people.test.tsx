import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const save = vi.fn(), grant = vi.fn(), revoke = vi.fn(), refresh = vi.fn(), detail = vi.fn();
vi.mock('./page-data', () => ({ peopleService: () => ({ detail }), checkPeopleSession: vi.fn(), familyPermissions: async () => ({ family: false, history: false }), peoplePermissions: async () => ({ profile: false, grant: false, revoke: false, self: false }) }));
vi.mock('./actions', () => ({ saveLearnerProfile: (input: unknown) => save(input), grantTutor: (input: unknown) => grant(input), revokeTutor: (input: unknown) => revoke(input) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, replace: vi.fn() }), notFound: () => { throw new Error('document-404'); } }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import PersonPage from '@/app/(protected)/admin/people/[personId]/page';
import EditPersonPage from '@/app/(protected)/admin/people/[personId]/edit/page';
import { PeopleView, PersonView } from './people-view';
import { ProfileForm } from './profile-form';
import { TutorForm } from './tutor-form';
import type { PersonDetail } from './schema';
const id = 'a'.repeat(24), stamp = '2026-12-01T01:00:00.000Z';
const person: PersonDetail = { documentId: id, displayName: `<script>${'Long name '.repeat(30)}</script>`, email: 'person@example.test', accountStatus: 'active', lmsRoles: ['Student'], updatedAt: stamp,
  learnerProfile: { updatedAt: stamp, contactPhone: '0123', daySchoolLevel: 'Y5' } };
const can = { profile: true, grant: true, revoke: true, self: false };
const edit = (value = person) => render(<ProfileForm person={value} back="/admin/people?role=Student&page=2" campuses="unavailable" />);
beforeEach(() => { vi.clearAllMocks(); save.mockResolvedValue({ status: 'saved', data: person }); grant.mockResolvedValue({ status: 'saved', data: person }); revoke.mockResolvedValue({ status: 'saved', data: person }); });
describe('People Overview and forms', () => {
  it.each([PersonPage, EditPersonPage])('refuses a direct person page without rendering stale person data', async page => {
    detail.mockResolvedValue({ status: 'refused' });
    render(await page({ params: Promise.resolve({ personId: id }), searchParams: Promise.resolve({}) }));
    expect(screen.getByText('You don’t have access to this page. Ask the centre to check your access.')).toBeVisible();
    expect(screen.queryByText(person.displayName)).toBeNull();
  });
  it.each([PersonPage, EditPersonPage])('uses the shared document 404 for a missing record', async page => {
    detail.mockResolvedValue({ status: 'not-found' });
    await expect(page({ params: Promise.resolve({ personId: 'invalid' }), searchParams: Promise.resolve({}) })).rejects.toThrow('document-404');
  });
  it('keeps identity read only, escapes names, and preserves validated return state', () => {
    const { container } = render(<PersonView person={person} can={can} back="/admin/people?role=Student&page=2" />);
    expect(screen.getByText(person.displayName)).toBeVisible(); expect(container.querySelector('script')).toBeNull();
    expect(screen.queryByRole('textbox', { name: /^Email$/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Return to People' })).toHaveAttribute('href', '/admin/people?role=Student&page=2');
    expect(screen.getByRole('link', { name: 'Edit learner profile' }).getAttribute('href')).toContain('return=%2Fadmin%2Fpeople');
    expect(screen.getByText('Year 5')).toBeVisible();
  });
  it('handles a missing learner profile without family/history/edit links', () => {
    render(<PersonView person={{ ...person, learnerProfile: null }} can={can} back="/admin/people" />);
    expect(screen.getByText('This person has no learner profile.')).toBeVisible();
    for (const name of ['Edit learner profile', 'Family', 'History']) expect(screen.queryByRole('link', { name: new RegExp(`^${name}$`) })).toBeNull();
  });
  it('explains known self refusal and hides controls without their exact write grant', () => {
    const { rerender } = render(<PersonView person={person} can={{ ...can, self: true }} back="/admin/people" />);
    expect(screen.queryByRole('button', { name: 'Grant Tutor role' })).toBeNull(); expect(screen.queryByRole('link', { name: 'Edit learner profile' })).toBeNull();
    expect(screen.getAllByText(/Ask another authorised centre administrator/).length).toBeGreaterThan(0);
    rerender(<PersonView person={person} can={{ profile: false, grant: false, revoke: false, self: false }} back="/admin/people" />);
    expect(screen.queryByRole('button', { name: /Tutor role/ })).toBeNull(); expect(screen.queryByRole('link', { name: 'Edit learner profile' })).toBeNull();
  });
  it('edits only profile fields, keeps enum values, and saves only on confirmation from the server', async () => {
    edit();
    expect(screen.queryByLabelText('Email', { exact: true })).toBeNull(); expect(screen.getByLabelText('Year level')).toHaveValue('Y5');
    expect(screen.getByText(/Campus choices are unavailable/)).toBeVisible();
    fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save learner profile' }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0]![0]).toMatchObject({ personId: id, expectedUpdatedAt: stamp, profile: { contactPhone: '456', daySchoolLevel: 'Y5' } });
    expect(save.mock.calls[0]![0].profile).not.toHaveProperty('email');
    expect(await screen.findByText('Learner profile saved.')).toBeVisible();
  });
  it('validates field limits, focuses its summary, and does not send invalid input', async () => {
    edit(); fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: 'x'.repeat(41) } }); fireEvent.click(screen.getByRole('button', { name: 'Save learner profile' }));
    expect(await screen.findByText('Check the highlighted fields.')).toBeVisible();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(save).not.toHaveBeenCalled();
  });
  it('retains the entire body/requestId on an unknown profile outcome and blocks alternate edits', async () => {
    save.mockResolvedValueOnce({ status: 'uncertain' }); edit();
    fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '456' } }); fireEvent.click(screen.getByRole('button', { name: 'Save learner profile' }));
    const retry = await screen.findByRole('button', { name: 'Retry this change' }); expect(screen.getByLabelText('Contact phone')).toBeDisabled(); expect(screen.getByLabelText('Contact phone')).toHaveValue('456');
    expect(screen.queryByText('Learner profile saved.')).toBeNull(); fireEvent.click(retry);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2)); expect(save.mock.calls[1]![0]).toEqual(save.mock.calls[0]![0]);
  });
  it('preserves stale profile draft until explicit discard, and guards an ordinary departure', async () => {
    save.mockResolvedValue({ status: 'conflict', code: 'STALE_WRITE' }); edit();
    fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '456' } }); fireEvent.click(screen.getByRole('link', { name: 'Keep profile unchanged' }));
    expect(await screen.findByRole('alertdialog', { name: 'Leave without saving?' })).toBeVisible(); fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save learner profile' })); fireEvent.click(await screen.findByRole('button', { name: 'Reload profile' }));
    expect(await screen.findByRole('button', { name: 'Leave without saving' })).toBeVisible(); expect(screen.getByLabelText('Contact phone')).toHaveValue('456');
    expect(save).toHaveBeenCalledOnce();
  });
  it('clears the actionable form on grant removal without success', async () => {
    save.mockResolvedValue({ status: 'refused' }); edit(); fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '456' } }); fireEvent.click(screen.getByRole('button', { name: 'Save learner profile' }));
    expect(await screen.findByText(/You don’t have access to make this change/)).toBeVisible(); expect(screen.queryByLabelText('Contact phone')).toBeNull(); expect(screen.queryByText('Learner profile saved.')).toBeNull();
  });
  it('requires separate Tutor confirmation and names all assignment detach consequences', async () => {
    render(<TutorForm person={{ ...person, lmsRoles: ['Tutor', 'Parent'] }} canGrant canRevoke />);
    fireEvent.click(screen.getByRole('button', { name: 'Revoke Tutor role' })); const dialog = screen.getByRole('alertdialog', { name: 'Revoke Tutor role' });
    expect(within(dialog).getByText(/all their Tutor class assignments/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke Tutor role' })); expect(await screen.findByText('Enter a reason of 1 to 500 characters.')).toBeVisible(); expect(revoke).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Reason for revoking'), { target: { value: 'Left teaching.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke Tutor role' })); expect(await screen.findByText('Tutor role revoked.')).toBeVisible();
  });
  it('retains unknown Tutor writes, and does not retry a known self refusal', async () => {
    grant.mockResolvedValueOnce({ status: 'uncertain' }).mockResolvedValueOnce({ status: 'conflict', code: 'SELF_ADMINISTRATION_REFUSED' });
    render(<TutorForm person={person} canGrant canRevoke />); fireEvent.click(screen.getByRole('button', { name: 'Grant Tutor role' }));
    const dialog = screen.getByRole('alertdialog'); fireEvent.change(within(dialog).getByLabelText('Reason for granting'), { target: { value: 'Reviewed.' } }); fireEvent.click(within(dialog).getByRole('button', { name: 'Grant Tutor role' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry this change' })); expect(await screen.findByRole('link', { name: 'Return to Admin Home' })).toBeVisible();
    expect(grant.mock.calls[1]![0]).toEqual(grant.mock.calls[0]![0]); expect(screen.queryByRole('button', { name: 'Retry this change' })).toBeNull();
  });
  it('uses the approved exact-email candidate form and keeps a candidate without a detail link', () => {
    const { rerender } = render(<PeopleView query={{ q: 'exact@example.test', role: 'Tutor', page: 1, pageSize: 25 }} page={{ data: [{ ...person, lmsRoles: [] }], pagination: { page: 1, pageSize: 25, total: 1, hasMore: false } }} campuses={[]} can={can} />);
    expect(screen.queryByRole('link', { name: person.displayName })).toBeNull(); expect(screen.getByRole('button', { name: 'Grant Tutor role' })).toBeVisible();
    rerender(<PeopleView query={{ q: 'exact@example.test', role: 'Tutor', page: 1, pageSize: 25 }} page={{ data: [], pagination: { page: 1, pageSize: 25, total: 0, hasMore: false } }} campuses={[]} can={can} />);
    expect(screen.getByText('No eligible account matches that email. Ask the person who manages accounts to check it.')).toBeVisible();
  });
});
