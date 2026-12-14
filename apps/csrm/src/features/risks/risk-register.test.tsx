import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { searchAfterPause } from '@/test/debounced-search';
import { PageHeader } from '@/components/shell/app-shell';
import type { RiskPickerOption, RiskRegisterItem, RiskRegisterPayload, RiskRegisterQuery } from './risk-schema';
import { RiskRegisterTable } from './risk-register';
import { RiskRegisterFilters } from './risk-register-filters';
import { createSavedViewAction, deleteSavedViewAction } from '@/features/saved-views/saved-views-actions';

const replace = vi.fn();
let search = '';

vi.mock('server-only', () => ({}));
/* 20-21 (F-B19): counts the views menu's loads, so a test can prove it loads only when the pill is pressed. */
const menuLoads = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/features/risk-table/views-menu', async (importOriginal) => {
  menuLoads.count += 1;
  return importOriginal();
});
/* 20-21 (F-B19): counts the further filter fields' loads, so a test can prove they load only when More filters opens. */
const moreFilterLoads = vi.hoisted(() => ({ count: 0 }));
vi.mock('./risk-register-more-filters', async (importOriginal) => {
  moreFilterLoads.count += 1;
  return importOriginal();
});
/* X-67: the Division and Business unit suggestion fields ask the values in use through the request's Server Action. */
const suggestRequestFieldValuesAction = vi.hoisted(() => vi.fn(async (): Promise<readonly string[]> => ['Finance', 'Facilities']));
/* 22-30 (D-19): the fields read the Admin's lists through it too; no list (null) is the field as before. */
const loadRequestListsAction = vi.hoisted(() => vi.fn(async (): Promise<readonly unknown[] | null> => null));
vi.mock('@/features/requests/request-actions', () => ({ suggestRequestFieldValuesAction, loadRequestListsAction }));
vi.mock('@/features/saved-views/saved-views-actions', () => ({ createSavedViewAction: vi.fn(), updateSavedViewAction: vi.fn(), deleteSavedViewAction: vi.fn() }));
/* WR-04: the views menu's toasts pass through, recorded, so a test can press the delete's Undo without a Toaster. */
const successToastCalls = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/success-toast', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/components/ui/success-toast')>();
  return { ...original, successToast: (...args: Parameters<typeof original.successToast>) => { successToastCalls(...args); return original.successToast(...args); } };
});
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/risks',
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(search),
}));

const query: RiskRegisterQuery = {
  q: '',
  treatmentStatus: undefined,
  inherentRating: undefined,
  residualRating: undefined,
  riskOwner: undefined,
  treatmentOwner: undefined,
  assessment: undefined,
  system: undefined,
  asset: undefined,
  mitigationStatus: undefined,
  sort: 'targetDate:asc',
  page: 1,
  pageSize: 25,
};

const overdueRisk: RiskRegisterItem = {
  documentId: 'risk-alpha',
  riskNumber: 'RSK-2026-001',
  riskStatement: 'Customer identity data may be disclosed through a compromised service account.',
  inherentRating: 'Critical',
  residualRating: 'High',
  treatmentStatus: 'In Progress',
  treatmentOwner: { documentId: 'user-bob', displayName: 'Bob Doe' },
  targetDate: '2025-09-12',
  treatmentDueState: 'overdue',
  assessment: { documentId: 'assessment-alpha', assessmentNumber: 'RA-2026-001', title: 'Customer portal' },
  accepted: false,
  stage: 'released',
  treatmentAction: 'Treat',
  assessmentType: null,
  division: null,
  businessUnit: null,
  treatmentProgress: 'In Progress',
  resolveDate: '2025-09-12',
  decisionReview: null,
  closedOn: null,
  decision: null,
};

const undatedRisk: RiskRegisterItem = {
  ...overdueRisk,
  documentId: 'risk-beta',
  riskNumber: 'RSK-2026-002',
  riskStatement: null,
  inherentRating: null,
  residualRating: 'Low',
  treatmentStatus: null,
  treatmentOwner: null,
  targetDate: null,
  treatmentDueState: 'no-target-date',
  assessment: { documentId: 'assessment-beta', assessmentNumber: 'RA-2026-002', title: 'Payments review' },
  accepted: false,
  stage: 'under-assessment',
  treatmentAction: null,
};

const selectedLabels: RiskRegisterPayload['meta']['selectedLabels'] = {
  riskOwner: { documentId: 'user-alice', label: 'Alice Analyst' },
  treatmentOwner: { documentId: 'user-bob', label: 'Bob Doe' },
  assessment: { documentId: 'assessment-alpha', label: 'RA-2026-001 · Customer portal' },
  system: { documentId: 'system-portal', label: 'Customer portal' },
  asset: { documentId: 'asset-identity', label: 'Identity records' },
};

const options: {
  owners: readonly RiskPickerOption[];
  assessments: readonly RiskPickerOption[];
  systems: readonly RiskPickerOption[];
  assets: readonly RiskPickerOption[];
  controls: readonly RiskPickerOption[];
  riskTypes: readonly RiskPickerOption[];
} = {
  owners: [{ documentId: 'user-bob', label: 'Bob Doe' }],
  assessments: [{ documentId: 'assessment-alpha', label: 'RA-2026-001 · Customer portal' }],
  systems: [{ documentId: 'system-portal', label: 'Customer portal' }],
  assets: [{ documentId: 'asset-identity', label: 'Identity records' }],
  controls: [{ documentId: 'control-ac1', label: 'AC-1 — Access control policy' }],
  riskTypes: [{ documentId: 'risk-type-exposure', label: 'Internet Exposure' }],
};

function renderRegister(overrides: Partial<React.ComponentProps<typeof RiskRegisterTable>> = {}) {
  return render(
    <>
      <PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." />
      <RiskRegisterTable
        risks={[overdueRisk, undatedRisk]}
        query={query}
        pagination={{ page: 1, pageSize: 25, pageCount: 4, total: 82 }}
        selectedLabels={{}}
        pickerOptions={options}
        densityUserId="Bob Doe"
        {...overrides}
      />
    </>,
  );
}

beforeEach(() => {
  replace.mockReset();
  search = '';
});

/*
 * 20-21 Task 2 (D-22, D-24, D-29; 20-UI-SPEC §6.2; F-B19): the register's further filters. The fields behind More filters
 * and the phone sheet load on demand, so the register's first load gains only their chips; each writes its own parameter.
 */
describe('the register filters on demand (20-21)', () => {
  const optionsOf = (select: HTMLElement) => within(select).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent]);
  const openMoreFilters = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dialog = screen.getByRole('dialog', { name: 'More filters' });
    await within(dialog).findByRole('combobox', { name: 'Assessment type' });
    return dialog;
  };

  it('loads the further fields only when More filters opens', async () => {
    const user = userEvent.setup();
    renderRegister();
    expect(moreFilterLoads.count).toBe(0);
    expect(screen.queryByRole('combobox', { name: 'Assessment type' })).not.toBeInTheDocument();
    await openMoreFilters(user);
    expect(moreFilterLoads.count).toBe(1);
  });

  it('offers Assessment type with Not set, writes it, and shows its chip', async () => {
    const user = userEvent.setup();
    const view = renderRegister();
    const dialog = await openMoreFilters(user);
    const type = within(dialog).getByRole('combobox', { name: 'Assessment type' });
    expect(optionsOf(type)).toEqual([['', 'All'], ['Project', 'Project'], ['BAU', 'BAU'], ['Other', 'Other'], ['none', 'Not set']]);
    await user.selectOptions(type, 'Project');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?assessmentType=Project&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    view.unmount();

    renderRegister({ query: { ...query, assessmentType: 'none' } });
    expect(screen.getByText('Assessment type: Not set')).toBeInTheDocument();
  });

  it('offers Progress and Decision review, each writing its parameter and showing its chip', async () => {
    const user = userEvent.setup();
    const view = renderRegister();
    const dialog = await openMoreFilters(user);
    const progress = within(dialog).getByRole('combobox', { name: 'Progress' });
    expect(optionsOf(progress)).toEqual([['', 'All'], ['Not Started', 'Not started'], ['In Progress', 'In progress'], ['Complete', 'Complete']]);
    await user.selectOptions(progress, 'In progress');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?progress=In+Progress&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    const review = within(dialog).getByRole('combobox', { name: 'Decision review' });
    expect(optionsOf(review)).toEqual([['', 'All'], ['due-soon', 'Due soon'], ['overdue', 'Overdue'], ['not-confirmed', 'Not confirmed'], ['reviewer-missing', 'Reviewer needed'], ['confirmed', 'Confirmed']]);
    await user.selectOptions(review, 'Overdue');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?decisionReview=overdue&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    view.unmount();

    renderRegister({ query: { ...query, progress: 'In Progress', decisionReview: 'overdue', dueState: 'not-tracked' } });
    expect(screen.getByText('Progress: In progress')).toBeInTheDocument();
    expect(screen.getByText('Decision review: Overdue')).toBeInTheDocument();
    expect(screen.getByText('Due state: Not tracked')).toBeInTheDocument();
  });

  it('filters by an exact Division and Business unit through the suggestion fields', async () => {
    const user = userEvent.setup();
    const view = renderRegister();
    const dialog = await openMoreFilters(user);
    const division = within(dialog).getByRole('textbox', { name: 'Division' });
    await user.type(division, 'Finance{Enter}');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?division=Finance&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    expect(within(dialog).getByRole('textbox', { name: 'Business unit' })).toBeInTheDocument();
    view.unmount();

    renderRegister({ query: { ...query, division: 'Finance', businessUnit: 'Payroll' } });
    expect(screen.getByText('Division: Finance')).toBeInTheDocument();
    expect(screen.getByText('Business unit: Payroll')).toBeInTheDocument();
  });

  /* Phase 20 review WA-08 and WA-12: the URL from Division's commit keeps Business unit's focus and text; a chosen value applies at once. */
  it('keeps Business unit’s focus and text when Division’s filter arrives, and applies a chosen value (WA-08, WA-12)', async () => {
    const user = userEvent.setup();
    const view = renderRegister();
    const dialog = await openMoreFilters(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Division' }), 'Finance');
    await user.tab();
    expect(replace).toHaveBeenLastCalledWith('/app/risks?division=Finance&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('Pay');
    // The same tree as renderRegister's, with the URL's new division.
    view.rerender(
      <>
        <PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." />
        <RiskRegisterTable risks={[overdueRisk, undatedRisk]} query={{ ...query, division: 'Finance' }} pagination={{ page: 1, pageSize: 25, pageCount: 4, total: 82 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" />
      </>,
    );
    const businessUnit = within(screen.getByRole('dialog', { name: 'More filters' })).getByRole('textbox', { name: 'Business unit' });
    expect(businessUnit).toHaveFocus();
    expect(businessUnit).toHaveValue('Pay');
    view.unmount();

    replace.mockClear();
    renderRegister();
    const again = await openMoreFilters(user);
    await user.type(within(again).getByRole('textbox', { name: 'Division' }), 'F');
    await user.click(await within(again).findByRole('option', { name: 'Finance' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?division=Finance&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  /* 22-30 (D-19; 22-UI-SPEC §7.4; rulings 26 and 33): the fields offer the Admin's lists, and the address keeps one value. */
  it('offers the Admin’s lists in Division and Business unit, the chosen division’s units first, and keeps one value', async () => {
    const user = userEvent.setup();
    const lists = [
      { id: 'div-tech', label: 'Technology', isActive: true, businessUnits: [{ id: 'bu-plat', label: 'Platforms', isActive: true }, { id: 'bu-main', label: 'Mainframe', isActive: false }] },
      { id: 'div-fin', label: 'Finance', isActive: true, businessUnits: [{ id: 'bu-pay', label: 'Payroll', isActive: true }] },
    ];
    loadRequestListsAction.mockResolvedValue(lists);
    onTestFinished(() => { loadRequestListsAction.mockReset(); loadRequestListsAction.mockResolvedValue(null); });

    const view = renderRegister({ query: { ...query, division: 'Technology' } });
    const dialog = await openMoreFilters(user);
    await user.click(within(dialog).getByRole('textbox', { name: 'Business unit' }));
    const units = await within(dialog).findByRole('listbox', { name: 'Business unit' });
    expect(within(units).getAllByRole('option').map((option) => option.textContent)).toEqual(['Platforms', 'Mainframe (retired)']);
    view.unmount();

    replace.mockClear();
    renderRegister();
    const again = await openMoreFilters(user);
    await user.click(within(again).getByRole('textbox', { name: 'Business unit' }));
    await within(again).findByRole('listbox', { name: 'Business unit' });
    expect(within(within(again).getByRole('group', { name: 'Technology' })).getAllByRole('option').map((option) => option.textContent)).toEqual(['Platforms', 'Mainframe (retired)']);
    expect(within(within(again).getByRole('group', { name: 'Finance' })).getAllByRole('option').map((option) => option.textContent)).toEqual(['Payroll']);
    await user.keyboard('{Escape}');

    await user.click(within(again).getByRole('textbox', { name: 'Division' }));
    const divisions = await within(again).findByRole('listbox', { name: 'Division' });
    await user.click(within(divisions).getByRole('option', { name: 'Technology' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?division=Technology&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  it('picks a Control and a Risk Type, chips naming the control by its number and the type by its name', async () => {
    const user = userEvent.setup();
    const searchRelations = vi.fn(async ({ kind }: { kind: string; search: string }) => ({
      ok: true as const,
      data: kind === 'controls' ? [{ documentId: 'control-ac2', label: 'AC-2 — Account management' }] : [{ documentId: 'risk-type-misuse', label: 'Insider Misuse' }],
    }));
    const view = renderRegister({ searchRelations });
    const dialog = await openMoreFilters(user);
    await user.type(within(dialog).getByRole('combobox', { name: 'Control' }), 'AC');
    await user.click(await screen.findByRole('option', { name: 'AC-2 — Account management' }));
    expect(searchRelations).toHaveBeenCalledWith({ kind: 'controls', search: 'AC' });
    expect(replace).toHaveBeenLastCalledWith('/app/risks?control=control-ac2&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.type(within(dialog).getByRole('combobox', { name: 'Risk Type' }), 'Ins');
    await user.click(await screen.findByRole('option', { name: 'Insider Misuse' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?riskType=risk-type-misuse&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    view.unmount();

    renderRegister({ query: { ...query, control: 'control-ac1', riskType: 'risk-type-exposure' } });
    expect(screen.getByText('Control: AC-1')).toBeInTheDocument();
    expect(screen.getByText('Risk Type: Internet Exposure')).toBeInTheDocument();
  });

  it('offers the further fields in the phone sheet, and Clear filters clears them with the rest', async () => {
    const user = userEvent.setup();
    renderRegister({ query: { ...query, assessmentType: 'BAU', progress: 'Complete' } });
    await user.click(screen.getByRole('button', { name: 'Filters (2)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(await within(sheet).findByRole('combobox', { name: 'Assessment type' })).toHaveValue('BAU');
    for (const name of ['Progress', 'Decision review', 'Control', 'Risk Type']) expect(within(sheet).getByRole('combobox', { name })).toBeInTheDocument();
    for (const name of ['Division', 'Business unit']) expect(within(sheet).getByRole('textbox', { name })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });
});

/*
 * 21-13 Task 3 (D-03 item 5; 21-UI-SPEC §6; F-W2): the position and exception filters in More filters and the phone
 * sheet. A position's options are All, the served scale's labels (the register's meta.scale) lowest score first, and Not
 * on the scale for a missing or off-scale value alike; Exception offers All and With an exception. Each writes its own
 * parameter and shows its chip, and Clear filters clears all five.
 */
describe('the register’s position and exception filters (21-13)', () => {
  const scale = {
    likelihoods: [{ label: 'Likely', score: 4 }, { label: 'Rare', score: 1 }, { label: 'Possible', score: 3 }],
    consequences: [{ label: 'Severe', score: 5 }, { label: 'Minor', score: 2 }],
  };
  const scaled = { ...options, scale };
  const optionsOf = (select: HTMLElement) => within(select).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent]);
  const likelihoods = [['', 'All'], ['Rare', 'Rare'], ['Possible', 'Possible'], ['Likely', 'Likely'], ['not-on-scale', 'Not on the scale']];
  const consequences = [['', 'All'], ['Minor', 'Minor'], ['Severe', 'Severe'], ['not-on-scale', 'Not on the scale']];
  const openMoreFilters = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dialog = screen.getByRole('dialog', { name: 'More filters' });
    await within(dialog).findByRole('combobox', { name: 'Residual consequence' });
    return dialog;
  };

  it('offers the four positions from the served scale and Exception in More filters, each writing its parameter', async () => {
    const user = userEvent.setup();
    renderRegister({ pickerOptions: scaled });
    const dialog = await openMoreFilters(user);
    expect(optionsOf(within(dialog).getByRole('combobox', { name: 'Inherent likelihood' }))).toEqual(likelihoods);
    expect(optionsOf(within(dialog).getByRole('combobox', { name: 'Inherent consequence' }))).toEqual(consequences);
    expect(optionsOf(within(dialog).getByRole('combobox', { name: 'Residual likelihood' }))).toEqual(likelihoods);
    expect(optionsOf(within(dialog).getByRole('combobox', { name: 'Residual consequence' }))).toEqual(consequences);
    const exception = within(dialog).getByRole('combobox', { name: 'Exception' });
    expect(optionsOf(exception)).toEqual([['', 'All'], ['yes', 'With an exception']]);

    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Residual likelihood' }), 'Likely');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?residualLikelihood=Likely&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Inherent consequence' }), 'Not on the scale');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?inherentConsequence=not-on-scale&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.selectOptions(exception, 'With an exception');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?exception=yes&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  it('offers Not on the scale alone while the scale is not served', async () => {
    const user = userEvent.setup();
    renderRegister();
    const dialog = await openMoreFilters(user);
    for (const name of ['Inherent likelihood', 'Inherent consequence', 'Residual likelihood', 'Residual consequence']) {
      expect(optionsOf(within(dialog).getByRole('combobox', { name }))).toEqual([['', 'All'], ['not-on-scale', 'Not on the scale']]);
    }
  });

  it('shows each filter’s chip in the table’s words', () => {
    renderRegister({ pickerOptions: scaled, query: { ...query, residualLikelihood: 'Likely', inherentConsequence: 'not-on-scale', exception: 'yes' } });
    expect(screen.getByText('Residual likelihood: Likely')).toBeInTheDocument();
    expect(screen.getByText('Inherent consequence: Not on the scale')).toBeInTheDocument();
    expect(screen.getByText('Exception: With an exception')).toBeInTheDocument();
  });

  it('lists the same fields in the phone sheet, and Clear filters clears all five', async () => {
    const user = userEvent.setup();
    renderRegister({ pickerOptions: scaled, query: { ...query, inherentLikelihood: 'Rare', inherentConsequence: 'Minor', residualLikelihood: 'Likely', residualConsequence: 'not-on-scale', exception: 'yes' } });
    await user.click(screen.getByRole('button', { name: 'Filters (5)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(await within(sheet).findByRole('combobox', { name: 'Inherent likelihood' })).toHaveValue('Rare');
    expect(within(sheet).getByRole('combobox', { name: 'Inherent consequence' })).toHaveValue('Minor');
    expect(within(sheet).getByRole('combobox', { name: 'Residual likelihood' })).toHaveValue('Likely');
    expect(within(sheet).getByRole('combobox', { name: 'Residual consequence' })).toHaveValue('not-on-scale');
    expect(within(sheet).getByRole('combobox', { name: 'Exception' })).toHaveValue('yes');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });
});

describe('RiskRegisterTable', () => {
  /* The further fields load on demand (20-21): load them once, so the cases below find them as soon as More filters opens. */
  beforeAll(async () => {
    const view = render(<RiskRegisterFilters activeCount={0} disabled={false} onChange={vi.fn()} pickerOptions={options} query={query} />);
    fireEvent.click(screen.getByRole('button', { name: 'More filters' }));
    await screen.findByRole('combobox', { name: 'Due state' });
    view.unmount();
  });

  it('renders the honest responsive register contract with Standard’s eight sortable columns, Assessment type offered but off (20-21; P20-E6)', () => {
    renderRegister();

    expect(screen.getByRole('heading', { level: 1, name: 'Risk register' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Risk Register results' })).toBeInTheDocument();
    expect(screen.getByText('82 results')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 4')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveValue('25');

    for (const name of ['Risk number', 'Statement', 'Inherent rating', 'Residual rating', 'Treatment status', 'Treatment owner', 'Target date', 'Related assessment']) {
      expect(screen.getByRole('columnheader', { name })).toHaveAttribute('aria-sort');
      expect(screen.getByRole('button', { name: `Sort by ${name}` })).toBeInTheDocument();
    }
    // P20-E6: Standard keeps Phase 11's eight columns, so the pinned print check holds; the type is one click away in Columns.
    expect(screen.getAllByRole('columnheader')).toHaveLength(8);
    expect(screen.queryByRole('columnheader', { name: 'Assessment type' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Target date' })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getAllByLabelText('Severity: critical (4 of 4)')).not.toHaveLength(0);
    expect(screen.getAllByLabelText('Severity: high (3 of 4)')).not.toHaveLength(0);
    expect(screen.getAllByText('12 Sept 2025')).not.toHaveLength(0);
    expect(screen.getAllByText('Overdue')).not.toHaveLength(0);
    expect(screen.getAllByText('No target date')).not.toHaveLength(0);
    expect(screen.getAllByText('Unassigned')).not.toHaveLength(0);
    expect(screen.getAllByText('Not provided')).not.toHaveLength(0);

    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    expect(mobile).not.toBeNull();
    if (!mobile) throw new Error('Mobile Risk Register surface is missing.');
    expect(within(mobile).getByRole('link', { name: 'RSK-2026-001' })).toHaveAttribute('href', '/app/risks/risk-alpha');
    expect(within(mobile).getByRole('link', { name: 'RA-2026-001' })).toHaveAttribute('href', '/app/review/assessments/assessment-alpha');
    expect(within(mobile).getByRole('link', { name: 'RSK-2026-001' }).closest('article')).not.toHaveAttribute('href');
  });

  it('lays the desktop filters out in two rows up to 1279px and one row of four tracks from 1280px, labels on one line (D-28)', () => {
    renderRegister();

    const search = screen.getByRole('searchbox', { name: 'Search Risks' });
    expect(search).toHaveAttribute('name', 'q');
    const form = search.closest('form') as HTMLElement;
    const grid = form.parentElement as HTMLElement;

    // md to lg: the search form alone on the first row, the three selects on the next; xl: one row.
    expect(grid).toHaveClass('hidden', 'gap-3', 'md:grid', 'md:grid-cols-3', 'xl:grid-cols-[2fr_1fr_1fr_1fr]');
    expect(grid.className).not.toMatch(/\blg:grid-cols-/);
    expect(form).toHaveClass('md:col-span-3', 'xl:col-span-1');
    expect(form.className).not.toMatch(/\blg:col-span-/);

    const labels = [
      search.closest('label'),
      ...['Treatment status', 'Inherent rating', 'Residual rating'].map((name) => screen.getByRole('combobox', { name }).closest('label')),
    ];
    expect(labels.map((label) => label?.firstChild?.textContent?.trim())).toEqual(['Search Risks', 'Treatment status', 'Inherent rating', 'Residual rating']);
    for (const label of labels) expect(label).toHaveClass('whitespace-nowrap');
  });

  it('wraps the statement within its bounds and clamps it to two lines in the table and three on cards (D-28, X-3)', () => {
    renderRegister();

    const statement = overdueRisk.riskStatement as string;
    const table = screen.getByRole('table', { name: 'Risk Register results' });
    const link = within(table).getByRole('link', { name: statement });
    // The clamp is visual: the whole statement stays in the DOM and the link opens the record.
    expect(link).toHaveTextContent(statement);
    expect(link).toHaveClass('line-clamp-2');
    expect(link).toHaveAttribute('href', '/app/risks/risk-alpha');
    expect(link.closest('td')).toHaveClass('whitespace-normal', 'min-w-56', 'max-w-md');
    expect(screen.getByRole('columnheader', { name: 'Statement' })).not.toHaveClass('whitespace-normal');
    expect(within(table).getByRole('link', { name: 'RSK-2026-001' }).closest('td')).not.toHaveClass('whitespace-normal');

    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]') as HTMLElement;
    expect(within(mobile).getByText(statement)).toHaveClass('line-clamp-3');

    // The register no longer opts into a permanent region: in jsdom the table fits, so there is none.
    expect(screen.queryByRole('region', { name: 'Risk Register results, scrolls horizontally' })).not.toBeInTheDocument();
  });

  it('shows the Overdue marker exactly when the server says the treatment is overdue', () => {
    /*
     * The register renders the server's treatmentDueState and never compares
     * dates itself (D-04, D-26): a Complete or closed Risk with a past target
     * date is not overdue, a due-soon Risk carries no marker, and an overdue
     * state is shown whatever the browser's own clock says.
     */
    const completeRisk: RiskRegisterItem = {
      ...overdueRisk, documentId: 'risk-complete', riskNumber: 'RSK-2026-010',
      treatmentStatus: 'Complete', targetDate: '2025-09-12', treatmentDueState: 'complete-or-closed',
    };
    const closedRisk: RiskRegisterItem = {
      ...overdueRisk, documentId: 'risk-closed', riskNumber: 'RSK-2026-011',
      treatmentStatus: 'In Progress', targetDate: '2025-09-12', treatmentDueState: 'complete-or-closed',
    };
    const dueSoonRisk: RiskRegisterItem = {
      ...overdueRisk, documentId: 'risk-due-soon', riskNumber: 'RSK-2026-012',
      targetDate: '2099-01-10', treatmentDueState: 'due-soon',
    };
    const laterRisk: RiskRegisterItem = {
      ...overdueRisk, documentId: 'risk-later', riskNumber: 'RSK-2026-013',
      targetDate: '2099-06-30', treatmentDueState: 'later',
    };
    const serverOverdueRisk: RiskRegisterItem = {
      ...overdueRisk, documentId: 'risk-server-overdue', riskNumber: 'RSK-2026-014',
      targetDate: '2099-03-01', treatmentDueState: 'overdue',
    };
    renderRegister({ risks: [overdueRisk, completeRisk, closedRisk, dueSoonRisk, laterRisk, serverOverdueRisk, undatedRisk] });

    const table = screen.getByRole('table', { name: 'Risk Register results' });
    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    if (!mobile) throw new Error('Mobile Risk Register surface is missing.');
    const desktopRow = (riskNumber: string) => within(table).getByRole('row', { name: new RegExp(riskNumber) });
    const mobileCard = (riskNumber: string) => {
      const card = within(mobile).getByRole('link', { name: riskNumber }).closest('article');
      if (!card) throw new Error(`Mobile card for ${riskNumber} is missing.`);
      return card as HTMLElement;
    };
    for (const [riskNumber, marked] of [
      ['RSK-2026-001', true],
      ['RSK-2026-010', false],
      ['RSK-2026-011', false],
      ['RSK-2026-012', false],
      ['RSK-2026-013', false],
      ['RSK-2026-014', true],
      ['RSK-2026-002', false],
    ] as const) {
      for (const [surface, container] of [['desktop', desktopRow(riskNumber)], ['mobile', mobileCard(riskNumber)]] as const) {
        const markers = within(container).queryAllByText('Overdue', { exact: true });
        expect(markers, `${riskNumber} ${surface} marker`).toHaveLength(marked ? 1 : 0);
        // The marker is never colour alone: it carries its icon beside the word.
        if (marked) expect(markers[0]?.querySelector('svg'), `${riskNumber} ${surface} marker icon`).not.toBeNull();
      }
    }
  });

  it('draws the overdue marker in the urgency presentation, never the High severity triangle (UI-D13)', () => {
    renderRegister({ risks: [overdueRisk, undatedRisk] });

    const table = screen.getByRole('table', { name: 'Risk Register results' });
    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    if (!mobile) throw new Error('Mobile Risk Register surface is missing.');
    const surfaces = [
      ['desktop', within(table).getByRole('row', { name: /RSK-2026-001/ })],
      ['mobile', within(mobile).getByRole('link', { name: 'RSK-2026-001' }).closest('article') as HTMLElement],
    ] as const;
    for (const [surface, container] of surfaces) {
      const marker = within(container).getByText('Overdue', { exact: true });
      // The dense urgency form: the danger fg colour, the CalendarX2 icon and a hidden prefix.
      expect(marker, `${surface} marker colour`).toHaveClass('text-destructive');
      expect(marker.querySelectorAll('svg'), `${surface} marker icon count`).toHaveLength(1);
      expect(marker.querySelector('svg'), `${surface} marker icon`).toHaveClass('lucide-calendar-x-2');
      expect(marker.parentElement, `${surface} marker prefix`).toHaveTextContent('Urgency: Overdue');
      expect(marker.closest('[data-slot="alert-urgency"]'), `${surface} marker slot`).toHaveAttribute('data-urgency', 'overdue');
      // No severity triangle beside the target date: urgency is a status, not a severity.
      const targetDate = within(container).getByText('12 Sept 2025').parentElement as HTMLElement;
      expect(targetDate.querySelector('.lucide-triangle-alert'), `${surface} severity triangle`).toBeNull();
      expect(targetDate.querySelector('.text-warning'), `${surface} warning tone`).toBeNull();
    }
  });

  it('shows every treatment status through the shared tinted badge, Overdue as a clock and never a triangle', () => {
    const treatmentRisk = (riskNumber: string, treatmentStatus: RiskRegisterItem['treatmentStatus'], treatmentDueState: RiskRegisterItem['treatmentDueState']): RiskRegisterItem => ({
      ...overdueRisk, documentId: `risk-${riskNumber}`, riskNumber, treatmentStatus, treatmentDueState,
    });
    renderRegister({
      risks: [
        treatmentRisk('RSK-2026-020', 'Not Started', 'later'),
        treatmentRisk('RSK-2026-021', 'In Progress', 'later'),
        treatmentRisk('RSK-2026-022', 'Overdue', 'overdue'),
        treatmentRisk('RSK-2026-023', 'Complete', 'complete-or-closed'),
        undatedRisk,
      ],
    });

    const table = screen.getByRole('table', { name: 'Risk Register results' });
    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    if (!mobile) throw new Error('Mobile Risk Register surface is missing.');
    for (const [riskNumber, label, tone] of [
      ['RSK-2026-020', 'Not started', 'neutral'],
      ['RSK-2026-021', 'In progress', 'info'],
      ['RSK-2026-022', 'Overdue', 'danger'],
      ['RSK-2026-023', 'Complete', 'success'],
    ] as const) {
      const surfaces = [
        ['desktop', within(table).getByRole('row', { name: new RegExp(riskNumber) })],
        ['mobile', within(mobile).getByRole('link', { name: riskNumber }).closest('article') as HTMLElement],
      ] as const;
      for (const [surface, container] of surfaces) {
        // Rating badges carry no tone; the one toned badge in a row or card is its treatment status.
        const badges = container.querySelectorAll<HTMLElement>('[data-slot="badge"][data-tone]');
        expect(badges, `${riskNumber} ${surface} status badge`).toHaveLength(1);
        const badge = badges[0];
        expect(badge, `${riskNumber} ${surface}`).toHaveTextContent(new RegExp(`^${label}$`));
        expect(badge, `${riskNumber} ${surface} tone`).toHaveAttribute('data-tone', tone);
        expect(badge, `${riskNumber} ${surface} variant`).toHaveAttribute('data-variant', tone === 'neutral' ? 'outline' : tone);
        if (tone === 'neutral') expect(badge, `${riskNumber} ${surface} neutral tint`).toHaveClass('bg-surface-muted', 'text-foreground-secondary');
        expect(badge.querySelectorAll('svg'), `${riskNumber} ${surface} icon`).toHaveLength(1);
        expect(badge.querySelector('.lucide-triangle-alert'), `${riskNumber} ${surface} severity triangle`).toBeNull();
      }
    }
    // Overdue is a clock; its target-date urgency marker beside it stays a separate fact.
    const overdueRow = within(table).getByRole('row', { name: /RSK-2026-022/ });
    expect(overdueRow.querySelector('[data-slot="badge"][data-tone="danger"] svg')).toHaveClass('lucide-clock-alert');
    expect(overdueRow.querySelector('[data-slot="alert-urgency"]')).toHaveAttribute('data-urgency', 'overdue');

    // A Risk with no recorded treatment status says so in plain text, with no badge.
    for (const container of [within(table).getByRole('row', { name: /RSK-2026-002/ }), within(mobile).getByRole('link', { name: 'RSK-2026-002' }).closest('article') as HTMLElement]) {
      expect(container.querySelector('[data-slot="badge"][data-tone]')).toBeNull();
      expect(within(container).getAllByText('Not provided').length).toBeGreaterThan(0);
    }
  });

  it('writes canonical search, filter, sort, page-size and paging state with replace', async () => {
    const user = userEvent.setup();
    search = 'q=portal&treatmentStatus=In%20Progress&sort=targetDate%3Aasc&page=3&pageSize=25';
    renderRegister({ query: { ...query, q: 'portal', treatmentStatus: 'In Progress', page: 3 }, pagination: { page: 3, pageSize: 25, pageCount: 4, total: 82 } });

    const searchbox = screen.getByRole('searchbox', { name: 'Search Risks' });
    await user.clear(searchbox);
    await user.type(searchbox, ' identity {Enter}');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=identity&treatmentStatus=In+Progress&sort=targetDate%3Aasc&pageSize=25', { scroll: false });

    await user.selectOptions(screen.getByRole('combobox', { name: 'Treatment status' }), 'Complete');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&treatmentStatus=Complete&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Inherent rating' }), 'High');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&treatmentStatus=In+Progress&inherentRating=High&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Residual rating' }), 'Low');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&treatmentStatus=In+Progress&residualRating=Low&sort=targetDate%3Aasc&pageSize=25', { scroll: false });

    await user.click(screen.getByRole('button', { name: 'Sort by Target date' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&treatmentStatus=In+Progress&sort=targetDate%3Adesc&pageSize=25', { scroll: false });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rows per page' }), '50');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&treatmentStatus=In+Progress&sort=targetDate%3Aasc&pageSize=50', { scroll: false });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&treatmentStatus=In+Progress&sort=targetDate%3Aasc&page=4&pageSize=25', { scroll: false });
  });

  it('serializes every allowlisted sort and preserves server null-last target-date order', async () => {
    const user = userEvent.setup();
    renderRegister();

    for (const [heading, field] of [
      ['Risk number', 'riskNumber'],
      ['Statement', 'riskStatement'],
      ['Inherent rating', 'inherentRating'],
      ['Residual rating', 'residualRating'],
      ['Treatment status', 'treatmentStatus'],
      ['Treatment owner', 'treatmentOwner'],
      ['Related assessment', 'assessment'],
    ] as const) {
      await user.click(screen.getByRole('button', { name: `Sort by ${heading}` }));
      expect(replace).toHaveBeenLastCalledWith(`/app/risks?sort=${field}%3Aasc&pageSize=25`, { scroll: false });
    }

    await user.click(screen.getByRole('button', { name: 'Sort by Target date' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Adesc&pageSize=25', { scroll: false });
    const tableRows = within(screen.getByRole('table', { name: 'Risk Register results' })).getAllByRole('row');
    expect(tableRows[1]).toHaveTextContent('RSK-2026-001');
    expect(tableRows[2]).toHaveTextContent('RSK-2026-002');
  });

  it('preserves selected labels, exposes target-date controls, and clears all thirteen filters', async () => {
    const user = userEvent.setup();
    const allFilters: RiskRegisterQuery = {
      ...query,
      q: 'portal',
      treatmentStatus: 'In Progress',
      inherentRating: 'Critical',
      residualRating: 'High',
      riskOwner: 'user-alice',
      treatmentOwner: 'user-bob',
      assessment: 'assessment-alpha',
      system: 'system-portal',
      asset: 'asset-identity',
      mitigationStatus: 'none',
      state: 'open',
      targetDateFrom: '2025-01-01',
      targetDateTo: '2025-12-31',
      sort: 'assessment:desc',
      page: 7,
      pageSize: 50,
    };
    search = 'q=portal&treatmentStatus=In%20Progress&inherentRating=Critical&residualRating=High&riskOwner=user-alice&treatmentOwner=user-bob&assessment=assessment-alpha&system=system-portal&asset=asset-identity&mitigationStatus=none&state=open&sort=assessment%3Adesc&page=7&pageSize=50&targetDateFrom=2025-01-01&targetDateTo=2025-12-31';
    renderRegister({ query: allFilters, selectedLabels, pagination: { page: 7, pageSize: 50, pageCount: 8, total: 382 } });

    expect(screen.getByRole('button', { name: 'Filters (13)' })).toBeInTheDocument();
    expect(screen.getByText('Risk owner: Alice Analyst')).toBeInTheDocument();
    expect(screen.getByText('Related assessment: RA-2026-001 · Customer portal')).toBeInTheDocument();
    expect(screen.getByText('Risk state: Open')).toBeInTheDocument();
    expect(screen.getByText('Target date from: 2025-01-01')).toBeInTheDocument();
    expect(screen.getByText('Target date to: 2025-12-31')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dateFrom = screen.getByLabelText('Target date from');
    const dateTo = screen.getByLabelText('Target date to');
    expect(dateFrom).toHaveAttribute('type', 'date');
    expect(dateFrom).toHaveValue('2025-01-01');
    expect(dateTo).toHaveAttribute('type', 'date');
    expect(dateTo).toHaveValue('2025-12-31');
    fireEvent.change(dateFrom, { target: { value: '2025-02-01' } });
    expect(replace).toHaveBeenLastCalledWith(expect.stringMatching(/targetDateFrom=2025-02-01.*targetDateTo=2025-12-31.*sort=assessment%3Adesc.*pageSize=50/), { scroll: false });
    expect(replace.mock.calls.at(-1)?.[0]).not.toContain('page=7');

    for (const [label, value, search, optionLabel] of [
      ['Risk owner', 'user-bob', 'Bob', 'Bob Doe'],
      ['Treatment owner', 'user-bob', 'Bob', 'Bob Doe'],
      ['Related assessment', 'assessment-alpha', 'RA', 'RA-2026-001 · Customer portal'],
      ['Impacted system', 'system-portal', 'Portal', 'Customer portal'],
      ['Impacted asset', 'asset-identity', 'Identity', 'Identity records'],
    ] as const) {
      const combobox = screen.getByRole('combobox', { name: label });
      await searchAfterPause(combobox, search);
      await user.click(screen.getByRole('option', { name: optionLabel }));
      expect(replace).toHaveBeenLastCalledWith(expect.stringContaining(`${label === 'Risk owner' ? 'riskOwner' : label === 'Treatment owner' ? 'treatmentOwner' : label === 'Related assessment' ? 'assessment' : label === 'Impacted system' ? 'system' : 'asset'}=${value}`), { scroll: false });
    }
    await user.selectOptions(screen.getByRole('combobox', { name: 'Mitigation-control status' }), 'Implemented');
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining('mitigationStatus=Implemented'), { scroll: false });
    await user.click(screen.getByRole('button', { name: 'Clear target dates' }));
    expect(replace.mock.calls.at(-1)?.[0]).not.toMatch(/targetDateFrom|targetDateTo|page=7/);
    expect(replace).toHaveBeenLastCalledWith(expect.stringMatching(/sort=assessment%3Adesc.*pageSize=50/), { scroll: false });
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'More filters' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Remove Target date from filter' }));
    expect(replace.mock.calls.at(-1)?.[0]).not.toContain('targetDateFrom');
    expect(replace.mock.calls.at(-1)?.[0]).toContain('targetDateTo=2025-12-31');

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=assessment%3Adesc&pageSize=50', { scroll: false });
  });

  /*
   * 10-23 walkthrough fix 8 (axe aria-dialog-name). More filters moves focus into its fields, so it is a dialog,
   * named by its title. A relation filter keeps focus in its input and reaches options through
   * aria-activedescendant, so its popup is a listbox the combobox controls (ARIA APG), never an unnamed dialog.
   */
  it('names the More filters dialog by its title and opens each relation filter as a listbox, not a dialog', async () => {
    const user = userEvent.setup();
    renderRegister();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    expect(screen.getByRole('dialog', { name: 'More filters' })).toBeInTheDocument();

    const combobox = screen.getByRole('combobox', { name: 'Risk owner' });
    expect(combobox).toHaveAttribute('aria-haspopup', 'listbox');
    await user.type(combobox, 'Bob');
    const listbox = await screen.findByRole('listbox', { name: 'Risk owner results' });
    expect(within(listbox).getByRole('option', { name: 'Bob Doe' })).toBeInTheDocument();
    expect(combobox).toHaveAttribute('aria-controls', listbox.id);
    expect(combobox).toHaveFocus();
    // The one dialog is More filters; the listbox's own popup adds none.
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  /*
   * IN-307: a new query starts with no active option, so aria-activedescendant never names an option that is not
   * shown and Enter never chooses a stale one; a rejected search ends its Searching… line.
   */
  it('names no active option while a new search loads and chooses nothing stale on Enter (IN-307)', async () => {
    vi.useFakeTimers();
    try {
      const onChange = vi.fn();
      const searchRelations = vi.fn()
        .mockResolvedValueOnce({ ok: true, data: [{ documentId: 'user-bob', label: 'Bob Doe' }, { documentId: 'user-bobby', label: 'Bobby Tables' }] })
        .mockResolvedValueOnce({ ok: true, data: [] });
      render(<RiskRegisterFilters activeCount={0} disabled={false} onChange={onChange} pickerOptions={options} query={query} searchRelations={searchRelations} />);
      fireEvent.click(screen.getByRole('button', { name: 'More filters' }));
      const combobox = screen.getByRole('combobox', { name: 'Risk owner' });

      fireEvent.change(combobox, { target: { value: 'Bob' } });
      await act(async () => { await vi.advanceTimersByTimeAsync(300); });
      fireEvent.keyDown(combobox, { key: 'ArrowDown' });
      fireEvent.keyDown(combobox, { key: 'ArrowDown' });
      expect(combobox).toHaveAttribute('aria-activedescendant');

      fireEvent.change(combobox, { target: { value: 'Bobbyx' } });
      expect(screen.getByRole('status')).toHaveTextContent('Searching…');
      expect(combobox).not.toHaveAttribute('aria-activedescendant');
      fireEvent.keyDown(combobox, { key: 'Enter' });
      expect(onChange).not.toHaveBeenCalled();

      await act(async () => { await vi.advanceTimersByTimeAsync(300); });
      expect(screen.getByRole('status')).toHaveTextContent('No matching options.');
      expect(combobox).not.toHaveAttribute('aria-activedescendant');
      fireEvent.keyDown(combobox, { key: 'Enter' });
      expect(onChange).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends Searching… when the relation search is rejected (IN-307)', async () => {
    vi.useFakeTimers();
    try {
      const searchRelations = vi.fn().mockRejectedValueOnce(new Error('network'));
      render(<RiskRegisterFilters activeCount={0} disabled={false} onChange={vi.fn()} pickerOptions={options} query={query} searchRelations={searchRelations} />);
      fireEvent.click(screen.getByRole('button', { name: 'More filters' }));
      const combobox = screen.getByRole('combobox', { name: 'Risk owner' });

      fireEvent.change(combobox, { target: { value: 'Bob' } });
      await act(async () => { await vi.advanceTimersByTimeAsync(300); });

      expect(screen.queryByText('Searching…')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('No matching options.');
    } finally {
      vi.useRealTimers();
    }
  });

  /* Phase 17 (D-55; 17-UI-SPEC §11): the owner filters search people, so they wait for two letters and say so. */
  it.each(['Risk owner', 'Treatment owner'])('sends no %s search below two letters and says why, then searches once', async (label) => {
    vi.useFakeTimers();
    try {
      const searchRelations = vi.fn().mockResolvedValue({ ok: true, data: [{ documentId: 'user-alex', label: 'Alex Analyst' }] });
      render(<RiskRegisterFilters activeCount={0} disabled={false} onChange={vi.fn()} pickerOptions={options} query={query} searchRelations={searchRelations} />);
      fireEvent.click(screen.getByRole('button', { name: 'More filters' }));
      const combobox = screen.getByRole('combobox', { name: label });

      fireEvent.change(combobox, { target: { value: 'a' } });
      await act(async () => { await vi.advanceTimersByTimeAsync(400); });
      expect(searchRelations).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toHaveTextContent('Type at least 2 letters of a name.');
      expect(screen.queryByText('No matching options.')).not.toBeInTheDocument();
      expect(screen.queryByRole('listbox', { name: `${label} results` })).not.toBeInTheDocument();

      fireEvent.change(combobox, { target: { value: 'al' } });
      await act(async () => { await vi.advanceTimersByTimeAsync(300); });
      expect(searchRelations).toHaveBeenCalledTimes(1);
      expect(searchRelations).toHaveBeenCalledWith({ kind: 'owners', search: 'al' });
      expect(screen.getByRole('option', { name: 'Alex Analyst' })).toBeInTheDocument();

      fireEvent.change(combobox, { target: { value: 'a' } });
      await act(async () => { await vi.advanceTimersByTimeAsync(400); });
      expect(searchRelations).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('option', { name: 'Alex Analyst' })).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Type at least 2 letters of a name.');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['Related assessment', 'assessments'],
    ['Impacted system', 'systems'],
    ['Impacted asset', 'assets'],
  ] as const)('still searches the %s filter on one letter', async (label, kind) => {
    vi.useFakeTimers();
    try {
      const searchRelations = vi.fn().mockResolvedValue({ ok: true, data: [] });
      render(<RiskRegisterFilters activeCount={0} disabled={false} onChange={vi.fn()} pickerOptions={options} query={query} searchRelations={searchRelations} />);
      fireEvent.click(screen.getByRole('button', { name: 'More filters' }));

      fireEvent.change(screen.getByRole('combobox', { name: label }), { target: { value: 'c' } });
      await act(async () => { await vi.advanceTimersByTimeAsync(300); });
      expect(searchRelations).toHaveBeenCalledWith({ kind, search: 'c' });
      expect(screen.queryByText('Type at least 2 letters of a name.')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers the closed Risk state filter in More filters, as a chip and in the mobile Sheet (D-36)', async () => {
    const user = userEvent.setup();
    const view = renderRegister();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const stateSelect = screen.getByRole('combobox', { name: 'Risk state' });
    expect(stateSelect).toHaveValue('');
    expect(within(stateSelect).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([
      // Phase 16 D-08, UI-SPEC §11.1: the default reads Open and closed, since it never lists a withdrawn Risk.
      ['', 'Open and closed'],
      ['open', 'Open'],
      ['closed', 'Closed'],
      // Phase 16 D-08: the explicit value that alone lists withdrawn Risks.
      ['withdrawn', 'Withdrawn'],
    ]);
    await user.selectOptions(stateSelect, 'Closed');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?state=closed&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');

    replace.mockReset();
    view.unmount();
    const openQuery: RiskRegisterQuery = { ...query, state: 'open', page: 3 };
    renderRegister({ query: openQuery, pagination: { page: 3, pageSize: 25, pageCount: 4, total: 82 } });
    expect(screen.getByText('Risk state: Open')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeInTheDocument();

    // The mobile Sheet reuses the same labelled control with the active value.
    await user.click(screen.getByRole('button', { name: 'Filters (1)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(within(sheet).getByRole('combobox', { name: 'Risk state' })).toHaveValue('open');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Remove Risk state filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  /*
   * Phase 16 D-08, D-45, UI-D9, 16-UI-SPEC §11.1 and §11.2: withdrawn Risks are listed only when an analyst asks for
   * them, under a notice that they count nowhere, each marked Withdrawn in words on its row and its card.
   */
  it('lists withdrawn Risks only under Risk state: Withdrawn, with the notice and a Withdrawn badge on each row and card (D-08, D-45)', async () => {
    const user = userEvent.setup();
    const notice = 'Withdrawn risks don’t count in any assessment, figure or export. Only Security Analysts see them.';
    const view = renderRegister();
    // The default view carries no notice and no Withdrawn badge.
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    expect(screen.queryByText('Withdrawn', { exact: true })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Risk state' }), 'Withdrawn');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?state=withdrawn&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');
    view.unmount();

    replace.mockReset();
    const withdrawnView = renderRegister({ query: { ...query, state: 'withdrawn' } });
    expect(screen.getByText('Risk state: Withdrawn')).toBeInTheDocument();
    const shown = screen.getByText(notice);
    expect(shown).toHaveClass('text-sm', 'text-foreground-secondary');
    expect(shown.querySelector('svg')).not.toBeNull();
    // The notice sits above the table.
    const table = screen.getByRole('table', { name: 'Risk Register results' });
    expect(shown.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    if (!mobile) throw new Error('Mobile Risk Register surface is missing.');
    for (const riskNumber of ['RSK-2026-001', 'RSK-2026-002']) {
      const row = within(table).getByRole('row', { name: new RegExp(riskNumber) });
      const numberLink = within(row).getByRole('link', { name: riskNumber });
      const cell = numberLink.closest('td') as HTMLElement;
      const badge = within(cell).getByText('Withdrawn', { exact: true });
      // A second line in the Risk number cell, after the number.
      expect(numberLink.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING, `${riskNumber} badge follows the number`).toBeTruthy();
      expect(badge.closest('[data-slot="badge"]'), `${riskNumber} row badge`).not.toBeNull();

      const card = within(mobile).getByRole('link', { name: riskNumber }).closest('article') as HTMLElement;
      const cardLink = within(card).getByRole('link', { name: riskNumber });
      const cardBadge = within(card).getByText('Withdrawn', { exact: true });
      expect(cardLink.compareDocumentPosition(cardBadge) & Node.DOCUMENT_POSITION_FOLLOWING, `${riskNumber} card badge follows the number`).toBeTruthy();
    }

    // A filtered-empty withdrawn list is the shared filtered empty state.
    withdrawnView.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[]} query={{ ...query, state: 'withdrawn' }} pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" state="empty" /></>);
    expect(screen.getByRole('heading', { name: 'No Risks match these filters' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Clear filters' }).length).toBeGreaterThan(0);

    // Clearing returns to Open and closed, with no notice.
    withdrawnView.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[overdueRisk]} query={{ ...query, state: 'withdrawn' }} pagination={{ page: 1, pageSize: 25, pageCount: 1, total: 1 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" /></>);
    await user.click(screen.getByRole('button', { name: 'Remove Risk state filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    withdrawnView.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[overdueRisk]} query={query} pagination={{ page: 1, pageSize: 25, pageCount: 1, total: 1 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" /></>);
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const stateSelect = screen.getByRole('combobox', { name: 'Risk state' });
    expect(stateSelect).toHaveValue('');
    expect(within(stateSelect).getByRole('option', { selected: true })).toHaveTextContent('Open and closed');
  });

  /*
   * D-41, D-44, UI-SPEC §9.5: a row says in words whether its Risk is released or still under assessment, on a
   * caption line under its Related assessment link, and its card says the same after the link. Never colour alone.
   */
  it('marks each row’s stage in text under its Related assessment link and on its card (D-44, UI-D36)', () => {
    renderRegister();

    const table = screen.getByRole('table', { name: 'Risk Register results' });
    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    if (!mobile) throw new Error('Mobile Risk Register surface is missing.');
    for (const [riskNumber, assessmentNumber, stage] of [
      ['RSK-2026-001', 'RA-2026-001', 'Released'],
      ['RSK-2026-002', 'RA-2026-002', 'Under assessment'],
    ] as const) {
      const row = within(table).getByRole('row', { name: new RegExp(riskNumber) });
      const assessmentLink = within(row).getByRole('link', { name: assessmentNumber });
      const cell = assessmentLink.closest('td') as HTMLElement;
      const marker = within(cell).getByText(stage, { exact: true });
      // A second line at the caption size in the secondary text colour, after the link.
      expect(marker.tagName, `${riskNumber} desktop marker is its own line`).not.toBe('SPAN');
      expect(marker, `${riskNumber} desktop marker type`).toHaveClass('text-xs', 'text-foreground-secondary');
      expect(assessmentLink.compareDocumentPosition(marker) & Node.DOCUMENT_POSITION_FOLLOWING, `${riskNumber} marker follows the link`).toBeTruthy();
      expect(within(row).getAllByText(stage, { exact: true }), `${riskNumber} one desktop marker`).toHaveLength(1);

      const card = within(mobile).getByRole('link', { name: riskNumber }).closest('article') as HTMLElement;
      const cardLink = within(card).getByRole('link', { name: assessmentNumber });
      const cardMarker = within(card).getByText(stage, { exact: true });
      expect(cardMarker, `${riskNumber} card marker type`).toHaveClass('text-xs', 'text-foreground-secondary');
      expect(cardLink.compareDocumentPosition(cardMarker) & Node.DOCUMENT_POSITION_FOLLOWING, `${riskNumber} card marker follows the link`).toBeTruthy();
    }
    expect(within(table).queryByText('Accepted')).not.toBeInTheDocument();
  });

  it('offers Stage in More filters with its chip, in the phone sheet, and clears it with every filter (D-44, UI-SPEC §9.5)', async () => {
    const user = userEvent.setup();
    const view = renderRegister();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dialog = screen.getByRole('dialog', { name: 'More filters' });
    const stageSelect = within(dialog).getByRole('combobox', { name: 'Stage' });
    expect(stageSelect).toHaveValue('');
    expect(within(stageSelect).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([
      ['', 'All'],
      ['released', 'Released'],
      ['under-assessment', 'Under assessment'],
    ]);
    // It follows Risk state in the panel.
    const selects = within(dialog).getAllByRole('combobox').map((element) => element.getAttribute('aria-label'));
    expect(selects.indexOf('Stage')).toBe(selects.indexOf('Risk state') + 1);
    await user.selectOptions(stageSelect, 'Under assessment');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?stage=under-assessment&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');

    replace.mockReset();
    view.unmount();
    renderRegister({ query: { ...query, stage: 'released', state: 'open', page: 3 }, pagination: { page: 3, pageSize: 25, pageCount: 4, total: 82 } });
    expect(screen.getByText('Stage: Released')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filters (2)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(within(sheet).getByRole('combobox', { name: 'Stage' })).toHaveValue('released');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Remove Stage filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?state=open&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  /*
   * D-41, D-44, UI-SPEC §9.5: a released Risk with Accept says Accepted on a caption line under its treatment
   * status, and its card reads "Released · Accepted". A Risk still under assessment with Accept is not accepted.
   */
  it('marks a released Accept Risk as Accepted under its treatment status and on its card, and no Risk under assessment (D-41, D-44)', () => {
    const acceptedRisk: RiskRegisterItem = { ...overdueRisk, documentId: 'risk-accepted', riskNumber: 'RSK-2026-030', treatmentAction: 'Accept', accepted: true };
    const draftAcceptRisk: RiskRegisterItem = {
      ...overdueRisk, documentId: 'risk-draft-accept', riskNumber: 'RSK-2026-031', treatmentAction: 'Accept', stage: 'under-assessment',
    };
    renderRegister({ risks: [acceptedRisk, draftAcceptRisk, overdueRisk] });

    const table = screen.getByRole('table', { name: 'Risk Register results' });
    const mobile = document.querySelector<HTMLElement>('[data-slot="data-table-mobile"]');
    if (!mobile) throw new Error('Mobile Risk Register surface is missing.');
    const row = (riskNumber: string) => within(table).getByRole('row', { name: new RegExp(riskNumber) });
    const card = (riskNumber: string) => within(mobile).getByRole('link', { name: riskNumber }).closest('article') as HTMLElement;

    const accepted = within(row('RSK-2026-030')).getByText('Accepted', { exact: true });
    expect(accepted, 'the marker is a caption line').toHaveClass('text-xs', 'text-foreground-secondary');
    const badge = row('RSK-2026-030').querySelector<HTMLElement>('[data-slot="badge"][data-tone]') as HTMLElement;
    expect(badge, 'the treatment status badge').toHaveTextContent(/^In progress$/);
    expect(badge.closest('td'), 'the marker shares the treatment status cell').toBe(accepted.closest('td'));
    expect(badge.compareDocumentPosition(accepted) & Node.DOCUMENT_POSITION_FOLLOWING, 'the marker follows the badge').toBeTruthy();
    expect(within(card('RSK-2026-030')).getByText('Released · Accepted', { exact: true })).toHaveClass('text-xs', 'text-foreground-secondary');

    for (const riskNumber of ['RSK-2026-031', 'RSK-2026-001']) {
      expect(within(row(riskNumber)).queryByText(/Accepted/), `${riskNumber} desktop`).not.toBeInTheDocument();
      expect(within(card(riskNumber)).queryByText(/Accepted/), `${riskNumber} card`).not.toBeInTheDocument();
    }
    expect(within(card('RSK-2026-031')).getByText('Under assessment', { exact: true })).toBeInTheDocument();
    expect(within(card('RSK-2026-001')).getByText('Released', { exact: true })).toBeInTheDocument();
  });

  it('offers Treatment action in More filters with its chip, in the phone sheet, and clears it with every filter (D-44, UI-SPEC §9.5)', async () => {
    const user = userEvent.setup();
    const view = renderRegister();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dialog = screen.getByRole('dialog', { name: 'More filters' });
    const actionSelect = within(dialog).getByRole('combobox', { name: 'Treatment action' });
    expect(actionSelect).toHaveValue('');
    expect(within(actionSelect).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([
      ['', 'All'],
      ['Accept', 'Accept'],
      ['Treat', 'Treat'],
    ]);
    // It follows Stage in the panel.
    const selects = within(dialog).getAllByRole('combobox').map((element) => element.getAttribute('aria-label'));
    expect(selects.indexOf('Treatment action')).toBe(selects.indexOf('Stage') + 1);
    await user.selectOptions(actionSelect, 'Accept');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?treatmentAction=Accept&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');

    replace.mockReset();
    view.unmount();
    renderRegister({ query: { ...query, stage: 'released', treatmentAction: 'Accept', state: 'open' } });
    expect(screen.getByText('Treatment action: Accept')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters (3)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filters (3)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(within(sheet).getByRole('combobox', { name: 'Treatment action' })).toHaveValue('Accept');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Remove Treatment action filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?state=open&stage=released&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  /*
   * D-02 item 3, D-35, UI-SPEC §9.5: Due state lists the Risks behind each due-state figure, by the server's one
   * rule. It follows Treatment action in More filters and the phone sheet, and its chip names the state in words.
   */
  it('offers Due state in More filters with its chip, in the phone sheet, and clears it with every filter (D-35, UI-SPEC §9.5)', async () => {
    const user = userEvent.setup();
    const view = renderRegister();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dialog = screen.getByRole('dialog', { name: 'More filters' });
    const dueStateSelect = within(dialog).getByRole('combobox', { name: 'Due state' });
    expect(dueStateSelect).toHaveValue('');
    expect(within(dueStateSelect).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([
      ['', 'All'],
      ['overdue', 'Overdue'],
      ['due-soon', 'Due soon'],
      ['later', 'Due later'],
      ['no-target-date', 'No resolve date'],
      ['complete-or-closed', 'Complete or closed'],
      ['not-tracked', 'Not tracked'],
    ]);
    const selects = within(dialog).getAllByRole('combobox').map((element) => element.getAttribute('aria-label'));
    expect(selects.indexOf('Due state')).toBe(selects.indexOf('Treatment action') + 1);
    await user.selectOptions(dueStateSelect, 'Due later');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?dueState=later&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');

    replace.mockReset();
    view.unmount();
    renderRegister({ query: { ...query, dueState: 'later', state: 'open', page: 3 }, pagination: { page: 3, pageSize: 25, pageCount: 4, total: 82 } });
    expect(screen.getByText('Due state: Due later')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filters (2)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(within(sheet).getByRole('combobox', { name: 'Due state' })).toHaveValue('later');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Remove Due state filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?state=open&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  /*
   * D-02 item 3, D-35, UI-SPEC §9.5: every figure that counts Risks has its register filter. The core selects
   * offer Not rated and Not provided; More filters offers Mitigation-control effectiveness after Due state, Any
   * mitigation control, and the No impacted system checkbox under the picker, exclusive with a chosen system.
   */
  it('offers Not rated and Not provided in the core selects, with their chips (D-35, UI-SPEC §9.5)', async () => {
    const user = userEvent.setup();
    const view = renderRegister();
    for (const label of ['Inherent rating', 'Residual rating']) {
      const select = screen.getAllByRole('combobox', { name: label })[0];
      expect(within(select).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([
        ['', 'All'], ['Low', 'Low'], ['Moderate', 'Moderate'], ['High', 'High'], ['Critical', 'Critical'], ['none', 'Not rated'],
      ]);
    }
    const status = screen.getAllByRole('combobox', { name: 'Treatment status' })[0];
    expect(within(status).getAllByRole('option').at(-1)).toHaveValue('none');
    expect(within(status).getAllByRole('option').at(-1)).toHaveTextContent('Not provided');
    await user.selectOptions(screen.getAllByRole('combobox', { name: 'Residual rating' })[0], 'Not rated');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?residualRating=none&sort=targetDate%3Aasc&pageSize=25', { scroll: false });

    view.unmount();
    renderRegister({ query: { ...query, inherentRating: 'none', residualRating: 'none', treatmentStatus: 'none' } as RiskRegisterQuery });
    expect(screen.getByText('Inherent rating: Not rated')).toBeInTheDocument();
    expect(screen.getByText('Residual rating: Not rated')).toBeInTheDocument();
    expect(screen.getByText('Treatment status: Not provided')).toBeInTheDocument();
  });

  it('offers Mitigation-control effectiveness and Any mitigation control in More filters, with their chips (D-35, UI-SPEC §9.5)', async () => {
    const user = userEvent.setup();
    const view = renderRegister();

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dialog = screen.getByRole('dialog', { name: 'More filters' });
    const effectiveness = within(dialog).getByRole('combobox', { name: 'Mitigation-control effectiveness' });
    expect(within(effectiveness).getAllByRole('option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([
      ['', 'All'],
      ['Effective', 'Effective'],
      ['Partially Effective', 'Partially Effective'],
      ['Ineffective', 'Ineffective'],
      ['Not Assessed', 'Not Assessed'],
      ['none', 'Not provided'],
    ]);
    const selects = within(dialog).getAllByRole('combobox').map((element) => element.getAttribute('aria-label'));
    expect(selects.indexOf('Mitigation-control effectiveness')).toBe(selects.indexOf('Due state') + 1);
    await user.selectOptions(effectiveness, 'Effective');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?mitigationEffectiveness=Effective&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    const status = within(dialog).getByRole('combobox', { name: 'Mitigation-control status' });
    expect(within(status).getAllByRole('option').map((option) => option.textContent)).toContain('Any mitigation control');
    await user.selectOptions(status, 'Any mitigation control');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?mitigationStatus=any&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');

    replace.mockReset();
    view.unmount();
    renderRegister({ query: { ...query, mitigationEffectiveness: 'Effective', mitigationStatus: 'any' } as RiskRegisterQuery });
    expect(screen.getByText('Mitigation-control effectiveness: Effective')).toBeInTheDocument();
    expect(screen.getByText('Mitigation-control status: Any mitigation control')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Filters (2)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(within(sheet).getByRole('combobox', { name: 'Mitigation-control effectiveness' })).toHaveValue('Effective');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  it('offers No impacted system under the Impacted system picker, exclusive with a chosen system (D-35, UI-SPEC §9.5)', async () => {
    const user = userEvent.setup();
    const view = renderRegister({ query: { ...query, system: 'system-portal' }, selectedLabels });

    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const dialog = screen.getByRole('dialog', { name: 'More filters' });
    const noSystem = within(dialog).getByRole('checkbox', { name: 'No impacted system' });
    expect(noSystem).not.toBeChecked();
    await user.click(noSystem);
    // Choosing no impacted system clears the chosen system.
    expect(replace).toHaveBeenLastCalledWith('/app/risks?impactedSystem=none&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');

    replace.mockReset();
    view.unmount();
    renderRegister({ query: { ...query, impactedSystem: 'none' } as RiskRegisterQuery });
    expect(screen.getByText('Impacted system: None')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    const panel = screen.getByRole('dialog', { name: 'More filters' });
    expect(within(panel).getByRole('checkbox', { name: 'No impacted system' })).toBeChecked();
    // Choosing a system clears no impacted system.
    await searchAfterPause(within(panel).getByRole('combobox', { name: 'Impacted system' }), 'Portal');
    await user.click(screen.getByRole('option', { name: 'Customer portal' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?system=system-portal&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Remove Impacted system filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  /* D-32, UI-SPEC §7.4: the chip names the assessment by its number and request title, even before the server's label. */
  it('names the Related assessment chip by its number and request title (D-32)', () => {
    renderRegister({ query: { ...query, assessment: 'assessment-alpha' }, selectedLabels: {} });
    expect(screen.getByText('Related assessment: RA-2026-001 · Customer portal')).toBeInTheDocument();
  });

  it('reuses labelled date controls in the mobile Sheet and preserves values while loading', async () => {
    const user = userEvent.setup();
    const datedQuery = { ...query, targetDateFrom: '2025-01-01', targetDateTo: '2025-12-31' };
    const view = renderRegister({ query: datedQuery });

    await user.click(screen.getByRole('button', { name: 'Filters (2)' }));
    const sheet = screen.getByRole('dialog', { name: 'Risk register filters' });
    expect(within(sheet).getByLabelText('Target date from')).toHaveValue('2025-01-01');
    expect(within(sheet).getByLabelText('Target date to')).toHaveValue('2025-12-31');

    view.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[overdueRisk, undatedRisk]} query={datedQuery} pagination={{ page: 1, pageSize: 25, pageCount: 4, total: 82 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" state="loading" /></>);
    expect(within(sheet).getByLabelText('Target date from')).toBeDisabled();
    expect(within(sheet).getByLabelText('Target date from')).toHaveValue('2025-01-01');
    expect(within(sheet).getByLabelText('Target date to')).toBeDisabled();
    expect(within(sheet).getByLabelText('Target date to')).toHaveValue('2025-12-31');
  });

  it('corrects stale pages and keeps loading, empty, error, and permission states deliberate', () => {
    const view = renderRegister({ risks: [], query: { ...query, page: 9 }, pagination: { page: 9, pageSize: 25, pageCount: 2, total: 30 } });
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&page=2&pageSize=25', { scroll: false });
    expect(screen.getByRole('status', { name: 'Loading Risk Register' })).toBeInTheDocument();
    expect(screen.queryByText('30 results')).not.toBeInTheDocument();

    view.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[]} query={query} pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" state="empty" /></>);
    expect(screen.getByRole('heading', { name: 'No Risks yet' })).toBeInTheDocument();

    view.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[]} query={{ ...query, q: 'missing' }} pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" state="empty" /></>);
    expect(screen.getByRole('heading', { name: 'No Risks match these filters' })).toBeInTheDocument();

    view.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[]} query={query} pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" state="error" /></>);
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load the Risk register');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();

    view.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[]} query={query} pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" state="permission" /></>);
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to the Risk register');
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
    expect(screen.queryByText(/results/)).not.toBeInTheDocument();

    view.rerender(<><PageHeader title="Risk register" description="Search and manage Risks from released risk assessments and from those still under assessment." /><RiskRegisterTable risks={[]} query={query} pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }} selectedLabels={{}} pickerOptions={options} densityUserId="Bob Doe" state="loading" /></>);
    expect(screen.getByRole('status', { name: 'Loading Risk Register' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search Risks' })).toBeDisabled();
  });

  it('keeps the route server-owned, capability-gated, canonical, and typed', () => {
    const page = readFileSync(resolve(process.cwd(), 'app/(app)/app/risks/(register)/page.tsx'), 'utf8');
    expect(page).toContain('await searchParams');
    expect(page).toContain('riskRegisterQuerySchema');
    expect(page).toContain('searchRiskRegisterRelationsAction');
    expect(page).not.toContain("searchRiskRegisterOwners('doe')");
    expect(page).toContain("'risk:manage'");
    expect(page).toContain('listRiskRegister');
    expect(page).not.toContain("'use client'");
    expect(page).not.toContain('targetDateFrom');
    expect(page).not.toContain('targetDateTo');
  });
});

/* Phase 20 (20-21; D-23; X-59, X-61, X-62; 20-UI-SPEC §6.1): the register's views, columns and cells. */
describe('the register views', () => {
  const acceptedRisk: RiskRegisterItem = {
    ...overdueRisk,
    documentId: 'risk-gamma',
    riskNumber: 'RSK-2026-003',
    treatmentStatus: null,
    treatmentProgress: null,
    treatmentAction: 'Accept',
    accepted: true,
    assessmentType: 'Project',
    division: 'Finance',
    businessUnit: null,
    decisionReview: { date: '2027-03-01', state: 'due-soon' },
    decision: { decidedBy: { documentId: 'user-alice', displayName: 'Alice Analyst' }, authority: 'risk-owner' },
  };
  const views = [
    { id: 'view-mine', name: 'My Project risks', visibility: 'personal' as const, owner: { documentId: 'user-bob', displayName: 'Bob Doe' }, mine: true, definition: { schemaVersion: 1 as const, columns: [{ key: 'riskNumber' }, { key: 'division' }], sort: [], filters: [{ key: 'assessmentType', kind: 'contains' as const, value: 'Project' }] } },
    { id: 'view-shared', name: 'Finance BAU', visibility: 'analysts' as const, owner: { documentId: 'user-alice', displayName: 'Alice Analyst' }, mine: false, definition: { schemaVersion: 1 as const, columns: [{ key: 'riskNumber' }, { key: 'businessUnit' }], sort: [{ key: 'assessmentType', direction: 'asc' as const }], filters: [{ key: 'division', kind: 'contains' as const, value: 'Finance' }] } },
  ];
  const storedColumns = () => JSON.parse(window.localStorage.getItem('csrm:data-table-columns:risk-register') ?? 'null') as { visible: string[] } | null;
  const headers = () => screen.getAllByRole('columnheader').map((header) => header.textContent?.trim());

  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('shows View: Standard and loads the views menu only when the pill is pressed (F-B19)', async () => {
    const user = userEvent.setup();
    renderRegister();
    const pill = screen.getByRole('button', { name: 'View: Standard' });
    expect(menuLoads.count).toBe(0);
    await user.click(pill);
    const menu = await screen.findByRole('menu', { name: 'View: Standard' });
    expect(menuLoads.count).toBe(1);
    expect(within(menu).getAllByRole('menuitemradio').map((item) => item.textContent)).toEqual(['Standard', 'Project', 'BAU', 'Accepted risks']);
  });

  it('writes Project’s type and sort into the address and shows its Division and Business unit columns', async () => {
    const user = userEvent.setup();
    renderRegister();
    await user.click(screen.getByRole('button', { name: 'View: Standard' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Project' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?assessmentType=Project&sort=residualRating%3Adesc&pageSize=25', { scroll: false });
    expect(storedColumns()?.visible).toEqual(['riskNumber', 'riskStatement', 'inherentRating', 'residualRating', 'treatmentStatus', 'treatmentOwner', 'targetDate', 'assessment', 'assessmentType', 'division', 'businessUnit']);
    expect(await screen.findByRole('columnheader', { name: 'Division' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Business unit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View: Project' })).toBeInTheDocument();
    expect(window.localStorage.getItem('csrm:risk-register:view')).toBe('builtin:project');
  });

  it('writes BAU’s type into the address', async () => {
    const user = userEvent.setup();
    renderRegister();
    await user.click(screen.getByRole('button', { name: 'View: Standard' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'BAU' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?assessmentType=BAU&sort=residualRating%3Adesc&pageSize=25', { scroll: false });
  });

  it('shows Accepted risks’ seven columns after Risk number, its decision cells, and sorts by Review by', async () => {
    const user = userEvent.setup();
    renderRegister({ risks: [acceptedRisk] });
    await user.click(screen.getByRole('button', { name: 'View: Standard' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Accepted risks' }));
    // 21-12 (ruling 17): the view holds the confirmed acceptances.
    expect(replace).toHaveBeenLastCalledWith('/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=confirmed&sort=reviewBy%3Aasc&pageSize=25', { scroll: false });
    await screen.findByRole('columnheader', { name: 'Decided by' });
    expect(headers()).toEqual(['Risk number', 'Statement', 'Residual rating', 'Decided by', 'Authority', 'Review by', 'Decision review', 'Assessment type']);
    const row = screen.getByRole('row', { name: /RSK-2026-003/ });
    for (const text of ['Alice Analyst', 'Risk owner', '1 Mar 2027', 'Due soon', 'Project']) expect(within(row).getByText(text)).toBeInTheDocument();
  });

  it('applies the last view used to an empty address, never to an address that names a set (UI-D11)', async () => {
    window.localStorage.setItem('csrm:risk-register:view', 'builtin:bau');
    const { unmount } = renderRegister({ addressEmpty: true });
    expect(replace).toHaveBeenLastCalledWith('/app/risks?assessmentType=BAU&sort=residualRating%3Adesc&pageSize=25', { scroll: false });
    expect(screen.getByRole('button', { name: 'View: BAU' })).toBeInTheDocument();
    unmount();
    replace.mockReset();
    renderRegister({ query: { ...query, system: 'system-portal' } });
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'View: BAU' })).toBeInTheDocument();
  });

  it('falls back to Standard when the browser’s storage fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    renderRegister({ addressEmpty: true });
    expect(screen.getByRole('button', { name: 'View: Standard' })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('lists the analyst’s own views and other analysts’ shared views, a shared one offering only Save as new view', async () => {
    const user = userEvent.setup();
    renderRegister({ savedViews: views });
    await user.click(screen.getByRole('button', { name: 'View: Standard' }));
    const menu = await screen.findByRole('menu', { name: 'View: Standard' });
    expect(within(menu).getByText('Your views')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitemradio', { name: 'My Project risks' })).toBeInTheDocument();
    expect(within(menu).getByText('Shared by analysts')).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitemradio', { name: /Finance BAU/ }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?division=Finance&sort=assessmentType%3Aasc&pageSize=25', { scroll: false });
    await user.click(screen.getByRole('button', { name: 'View: Finance BAU' }));
    const again = await screen.findByRole('menu', { name: 'View: Finance BAU' });
    expect(within(again).getByRole('menuitem', { name: 'Save as new view' })).toBeInTheDocument();
    expect(within(again).queryByRole('menuitem', { name: 'Rename view' })).not.toBeInTheDocument();
    expect(within(again).queryByRole('menuitem', { name: 'Delete view' })).not.toBeInTheDocument();
  });

  /* WR-04 (D-23; X-59): the register's views are saved, and saved again by a delete's Undo, under their own key. */
  it('saves a new view, and a deleted view again through Undo, under the register’s own view key (WR-04)', async () => {
    // The dialog's Share switch measures itself.
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    const user = userEvent.setup();
    const saved = { ...views[0]!, viewKey: 'risk-register', updatedAt: '2026-11-21T00:00:00.000Z' };
    vi.mocked(createSavedViewAction).mockResolvedValue({ ok: true, data: { ...saved, id: 'view-new', name: 'Finance risks' } } as never);
    vi.mocked(deleteSavedViewAction).mockResolvedValue({ ok: true, data: null } as never);
    renderRegister({ savedViews: views });
    await user.click(screen.getByRole('button', { name: 'View: Standard' }));
    await user.click(within(await screen.findByRole('menu', { name: 'View: Standard' })).getByRole('menuitem', { name: 'Save as new view' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as new view' });
    await user.type(within(dialog).getByRole('textbox', { name: 'View name' }), 'Finance risks');
    await user.click(within(dialog).getByRole('button', { name: 'Save view' }));
    await vi.waitFor(() => expect(createSavedViewAction).toHaveBeenCalledWith(expect.objectContaining({ viewKey: 'risk-register', name: 'Finance risks' })));

    vi.mocked(createSavedViewAction).mockClear();
    vi.mocked(createSavedViewAction).mockResolvedValue({ ok: true, data: saved } as never);
    await user.click(await screen.findByRole('button', { name: 'View: Finance risks' }));
    await user.click(within(await screen.findByRole('menu', { name: 'View: Finance risks' })).getByRole('menuitemradio', { name: 'My Project risks' }));
    await user.click(await screen.findByRole('button', { name: 'View: My Project risks' }));
    await user.click(within(await screen.findByRole('menu', { name: 'View: My Project risks' })).getByRole('menuitem', { name: 'Delete view' }));
    await vi.waitFor(() => expect(successToastCalls).toHaveBeenCalledWith('Deleted view “My Project risks”.', expect.anything()));
    const options = successToastCalls.mock.calls.at(-1)![1] as { action: { onClick: () => void } };
    act(() => options.action.onClick());
    await vi.waitFor(() => expect(createSavedViewAction).toHaveBeenCalledWith(expect.objectContaining({ viewKey: 'risk-register', name: 'My Project risks' })));
  });

  it('reads a tracked treatment as its badge then {progress} · {due phrase}, and a closed row as Closed {date} under its number (X-62)', () => {
    renderRegister({ today: '2025-09-15', risks: [overdueRisk, { ...undatedRisk, closedOn: '2026-01-05' }] });
    expect(screen.getAllByText('In progress · Overdue by 3 days')).not.toHaveLength(0);
    const closedRow = screen.getByRole('row', { name: /RSK-2026-002/ });
    expect(within(closedRow).getByText('Closed 5 Jan 2026')).toBeInTheDocument();
  });

  it('offers the further columns in Columns, Not set for an empty type, division or business unit', async () => {
    const user = userEvent.setup();
    renderRegister();
    await user.click(await screen.findByRole('button', { name: 'Columns' }));
    for (const name of ['Assessment type', 'Division', 'Business unit', 'Progress', 'Resolve by', 'Decision review', 'Closed on']) {
      expect(await screen.findByRole('checkbox', { name })).toBeInTheDocument();
    }
    // P20-E6: the type is off in Standard; turning it on shows Not set for an empty type.
    expect(screen.getByRole('checkbox', { name: 'Assessment type' })).not.toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Assessment type' }));
    expect((await screen.findAllByText('Not set')).length).toBeGreaterThan(0);
  });
});

/*
 * Phase 21 (21-13 Task 2; D-15, D-27; UI-SPEC §6; UI-D17): the toolbar's first control, `Show as`, switches the register
 * between its table and the heat map the page renders, keeping every filter and the search. The heat-map display keeps
 * the filters, the chips with Clear filters and the search, and draws no View:, Columns, density or pagination. A view
 * never sets the display.
 */
describe('Show as (21-13)', () => {
  const filtered: RiskRegisterQuery = { ...query, q: 'portal', stage: 'released', residualLikelihood: 'Likely' };
  const heatMap = <p>The heat map of these filters</p>;

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('comes first in the toolbar, Table checked by default, and opens the heat map with every filter and the search', async () => {
    const user = userEvent.setup();
    renderRegister({ query: filtered });

    const showAs = screen.getByRole('radiogroup', { name: 'Show as' });
    expect(within(showAs).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Table', 'Heat map']);
    expect(within(showAs).getByRole('radio', { name: 'Table' })).toBeChecked();
    expect(within(showAs).getByRole('radio', { name: 'Heat map' })).not.toBeChecked();
    // Before View:, the search and every filter (18 §2.2's toolbar, first).
    const pill = screen.getByRole('button', { name: 'View: Standard' });
    expect(showAs.compareDocumentPosition(pill) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(showAs.compareDocumentPosition(screen.getAllByRole('searchbox', { name: 'Search Risks' })[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.click(within(showAs).getByRole('radio', { name: 'Heat map' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&stage=released&residualLikelihood=Likely&sort=targetDate%3Aasc&pageSize=25&display=heat-map', { scroll: false });
  });

  it('returns to the table with the same filters and no display parameter', async () => {
    const user = userEvent.setup();
    renderRegister({ display: 'heat-map', heatMap, query: filtered });

    const showAs = screen.getByRole('radiogroup', { name: 'Show as' });
    expect(within(showAs).getByRole('radio', { name: 'Heat map' })).toBeChecked();
    await user.click(within(showAs).getByRole('radio', { name: 'Table' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&stage=released&residualLikelihood=Likely&sort=targetDate%3Aasc&pageSize=25', { scroll: false });
  });

  it('draws the heat map in the table’s place, keeping the filters, chips and search, and no View:, Columns, density or pagination', () => {
    renderRegister({ display: 'heat-map', heatMap, query: filtered });

    expect(screen.getByText('The heat map of these filters')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Risk Register results' })).not.toBeInTheDocument();
    for (const name of [/^View:/, /^Columns/, 'Use compact density', 'Use default density', 'Previous page', 'Next page']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('combobox', { name: 'Rows per page' })).not.toBeInTheDocument();
    expect(screen.queryByText('82 results')).not.toBeInTheDocument();
    expect(screen.getAllByRole('searchbox', { name: 'Search Risks' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'More filters' })).toBeInTheDocument();
    for (const chip of ['Search: portal', 'Stage: Released']) expect(screen.getByText(chip)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });

  it('keeps the heat map while a chip is removed, the filters clear or a filter changes', async () => {
    const user = userEvent.setup();
    renderRegister({ display: 'heat-map', heatMap, query: filtered });

    await user.click(screen.getByRole('button', { name: 'Remove Stage filter' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&residualLikelihood=Likely&sort=targetDate%3Aasc&pageSize=25&display=heat-map', { scroll: false });
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(replace).toHaveBeenLastCalledWith('/app/risks?sort=targetDate%3Aasc&pageSize=25&display=heat-map', { scroll: false });
    await user.selectOptions(screen.getAllByRole('combobox', { name: 'Residual rating' })[0]!, 'High');
    expect(replace).toHaveBeenLastCalledWith('/app/risks?q=portal&residualRating=High&stage=released&residualLikelihood=Likely&sort=targetDate%3Aasc&pageSize=25&display=heat-map', { scroll: false });
  });

  it('never sets the display when a view is chosen (UI-D17)', async () => {
    const user = userEvent.setup();
    renderRegister({ display: 'table' });

    await user.click(screen.getByRole('button', { name: 'View: Standard' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Project' }));
    const address = String(replace.mock.lastCall?.[0]);
    expect(address).toBe('/app/risks?assessmentType=Project&sort=residualRating%3Adesc&pageSize=25');
    expect(address).not.toContain('display');
  });
});
