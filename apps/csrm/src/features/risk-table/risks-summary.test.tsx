import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/a1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));

import { persistChangeSet } from './risk-table-session';
import { emptyChangeSet } from './risk-table-domain';
import { riskTableColumns, type RiskTableRow } from './risk-table-columns';
import { applyRiskTableView, riskTableRowFromRisk, viewFromSearchParams } from './risk-table-view';
import type { ServedScale } from './risk-scale-domain';
import { RisksSummary } from './risks-summary';

/*
 * 18-17 Task 2 (18-UI-SPEC §1.2; D-06; X-10): the Overview's Risks section. Every figure counts the rows the table would
 * show for its link: the same view module (applyRiskTableView) over the same rows, so the figure and the filtered total
 * agree. A zero is plain text; the stored change set adds the unsaved line with Review changes.
 */

const scale: ServedScale = {
  likelihoods: [{ label: 'Rare', score: 1 }, { label: 'Likely', score: 4 }],
  consequences: [{ label: 'Minor', score: 1 }, { label: 'Major', score: 4 }],
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 3 },
    { rating: 'Moderate', minScore: 4, maxScore: 7 },
    { rating: 'High', minScore: 8, maxScore: 11 },
    { rating: 'Critical', minScore: 12, maxScore: 16 },
  ],
};

const withdrawal = { reason: 'Duplicate', at: '2026-11-01T00:00:00.000Z', by: { documentId: 'bob-id', displayName: 'Bob Doe' } };
function risk(documentId: string, riskNumber: string, fields: Record<string, unknown> = {}): RiskTableRow {
  return { documentId, riskNumber, riskStatement: `Statement ${riskNumber}`, residualRating: null, riskOwner: null, withdrawal: null, aiProvenance: null, controlImplementations: [], ...fields } as unknown as RiskTableRow;
}

const risks: RiskTableRow[] = [
  risk('r1', 'RSK-0001', { residualRating: 'High', riskOwner: 'zoe-id' }),
  risk('r2', 'RSK-0002', { residualRating: 'High' }),
  risk('r3', 'RSK-0003', { residualRating: 'Critical', riskOwner: 'zoe-id', aiProvenance: { outstanding: 2 } }),
  risk('r4', 'RSK-0004', { residualRating: 'Severe', riskOwner: 'zoe-id' }),
  risk('r5', 'RSK-0005', { riskOwner: 'zoe-id' }),
  risk('r6', 'RSK-0006', { residualRating: 'Low', withdrawal }),
];
const lookups = { people: { 'zoe-id': 'Zoe Owner' } };
const facts = { contestByRisk: { r2: { open: 1, answered: 0 } } };
const rows = risks.map((item) => riskTableRowFromRisk(item, { scale, lookups, facts }));
const offeredKeys = riskTableColumns({ actor: 'analyst', released: false, lookups, facts, scale }).map((column) => column.key);
const RISKS = '/app/review/assessments/a1/risks';

function show(props: Partial<Parameters<typeof RisksSummary>[0]> = {}) {
  return render(<RisksSummary assessmentId="a1" draftOwnerKey="owner-1" editable offeredKeys={offeredKeys} rows={rows} {...props} />);
}

/** The rows the table shows for a figure's link: the address read as the Risks route reads it, through the view module. */
function rowsFor(href: string): number {
  const url = new URL(href, 'https://csrm.test');
  expect(url.pathname).toBe(RISKS);
  const address = viewFromSearchParams(url.searchParams, offeredKeys);
  expect(address.addressed).toBe(true);
  return applyRiskTableView(rows, { definition: { schemaVersion: 1, columns: [], sort: [], filters: address.filters ?? [] }, show: address.show }).length;
}

function tiles() {
  const strip = document.querySelector<HTMLElement>('[data-slot="kpi-tile-strip"]');
  expect(strip).not.toBeNull();
  return within(strip!).getAllByRole('listitem').map((item) => ({
    caption: (item.querySelector('[data-slot="kpi-tile-caption"]') ?? item.querySelector('.micro-label'))?.textContent ?? '',
    value: Number(item.querySelector('[data-slot="kpi-tile-value"]')?.textContent ?? 'NaN'),
    href: item.querySelector('a')?.getAttribute('href') ?? null,
  }));
}

afterEach(() => window.sessionStorage.clear());

describe('RisksSummary (18-17; 18-UI-SPEC §1.2; X-10)', () => {
  it('is the Risks section: an h2 Risks region with the id the readiness and figures land on, and Open risks', () => {
    show();
    const region = screen.getByRole('region', { name: 'Risks' });
    expect(region.closest('#risks-summary')).not.toBeNull();
    expect(within(region).getByRole('heading', { level: 2, name: 'Risks' })).toBeInTheDocument();
    expect(within(region).getByRole('link', { name: 'Open risks' })).toHaveAttribute('href', RISKS);
  });

  /*
   * 18-17 (Rule 1; 17-UI-SPEC §5.1, 17.1-UI-SPEC §5.2): the risk list opened with the round's pause line, and the Risks
   * section replaced the list on the Overview, so it opens with the line the page passes; with none it shows no line.
   */
  it('opens with the round’s pause line the page passes, before its figures, and shows none without one', () => {
    const line = 'Editing is paused while acceptance round 1 is open. Recall the round to edit.';
    const { unmount } = show({ pauseLine: line });
    const region = screen.getByRole('region', { name: 'Risks' });
    const pause = within(region).getByText(line, { exact: true });
    expect(pause.tagName).toBe('P');
    expect(pause.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    const strip = region.querySelector('[data-slot="kpi-tile-strip"]')!;
    expect(pause.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    unmount();
    show({ pauseLine: null });
    expect(screen.queryByText(/^Editing is paused while/)).toBeNull();
  });

  it('shows each figure with its count, in §1.2’s order, and links it to exactly the rows that count names', () => {
    show();
    const shown = tiles();
    expect(shown.map((tile) => tile.caption)).toEqual([
      'Active risks', 'Critical', 'High', 'Moderate', 'Low', 'Not rated', 'Not on the scale', 'Without a risk owner', 'AI values to confirm', 'Open contest points', 'Withdrawn',
    ]);
    expect(shown.map((tile) => tile.value)).toEqual([5, 1, 2, 0, 0, 1, 1, 1, 1, 1, 1]);
    for (const tile of shown) {
      if (tile.value === 0) continue;
      expect(tile.href, tile.caption).not.toBeNull();
      expect(rowsFor(tile.href!), tile.caption).toBe(tile.value);
    }
    const byCaption = Object.fromEntries(shown.map((tile) => [tile.caption, tile.href]));
    expect(byCaption['Active risks']).toBe(`${RISKS}?show=active`);
    expect(byCaption.Withdrawn).toBe(`${RISKS}?show=withdrawn`);
    expect(byCaption.High).toBe(`${RISKS}?filter=residualRating%3AoneOf%3AHigh`);
    expect(byCaption['Without a risk owner']).toBe(`${RISKS}?filter=riskOwner%3AisEmpty`);
  });

  /* WR-17 (§1.2): from 768px each residual figure is labelled with its §3.6 badge, as the phone list's are. */
  it('labels each residual figure with its §3.6 badge from 768px (WR-17)', () => {
    show();
    const strip = document.querySelector<HTMLElement>('[data-slot="kpi-tile-strip"]')!;
    const items = within(strip).getAllByRole('listitem');
    for (const [rating, position] of [['Critical', 4], ['High', 3], ['Moderate', 2], ['Low', 1]] as const) {
      const item = items.find((entry) => entry.textContent?.startsWith(rating))!;
      expect(within(item).queryByLabelText(`Severity: ${rating.toLowerCase()} (${position} of 4)`), `${rating} is labelled in plain text`).not.toBeNull();
    }
    const active = items.find((entry) => entry.textContent?.startsWith('Active risks'))!;
    expect(within(active).queryByLabelText(/^Severity:/)).toBeNull();
  });

  it('shows a zero as plain text, not a link', () => {
    show();
    for (const tile of tiles().filter((item) => item.value === 0)) expect(tile.href, tile.caption).toBeNull();
    const list = document.querySelector<HTMLElement>('[data-slot="risks-summary-list"]');
    expect(list).not.toBeNull();
    const moderate = within(list!).getByText('Moderate', { exact: false }).closest('div');
    expect(moderate?.querySelector('a')).toBeNull();
  });

  it('gives the same figures below 768px as a definition list of block links', () => {
    show();
    const list = document.querySelector<HTMLElement>('[data-slot="risks-summary-list"]')!;
    expect(list.tagName).toBe('DL');
    const active = within(list).getByRole('link', { name: /Active risks/ });
    expect(active).toHaveAttribute('href', `${RISKS}?show=active`);
    expect(active).toHaveTextContent('5');
    expect(within(list).getByRole('link', { name: /Withdrawn/ })).toHaveAttribute('href', `${RISKS}?show=withdrawn`);
  });

  it('offers no link for a figure whose column the table does not offer', () => {
    show({ offeredKeys: offeredKeys.filter((key) => key !== 'contestPoints') });
    const contest = tiles().find((tile) => tile.caption === 'Open contest points');
    expect(contest?.value).toBe(1);
    expect(contest?.href).toBeNull();
  });

  it('shows No risks yet with Open risks when the assessment has no risks', () => {
    show({ rows: [] });
    expect(screen.getByText('No risks yet')).toBeInTheDocument();
    expect(screen.getByText('Add a row, paste from Excel or import a file.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open risks' })).toHaveAttribute('href', RISKS);
    expect(document.querySelector('[data-slot="kpi-tile-strip"]')).toBeNull();
  });

  it('says how many changes the table holds unsaved, with Review changes to the changed rows', async () => {
    persistChangeSet({
      ...emptyChangeSet('a1'),
      edits: { r1: { riskStatement: { value: 'New statement', base: 'Statement RSK-0001', label: null }, riskOwner: { value: null, base: 'zoe-id', label: null } } },
    }, 'owner-1');
    show();
    expect(await screen.findByText('2 unsaved changes in the risk table.')).toBeInTheDocument();
    // 18-UI-REVIEW U-01 (Typography: tabular-nums on every count): the unsaved line's count sets tabular figures.
    expect(screen.getByText('2 unsaved changes in the risk table.').closest('.tabular-nums'), 'the unsaved count uses tabular figures').not.toBeNull();
    // 18-UI-REVIEW U-09 (Spacing Scale: block gaps are 16px; the scale has no 20px): the Risks body spaces its blocks by gap-4.
    const body = screen.getByText('2 unsaved changes in the risk table.').closest('p')!.parentElement!;
    expect(body).toHaveClass('gap-4');
    expect(body).not.toHaveClass('gap-5');
    expect(screen.getByRole('link', { name: 'Review changes' })).toHaveAttribute('href', `${RISKS}?changes=1`);
  });

  it('shows no unsaved line without a stored change set, another person’s, or while the table is read-only', () => {
    persistChangeSet({ ...emptyChangeSet('a1'), edits: { r1: { riskStatement: { value: 'x', base: 'y', label: null } } } }, 'someone-else');
    show();
    expect(screen.queryByRole('link', { name: 'Review changes' })).not.toBeInTheDocument();
    persistChangeSet({ ...emptyChangeSet('a1'), edits: { r1: { riskStatement: { value: 'x', base: 'y', label: null } } } }, 'owner-1');
    show({ editable: false });
    expect(screen.queryByRole('link', { name: 'Review changes' })).not.toBeInTheDocument();
  });
});
