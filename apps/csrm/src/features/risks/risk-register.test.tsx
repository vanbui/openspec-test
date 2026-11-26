import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { searchAfterPause } from '@/test/debounced-search';
import { PageHeader } from '@/components/shell/app-shell';
import type { RiskPickerOption, RiskRegisterItem, RiskRegisterPayload, RiskRegisterQuery } from './risk-schema';
import { RiskRegisterTable } from './risk-register';
import { RiskRegisterFilters } from './risk-register-filters';

const replace = vi.fn();
let search = '';

vi.mock('server-only', () => ({}));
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
} = {
  owners: [{ documentId: 'user-bob', label: 'Bob Doe' }],
  assessments: [{ documentId: 'assessment-alpha', label: 'RA-2026-001 · Customer portal' }],
  systems: [{ documentId: 'system-portal', label: 'Customer portal' }],
  assets: [{ documentId: 'asset-identity', label: 'Identity records' }],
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

describe('RiskRegisterTable', () => {
  it('renders the honest responsive register contract with eight sortable columns', () => {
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
      ['RSK-2026-020', 'Not Started', 'neutral'],
      ['RSK-2026-021', 'In Progress', 'info'],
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
    expect(badge, 'the treatment status badge').toHaveTextContent(/^In Progress$/);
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
      ['no-target-date', 'No target date'],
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
