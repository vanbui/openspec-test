import '@testing-library/jest-dom/vitest';

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { PastePreviewDialog } from './paste-preview-dialog';
import type { RiskTableProps } from './risk-table';
import type { BridgeRef, ClipboardBridge } from './risk-table-clipboard-ui';
import { riskTableColumns, type RiskTableRow } from './risk-table-columns';
import { changedCellCount, emptyChangeSet, type ChangeSet } from './risk-table-domain';
import type { ServedScale } from './risk-scale-domain';

/*
 * 18-13 (18-UI-SPEC §3.6, §12 X2, orchestrator amendment 3; D-19, D-22; X-55; F-W19): the paste preview's apply rules.
 * With one invalid cell there is no primary, only `Apply the 11 valid changes` under `Nothing is applied until you
 * choose.`; with none, `Apply paste`; `Cancel paste` and Escape apply nothing; a pending name reads `Matching names…`
 * with a skeleton after 300ms; a paste past the save's byte bound or the 1,000-risk cap shows its refusal and no table;
 * `Show` stacks below md; a rating that departs from the derived one asks for a reason.
 */

const resolvePasteValuesAction = vi.fn(async ({ values }: { values: string[] }) => ({ ok: true, results: Object.fromEntries(values.map((value) => [value.toLowerCase(), { kind: 'none' }])) }));
vi.mock('./risk-table-actions', () => ({ resolvePasteValuesAction: (input: { values: string[] }) => resolvePasteValuesAction(input), saveRiskChangesAction: vi.fn() }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

const SCALE: ServedScale = {
  likelihoods: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].map((label, index) => ({ label, score: index + 1 })),
  consequences: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((label, index) => ({ label, score: index + 1 })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 },
    { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 },
    { rating: 'Critical', minScore: 20, maxScore: 25 },
  ],
};

function risk(index: number, fields: Record<string, unknown> = {}): RiskTableRow {
  return { documentId: `risk${index}`, riskNumber: `RSK-2026-00000${index}`, withdrawal: null, ...fields } as unknown as RiskTableRow;
}

type Setup = {
  rows?: RiskTableRow[];
  /** The rows the read served, when the view shows fewer (18-REVIEW WD-04). */
  served?: RiskTableRow[];
  visible?: string[];
  riskCount?: number;
  searchPeople?: RiskTableProps['searchPeople'];
  set?: ChangeSet;
};

function bridgeFor({ rows = [risk(1), risk(2), risk(3)], served, visible = ['riskNumber', 'riskStatement', 'riskCategory', 'targetDate', 'treatmentStatus'], riskCount, searchPeople, set }: Setup = {}) {
  const columns = riskTableColumns({ actor: 'analyst', released: false, lookups: { people: {}, records: {} }, scale: SCALE });
  const record = vi.fn();
  const show = vi.fn();
  const focus = vi.fn();
  const props = {
    assessment: { documentId: 'assessment1', assessmentNumber: 'ASM-2026-000001' },
    rows: riskCount === undefined ? served ?? rows : Array.from({ length: riskCount }, (_, index) => risk(index)),
    columns,
    mode: { editable: true, reason: null },
    densityUserId: 'user',
    riskScale: SCALE,
    ...(searchPeople ? { searchPeople } : {}),
  } as RiskTableProps;
  const bridge: ClipboardBridge = {
    props,
    rows,
    columns,
    visible,
    api: null,
    set: set ?? emptyChangeSet('assessment1'),
    stored: rows as never,
    display: (row, column) => column.display(row),
    writable: () => true,
    record,
    announce: vi.fn(),
    focus,
    show,
    clear: vi.fn(),
    removeRow: vi.fn(),
    refresh: vi.fn(),
  };
  return { ref: { current: bridge } as BridgeRef, record, show, focus };
}

const TWELVE = [
  ['First pasted statement', 'Access control', '30/11/2026', 'in progress'],
  ['Second pasted statement', 'Resilience', '31/02/2026', 'Complete'],
  ['Third pasted statement', 'Third-party', '1/12/2026', 'not started'],
];

function renderPreview(table: string[][], setup: Setup = {}, activeCell = { rowId: 'risk1', columnId: 'riskStatement' }) {
  const parts = bridgeFor(setup);
  const onClose = vi.fn();
  render(<PastePreviewDialog activeCell={activeCell} bridge={parts.ref} onClose={onClose} selected={[]} table={table} />);
  return { ...parts, onClose };
}

describe('the paste preview (X-55)', () => {
  it('with one invalid cell offers no primary, only the valid changes under the hold line', async () => {
    const { record } = renderPreview(TWELVE);
    const dialog = await screen.findByRole('dialog', { name: 'Paste 3 rows by 4 columns' });
    expect(dialog).toHaveTextContent('Placed from RSK-2026-000001 · Risk statement, by position.');
    await within(dialog).findByText('12 changes to 3 risks · 1 cell needs attention');
    expect(within(dialog).getByText('Enter a date as dd/mm/yyyy, for example 30/11/2026.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Apply paste' })).toBeNull();
    expect(within(dialog).getByText('Nothing is applied until you choose.')).toBeInTheDocument();
    const apply = within(dialog).getByRole('button', { name: 'Apply the 11 valid changes' });
    expect(apply).toHaveAttribute('data-variant', 'outline');
    expect(within(dialog).getByText('Pasted as “in progress”')).toBeInTheDocument();
    expect(within(dialog).getByText('Pasted as “30/11/2026”')).toBeInTheDocument();
    await userEvent.click(apply);
    expect(record).toHaveBeenCalledTimes(1);
    const [label, before, after] = record.mock.calls[0]! as [string, ChangeSet, ChangeSet];
    expect(label).toBe('the paste of 11 cells');
    expect(changedCellCount(before)).toBe(0);
    expect(changedCellCount(after)).toBe(11);
  });

  it('with no error offers Apply paste as the primary, applied as one step with focus on the first changed cell', async () => {
    const { record, focus } = renderPreview(TWELVE.map((row) => row.map((cell) => (cell === '31/02/2026' ? '28/02/2026' : cell))));
    const dialog = await screen.findByRole('dialog', { name: 'Paste 3 rows by 4 columns' });
    const apply = await within(dialog).findByRole('button', { name: 'Apply paste' });
    expect(within(dialog).queryByText('Nothing is applied until you choose.')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /^Apply the / })).toBeNull();
    await userEvent.click(apply);
    expect(record).toHaveBeenCalledTimes(1);
    expect(changedCellCount(record.mock.calls[0]![2] as ChangeSet)).toBe(12);
    expect(focus).toHaveBeenCalledWith({ rowId: 'risk1', columnId: 'riskStatement' });
  });

  it('applies nothing on Cancel paste or Escape', async () => {
    const cancelled = renderPreview(TWELVE);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel paste' }));
    expect(cancelled.onClose).toHaveBeenCalledTimes(1);
    expect(cancelled.record).not.toHaveBeenCalled();
    cancelled.onClose.mockClear();
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    expect(cancelled.onClose).toHaveBeenCalled();
    expect(cancelled.record).not.toHaveBeenCalled();
  });

  it('shows Matching names… while a name is looked up, and a skeleton row per pending name after 300ms', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const searchPeople = vi.fn(() => new Promise<never>(() => {}));
      renderPreview([['Jane Doe'], ['Bob Doe']], { visible: ['riskNumber', 'treatmentOwner'], searchPeople }, { rowId: 'risk1', columnId: 'treatmentOwner' });
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Matching names…')).toBeInTheDocument();
      expect(searchPeople).toHaveBeenCalledTimes(1);
      expect(searchPeople).toHaveBeenCalledWith({ search: 'Jane Doe' });
      expect(dialog.querySelector('[data-slot="paste-preview-skeleton"]')).toBeNull();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(dialog.querySelectorAll('[data-slot="paste-preview-skeleton"] [data-slot="skeleton"]')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses a paste past the save’s byte bound, with no table', async () => {
    const long = 'x'.repeat(60_000);
    renderPreview(Array.from({ length: 20 }, (_, index) => [`${long} ${index}`]), { rows: [risk(1)] });
    const dialog = await screen.findByRole('dialog', { name: 'Paste 20 rows by 1 column' });
    expect(await within(dialog).findByText('Save your changes first, then paste the rest.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('table')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /^Apply/ })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Cancel paste' })).toBeInTheDocument();
  });

  it('refuses a paste past the 1,000-risk cap, with no table', async () => {
    renderPreview([['One'], ['Two'], ['Three']], { rows: [risk(1)], riskCount: 999 });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('This paste would make 1,001 risks, more than the 1,000 an assessment holds.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('table')).toBeNull();
  });

  it('draws Show as a segmented control that stacks below md, with its counts', async () => {
    renderPreview(TWELVE);
    const dialog = await screen.findByRole('dialog');
    const group = await within(dialog).findByRole('radiogroup', { name: 'Show' });
    expect(group.className).toContain('grid-flow-row');
    expect(within(group).getByRole('radio', { name: 'All (12)' })).toBeChecked();
    await userEvent.click(within(group).getByRole('radio', { name: 'Needs attention (1)' }));
    const table = within(dialog).getByRole('table');
    expect(within(table).getAllByRole('rowheader')).toHaveLength(1);
    expect(within(table).getByRole('rowheader', { name: 'RSK-2026-000002 · Target date' })).toBeInTheDocument();
  });

  it('asks for a reason where a pasted rating departs from the derived one, an error until it has one', async () => {
    const rows = [risk(1, { inherentLikelihood: 'Rare', highestInherentConsequence: 'Minor', inherentRating: 'Low' })];
    const { record } = renderPreview([['high']], { rows, visible: ['riskNumber', 'inherentRating'] }, { rowId: 'risk1', columnId: 'inherentRating' });
    const dialog = await screen.findByRole('dialog', { name: 'Paste 1 row by 1 column' });
    expect(await within(dialog).findByText('Give a reason for overriding the derived rating (Low).')).toBeInTheDocument();
    expect(within(dialog).getByText('Pasted as “high”')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Apply paste' })).toBeNull();
    await userEvent.type(within(dialog).getByLabelText('Reason for the override'), 'The bank holds the files');
    const apply = await within(dialog).findByRole('button', { name: 'Apply paste' });
    await userEvent.click(apply);
    const after = record.mock.calls[0]![2] as ChangeSet;
    expect(after.edits.risk1?.inherentRating?.value).toBe('High');
    expect(after.edits.risk1?.inherentRatingOverrideReason?.value).toBe('The bank holds the files');
  });

  it('adds the rows past the end as new risks, named New risk {i}', async () => {
    const { record } = renderPreview([['Only statement'], ['A brand new statement']], { rows: [risk(1)], visible: ['riskNumber', 'riskStatement'] });
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('1 new risk will be added for the rows past the end.');
    expect(await within(dialog).findByRole('rowheader', { name: 'New risk 1 · Risk statement' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apply paste' }));
    const after = record.mock.calls[0]![2] as ChangeSet;
    expect(after.newRows).toHaveLength(1);
    expect(after.newRows[0]!.fields.riskStatement).toBe('A brand new statement');
  });

  it('names an unknown risk number and a name that matches no one in family X2’s words', async () => {
    const searchPeople = vi.fn(async () => ({ ok: true as const, data: [] }));
    renderPreview([['Risk number', 'Suggested treatment owner'], ['RSK-2026-000001', 'Nobody Here'], ['RSK-2026-999999', 'Jane Doe']], { searchPeople, visible: ['riskNumber', 'treatmentOwner'] });
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Matched rows by risk number.');
    expect(await within(dialog).findByText('RSK-2026-999999 isn’t a risk in this assessment.')).toBeInTheDocument();
    expect(within(dialog).getByText('No one eligible is called “Nobody Here”.')).toBeInTheDocument();
    await waitFor(() => expect(searchPeople).toHaveBeenCalledTimes(1));
  });

  it('places the cells of a risk the view hides, never a withdrawn risk’s, and calls an unserved number unknown (18-REVIEW WD-04)', async () => {
    const served = [risk(1), risk(2), risk(3), risk(4, { withdrawal: { reason: 'Duplicate', at: '2026-11-20T03:00:00.000Z', by: null } })];
    const { record } = renderPreview(
      [['Risk number', 'Risk statement'], ['RSK-2026-000003', 'Hidden but real'], ['RSK-2026-000004', 'Withdrawn'], ['RSK-2026-999999', 'Not a risk']],
      { rows: [risk(1), risk(2)], served, visible: ['riskNumber', 'riskStatement'] },
    );
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('rowheader', { name: 'RSK-2026-000003 · Risk statement' })).toBeInTheDocument();
    expect(within(dialog).queryByText('RSK-2026-000003 isn’t a risk in this assessment.')).toBeNull();
    expect(within(dialog).queryByRole('rowheader', { name: 'RSK-2026-000004 · Risk statement' })).toBeNull();
    expect(within(dialog).getByText('RSK-2026-999999 isn’t a risk in this assessment.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /^Apply/ }));
    const after = record.mock.calls[0]![2] as ChangeSet;
    expect(after.edits.risk3?.riskStatement?.value).toBe('Hidden but real');
  });
});
