import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Phase 22 (22-23; D-20, D-24, D-25; UI-D13; 22-UI-SPEC §2, §8, §12 AA3, §13): the Admin keeps the team's shared register
 * views in order. The page checks configuration:manage before any read; every act applies at once with Undo, and
 * Strapi's Admin-only Function decides it (22-13). No link opens a view: the register is the analysts'.
 */

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  replace: vi.fn(),
  current: vi.fn(),
  granted: vi.fn(),
  listSharedViews: vi.fn(),
  listActiveSecurityAnalystIds: vi.fn(),
  successToast: vi.fn(),
  toastError: vi.fn(),
  searchActiveUsersAction: vi.fn(),
  transferSharedViewAction: vi.fn(),
  renameSharedViewAction: vi.fn(),
  unshareSharedViewAction: vi.fn(),
  restoreSharedViewSharingAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/admin/shared-views',
  useRouter: () => ({ push: vi.fn(), refresh: mocks.refresh, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(''),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError, dismiss: vi.fn() } }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('@/lib/auth/development-session-adapter', () => ({
  getSessionAdapter: () => ({ current: mocks.current, capabilitiesFor: () => ({ granted: mocks.granted }) }),
}));
vi.mock('@/features/shared-views/shared-views-service', () => ({
  listSharedViews: mocks.listSharedViews,
  listActiveSecurityAnalystIds: mocks.listActiveSecurityAnalystIds,
}));
vi.mock('@/features/assessments/assessment-actions', () => ({ searchActiveUsersAction: mocks.searchActiveUsersAction }));
vi.mock('@/features/shared-views/shared-views-actions', () => ({
  transferSharedViewAction: mocks.transferSharedViewAction,
  renameSharedViewAction: mocks.renameSharedViewAction,
  unshareSharedViewAction: mocks.unshareSharedViewAction,
  restoreSharedViewSharingAction: mocks.restoreSharedViewSharingAction,
}));

import { sharedViewRefusal } from '@/lib/api/refusal-copy';

import { SharedViews } from './shared-views';
import type { SharedView, SharedViewsQuery } from './shared-views-domain';
import { sharedViewListResponseSchema, sharedViewResponseSchema } from './shared-views-schema';
import SharedViewsPage from '../../../app/(app)/app/admin/shared-views/page';

const adminGrants = new Set(['assessment-request:create', 'assessment-request:read', 'reference-data:read', 'reference-data:manage', 'configuration:manage', 'access-review:read']);
const analystGrants = new Set(['assessment-request:create', 'assessment-request:read', 'assessment:review', 'reference-data:read']);

const sam = { documentId: 'sam-id', displayName: 'Sam Analyst', accountStatus: 'inactive' as const, holdsSecurityAnalyst: true };
const bob = { documentId: 'bob-id', displayName: 'Bob Doe' };
const jane = { documentId: 'jane-id', displayName: 'Jane Doe' };

const treatmentFocus: SharedView = {
  id: 'view-treatment',
  viewKey: 'risk-register',
  name: 'Treatment focus',
  owner: sam,
  ownerNeedsReplacing: true,
  sharedAt: '2026-11-02T03:04:00.000Z',
  updatedAt: '2026-11-03T03:04:00.000Z',
};

const legacyView: SharedView = {
  id: 'view-legacy',
  viewKey: 'risk-register',
  name: 'Open High risks',
  owner: { documentId: 'bob-id', displayName: 'Bob Doe', accountStatus: 'active', holdsSecurityAnalyst: true },
  ownerNeedsReplacing: false,
  sharedAt: null,
  updatedAt: '2026-10-20T01:00:00.000Z',
};

const transferredToBob: SharedView = {
  ...treatmentFocus,
  owner: { documentId: 'bob-id', displayName: 'Bob Doe', accountStatus: 'active', holdsSecurityAnalyst: true },
  ownerNeedsReplacing: false,
  updatedAt: '2026-12-12T01:00:00.000Z',
};

const pagination = (total: number) => ({ page: 1, pageSize: 25 as const, pageCount: total ? 1 : 0, total });
const query: SharedViewsQuery = { page: 1, pageSize: 25 };

function renderViews(views: SharedView[] = [treatmentFocus], overrides: Partial<Parameters<typeof SharedViews>[0]> = {}) {
  return render(<SharedViews eligibleOwnerIds={['bob-id']} pagination={pagination(views.length)} query={query} views={views} {...overrides} />);
}

function table() {
  return screen.getByRole('table', { name: 'Shared views' });
}

function row(name: string) {
  return within(table()).getByRole('row', { name: new RegExp(`^${name}`) });
}

/** The pending Server Action, so the optimistic row can be seen before Strapi answers. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => { resolve = settle; });
  return { promise, resolve };
}

async function chooseOwner(name: RegExp) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const input = screen.getByRole('combobox', { name: 'New owner' });
  fireEvent.change(input, { target: { value: 'Do' } });
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  vi.useRealTimers();
  return screen.findByRole('option', { name });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  mocks.current.mockResolvedValue({ subject: 'admin' });
  mocks.granted.mockResolvedValue(adminGrants);
  mocks.listActiveSecurityAnalystIds.mockResolvedValue(['bob-id']);
  mocks.searchActiveUsersAction.mockResolvedValue({ ok: true, data: [bob, jane] });
});

describe('the shared views page (D-20, D-24; 22-UI-SPEC §1.2, §2)', () => {
  it('shows anyone without configuration:manage the configuration permission state and reads nothing', async () => {
    mocks.granted.mockResolvedValue(analystGrants);
    render(await SharedViewsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole('heading', { level: 1, name: 'Shared views' })).toBeInTheDocument();
    expect(screen.getByText('You don’t have permission to change configuration')).toBeInTheDocument();
    expect(screen.getByText('CSRM’s configuration is maintained by the Admin.')).toBeInTheDocument();
    expect(mocks.listSharedViews).not.toHaveBeenCalled();
    expect(mocks.listActiveSecurityAnalystIds).not.toHaveBeenCalled();
  });

  it('shows the same state when Strapi refuses the read', async () => {
    mocks.listSharedViews.mockResolvedValue({ data: null, error: { message: 'x', status: 403 } });
    render(await SharedViewsPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText('You don’t have permission to change configuration')).toBeInTheDocument();
  });

  it('gives the Admin the heading, the description and the table, reading the filter from the address', async () => {
    mocks.listSharedViews.mockResolvedValue({ data: { data: [treatmentFocus], meta: { pagination: pagination(1) } }, error: null });
    render(await SharedViewsPage({ searchParams: Promise.resolve({ owner: 'needs-replacing' }) }));

    expect(mocks.listSharedViews).toHaveBeenCalledWith({ owner: 'needs-replacing', page: 1, pageSize: 25 });
    expect(screen.getByText('Risk register views Security Analysts share with each other. Rename, stop sharing or hand one to a new owner.')).toBeInTheDocument();
    expect(row('Treatment focus')).toBeInTheDocument();
  });
});

describe('the shared views table (22-UI-SPEC §8)', () => {
  it('lists each view with its owner, the owner’s note, Shared and Last changed, and no link to the register', () => {
    renderViews([treatmentFocus, legacyView]);

    const treatment = row('Treatment focus');
    expect(within(treatment).getByText('Sam Analyst')).toBeInTheDocument();
    expect(within(treatment).getByText('Inactive')).toBeInTheDocument();
    expect(within(treatment).getAllByRole('time')[0]).toHaveAttribute('dateTime', treatmentFocus.sharedAt);
    expect(within(row('Open High risks')).getByText(/^Before /)).toBeInTheDocument();
    expect(within(row('Open High risks')).queryByText('Inactive')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/app/risks'))).toHaveLength(0);
  });

  it('notes an active owner who no longer holds the Security Analyst role', () => {
    renderViews([{ ...treatmentFocus, owner: { ...sam, accountStatus: 'active', holdsSecurityAnalyst: false } }]);
    expect(within(row('Treatment focus')).getByText('No longer a Security Analyst')).toBeInTheDocument();
  });

  it('filters to the views whose owner needs replacing through the address', async () => {
    renderViews();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Owner: needs a new owner' }));
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/shared-views?owner=needs-replacing&page=1&pageSize=25', { scroll: false });
  });
});

describe('transferring a shared view (D-20, D-25; 22-UI-SPEC §8; X-40, X-14)', () => {
  it('lists people who are not active Security Analysts as not eligible, transfers at once and undoes it exactly', async () => {
    const pending = deferred<unknown>();
    mocks.transferSharedViewAction.mockReturnValueOnce(pending.promise);
    renderViews();

    await userEvent.click(within(row('Treatment focus')).getByRole('button', { name: 'Transfer Treatment focus' }));
    const dialog = screen.getByRole('dialog', { name: 'Transfer “Treatment focus”' });
    expect(within(dialog).getByRole('combobox', { name: 'New owner' })).toHaveAccessibleDescription('Only an active Security Analyst can own a shared view.');

    const janeOption = await chooseOwner(/^Jane Doe/);
    expect(janeOption).toHaveAttribute('aria-disabled', 'true');
    expect(janeOption).toHaveTextContent('Not an active Security Analyst');
    fireEvent.click(screen.getByRole('option', { name: /^Bob Doe/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Transfer view' }));

    expect(mocks.transferSharedViewAction).toHaveBeenCalledWith({ id: 'view-treatment', ownerId: 'bob-id', expectedUpdatedAt: treatmentFocus.updatedAt });
    expect(within(row('Treatment focus')).getByText('Bob Doe')).toBeInTheDocument();
    expect(within(row('Treatment focus')).queryByText('Inactive')).not.toBeInTheDocument();

    await act(async () => pending.resolve({ ok: true, data: transferredToBob, changeId: 'change-transfer' }));
    expect(mocks.successToast).toHaveBeenCalledWith('Transferred “Treatment focus” to Bob Doe.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));

    mocks.transferSharedViewAction.mockResolvedValueOnce({ ok: true, data: treatmentFocus, changeId: 'change-undo' });
    const undo = mocks.successToast.mock.calls[0]?.[1]?.action as { onClick: (event: unknown) => void };
    await act(async () => undo.onClick({}));
    expect(mocks.transferSharedViewAction).toHaveBeenLastCalledWith({ id: 'view-treatment', ownerId: 'sam-id', undoOf: 'change-transfer' });
    await waitFor(() => expect(within(row('Treatment focus')).getByText('Sam Analyst')).toBeInTheDocument());
  });

  it('puts the row back when the transfer is refused', async () => {
    mocks.transferSharedViewAction.mockResolvedValueOnce({ ok: false, status: 500 });
    renderViews();

    await userEvent.click(within(row('Treatment focus')).getByRole('button', { name: 'Transfer Treatment focus' }));
    fireEvent.click(await chooseOwner(/^Bob Doe/));
    await userEvent.click(screen.getByRole('button', { name: 'Transfer view' }));

    await waitFor(() => expect(within(row('Treatment focus')).getByText('Sam Analyst')).toBeInTheDocument());
    expect(mocks.toastError).toHaveBeenCalled();
    expect(mocks.successToast).not.toHaveBeenCalled();
  });
});

describe('renaming and stopping sharing (D-20, D-25; 22-UI-SPEC §8; X-14)', () => {
  it('renames in the 480px view dialog without the share switch, at once, and Undo renames it back', async () => {
    const renamed = { ...treatmentFocus, name: 'Treatment watch', updatedAt: '2026-12-12T02:00:00.000Z' };
    mocks.renameSharedViewAction.mockResolvedValueOnce({ ok: true, data: renamed, changeId: 'change-rename' });
    renderViews();

    await userEvent.click(within(row('Treatment focus')).getByRole('button', { name: 'Rename Treatment focus' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename view' });
    expect(within(dialog).queryByRole('switch')).not.toBeInTheDocument();
    // 22 review F IN-01: the rename dialog offers Cancel, as the transfer dialog and §4 Forms do.
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    const field = within(dialog).getByRole('textbox', { name: 'View name' });
    expect(field).toHaveValue('Treatment focus');
    await userEvent.clear(field);
    await userEvent.type(field, '  Treatment watch ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save view' }));

    expect(mocks.renameSharedViewAction).toHaveBeenCalledWith({ id: 'view-treatment', name: 'Treatment watch', expectedUpdatedAt: treatmentFocus.updatedAt });
    await waitFor(() => expect(row('Treatment watch')).toBeInTheDocument());
    expect(mocks.successToast).toHaveBeenCalledWith('Renamed the view to “Treatment watch”.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));

    mocks.renameSharedViewAction.mockResolvedValueOnce({ ok: true, data: { ...treatmentFocus, updatedAt: '2026-12-12T03:00:00.000Z' }, changeId: 'change-back' });
    const undo = mocks.successToast.mock.calls[0]?.[1]?.action as { onClick: (event: unknown) => void };
    await act(async () => undo.onClick({}));
    expect(mocks.renameSharedViewAction).toHaveBeenLastCalledWith({ id: 'view-treatment', name: 'Treatment focus', expectedUpdatedAt: renamed.updatedAt });
    await waitFor(() => expect(row('Treatment focus')).toBeInTheDocument());
  });

  it('stops sharing at once, says whose personal view it is again, and Undo restores sharing with the change', async () => {
    mocks.unshareSharedViewAction.mockResolvedValueOnce({ ok: true, data: { ...treatmentFocus, updatedAt: '2026-12-12T02:00:00.000Z' }, changeId: 'change-unshare' });
    renderViews([treatmentFocus, legacyView]);

    await userEvent.click(within(row('Treatment focus')).getByRole('button', { name: 'Stop sharing Treatment focus' }));
    expect(mocks.unshareSharedViewAction).toHaveBeenCalledWith({ id: 'view-treatment', expectedUpdatedAt: treatmentFocus.updatedAt });
    await waitFor(() => expect(within(table()).queryByRole('row', { name: /^Treatment focus/ })).not.toBeInTheDocument());
    expect(mocks.successToast).toHaveBeenCalledWith('Stopped sharing “Treatment focus”. It’s Sam Analyst’s personal view again.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));

    mocks.restoreSharedViewSharingAction.mockResolvedValueOnce({ ok: true, data: treatmentFocus, changeId: 'change-restore' });
    const undo = mocks.successToast.mock.calls[0]?.[1]?.action as { onClick: (event: unknown) => void };
    await act(async () => undo.onClick({}));
    expect(mocks.restoreSharedViewSharingAction).toHaveBeenCalledWith({ id: 'view-treatment', undoOf: 'change-unshare' });
    await waitFor(() => expect(row('Treatment focus')).toBeInTheDocument());
  });
});

describe('refusals (22-UI-SPEC §12 AA3)', () => {
  it('rolls a view that changed meanwhile back and says so with Refresh page', async () => {
    mocks.unshareSharedViewAction.mockResolvedValueOnce({ ok: false, status: 409, reason: 'SHARED_VIEW_CHANGED' });
    renderViews();

    await userEvent.click(within(row('Treatment focus')).getByRole('button', { name: 'Stop sharing Treatment focus' }));
    await waitFor(() => expect(row('Treatment focus')).toBeInTheDocument());
    expect(mocks.toastError).toHaveBeenCalledWith('“Treatment focus” changed since this page loaded. Refresh the page to see it now.', expect.objectContaining({ action: expect.objectContaining({ label: 'Refresh page' }) }));
    const refresh = mocks.toastError.mock.calls[0]?.[1]?.action as { onClick: (event: unknown) => void };
    refresh.onClick({});
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it('reads a gone view (404) the same way', () => {
    expect(sharedViewRefusal({ status: 404 }, { act: 'rename', name: 'Treatment focus' })).toEqual({
      message: '“Treatment focus” changed since this page loaded. Refresh the page to see it now.', kind: 'blocked', refresh: true,
    });
  });

  it('reopens the transfer dialog with the new owner kept and AA3’s field message when Strapi finds them ineligible', async () => {
    mocks.transferSharedViewAction.mockResolvedValueOnce({ ok: false, status: 409, reason: 'VIEW_OWNER_NOT_ELIGIBLE' });
    renderViews();

    await userEvent.click(within(row('Treatment focus')).getByRole('button', { name: 'Transfer Treatment focus' }));
    fireEvent.click(await chooseOwner(/^Bob Doe/));
    await userEvent.click(screen.getByRole('button', { name: 'Transfer view' }));

    const dialog = await screen.findByRole('dialog', { name: 'Transfer “Treatment focus”' });
    expect(within(dialog).getByText('Bob Doe isn’t an active Security Analyst, so they can’t own a shared view. Choose someone else.')).toBeInTheDocument();
    expect(within(dialog).getByText('Selected new owner: Bob Doe')).toBeInTheDocument();
    // The dialog is modal, so the table behind it is hidden from the accessibility tree while it is open.
    const behind = screen.getByRole('table', { name: 'Shared views', hidden: true });
    expect(within(behind).getByRole('row', { name: /^Treatment focus/, hidden: true })).toHaveTextContent('Sam Analyst');
  });

  it('keeps the typed name in the rename dialog when the owner already uses it', async () => {
    mocks.renameSharedViewAction.mockResolvedValueOnce({ ok: false, status: 409, reason: 'SAVED_VIEW_NAME_TAKEN' });
    renderViews();

    await userEvent.click(within(row('Treatment focus')).getByRole('button', { name: 'Rename Treatment focus' }));
    const field = screen.getByRole('textbox', { name: 'View name' });
    await userEvent.clear(field);
    await userEvent.type(field, 'High risks');
    await userEvent.click(screen.getByRole('button', { name: 'Save view' }));

    const dialog = await screen.findByRole('dialog', { name: 'Rename view' });
    expect(within(dialog).getByRole('textbox', { name: 'View name' })).toHaveValue('High risks');
    expect(within(dialog).getByText('Sam Analyst already has a view called “High risks”.')).toBeInTheDocument();
    const behind = screen.getByRole('table', { name: 'Shared views', hidden: true });
    expect(within(behind).getByRole('row', { name: /^Treatment focus/, hidden: true })).toBeInTheDocument();
  });

  /* 22 review UI 7: a failed Undo says what to do next, beside its Try again action. */
  it('says to try again when an Undo fails', () => {
    expect(sharedViewRefusal({ status: 500 }, { act: 'undo', name: 'Treatment focus' })).toEqual({
      message: 'We couldn’t undo the change to “Treatment focus”. Try again.', kind: 'retryable',
    });
  });

  it('puts a view back with Try again when stopping sharing fails otherwise', () => {
    expect(sharedViewRefusal({ status: 500 }, { act: 'stop-sharing', name: 'Treatment focus' })).toEqual({
      message: 'We couldn’t stop sharing “Treatment focus”. It’s back where it was.', kind: 'retryable',
    });
  });
});

describe('states and phones (22-UI-SPEC §8, §13)', () => {
  it('says what to do when no view is shared yet, with no action', () => {
    renderViews([]);
    expect(screen.getByRole('heading', { name: 'No shared views yet' })).toBeInTheDocument();
    expect(screen.getByText('Security Analysts share views from the Risk register. Shared views appear here.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /./ })).not.toBeInTheDocument();
  });

  it('says when no view matches the filter, with Clear filters', async () => {
    render(<SharedViews eligibleOwnerIds={[]} pagination={pagination(0)} query={{ owner: 'needs-replacing', page: 1, pageSize: 25 }} views={[]} />);
    expect(screen.getByRole('heading', { name: 'No shared views match these filters' })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(mocks.replace).toHaveBeenCalledWith('/app/admin/shared-views?page=1&pageSize=25', { scroll: false });
  });

  it('says when the views could not be read, with Try again', async () => {
    render(<SharedViews eligibleOwnerIds={null} pagination={pagination(0)} query={query} state="error" views={null} />);
    expect(screen.getByRole('heading', { name: 'We couldn’t load shared views' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it('gives each view a phone card with its owner line and the three acts as outline pills', () => {
    renderViews();
    const card = within(screen.getByRole('list', { name: 'Shared views' })).getByRole('listitem');
    expect(within(card).getByText('Treatment focus')).toBeInTheDocument();
    expect(within(card).getByText('Inactive')).toBeInTheDocument();
    for (const name of ['Rename Treatment focus', 'Stop sharing Treatment focus', 'Transfer Treatment focus']) {
      expect(within(card).getByRole('button', { name })).toHaveAttribute('data-variant', 'outline');
    }
  });
});

describe('the shared views parsers (SharedViewListResponse, SharedViewResponse)', () => {
  it('reads a page of views and an act’s answer, and refuses a definition or an unknown key', () => {
    const page = { data: [treatmentFocus], meta: { pagination: pagination(1) } };
    expect(sharedViewListResponseSchema.parse(page)).toEqual(page);
    expect(sharedViewResponseSchema.parse({ data: treatmentFocus, meta: { changeId: null } })).toEqual({ data: treatmentFocus, meta: { changeId: null } });
    expect(() => sharedViewResponseSchema.parse({ data: { ...treatmentFocus, definition: {} }, meta: { changeId: null } })).toThrow();
  });
});
