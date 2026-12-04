import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { RiskTable, type RiskTableProps } from './risk-table';
import { riskTableColumns } from './risk-table-columns';
import type { ServedScale } from './risk-scale-domain';
import { loadViewsMenu } from './views-menu-loader';
import { presentView, riskTableRowFromRisk, stateFromAddress, viewFromSearchParams, withRoundDefaults, type SavedViewSummary } from './risk-table-view';

/*
 * The risk table's views (18-UI-SPEC §5.1 to §5.3, §7.3, §13; D-07 to D-09; X-59, X-61): the column menu and its filter,
 * the chips, the views menu's owner rules and Undo, the chooser and the resize separator, the Withdrawn filter and the
 * grid's empty states. The saved views' Server Actions are mocked; Strapi's own rules are 18-10's integration tests.
 */

vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('./risk-table-actions', () => ({ saveRiskChangesAction: vi.fn() }));
/* The router replaces the address as Next's does once it has read the page for it (18-16: the address moves through it). */
const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn((href: string) => window.history.replaceState(null, '', href)) }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const actions = vi.hoisted(() => ({
  listSavedViewsAction: vi.fn(),
  createSavedViewAction: vi.fn(),
  updateSavedViewAction: vi.fn(),
  deleteSavedViewAction: vi.fn(),
}));
vi.mock('@/features/saved-views/saved-views-actions', () => actions);
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
Element.prototype.hasPointerCapture ??= function hasPointerCapture() { return false; };
Element.prototype.setPointerCapture ??= function setPointerCapture() {};
Element.prototype.releasePointerCapture ??= function releasePointerCapture() {};

function risk(index: number, overrides: Partial<AnalystRiskDetail> = {}): AnalystRiskDetail {
  return {
    documentId: `risk-${index}`,
    riskNumber: `RSK-000${index}`,
    issueStatement: null,
    riskStatement: `Statement ${index}`,
    riskCategory: 'Access control',
    riskSubCategory: null,
    riskCause: null,
    potentialImpact: null,
    riskType: null,
    riskOwner: null,
    informationSystemImpacted: null,
    informationAssetImpacted: null,
    dataClassification: 'Internal',
    inherentLikelihood: 'Likely',
    highestInherentConsequence: 'Major',
    inherentRating: 'High',
    inherentRatingRationale: null,
    residualLikelihood: 'Possible',
    highestResidualConsequence: 'Moderate',
    residualRating: 'Moderate',
    residualRatingRationale: null,
    controlEffectiveness: null,
    riskVelocity: null,
    identifiedDate: null,
    targetDate: '2026-11-30',
    closureDate: null,
    isExempted: null,
    exemptionReviewDate: null,
    escalationDetails: null,
    comments: null,
    riskCommunicationDate: null,
    treatmentAction: 'Treat',
    treatmentPlan: null,
    treatmentOwner: null,
    treatmentResolveDate: null,
    treatmentStatus: 'Not Started',
    aiProvenance: null,
    withdrawal: null,
    ...overrides,
  };
}

const RISKS = [
  risk(1, { residualRating: 'High', targetDate: '2026-12-15' }),
  risk(2, { residualRating: 'Low', targetDate: '2026-10-01' }),
  risk(3, { residualRating: 'High', targetDate: '2026-11-20' }),
];
const SCALE = {
  likelihoods: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].map((label, index) => ({ label, score: index + 1, description: label })),
  consequences: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((label, index) => ({ label, score: index + 1, descriptions: [] })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 },
    { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 },
    { rating: 'Critical', minScore: 20, maxScore: 25 },
  ],
} as unknown as ServedScale;
const columns = riskTableColumns({ actor: 'analyst', released: false, scale: SCALE });
const offeredKeys = columns.map((column) => column.key);

const samView: SavedViewSummary = {
  id: 'view-sam', name: 'Sam’s ratings', visibility: 'analysts', owner: { documentId: 'sam', displayName: 'Sam Doe' }, mine: false,
  definition: { schemaVersion: 1, columns: [{ key: 'riskNumber' }, { key: 'residualRating' }], sort: [], filters: [] },
};
const ownView: SavedViewSummary = {
  id: 'view-own', name: 'High risks by date', visibility: 'personal', owner: { documentId: 'bob', displayName: 'Bob Doe' }, mine: true,
  definition: { schemaVersion: 1, columns: [{ key: 'riskNumber' }, { key: 'riskStatement' }, { key: 'residualRating' }, { key: 'targetDate' }], sort: [{ key: 'targetDate', direction: 'asc' }], filters: [{ key: 'residualRating', kind: 'oneOf', value: ['High'] }] },
};

function renderTable({ address = '', views = [ownView, samView], rows = RISKS, ...props }: Partial<RiskTableProps> & { address?: string; rows?: AnalystRiskDetail[] } = {}) {
  const parsed = viewFromSearchParams(address, offeredKeys);
  const opened = stateFromAddress(parsed, views ?? [], offeredKeys);
  const initialView = presentView({
    rows: rows.map((row) => riskTableRowFromRisk(row, { scale: SCALE })),
    state: opened.state,
    base: opened.base,
    columns,
    missing: opened.missing,
    keep: parsed.keep,
    addressed: parsed.addressed,
  });
  return render(
    <>
    <Toaster />
    <RiskTable
      assessment={{ documentId: 'assessment-1', assessmentNumber: 'RA-0001' }}
      columns={columns}
      densityUserId="risk-table"
      initialView={initialView}
      mode={{ editable: true, reason: null }}
      riskScale={SCALE}
      rows={rows}
      views={views}
      {...props}
    />
    </>,
  );
}

const grid = () => screen.getByRole('grid', { name: 'Risks' });
const shownNumbers = () => within(grid()).getAllByRole('rowheader').map((cell) => cell.textContent?.trim());

/*
 * The table loads its views menu and, once a view is chosen, its cell editors on demand. The editors' first, cold import
 * (react-day-picker with the whole date-fns barrel, then cmdk) took 4 s of the first view switch alone, and over 20 s under
 * the full parallel run (2026-12-04). Loading them once here keeps that out of every test's own timeout; the table still
 * reaches them through its own loaders.
 */
beforeAll(() => Promise.all([loadViewsMenu(), import('./cell-editors/basic-cell-editors'), import('./cell-editors/picker-cell-editors')]), 120_000);

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/app/review/assessments/assessment-1/risks');
});

/* WR-02 (E-10; §7.1 :442; R15: 18-12 decision 34 and 18-18 decision 5 reversed): while a round is open, Standard keeps Decision. */
describe('Standard during a round (WR-02)', () => {
  const roundOpenView = (address: string, views: SavedViewSummary[]) => {
    const parsed = viewFromSearchParams(address, offeredKeys);
    const opened = withRoundDefaults(stateFromAddress(parsed, views, offeredKeys), true);
    return { ...presentView({ rows: RISKS.map((row) => riskTableRowFromRisk(row, { scale: SCALE })), state: opened.state, base: opened.base, columns, missing: opened.missing, keep: parsed.keep, addressed: parsed.addressed }), roundDefaults: true };
  };
  const decisionHeader = () => within(grid()).queryByRole('columnheader', { name: /^Decision/ });

  it('choosing Standard from the views menu keeps the Decision column', async () => {
    const user = userEvent.setup();
    renderTable({ initialView: roundOpenView('view=view-own', [ownView, samView]) });
    expect(decisionHeader()).toBeNull();
    const menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Standard' }));
    await waitFor(() => expect(viewPill()).toHaveAccessibleName('View: Standard'));
    expect(decisionHeader(), 'Standard dropped Decision during a round').not.toBeNull();
  });

});

/* WR-04 (E-10; §5.2 :400, :401; R15: 18-14 decision 11 reversed): both views show the served executive approver. */
describe('Executive approver in Owners and dates and Acceptance (WR-04)', () => {
  const withApprover = [risk(1, { residualRating: 'High', executiveApprover: { documentId: 'eve', displayName: 'Eve Approver' } } as Partial<AnalystRiskDetail>), risk(2), risk(3)];

  it.each(['Owners and dates', 'Acceptance'])('choosing %s shows the Executive approver column with the served name', async (name) => {
    const user = userEvent.setup();
    renderTable({ rows: withApprover });
    expect(within(grid()).queryByRole('columnheader', { name: /^Executive approver/ })).toBeNull();
    const menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitemradio', { name }));
    await waitFor(() => expect(viewPill()).toHaveAccessibleName(`View: ${name}`));
    const header = within(grid()).getByRole('columnheader', { name: /^Executive approver/ });
    const at = within(grid()).getAllByRole('columnheader').indexOf(header);
    const first = within(grid()).getAllByRole('row').find((row) => within(row).queryByRole('rowheader', { name: /RSK-0001/ }));
    expect(Array.from(first!.children)[at]).toHaveTextContent('Eve Approver');
  });
});

describe('the column menu and its filter (§5.1)', () => {
  it('opens from a header and filters by a checklist, with the chip and Clear filters', async () => {
    const user = userEvent.setup();
    renderTable();
    expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']);
    await user.click(within(grid()).getByRole('button', { name: 'Residual rating' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Filter' }));
    const filter = await screen.findByRole('dialog', { name: 'Residual rating' });
    await user.click(within(filter).getByRole('checkbox', { name: 'High' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0003']));
    expect(screen.getByText('Residual rating: High')).toBeVisible();
    await waitFor(() => expect(window.location.search).toContain('filter=residualRating%3AoneOf%3AHigh'));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']));
  });
});

const viewPill = () => screen.getByRole('button', { name: /^View: / });
const openViews = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(viewPill());
  // Under the full parallel unit run the menu's on-demand load can take longer than the 1 s default, and has taken over
  // 5 s on the macOS host (2026-11-30); 15 s stays inside the 20 s test timeout.
  return screen.findByRole('menu', { name: /^View: / }, { timeout: 15_000 });
};
const savedResponse = (view: SavedViewSummary) => ({ ...view, viewKey: 'assessment-risks', updatedAt: '2026-11-21T00:00:00.000Z' });

describe('the views menu (§5.2; X-59)', () => {
  it('groups the built-in, own and shared views, and offers a shared view of Sam’s only Save as new view', async () => {
    const user = userEvent.setup();
    renderTable({ address: 'view=view-sam' });
    const menu = await openViews(user);
    expect(within(menu).getAllByRole('menuitemradio').map((item) => item.textContent)).toEqual([
      'Standard', 'Treatment plan', 'Ratings review', 'Owners and dates', 'Acceptance', 'High risks by date', 'Sam’s ratingsSam Doe',
    ]);
    expect(within(menu).getByText('Shared by analysts')).toBeVisible();
    const actions = within(menu).getAllByRole('menuitem').map((item) => item.textContent);
    expect(actions).toEqual(['Save as new view']);
  });

  it('offers the owner every action, shows Modified after a filter change and Reset view clears it', async () => {
    const user = userEvent.setup();
    renderTable({ address: 'view=view-own' });
    expect(shownNumbers()).toEqual(['RSK-0003', 'RSK-0001']);
    expect(screen.queryByText('Modified')).toBeNull();
    let menu = await openViews(user);
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Save as new view', 'Rename view', 'Share with analysts', 'Delete view']);
    await user.keyboard('{Escape}');
    await user.click(within(grid()).getByRole('button', { name: 'Sort by Risk number' }));
    await waitFor(() => expect(screen.getByText('Modified')).toBeVisible());
    menu = await openViews(user);
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Update view', 'Save as new view', 'Reset view', 'Rename view', 'Share with analysts', 'Delete view']);
    await user.click(within(menu).getByRole('menuitem', { name: 'Reset view' }));
    await waitFor(() => expect(screen.queryByText('Modified')).toBeNull());
    expect(shownNumbers()).toEqual(['RSK-0003', 'RSK-0001']);
  });

  it('deletes at once with the toast and Undo, which saves the view again', async () => {
    const user = userEvent.setup();
    actions.deleteSavedViewAction.mockResolvedValue({ ok: true, data: null });
    actions.createSavedViewAction.mockResolvedValue({ ok: true, data: savedResponse({ ...ownView, id: 'view-again' }) });
    const { container } = renderTable({ address: 'view=view-own' });
    const menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Delete view' }));
    await waitFor(() => expect(viewPill()).toHaveTextContent('View: Standard'));
    expect(actions.deleteSavedViewAction).toHaveBeenCalledWith({ viewId: 'view-own', context: { ownerName: 'Bob Doe' } });
    expect(await screen.findByText('Deleted view “High risks by date”.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(actions.createSavedViewAction).toHaveBeenCalledWith({
      viewKey: 'assessment-risks', name: 'High risks by date', visibility: 'personal', definition: ownView.definition,
    }));
    const again = await openViews(user);
    expect(within(again).getByRole('menuitemradio', { name: 'High risks by date' })).toBeVisible();
    expect(container).toBeTruthy();
  });

  /* WR-19: an Undo whose send fails in transport says so in X4's retryable line, never an unhandled rejection. */
  it('an Undo of a delete that fails in transport says X4’s retryable line (WR-19)', async () => {
    const user = userEvent.setup();
    actions.deleteSavedViewAction.mockResolvedValue({ ok: true, data: null });
    actions.createSavedViewAction.mockRejectedValue(new Error('network'));
    // An earlier case's toast may still show its Undo: start with none.
    toast.dismiss();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull());
    renderTable({ address: 'view=view-own' });
    const menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Delete view' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('We couldn’t save the view. Try again.', {}, { timeout: 1500 })).toBeVisible();
  });

  it('a removed view reads X4 and the table shows Standard', async () => {
    const user = userEvent.setup();
    actions.updateSavedViewAction.mockResolvedValue({ ok: false, status: 404, message: 'That view is no longer available. Showing Standard.' });
    renderTable({ address: 'view=view-own' });
    const menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Share with analysts' }));
    expect(await screen.findByText('That view is no longer available. Showing Standard.')).toBeVisible();
    await waitFor(() => expect(viewPill()).toHaveTextContent('View: Standard'));
  });

  /* WR-10 (WCAG 2.4.3): a dialog opened from a menu item returns focus to the views pill, never to the page body. */
  it('returns focus to the views pill when Save as new view saves or is closed (WR-10)', async () => {
    const user = userEvent.setup();
    actions.createSavedViewAction.mockResolvedValue({ ok: true, data: savedResponse({ ...ownView, id: 'view-new', name: 'Ratings for Sam' }) });
    renderTable();
    let menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Save as new view' }));
    await screen.findByRole('dialog', { name: 'Save as new view' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Save as new view' })).toBeNull());
    await waitFor(() => expect(viewPill(), 'closing the dialog left focus on the page body').toHaveFocus());
    menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Save as new view' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as new view' });
    await user.type(within(dialog).getByRole('textbox', { name: 'View name' }), 'Ratings for Sam');
    await user.click(within(dialog).getByRole('button', { name: 'Save view' }));
    await waitFor(() => expect(viewPill()).toHaveAccessibleName('View: Ratings for Sam'));
    await waitFor(() => expect(viewPill()).toHaveFocus());
  });

  it('Save as new view refuses a name the analyst already has, and saves a shared view', async () => {
    const user = userEvent.setup();
    actions.createSavedViewAction.mockResolvedValue({ ok: true, data: savedResponse({ ...ownView, id: 'view-new', name: 'Ratings for Sam', visibility: 'analysts' }) });
    renderTable();
    let menu = await openViews(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Save as new view' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as new view' });
    const name = within(dialog).getByRole('textbox', { name: 'View name' });
    await user.type(name, 'high RISKS by date');
    await user.click(within(dialog).getByRole('button', { name: 'Save view' }));
    expect(within(dialog).getByText('You already have a view called “high RISKS by date”.')).toBeVisible();
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(actions.createSavedViewAction).not.toHaveBeenCalled();
    await user.clear(name);
    await user.type(name, 'Ratings for Sam');
    await user.click(within(dialog).getByRole('switch', { name: 'Share with analysts' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save view' }));
    await waitFor(() => expect(viewPill()).toHaveTextContent('View: Ratings for Sam'));
    expect(actions.createSavedViewAction).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ratings for Sam', visibility: 'analysts' }));
    menu = await openViews(user);
    expect(within(menu).getByRole('menuitemradio', { name: 'Ratings for Sam' })).toBeVisible();
  });
});

/*
 * 18-UI-REVIEW U-03 (18-UI-SPEC §2.2's order): the density toggle sits after `Columns` and before `Keyboard shortcuts`, not
 * after the edit actions.
 */
describe('the toolbar order (§2.2; U-03)', () => {
  it('puts the density toggle after Columns and before Keyboard shortcuts', () => {
    renderTable();
    const controls = screen.getByRole('region', { name: 'Risks controls' });
    const names = within(controls).getAllByRole('button').map((button) => button.textContent?.trim() ?? '');
    const columns = names.indexOf('Columns');
    const density = names.findIndex((name) => /^Use (compact|default) density$/.test(name));
    const shortcuts = names.findIndex((name) => name.startsWith('Keyboard shortcuts'));
    expect(columns, 'Columns is in the toolbar').toBeGreaterThanOrEqual(0);
    expect(density, 'the density toggle follows Columns').toBe(columns + 1);
    expect(shortcuts, 'Keyboard shortcuts follows the density toggle').toBe(density + 1);
  });
});

describe('the column chooser and resize (§5.3; X-61)', () => {
  it('moves a column with Move {header} up, keeps Risk number first, and Reset to view restores the view', async () => {
    const user = userEvent.setup();
    renderTable();
    const headers = () => Array.from(grid().querySelectorAll('th[data-header-id]')).map((cell) => cell.getAttribute('data-header-id'));
    expect(headers().slice(0, 3)).toEqual(['riskNumber', 'riskStatement', 'riskType']);
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('button', { name: 'Move Risk type up' }));
    await waitFor(() => expect(headers().slice(0, 3)).toEqual(['riskNumber', 'riskType', 'riskStatement']));
    // Risk number stays first and fixed: the column now after it cannot move above it.
    expect(screen.getByRole('button', { name: 'Move Risk type up' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Modified')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Reset to view' }));
    await waitFor(() => expect(headers().slice(0, 3)).toEqual(['riskNumber', 'riskStatement', 'riskType']));
  });

  it('the resize separator widens by 1rem per ArrowRight, 4rem with Shift, between 6rem and 28rem', async () => {
    const user = userEvent.setup();
    // jsdom lays nothing out, so the view gives the column its starting width (6rem).
    const sized: SavedViewSummary = { ...ownView, id: 'view-sized', definition: { schemaVersion: 1, columns: [{ key: 'riskNumber' }, { key: 'riskStatement', width: 96 }], sort: [], filters: [] } };
    renderTable({ address: 'view=view-sized', views: [sized] });
    const separator = within(grid()).getByRole('separator', { name: 'Resize Risk statement' });
    const width = () => grid().querySelector<HTMLElement>('th[data-header-id="riskStatement"]')?.style.width;
    separator.focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(width()).toBe('112px'));
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(width()).toBe('176px'));
    for (let press = 0; press < 6; press += 1) await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await waitFor(() => expect(width()).toBe('448px'));
    for (let press = 0; press < 30; press += 1) await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(width()).toBe('96px'));
    expect(separator).toHaveAttribute('aria-valuenow', '96');
    expect(screen.queryByText('Modified'), 'back at the view’s own width').toBeNull();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(screen.getByText('Modified')).toBeVisible());
  });

  /* WR-21: a cancelled pointer (a touch scroll, focus lost) ends the drag; a later move resizes nothing. */
  it('a resize drag ends on pointercancel and on lostpointercapture, not only on pointerup (WR-21)', async () => {
    const sized: SavedViewSummary = { ...ownView, id: 'view-sized', definition: { schemaVersion: 1, columns: [{ key: 'riskNumber' }, { key: 'riskStatement', width: 96 }], sort: [], filters: [] } };
    renderTable({ address: 'view=view-sized', views: [sized] });
    const separator = within(grid()).getByRole('separator', { name: 'Resize Risk statement' });
    const width = () => grid().querySelector<HTMLElement>('th[data-header-id="riskStatement"]')?.style.width;
    for (const ending of ['pointercancel', 'lostpointercapture']) {
      fireEvent.pointerDown(separator, { clientX: 0, pointerId: 1 });
      separator.dispatchEvent(new MouseEvent(ending));
      separator.dispatchEvent(new MouseEvent('pointermove', { clientX: 64 }));
      await new Promise((resolve) => { setTimeout(resolve, 20); });
      expect(width(), `a move after ${ending} still resized the column`).toBe('96px');
    }
  });

  it('Alt+ArrowDown on a cell opens its column’s menu, whose Resize moves focus to the separator', async () => {
    const user = userEvent.setup();
    renderTable();
    const cell = within(grid()).getAllByRole('gridcell').find((candidate) => candidate.dataset.columnId === 'riskStatement')!;
    await user.click(cell);
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    const menu = await screen.findByRole('menu', { name: 'Risk statement' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Sort ascending', 'Sort descending', 'Add to sort', 'Filter', 'Hide column', 'Resize Risk statement']);
    await user.click(within(menu).getByRole('menuitem', { name: 'Resize Risk statement' }));
    await waitFor(() => expect(within(grid()).getByRole('separator', { name: 'Resize Risk statement' })).toHaveFocus());
  });
});

describe('Show, withdrawn rows and the grid’s empty states (§7.3, §13; X-27)', () => {
  const withdrawn = risk(4, { residualRating: 'High', withdrawal: { at: '2026-11-20T01:00:00.000Z', by: { documentId: 'bob', displayName: 'Bob Doe' }, reason: 'Duplicate of RSK-0001' } });
  const all = [...RISKS, withdrawn];

  it('Show reads Active ({n}) and Withdrawn ({w}), and withdrawn rows never appear under Active', async () => {
    const user = userEvent.setup();
    renderTable({ rows: all });
    const show = screen.getByRole('radiogroup', { name: 'Show' });
    expect(within(show).getByRole('radio', { name: 'Active (3)' })).toBeChecked();
    expect(within(show).getByRole('radio', { name: 'Withdrawn (1)' })).not.toBeChecked();
    // 18-UI-REVIEW U-01 (Typography: tabular-nums on every count): Show's counts set tabular figures.
    expect(show.closest('.tabular-nums'), 'Show’s counts use tabular figures').not.toBeNull();
    expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']);
    await user.click(within(show).getByRole('radio', { name: 'Withdrawn (1)' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0004']));
    await waitFor(() => expect(window.location.search).toContain('show=withdrawn'));
  });

  it('?show=withdrawn opens a read-only grid with the Status column, and Reinstate is the only act', async () => {
    const user = userEvent.setup();
    renderTable({ rows: all, address: 'show=withdrawn' });
    expect(shownNumbers()).toEqual(['RSK-0004']);
    expect(grid()).toHaveAttribute('aria-readonly', 'true');
    expect(grid().querySelector('th[data-header-id="status"]')).not.toBeNull();
    const status = within(grid()).getAllByRole('gridcell').find((cell) => cell.dataset.columnId === 'status');
    expect(status).toHaveTextContent('Reason: “Duplicate of RSK-0001” · Withdrawn by Bob Doe · 20 Nov 2026');
    expect(screen.queryByRole('button', { name: 'Add row' })).toBeNull();
    await user.click(within(grid()).getAllByRole('gridcell')[0]!);
    await user.keyboard('{Shift>}{ }{/Shift}');
    const bar = await screen.findByRole('region', { name: 'Unsaved changes' });
    await waitFor(() => expect(within(bar).getByRole('button', { name: /^Reinstate/ })).toBeVisible());
    expect(within(bar).queryByRole('button', { name: /^Withdraw/ })).toBeNull();
    expect(within(bar).queryByRole('button', { name: /^Duplicate/ })).toBeNull();
  });

  it('first use reads No risks yet with Add row, and read-only mode offers no action', () => {
    const { unmount } = renderTable({ rows: [] });
    expect(screen.getByRole('heading', { name: 'No risks yet' })).toBeVisible();
    expect(screen.getByText('Add a row, paste from Excel or import a file.')).toBeVisible();
    expect(within(screen.getByRole('heading', { name: 'No risks yet' }).closest('[data-slot="data-table-state"]') as HTMLElement).getByRole('button', { name: 'Add row' })).toBeVisible();
    unmount();
    renderTable({ rows: [], mode: { editable: false, reason: null } });
    expect(screen.getByRole('heading', { name: 'No risks yet' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add row' })).toBeNull();
  });

  it('a filter matching nothing reads No risks match these filters, and Clear filters brings the rows back', async () => {
    const user = userEvent.setup();
    renderTable({ address: 'filter=residualRating:oneOf:Critical' });
    const state = screen.getByRole('heading', { name: 'No risks match these filters' }).closest('[data-slot="data-table-state"]') as HTMLElement;
    await user.click(within(state).getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']));
  });

  it('Withdrawn with none reads No withdrawn risks', () => {
    renderTable({ address: 'show=withdrawn' });
    expect(screen.getByRole('heading', { name: 'No withdrawn risks' })).toBeVisible();
  });
});

/*
 * 18-17 (18-UI-SPEC §1.2; UI-D15, UI-D16; orchestrator amendment 4): a readiness row's `?cell=` opens Risks with that
 * cell active and focus on the caption until the first arrow key enters it; `Review changes`' `changes=1` shows only the
 * rows holding unsaved changes, until the view changes. Their code loads only when the address keeps one of them.
 */
describe('the arrival links: `cell` and `changes=1` (18-17)', () => {
  const cellLine = () => document.querySelector<HTMLElement>('[data-slot="risk-table-cell-line"]')!;
  const cellOf = (riskNumber: string, header: string) => {
    const headers = within(grid()).getAllByRole('columnheader');
    const index = headers.findIndex((candidate) => candidate.textContent?.includes(header));
    const row = within(grid()).getByRole('rowheader', { name: new RegExp(riskNumber) }).closest('tr')!;
    return Array.from(row.children)[index] as HTMLElement;
  };

  it('?cell= makes the cell active, shows it in the cell line, keeps focus on the caption and enters it on the first arrow key', async () => {
    const user = userEvent.setup();
    renderTable({ address: 'cell=RSK-0002.riskStatement' });
    const caption = document.getElementById(grid().getAttribute('aria-labelledby')!)!;
    await waitFor(() => expect(caption).toHaveFocus());
    await waitFor(() => expect(cellLine()).toHaveTextContent('RSK-0002 · Risk statement'));
    // 18-UI-REVIEW U-01 (Typography: tabular-nums on every risk number): the cell line's reference sets tabular figures.
    expect(within(cellLine()).getByText('RSK-0002 · Risk statement')).toHaveClass('tabular-nums');
    await user.keyboard('{ArrowDown}');
    expect(cellOf('RSK-0002', 'Risk statement')).toHaveFocus();
  });

  it('?changes=1 shows only the rows holding unsaved changes, and every row once the view changes, with `changes` gone from the address', async () => {
    const user = userEvent.setup();
    renderTable({ address: 'changes=1' });
    // Nothing is unsaved yet: every row shows.
    expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']);
    await user.click(cellOf('RSK-0003', 'Risk statement'));
    await user.keyboard('{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'Changed statement');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0003']));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Withdrawn (0)' }));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Active (3)' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']));
    expect(window.location.search).not.toContain('changes');
  });

  /* TE-04 (a), (b) (D-12; §1.1, §3.1): the table's change set survives a Show change and a page refresh, in place. */
  it('keeps an unsaved edit, its mark and the bar across Withdrawn and back to Active (TE-04)', async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(cellOf('RSK-0003', 'Risk statement'));
    await user.keyboard('{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'Changed statement');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('1 unsaved change to 1 risk')).toBeInTheDocument());
    await user.click(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Withdrawn (0)' }));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Active (3)' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']));
    expect(cellOf('RSK-0003', 'Risk statement')).toHaveTextContent('Changed statement');
    expect(cellOf('RSK-0003', 'Risk statement')).toHaveAccessibleDescription(/Unsaved change/);
    expect(screen.getByText('1 unsaved change to 1 risk')).toBeInTheDocument();
  });

  it('keeps an unsaved edit and the bar when the page is read again with new rows (TE-04)', async () => {
    const user = userEvent.setup();
    const view = renderTable();
    await user.click(cellOf('RSK-0003', 'Risk statement'));
    await user.keyboard('{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'Changed statement');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('1 unsaved change to 1 risk')).toBeInTheDocument());
    // The refresh serves new row objects with the same stored values.
    const parsed = viewFromSearchParams('', offeredKeys);
    const opened = stateFromAddress(parsed, [ownView, samView], offeredKeys);
    const fresh = RISKS.map((row) => ({ ...row }));
    view.rerender(
      <>
        <Toaster />
        <RiskTable
          assessment={{ documentId: 'assessment-1', assessmentNumber: 'RA-0001' }}
          columns={columns}
          densityUserId="risk-table"
          initialView={presentView({ rows: fresh.map((row) => riskTableRowFromRisk(row, { scale: SCALE })), state: opened.state, base: opened.base, columns, missing: opened.missing, keep: parsed.keep, addressed: parsed.addressed })}
          mode={{ editable: true, reason: null }}
          riskScale={SCALE}
          rows={fresh}
          views={[ownView, samView]}
        />
      </>,
    );
    expect(cellOf('RSK-0003', 'Risk statement')).toHaveTextContent('Changed statement');
    expect(screen.getByText('1 unsaved change to 1 risk')).toBeInTheDocument();
  });

  it('a view the address names is not replaced by the last view used when it keeps `cell` or `changes`', async () => {
    window.localStorage.setItem('csrm:risk-table-view:owner', 'view-sam');
    renderTable({ address: 'changes=1', viewMemoryKey: 'csrm:risk-table-view:owner' });
    // Sam's view shows Residual rating alone; the Standard view the link opened keeps Risk statement.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(within(grid()).getByRole('columnheader', { name: /Risk statement/ })).toBeInTheDocument();
  });
});

/*
 * 18-REVIEW WG-02 and WG-12: under `Show: Withdrawn` the grid is read-only, but the served mode is editable, so the bar's
 * Discard still acts there, and the kept change set follows it (the session stays mounted); and the untouched view's
 * chooser does not read as modified just because Status shows.
 */
describe('Show: Withdrawn and the kept change set (WG-02, WG-12)', () => {
  const withdrawnRisk = risk(4, { residualRating: 'High', withdrawal: { at: '2026-11-20T01:00:00.000Z', by: { documentId: 'bob', displayName: 'Bob Doe' }, reason: 'Duplicate of RSK-0001' } });
  const all = [...RISKS, withdrawnRisk];
  const cell = (riskNumber: string, column: string) =>
    within(grid()).getByRole('rowheader', { name: new RegExp(riskNumber) }).closest('tr')!.querySelector<HTMLElement>(`[data-column-id="${column}"]`)!;

  it('a Discard under Withdrawn stays discarded on return to Active (WG-02)', async () => {
    window.sessionStorage.clear();
    const user = userEvent.setup();
    renderTable({ rows: all, draftOwnerKey: 'owner-bob' });
    await user.click(cell('RSK-0001', 'riskStatement'));
    await user.keyboard('{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'A sharper statement{Enter}');
    await waitFor(() => expect(within(cell('RSK-0001', 'riskStatement')).getByRole('img', { name: 'Unsaved change' })).toBeInTheDocument());

    const show = screen.getByRole('radiogroup', { name: 'Show' });
    await user.click(within(show).getByRole('radio', { name: 'Withdrawn (1)' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0004']));
    await user.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Discard changes' }));
    await user.click(within(show).getByRole('radio', { name: 'Active (3)' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']));
    // Give the session's restore its turn: the discarded edit must not come back.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(within(cell('RSK-0001', 'riskStatement')).queryByRole('img', { name: 'Unsaved change' })).toBeNull();
    expect(cell('RSK-0001', 'riskStatement')).toHaveTextContent('Statement 1');
  });

  it('the untouched view’s chooser offers no Reset to view under Withdrawn (WG-12)', async () => {
    const user = userEvent.setup();
    renderTable({ rows: all, address: 'show=withdrawn' });
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await screen.findAllByRole('button', { name: /^Move .* down$/ });
    expect(screen.queryByRole('button', { name: 'Reset to view' })).toBeNull();
  });
});

/*
 * The grid's starting active cell (D-04; 18-UI-SPEC §2.5). Strapi serves every risk of the assessment, withdrawn ones
 * included, by risk number; Show keeps the withdrawn ones out of the Active list. When a withdrawn risk is served first,
 * the active cell must still be a cell the grid shows, so the arrow keys move from the cell Tab lands on.
 */
describe('the active cell when a withdrawn risk is served first (D-04; §2.5, §7.3)', () => {
  const withdrawnFirst = risk(0, { withdrawal: { at: '2026-11-20T01:00:00.000Z', by: { documentId: 'bob', displayName: 'Bob Doe' }, reason: 'Duplicate of RSK-0001' } });
  const served = [withdrawnFirst, ...RISKS];
  const cellIn = (rowHeader: HTMLElement, column: number) => rowHeader.closest('tr')!.children[column] as HTMLElement;
  /* Tab from the density toggle lands on the grid's one tab stop (jsdom shows the phone cards too, so Tab would stop there). */
  const tabIntoGrid = () => act(() => grid().querySelector<HTMLElement>('[tabindex="0"]')!.focus());

  it('Tab lands on the first shown row, and ArrowRight then ArrowDown move from it', async () => {
    const user = userEvent.setup();
    renderTable({ rows: served });
    expect(shownNumbers()).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']);

    tabIntoGrid();
    const first = within(grid()).getByRole('rowheader', { name: 'RSK-0001' });
    expect(first).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(cellIn(first, 1)).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(cellIn(within(grid()).getByRole('rowheader', { name: 'RSK-0002' }), 1)).toHaveFocus();
  });

  it('after Show moves the active row out of the grid, the arrow keys move from the cell Tab lands on', async () => {
    const user = userEvent.setup();
    renderTable({ rows: [...RISKS, risk(4, { withdrawal: withdrawnFirst.withdrawal }), risk(5, { withdrawal: withdrawnFirst.withdrawal })] });
    await user.click(within(screen.getByRole('radiogroup', { name: 'Show' })).getByRole('radio', { name: 'Withdrawn (2)' }));
    await waitFor(() => expect(shownNumbers()).toEqual(['RSK-0004', 'RSK-0005']));

    tabIntoGrid();
    const first = within(grid()).getByRole('rowheader', { name: 'RSK-0004' });
    expect(first).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(within(grid()).getByRole('rowheader', { name: 'RSK-0005' })).toHaveFocus();
  });
});
