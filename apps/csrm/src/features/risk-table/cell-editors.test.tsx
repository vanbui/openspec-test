import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { MatrixPicker, MatrixPickerPanel } from './matrix-picker';
import { RiskTable } from './risk-table';
import { riskTableColumns } from './risk-table-columns';
import { ratingReading, type ServedScale } from './risk-scale-domain';

/*
 * 18-12 (18-UI-SPEC §2.4, §4; D-11, D-20 to D-22; X-57): each cell's editor, the matrix picker on the served scale, and
 * how ratings read. The scale is passed in as the analyst detail serves it; the web holds none of its own.
 */

vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});
vi.mock('./risk-table-actions', () => ({ saveRiskChangesAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

const descriptions = (level: string) => ({
  financial: `${level} financial`, operational: `${level} operational`, regulatoryLegal: `${level} regulatory`,
  reputational: `${level} reputational`, privacy: `${level} privacy`, safety: `${level} safety`,
});

const SCALE: ServedScale = {
  likelihoods: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].map((label, index) => ({ label, score: index + 1, description: `${label} happens.` })),
  consequences: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((label, index) => ({ label, score: index + 1, descriptions: descriptions(label) })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 },
    { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 },
    { rating: 'Critical', minScore: 20, maxScore: 25 },
  ],
};

describe('the matrix picker (X-57; §4.1)', () => {
  const current = { likelihood: 'Possible', consequence: 'Moderate', rating: 'Moderate', reason: null };

  it('renders 25 radios named by likelihood, consequence, score and band, under the title', () => {
    render(<MatrixPickerPanel current={current} onApply={vi.fn()} onCancel={vi.fn()} riskNumber="RSK-0001" scale={SCALE} stage="inherent" />);
    const group = screen.getByRole('radiogroup', { name: 'Inherent rating for RSK-0001' });
    expect(within(group).getAllByRole('radio')).toHaveLength(25);
    expect(within(group).getByRole('radio', { name: 'Likelihood Likely, consequence Major: 16, High' })).toHaveAttribute('aria-checked', 'false');
    expect(within(group).getByRole('radio', { name: 'Likelihood Possible, consequence Moderate: 9, Moderate' })).toHaveAttribute('aria-checked', 'true');
    // 18-UI-REVIEW U-08 (Typography: Heading 16px/600 for dialog titles): the title takes the Heading role, not 14px/600.
    const title = screen.getByRole('heading', { name: 'Inherent rating for RSK-0001' });
    expect(title).toHaveClass('text-heading-sm');
    expect(title).not.toHaveClass('text-sm', 'font-semibold');
  });

  it('moves and checks in two dimensions with the arrows, and the descriptions follow the focused cell', async () => {
    const user = userEvent.setup();
    render(<MatrixPickerPanel current={current} onApply={vi.fn()} onCancel={vi.fn()} riskNumber="RSK-0001" scale={SCALE} stage="inherent" />);
    const start = screen.getByRole('radio', { name: 'Likelihood Possible, consequence Moderate: 9, Moderate' });
    await waitFor(() => expect(start).toHaveFocus());
    await user.keyboard('{ArrowUp}{ArrowRight}');
    const moved = screen.getByRole('radio', { name: 'Likelihood Likely, consequence Major: 16, High' });
    expect(moved).toHaveFocus();
    expect(moved).toHaveAttribute('aria-checked', 'true');
    const panel = screen.getByRole('radiogroup').parentElement!;
    expect(panel).toHaveTextContent('Likely happens.');
    expect(panel).toHaveTextContent('Major financial');
    expect(within(panel).getByText('Regulatory and legal')).toBeInTheDocument();
  });

  it('refuses an override without a reason, writing nothing, and writes the stage with one', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<MatrixPickerPanel current={{ likelihood: 'Possible', consequence: 'Major', rating: 'High', reason: null }} onApply={onApply} onCancel={vi.fn()} riskNumber="RSK-0001" scale={SCALE} stage="inherent" />);
    expect(screen.queryByRole('textbox', { name: 'Reason for the override' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Override the rating' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rating' }), 'Critical');
    expect(screen.getByRole('textbox', { name: 'Reason for the override' })).toHaveAccessibleDescription(/Say why this rating differs from the matrix\. Analysts and the people taking part see it\./);
    await user.click(screen.getByRole('button', { name: 'Apply rating' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Give a reason for overriding the derived rating (High).');
    expect(onApply).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox', { name: 'Reason for the override' }), 'Board advice');
    await user.click(screen.getByRole('button', { name: 'Apply rating' }));
    expect(onApply).toHaveBeenCalledWith({ inherentRating: 'Critical', inherentRatingOverrideReason: 'Board advice' });
  });

  /* 18-REVIEW WG-04 (§2.5's "Commit, then save"): in the grid's picker Ctrl+S applies the rating and asks for the save. */
  it('Ctrl+S in the grid’s picker applies the rating and asks for the save; the sheet’s panel leaves it', async () => {
    const onApply = vi.fn();
    const { unmount } = render(<MatrixPicker current={current} onApply={onApply} onCancel={vi.fn()} riskNumber="RSK-0001" scale={SCALE} stage="inherent" />);
    const start = await screen.findByRole('radio', { name: 'Likelihood Possible, consequence Moderate: 9, Moderate' });
    fireEvent.keyDown(start, { key: 'ArrowUp' });
    const moved = screen.getByRole('radio', { name: 'Likelihood Likely, consequence Moderate: 12, High' });
    expect(fireEvent.keyDown(moved, { key: 's', ctrlKey: true })).toBe(false);
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ inherentLikelihood: 'Likely' }), true);
    unmount();

    const sheetApply = vi.fn();
    render(<MatrixPickerPanel current={current} onApply={sheetApply} onCancel={vi.fn()} riskNumber="RSK-0001" scale={SCALE} stage="inherent" />);
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Likelihood Possible, consequence Moderate: 9, Moderate' }), { key: 's', ctrlKey: true });
    expect(sheetApply).not.toHaveBeenCalled();
  });

  it('Cancel rating writes nothing', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onCancel = vi.fn();
    render(<MatrixPickerPanel current={current} onApply={onApply} onCancel={onCancel} riskNumber="RSK-0001" scale={SCALE} stage="residual" />);
    expect(screen.getByRole('radiogroup', { name: 'Residual rating for RSK-0001' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel rating' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
  });
});

describe('how ratings read (§4.3)', () => {
  const read = (values: Partial<Parameters<typeof ratingReading>[1]>) => ratingReading(SCALE, { likelihood: 'Likely', consequence: 'Major', rating: 'High', reason: null, released: false, ...values });

  it('reads derived, overridden, missing an input, off the scale and released', () => {
    expect(read({})).toMatchObject({ kind: 'derived', value: 'High', line: 'Derived from Likely × Major = 16.' });
    expect(read({ rating: 'Critical', reason: 'Board advice' })).toMatchObject({ kind: 'overridden', value: 'Critical', line: 'Overridden from High: “Board advice”' });
    expect(read({ likelihood: null, rating: null })).toMatchObject({ kind: 'missing-input', value: null, line: 'Set likelihood and consequence' });
    expect(read({ rating: 'Medium' })).toMatchObject({ kind: 'off-scale', value: 'Medium', line: '“Medium” isn’t on the scale. Choose a level.', use: 'High' });
    expect(read({ rating: 'Critical', released: true })).toMatchObject({ kind: 'released', value: 'Critical', line: 'As released.' });
  });
});

function analystRisk(index: number, extra: Partial<AnalystRiskDetail> = {}): AnalystRiskDetail {
  return {
    documentId: `risk-${index}`, riskNumber: `RSK-000${index}`, issueStatement: null, riskStatement: `Statement ${index}`,
    riskCategory: 'Access control', riskSubCategory: null, riskCause: null, potentialImpact: null, riskType: null, riskOwner: null,
    informationSystemImpacted: null, informationAssetImpacted: null, dataClassification: 'Internal',
    inherentLikelihood: 'Possible', highestInherentConsequence: 'Moderate', inherentRating: 'Moderate', inherentRatingRationale: null,
    residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate', residualRatingRationale: null,
    controlEffectiveness: null, riskVelocity: null, identifiedDate: null, targetDate: null, closureDate: null, isExempted: null,
    exemptionReviewDate: null, escalationDetails: null, comments: null, riskCommunicationDate: null, treatmentAction: 'Treat',
    treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null, treatmentStatus: null, aiProvenance: null, withdrawal: null,
    ...extra,
  } as AnalystRiskDetail;
}

function renderTable(rows: readonly AnalystRiskDetail[]) {
  return render(
    <RiskTable
      assessment={{ documentId: 'assessment-1', assessmentNumber: 'RA-0001' }}
      columns={riskTableColumns({ actor: 'analyst', released: false })}
      densityUserId="risk-table"
      mode={{ editable: true, reason: null }}
      riskScale={SCALE}
      rows={rows}
    />,
  );
}

const grid = () => screen.getByRole('grid', { name: 'Risks' });
function cellOf(riskNumber: string, header: string): HTMLElement {
  const headers = within(grid()).getAllByRole('columnheader');
  const exact = headers.findIndex((candidate) => candidate.textContent?.trim() === header);
  const index = exact >= 0 ? exact : headers.findIndex((candidate) => candidate.textContent?.includes(header));
  const row = within(grid()).getByRole('rowheader', { name: new RegExp(riskNumber) }).closest('tr')!;
  return Array.from(row.children)[index] as HTMLElement;
}
const cellLine = () => document.querySelector('[data-slot="risk-table-cell-line"]')!;

describe('typing into the stage cells (§4.2)', () => {
  it('converts a typed score to its level, and refuses a score off the scale', async () => {
    const user = userEvent.setup();
    renderTable([analystRisk(1)]);
    act(() => cellOf('RSK-0001', 'Inherent likelihood').focus());
    await user.click(cellOf('RSK-0001', 'Inherent likelihood'));
    await user.keyboard('4');
    await screen.findByRole('textbox');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(cellOf('RSK-0001', 'Inherent likelihood')).toHaveTextContent('Likely'));
    // Changing an input recomputes the rating at once as derived: Likely × Moderate = 12, High.
    expect(cellOf('RSK-0001', 'Inherent rating')).toHaveTextContent('High');

    act(() => cellOf('RSK-0001', 'Highest inherent consequence').focus());
    await user.click(cellOf('RSK-0001', 'Highest inherent consequence'));
    await user.keyboard('6');
    await screen.findByRole('textbox');
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(cellLine()).toHaveTextContent('Choose a level from the scale.'));
  });

  it('says that changing an input clears the stage’s override before saving', async () => {
    const user = userEvent.setup();
    renderTable([analystRisk(1, { inherentRating: 'Critical', inherentRatingOverrideReason: 'Board advice' } as Partial<AnalystRiskDetail>)]);
    act(() => cellOf('RSK-0001', 'Highest inherent consequence').focus());
    await user.click(cellOf('RSK-0001', 'Highest inherent consequence'));
    await user.keyboard('4');
    await screen.findByRole('textbox');
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(cellLine()).toHaveTextContent('Changing likelihood or consequence clears the override “Board advice”.'));
  });

  it('Enter on a rating cell opens the matrix; Apply rating writes the stage as one undo step', async () => {
    const user = userEvent.setup();
    renderTable([analystRisk(1)]);
    act(() => cellOf('RSK-0001', 'Inherent rating').focus());
    await user.click(cellOf('RSK-0001', 'Inherent rating'));
    await user.keyboard('{Enter}');
    const group = await screen.findByRole('radiogroup', { name: 'Inherent rating for RSK-0001' });
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Likelihood Possible, consequence Moderate: 9, Moderate' })).toHaveFocus());
    await user.keyboard('{ArrowUp}{ArrowRight}');
    await user.click(screen.getByRole('button', { name: 'Apply rating' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Inherent likelihood')).toHaveTextContent('Likely'));
    expect(cellOf('RSK-0001', 'Highest inherent consequence')).toHaveTextContent('Major');
    expect(cellOf('RSK-0001', 'Inherent rating')).toHaveTextContent('High');
    act(() => cellOf('RSK-0001', 'Inherent rating').focus());
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(cellOf('RSK-0001', 'Inherent likelihood')).toHaveTextContent('Possible'));
    expect(cellOf('RSK-0001', 'Highest inherent consequence')).toHaveTextContent('Moderate');
    expect(cellOf('RSK-0001', 'Inherent rating')).toHaveTextContent('Moderate');
  });
});

/* ---- 18-12 Task 3: the record, control and long-text editors, read-only cells and `Needed to submit` (§2.3, §2.4) ---- */

type Searched = { ok: true; data: readonly { documentId: string; name: string; displayName?: string }[] };

function renderEditable(rows: readonly AnalystRiskDetail[], extra: Partial<Parameters<typeof RiskTable>[0]> = {}) {
  return render(
    <RiskTable
      assessment={{ documentId: 'assessment-1', assessmentNumber: 'RA-0001' }}
      columns={riskTableColumns({ actor: 'analyst', released: false, lookups: { records: { 'type-1': 'Access', 'control-impl-1': 'unused' } } })}
      densityUserId="risk-table"
      mode={{ editable: true, reason: null }}
      riskScale={SCALE}
      rows={rows}
      {...extra}
    />,
  );
}

async function openEditor(user: ReturnType<typeof userEvent.setup>, riskNumber: string, header: string) {
  act(() => cellOf(riskNumber, header).focus());
  await user.click(cellOf(riskNumber, header));
  await user.keyboard('{Enter}');
}

describe('every editable kind has its editor (D-11; §2.4)', () => {
  it('a date reads 30/1/2026 and 2026-11-30, and opens a calendar on Alt+ArrowDown', async () => {
    const user = userEvent.setup();
    renderEditable([analystRisk(1)]);
    await openEditor(user, 'RSK-0001', 'Target date');
    const field = await screen.findByRole('textbox');
    await user.type(field, '30/1/2026');
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(await screen.findByRole('grid', { name: /January 2026/ })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(field).toHaveFocus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(cellOf('RSK-0001', 'Target date')).toHaveTextContent('30 Jan 2026'));
  });

  it('a person comes from the hardened search and shows by name', async () => {
    const user = userEvent.setup();
    const searchPeople = vi.fn(async () => ({ ok: true as const, data: [{ documentId: 'user-jane', displayName: 'Jane Doe' }] }));
    renderEditable([analystRisk(1)], { searchPeople });
    await openEditor(user, 'RSK-0001', 'Risk owner');
    const picker = await screen.findByRole('combobox', { name: 'RSK-0001 · Risk owner' });
    await user.type(picker, 'Ja');
    await user.click(await screen.findByRole('option', { name: 'Jane Doe' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Risk owner')).toHaveTextContent('Jane Doe'));
    expect(searchPeople).toHaveBeenCalledWith({ search: 'Ja' });
  });

  /* 18-REVIEW WG-15 (§2.5's editing column: `Tab`, `Shift+Tab` move right or left): a picker holds no value until a
   * choice, so Tab leaves the cell unchanged and moves, rather than staying put. */
  it('Tab and Shift+Tab in the person picker leave the cell unchanged and move right or left', async () => {
    const user = userEvent.setup();
    renderEditable([analystRisk(1)], { searchPeople: vi.fn(async () => ({ ok: true as const, data: [] })) });
    const headers = within(grid()).getAllByRole('columnheader').map((header) => header.textContent?.trim());
    const at = headers.indexOf('Risk owner');
    await openEditor(user, 'RSK-0001', 'Risk owner');
    await screen.findByRole('combobox', { name: 'RSK-0001 · Risk owner' });
    await user.keyboard('{Tab}');
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'RSK-0001 · Risk owner' })).toBeNull());
    await waitFor(() => expect(cellOf('RSK-0001', headers[at + 1]!)).toHaveFocus());
    expect(cellOf('RSK-0001', 'Risk owner')).toHaveTextContent('Needed to submit');

    await openEditor(user, 'RSK-0001', 'Risk owner');
    await screen.findByRole('combobox', { name: 'RSK-0001 · Risk owner' });
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    await waitFor(() => expect(cellOf('RSK-0001', headers[at - 1]!)).toHaveFocus());
  });

  it('Risk Type, the impacted system and the impacted asset open the record picker, committing the name and the id', async () => {
    const user = userEvent.setup();
    const searchSystems = vi.fn(async (): Promise<Searched> => ({ ok: true, data: [{ documentId: 'system-1', name: 'Payroll' }] }));
    const searchAssets = vi.fn(async (): Promise<Searched> => ({ ok: true, data: [{ documentId: 'asset-1', name: 'Bank file' }] }));
    renderEditable([analystRisk(1)], { searchSystems, searchAssets, riskTypes: [{ documentId: 'type-1', name: 'Access' }, { documentId: 'type-2', name: 'Resilience' }] });

    await openEditor(user, 'RSK-0001', 'Risk type');
    await user.type(await screen.findByRole('combobox', { name: 'RSK-0001 · Risk type' }), 'Res');
    await user.click(await screen.findByRole('option', { name: 'Resilience' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Risk type')).toHaveTextContent('Resilience'));

    await openEditor(user, 'RSK-0001', 'Information system impacted');
    await user.type(await screen.findByRole('combobox', { name: 'RSK-0001 · Information system impacted' }), 'Pay');
    await user.click(await screen.findByRole('option', { name: 'Payroll' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Information system impacted')).toHaveTextContent('Payroll'));

    await openEditor(user, 'RSK-0001', 'Information asset impacted');
    await user.type(await screen.findByRole('combobox', { name: 'RSK-0001 · Information asset impacted' }), 'Ban');
    await user.click(await screen.findByRole('option', { name: 'Bank file' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Information asset impacted')).toHaveTextContent('Bank file'));
  });

  it('the mitigation controls cell counts the controls, lists them in the cell line, and its picker adds a planned one', async () => {
    const user = userEvent.setup();
    const searchControls = vi.fn(async (): Promise<Searched> => ({ ok: true, data: [{ documentId: 'control-2', name: 'CTL-02 · Backups' }] }));
    const risk = { ...analystRisk(1), controlImplementations: [{ documentId: 'impl-1', controlNumber: 'CTL-01', title: 'Access reviews', status: 'Existing' }] } as AnalystRiskDetail;
    renderEditable([risk], { searchControls });
    expect(cellOf('RSK-0001', 'Mitigation controls')).toHaveTextContent('1 control');
    act(() => cellOf('RSK-0001', 'Mitigation controls').focus());
    await user.click(cellOf('RSK-0001', 'Mitigation controls'));
    await waitFor(() => expect(cellLine()).toHaveTextContent('CTL-01 · Access reviews · Existing'));
    await user.keyboard('{Enter}');
    await user.type(await screen.findByRole('combobox', { name: 'RSK-0001 · Mitigation controls' }), 'CTL');
    await user.click(await screen.findByRole('option', { name: 'CTL-02 · Backups' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Mitigation controls')).toHaveTextContent('2 controls'));
    expect(within(cellOf('RSK-0001', 'Mitigation controls')).getByRole('img', { name: 'Unsaved change' })).toBeInTheDocument();
    expect(cellLine()).toHaveTextContent('CTL-02 · Backups · Planned');
  });

  it('long text grows in its editor; Shift+Enter breaks the line and Enter commits', async () => {
    const user = userEvent.setup();
    renderEditable([analystRisk(1)]);
    await openEditor(user, 'RSK-0001', 'Risk statement');
    const editor = await screen.findByRole('textbox');
    expect(editor.tagName).toBe('TEXTAREA');
    await user.clear(editor);
    await user.type(editor, 'First line{Shift>}{Enter}{/Shift}Second line');
    expect(editor).toHaveValue('First line\nSecond line');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('First line Second line'));
  });

  it('a 4,000-character statement keeps its full text in the cell line that describes the grid', async () => {
    const user = userEvent.setup();
    const statement = 'Payroll files could be altered. '.repeat(125);
    renderEditable([analystRisk(1, { riskStatement: statement })]);
    act(() => cellOf('RSK-0001', 'Risk statement').focus());
    await user.click(cellOf('RSK-0001', 'Risk statement'));
    await waitFor(() => expect(cellLine().textContent).toContain(statement.trim()));
    expect(grid().getAttribute('aria-describedby') ?? cellOf('RSK-0001', 'Risk statement').getAttribute('aria-describedby')).toContain(cellLine().id);
  });

  it('the risk number cell gives amendment 20’s reason on Enter, and a field submission needs reads Needed to submit', async () => {
    const user = userEvent.setup();
    renderEditable([analystRisk(1, { riskOwner: null, treatmentPlan: null, comments: null })]);
    expect(cellOf('RSK-0001', 'Risk owner')).toHaveTextContent('Needed to submit');
    // Before release the treatment plan's column carries 17.1 §2.6's recommendation label.
    expect(cellOf('RSK-0001', 'Advice to the risk owner')).toHaveTextContent('Needed to submit');
    act(() => cellOf('RSK-0001', 'Risk number').focus());
    await user.click(cellOf('RSK-0001', 'Risk number'));
    await user.keyboard('{Enter}');
    // 18-REVIEW WG-16 (amendment 20): a cell no editor writes in an editable grid says why, in the cell line and aloud.
    await waitFor(() => expect(document.querySelector('[data-slot="risk-table-announcer"]')).toHaveTextContent('You can’t edit Risk number in the table.'));
    expect(cellLine()).toHaveTextContent('You can’t edit Risk number in the table.');
  });
});

/*
 * Phase 22 (22-22; D-18; 22-UI-SPEC §4.2; X-77): the table's Risk Type picker searches the active types only; a risk that
 * holds a retired one reads `{name} (retired)` in its cell and as the picker's selected value, and Clear empties it.
 */
describe('a retired Risk Type in the table (22-22)', () => {
  const riskTypes = [{ documentId: 'type-1', name: 'Access' }, { documentId: 'type-2', name: 'Resilience' }];
  const heldRiskTypes = [{ documentId: 'type-legacy', name: 'Legacy' }];
  const columns = riskTableColumns({ actor: 'analyst', released: false, lookups: { records: { 'type-1': 'Access', 'type-legacy': 'Legacy (retired)' } } });

  it('reads the held type as retired, selected in the picker, and never offers it', async () => {
    const user = userEvent.setup();
    renderEditable([{ ...analystRisk(1), riskType: 'type-legacy' } as AnalystRiskDetail], { columns, riskTypes, heldRiskTypes });
    expect(cellOf('RSK-0001', 'Risk type')).toHaveTextContent('Legacy (retired)');

    await openEditor(user, 'RSK-0001', 'Risk type');
    const picker = await screen.findByRole('combobox', { name: 'RSK-0001 · Risk type' });
    expect(screen.getByText('Selected Risk Type: Legacy (retired)')).toBeInTheDocument();
    await user.type(picker, 'Leg');
    expect(await screen.findByText('No matching Risk Types. Try another name.')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Legacy/ })).toBeNull();
  });

  it('shows an active held type by its name, and Clear empties the cell', async () => {
    const user = userEvent.setup();
    renderEditable([{ ...analystRisk(1), riskType: 'type-1' } as AnalystRiskDetail], { columns, riskTypes, heldRiskTypes });
    await openEditor(user, 'RSK-0001', 'Risk type');
    await screen.findByRole('combobox', { name: 'RSK-0001 · Risk type' });
    expect(screen.getByText('Selected Risk Type: Access')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear RSK-0001 · Risk type' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Risk type')).not.toHaveTextContent('Access'));
  });
});
