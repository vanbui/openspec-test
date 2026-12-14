import '@testing-library/jest-dom/vitest';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { riskTableSaveRefusal } from '@/lib/api/risk-table-refusal-copy';
import { RiskTable, type RiskTableProps } from './risk-table';
import { riskTableColumns, type RiskTableColumn } from './risk-table-columns';

/*
 * 18-11 (18-UI-SPEC §3.2 to §3.5, §12 X1; D-12 to D-15; X-54, X-56): the table's save path against its Server Action.
 * The action is mocked; its refusals are built with family X itself, as the action builds them, so what the table shows
 * is X1's copy. Every refusal keeps the change set (asserted per reason).
 */
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});

const saveRiskChangesAction = vi.hoisted(() => vi.fn());
vi.mock('./risk-table-actions', () => ({ saveRiskChangesAction }));
const toastError = vi.hoisted(() => vi.fn());
const toastWarning = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { error: toastError, warning: toastWarning, success: vi.fn(), dismiss: vi.fn() } }));
const successToast = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/success-toast', () => ({ successToast }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

/* The unsaved-changes bar's tooltips (Radix) measure their trigger; jsdom has no ResizeObserver. */
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

afterEach(() => {
  for (const mock of [saveRiskChangesAction, toastError, toastWarning, successToast, refresh]) mock.mockReset();
});

const ASSESSMENT = { documentId: 'assessment-1', assessmentNumber: 'RA-2026-0042' };

function analystRisk(index: number, fields: Partial<AnalystRiskDetail> = {}): AnalystRiskDetail {
  return {
    documentId: `risk-${index}`,
    riskNumber: `RSK-000${index}`,
    issueStatement: null,
    riskStatement: `Original statement ${index}`,
    riskCategory: 'Access control',
    riskSubCategory: null,
    riskCause: null,
    potentialImpact: null,
    riskType: null,
    riskOwner: null,
    informationSystemImpacted: null,
    informationAssetImpacted: null,
    dataClassification: 'Internal',
    inherentLikelihood: 'Unlikely',
    highestInherentConsequence: 'Major',
    inherentRating: 'Moderate',
    inherentRatingRationale: null,
    residualLikelihood: 'Rare',
    highestResidualConsequence: 'Moderate',
    residualRating: 'Low',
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
    ...fields,
  };
}

const rows = [analystRisk(1), analystRisk(2), analystRisk(3)];

/* The likelihood column opens the text editor here, as a stand-in, so a test can type a level the scale holds or not. */
const columns: RiskTableColumn[] = riskTableColumns({ actor: 'analyst', released: false })
  .map((column) => (column.key === 'inherentLikelihood' ? { ...column, kind: 'text' as const } : column));

function renderTable(props: Partial<RiskTableProps> = {}) {
  return render(
    <RiskTable
      assessment={ASSESSMENT}
      columns={columns}
      densityUserId="risk-table"
      mode={{ editable: true, reason: null }}
      rows={rows}
      {...props}
    />,
  );
}

function grid() {
  return screen.getByRole('grid');
}

function cellLine(): HTMLElement {
  return document.querySelector<HTMLElement>('[data-slot="risk-table-cell-line"]')!;
}

function cellOf(riskNumber: string, header: string): HTMLElement {
  const headers = within(grid()).getAllByRole('columnheader');
  const index = headers.findIndex((candidate) => candidate.textContent?.includes(header));
  const row = within(grid()).getByRole('rowheader', { name: new RegExp(riskNumber) }).closest('tr')!;
  return Array.from(row.children)[index] as HTMLElement;
}

function bar(): HTMLElement {
  return screen.getByRole('region', { name: 'Unsaved changes' });
}

async function enterGrid(user: ReturnType<typeof userEvent.setup>) {
  const caption = document.getElementById(grid().getAttribute('aria-labelledby')!)!;
  act(() => caption.focus());
  await user.keyboard('{ArrowDown}');
}

/** Moves right from the row header to a column by header, then types a value into its editor and commits with Enter. */
async function editCell(user: ReturnType<typeof userEvent.setup>, riskNumber: string, header: string, value: string) {
  act(() => cellOf(riskNumber, header).focus());
  await user.click(cellOf(riskNumber, header));
  await user.keyboard('{Enter}');
  // The cell editors load on demand; the file's first edit waits for their code, longer under a parallel run.
  const editor = await screen.findByRole('textbox', {}, { timeout: 15_000 });
  await user.clear(editor);
  await user.type(editor, value);
  await user.keyboard('{Enter}');
}

async function focusCell(user: ReturnType<typeof userEvent.setup>, riskNumber: string, header: string) {
  await user.click(cellOf(riskNumber, header));
}

const conflictFailure = (conflicts: unknown[]) => ({
  ok: false,
  status: 409,
  reason: 'RISK_CHANGES_CONFLICT',
  ...refusalOf({ status: 409, reason: 'RISK_CHANGES_CONFLICT' }, { cells: conflicts.length }),
  conflicts,
});

function refusalOf(failure: Parameters<typeof riskTableSaveRefusal>[0], extra: Partial<Parameters<typeof riskTableSaveRefusal>[1]> = {}) {
  const copy = riskTableSaveRefusal(failure, { assessmentNumber: ASSESSMENT.assessmentNumber, ...extra });
  return { kind: copy.kind, message: copy.body, ...(copy.title ? { title: copy.title } : {}), ...(copy.action ? { action: copy.action } : {}) };
}

const bobsConflict = {
  riskId: 'risk-1',
  field: 'inherentLikelihood',
  base: 'Unlikely',
  current: 'Possible',
  changedBy: { documentId: 'user-bob', displayName: 'Bob Doe' },
  changedAt: '2026-11-21T03:15:00.000Z',
};

describe('conflicts return to their cells with a choice (§3.5; D-14; X-56)', () => {
  it('marks the cell, focuses the alert, and offers Keep mine and Take theirs in the cell line, each one undo step', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue(conflictFailure([bobsConflict]));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Inherent likelihood', 'Likely');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));

    const alert = await screen.findByRole('alert');
    const title = within(alert).getByText('1 change conflicts with newer saves');
    await waitFor(() => expect(title).toHaveFocus());
    expect(alert).toHaveTextContent('Someone saved these cells after you started editing, so nothing was saved. For each one, keep yours or take theirs.');
    expect(within(cellOf('RSK-0001', 'Inherent likelihood')).getByRole('img', { name: '1 conflict' })).toBeInTheDocument();
    expect(within(bar()).getByText('1 unsaved change to 1 risk')).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();

    await focusCell(user, 'RSK-0001', 'Inherent likelihood');
    expect(cellLine()).toHaveTextContent(/Yours: Likely · Theirs: Possible, saved by Bob Doe \d{1,2} Nov 2026/);
    await user.click(within(cellLine()).getByRole('button', { name: 'Keep mine' }));
    expect(within(cellOf('RSK-0001', 'Inherent likelihood')).queryByRole('img', { name: '1 conflict' })).toBeNull();
    expect(within(cellOf('RSK-0001', 'Inherent likelihood')).getByRole('img', { name: 'Unsaved change' })).toBeInTheDocument();
    expect(alert).toHaveTextContent('All conflicts resolved. Save changes when ready.');

    // Keep mine is one undo step: Undo brings the conflict back; Take theirs then drops the edit and shows theirs.
    await user.click(within(bar()).getByRole('button', { name: 'Undo' }));
    expect(within(cellOf('RSK-0001', 'Inherent likelihood')).getByRole('img', { name: '1 conflict' })).toBeInTheDocument();
    await focusCell(user, 'RSK-0001', 'Inherent likelihood');
    await user.click(within(cellLine()).getByRole('button', { name: 'Take theirs' }));
    expect(cellOf('RSK-0001', 'Inherent likelihood')).toHaveTextContent('Possible');
    expect(within(cellOf('RSK-0001', 'Inherent likelihood')).queryByRole('img', { name: 'Unsaved change' })).toBeNull();
    expect(document.querySelector('[data-slot="unsaved-changes-bar"]')).toHaveAttribute('data-state', 'closed');
  });

  it('Keep all mine sends the edit again on the current value as its base', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValueOnce(conflictFailure([bobsConflict]));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Inherent likelihood', 'Likely');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: 'Keep all mine' }));
    expect(alert).toHaveTextContent('All conflicts resolved. Save changes when ready.');

    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: { batchId: 'b', changed: true, firstChangedRiskId: 'risk-1', updated: [{ riskId: 'risk-1', fields: ['inherentLikelihood'] }], created: [], controls: [], overridesCleared: [], risks: [] } });
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(saveRiskChangesAction).toHaveBeenCalledTimes(2));
    expect(saveRiskChangesAction.mock.calls[1]![0].body.updates[0]).toEqual({ riskId: 'risk-1', fields: { inherentLikelihood: 'Likely' }, bases: { inherentLikelihood: 'Possible' } });
  });
});

describe('invalid cells keep every change and say what to fix (§3.4; X1)', () => {
  it('marks each cell with its reason, focuses the alert, filters to their rows and goes to the first', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue({
      ok: false,
      status: 400,
      reason: 'RISK_CHANGES_INVALID',
      ...refusalOf({ status: 400, reason: 'RISK_CHANGES_INVALID' }, { cells: 3 }),
      cells: [
        { riskId: 'risk-1', field: 'riskStatement', reason: 'VALUE_REQUIRED' },
        { riskId: 'risk-1', field: 'inherentLikelihood', reason: 'SCALE_VALUE_INVALID' },
        { riskId: 'risk-2', field: 'riskStatement', reason: 'VALUE_REQUIRED' },
      ],
    });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', ' ');
    await editCell(user, 'RSK-0001', 'Inherent likelihood', 'Very likely');
    await editCell(user, 'RSK-0002', 'Risk statement', ' ');
    await editCell(user, 'RSK-0003', 'Risk category', 'Third-party');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));

    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(within(alert).getByText('3 cells need attention, so nothing was saved')).toHaveFocus());
    expect(alert).toHaveTextContent('Fix the marked cells, then save again.');
    expect(within(bar()).getByText('4 unsaved changes to 3 risks')).toBeInTheDocument();
    expect(within(cellOf('RSK-0001', 'Risk statement')).getByRole('img', { name: '1 error' })).toBeInTheDocument();
    expect(cellOf('RSK-0001', 'Risk statement').querySelector('[aria-invalid="true"]')).not.toBeNull();
    expect(within(grid()).getByRole('rowheader', { name: /RSK-0001/ })).toContainElement(within(grid()).getByRole('img', { name: '2 errors' }));

    await focusCell(user, 'RSK-0001', 'Inherent likelihood');
    expect(cellLine()).toHaveTextContent('Choose a level from the scale.');

    await user.click(within(alert).getByRole('button', { name: 'Show cells that need attention' }));
    expect(within(grid()).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['RSK-0001', 'RSK-0002']);
    await user.click(within(alert).getByRole('button', { name: 'Show cells that need attention' }));
    expect(within(grid()).getAllByRole('rowheader')).toHaveLength(3);

    await user.click(within(alert).getByRole('button', { name: 'Go to first' }));
    await waitFor(() => expect(cellOf('RSK-0001', 'Risk statement')).toHaveFocus());
    expect(cellLine()).toHaveTextContent('Enter the risk statement.');
  });
});

describe('every refusal of the whole save shows its X1 copy and keeps the change set (§12 X1)', () => {
  it.each([
    [{ status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' }, 'RA-2026-0042 was released, so nothing was saved. Your changes are kept in this tab until you discard them.', 'Refresh page'],
    [{ status: 409, reason: 'RESPONSE_ROUND_OPEN' }, 'A round opened for RA-2026-0042, so nothing was saved. Your changes are kept; save them once the round is closed or recalled.', null],
    [{ status: 409, reason: 'ACCEPTANCE_ROUND_OPEN' }, 'A round opened for RA-2026-0042, so nothing was saved. Your changes are kept; save them once the round is closed or recalled.', null],
    [{ status: 409, reason: 'ACTOR_IS_RISK_OWNER' }, 'You’re named on a risk in this assessment, so you can’t edit it. Another Security Analyst can.', null],
    [{ status: 409, reason: 'ASSESSMENT_RISK_LIMIT' }, 'An assessment holds at most 1,000 risks. Remove 1 new row to save.', null],
    [{ status: 409, reason: 'RISK_WITHDRAWN' }, 'RSK-0001 was withdrawn, so its changes can’t be saved. Discard them, or reinstate it first.', null],
    [{ status: 403 }, 'You do not have permission to change this assessment.', null],
    [{ status: 404 }, 'RA-2026-0042 is no longer available to you.', 'Refresh page'],
    [{}, 'We couldn’t save your changes. They’re kept. Try again.', 'Try again'],
  ] as const)('%o', async (failure, body, action) => {
    const user = userEvent.setup();
    const copy = refusalOf(failure, { riskNumber: 'RSK-0001', excessRows: 1 });
    saveRiskChangesAction.mockResolvedValue({ ok: false, ...failure, ...copy });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    const [message, options] = toastError.mock.calls[0]!;
    expect(message).toBe(body);
    expect(options).toMatchObject({ duration: Infinity });
    expect(options?.action?.label ?? null).toBe(action);
    expect(within(bar()).getByText('1 unsaved change to 1 risk')).toBeInTheDocument();
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('A sharper statement');
    expect(within(cellOf('RSK-0001', 'Risk statement')).getByRole('img', { name: 'Unsaved change' })).toBeInTheDocument();
  });

  it('a thrown action reads as X1’s retryable refusal and keeps the change set', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockRejectedValue(new Error('network'));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('We couldn’t save your changes. They’re kept. Try again.', expect.objectContaining({ duration: Infinity })));
    expect(within(bar()).getByText('1 unsaved change to 1 risk')).toBeInTheDocument();
  });
});

/*
 * 18-REVIEW WD-13: a save whose answer was lost after Strapi committed. `Try again` reads the page again before it sends,
 * and a stale cell already holding the value the person sends is their own earlier save, so it settles as saved rather
 * than reading as a conflict with themselves. X1's line is unchanged.
 */
describe('a save whose answer was lost (WD-13)', () => {
  it('Try again reads the page again, and the person’s own saved value is not a conflict', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockRejectedValueOnce(new Error('the answer was lost'));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('We couldn’t save your changes. They’re kept. Try again.', expect.objectContaining({ duration: Infinity })));
    const own = { riskId: 'risk-1', field: 'riskStatement', base: 'Original statement 1', current: 'A sharper statement', changedBy: { documentId: 'user-me', displayName: 'Me' }, changedAt: '2026-11-21T03:15:00.000Z' };
    saveRiskChangesAction.mockResolvedValueOnce(conflictFailure([own]));
    const [, options] = toastError.mock.calls[0]!;
    await act(async () => options.action.onClick());
    await waitFor(() => expect(saveRiskChangesAction).toHaveBeenCalledTimes(2));
    expect(refresh).toHaveBeenCalled();
    await waitFor(() => expect(document.querySelector('[data-slot="unsaved-changes-bar"]')).toHaveAttribute('data-state', 'closed'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(cellOf('RSK-0001', 'Risk statement')).queryByRole('img', { name: '1 conflict' })).toBeNull();
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('A sharper statement');
  });
});

/* ---- 18-11 Task 3: the save's Undo against newer saves, the review line, the Decision state and the round refusal ---- */

const savedResult = (fields: Partial<{ changed: boolean; created: { key: string; riskId: string; riskNumber: string }[] }> = {}) => ({
  batchId: '6f1d8a43-2f0e-4c8e-9a51-3f3f3f3f3f3f',
  changed: fields.changed ?? true,
  firstChangedRiskId: fields.changed === false ? null : 'risk-1',
  updated: fields.changed === false ? [] : [{ riskId: 'risk-1', fields: ['riskStatement'] }],
  created: fields.created ?? [],
  controls: [],
  overridesCleared: [],
  risks: fields.changed === false ? [] : [{ ...analystRisk(1), riskStatement: 'A sharper statement', inherentRatingOverrideReason: null, residualRatingOverrideReason: null, controlImplementations: [] }],
});

/** The save's toast and its Undo action, as the table raised it. */
function lastSaveToast(): { message: string; options: { description?: string; action?: { label: string; onClick: () => void } } | undefined } {
  const call = successToast.mock.calls[successToast.mock.calls.length - 1]!;
  return { message: call[0], options: call[1] };
}

describe('the save’s Undo saves the inverse, and newer saves conflict rather than being overwritten (§3.4; D-15)', () => {
  it('Undo sends the inverse with the saved values as bases', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: savedResult() });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));
    expect(lastSaveToast().message).toBe('Saved 1 change to 1 risk.');
    expect(lastSaveToast().options?.action?.label).toBe('Undo');

    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: { ...savedResult(), risks: [{ ...analystRisk(1), inherentRatingOverrideReason: null, residualRatingOverrideReason: null, controlImplementations: [] }] } });
    await act(async () => lastSaveToast().options!.action!.onClick());
    await waitFor(() => expect(saveRiskChangesAction).toHaveBeenCalledTimes(2));
    expect(saveRiskChangesAction.mock.calls[1]![0].body).toEqual({
      updates: [{ riskId: 'risk-1', fields: { riskStatement: 'Original statement 1' }, bases: { riskStatement: 'A sharper statement' } }],
      creates: [],
      controls: [],
    });
    await waitFor(() => expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('Original statement 1'));
  });

  it('an Undo that meets a newer save returns its conflicts to the cells and overwrites nothing', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: savedResult() });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));

    const newer = { riskId: 'risk-1', field: 'riskStatement', base: 'A sharper statement', current: 'Bob’s newer statement', changedBy: { documentId: 'user-bob', displayName: 'Bob Doe' }, changedAt: '2026-11-21T03:20:00.000Z' };
    saveRiskChangesAction.mockResolvedValueOnce(conflictFailure([newer]));
    await act(async () => lastSaveToast().options!.action!.onClick());
    await waitFor(() => expect(toastWarning).toHaveBeenCalledWith('Some changes were saved by someone else since. Choose what to keep.', expect.objectContaining({ duration: Infinity })));
    expect(toastError).not.toHaveBeenCalled();
    // The inverse is back as unsaved changes, its cell marked: Keep mine would restore the old value, Take theirs keeps Bob's.
    expect(within(cellOf('RSK-0001', 'Risk statement')).getByRole('img', { name: '1 conflict' })).toBeInTheDocument();
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('Original statement 1');
    expect(within(bar()).getByText('1 unsaved change to 1 risk')).toBeInTheDocument();
    await focusCell(user, 'RSK-0001', 'Risk statement');
    expect(cellLine()).toHaveTextContent('Yours: Original statement 1 · Theirs: Bob’s newer statement, saved by Bob Doe');
  });

  it('a save that created two risks says they stay if the save is undone', async () => {
    const user = userEvent.setup();
    const created = [{ key: 'new-1', riskId: 'risk-8', riskNumber: 'RSK-0008' }, { key: 'new-2', riskId: 'risk-9', riskNumber: 'RSK-0009' }];
    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: savedResult({ created }) });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));
    expect(lastSaveToast().message).toBe('Saved 3 changes to 3 risks.');
    expect(lastSaveToast().options?.description).toBe('2 new risks stay if you undo. Withdraw them from their detail sheet if needed.');
  });

  it('a save that created a mitigation control says Undo won’t remove it (18-REVIEW WD-06; amendment 20)', async () => {
    const user = userEvent.setup();
    const controls = [{ riskId: 'risk-1', controlImplementationId: 'ci-1', controlNumber: 'CTL-01', created: true }];
    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: { ...savedResult(), controls } });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));
    expect(lastSaveToast().message).toBe('Saved 2 changes to 1 risk.');
    expect(lastSaveToast().options?.description).toBe('Undo won’t remove the 1 new control. Remove it from its risk if needed.');
  });
});

describe('the review line and the Decision state (17.1 D-07, D-40)', () => {
  const review = { reviewerName: 'Bob Doe', assessmentNumber: ASSESSMENT.assessmentNumber };

  it('while a review stands, the bar says what saving withdraws; a save that changed something takes the line away', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: savedResult() });
    renderTable({ review });
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    expect(within(bar()).getByText('Saving withdraws Bob Doe’s review of RA-2026-0042.')).toBeInTheDocument();
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));
    await editCell(user, 'RSK-0002', 'Risk statement', 'Another edit');
    expect(within(bar()).queryByText('Saving withdraws Bob Doe’s review of RA-2026-0042.')).toBeNull();
  });

  it('a save answered `changed: false` clears the markers, keeps the review line and shows no toast or Undo', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: savedResult({ changed: false }) });
    renderTable({ review });
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(document.querySelector('[data-slot="unsaved-changes-bar"]')).toHaveAttribute('data-state', 'closed'));
    expect(successToast).not.toHaveBeenCalled();
    expect(within(grid()).queryByRole('img', { name: 'Unsaved change' })).toBeNull();
    await editCell(user, 'RSK-0002', 'Risk statement', 'Another edit');
    expect(within(bar()).getByText('Saving withdraws Bob Doe’s review of RA-2026-0042.')).toBeInTheDocument();
  });

  it('after a save between rounds, the Decision column reads the refreshed read: Will be decided again for each changed risk', async () => {
    const user = userEvent.setup();
    // 18-12 adds the computed Decision column; this test stands one in, reading the analyst read's decision outlook.
    const decision: RiskTableColumn = {
      key: 'decision',
      header: 'Decision',
      kind: 'computed',
      editable: () => false,
      display: (row) => ((row as { decisionOutlook?: { stands: boolean } | null }).decisionOutlook?.stands === false ? 'Will be decided again' : null),
    };
    // It stands in the place of the last default column, so the default view shows it without the chooser.
    const withDecision = columns.map((column) => (column.key === 'dataClassification' ? { ...decision, key: 'dataClassification' } : column));
    const outlook = (stands: boolean) => ({ stands, decidedBy: { documentId: 'user-jane', displayName: 'Jane Owner' }, roundNumber: 1 });
    const between = rows.map((row) => ({ ...row, decisionOutlook: outlook(true) }));
    saveRiskChangesAction.mockResolvedValueOnce({ ok: true, result: savedResult() });
    const view = renderTable({ columns: withDecision, rows: between as AnalystRiskDetail[] });
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(successToast).toHaveBeenCalledTimes(1));
    // The save revalidates the route; the page serves the read again with the server's own outlook.
    const refreshed = between.map((row) => (row.documentId === 'risk-1' ? { ...row, riskStatement: 'A sharper statement', decisionOutlook: outlook(false) } : row));
    view.rerender(
      <RiskTable assessment={ASSESSMENT} columns={withDecision} densityUserId="risk-table" mode={{ editable: true, reason: null }} rows={refreshed as AnalystRiskDetail[]} />,
    );
    expect(cellOf('RSK-0001', 'Decision')).toHaveTextContent('Will be decided again');
    expect(cellOf('RSK-0002', 'Decision')).not.toHaveTextContent('Will be decided again');
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('A sharper statement');
  });
});

describe('a round opened since the table was read (X1; 18-07 proves the API)', () => {
  it.each(['ACCEPTANCE_ROUND_OPEN', 'RESPONSE_ROUND_OPEN'] as const)('%s: nothing is saved, the sentence says why and every edit stays', async (reason) => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue({ ok: false, status: 409, reason, ...refusalOf({ status: 409, reason }) });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await editCell(user, 'RSK-0002', 'Risk category', 'Third-party');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(
      'A round opened for RA-2026-0042, so nothing was saved. Your changes are kept; save them once the round is closed or recalled.',
      expect.objectContaining({ duration: Infinity }),
    ));
    expect(within(bar()).getByText('2 unsaved changes to 2 risks')).toBeInTheDocument();
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('A sharper statement');
    expect(cellOf('RSK-0002', 'Risk category')).toHaveTextContent('Third-party');
  });
});

/*
 * 18-REVIEW WG-06 (WCAG 2.4.3; 19-UI-REVIEW UI-01's "no control is disabled under the focus"): the bar's Save changes,
 * Discard changes and Undo keep focus while they act, and when the changes group goes (saved, discarded, the last change
 * undone) focus returns to the grid's active cell rather than falling to the page.
 */
describe('the bar hands focus back to the grid (WG-06)', () => {
  const activeCell = () => grid().querySelector<HTMLElement>('[data-grid-cell][tabindex="0"]')!;

  it('Save changes keeps focus while saving, and the active cell takes it when the save settles', async () => {
    const user = userEvent.setup();
    let answer: (value: unknown) => void = () => {};
    saveRiskChangesAction.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    const save = within(bar()).getByRole('button', { name: 'Save changes' });
    act(() => save.focus());
    await user.keyboard('{Enter}');
    const saving = await within(bar()).findByRole('button', { name: 'Saving…' });
    expect(saving).toHaveFocus();
    expect(saving).toHaveAttribute('aria-disabled', 'true');
    await act(async () => answer({ ok: true, result: savedResult() }));
    await waitFor(() => expect(activeCell()).toHaveFocus());
  });

  it('Discard changes hands focus to the active cell', async () => {
    const user = userEvent.setup();
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    act(() => within(bar()).getByRole('button', { name: 'Discard changes' }).focus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(activeCell()).toHaveFocus());
  });

  it('the last Undo hands focus to the active cell', async () => {
    const user = userEvent.setup();
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    act(() => within(bar()).getByRole('button', { name: 'Undo' }).focus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(activeCell()).toHaveFocus());
  });
});

/*
 * 18-REVIEW WG-07 (§2.5's one polite region): a conflict or invalid refusal is the alert's to say (`role="alert"`, and
 * focus on its title), so the polite region does not say it a third time.
 */
describe('a refusal is announced once (WG-07)', () => {
  const announcer = () => document.querySelector<HTMLElement>('[data-slot="risk-table-announcer"]')!;

  it('a conflict refusal leaves the polite region on the save’s own line', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue(conflictFailure([bobsConflict]));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Inherent likelihood', 'Likely');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('alert');
    expect(announcer()).toHaveTextContent('Saving 1 change…');
    expect(announcer()).not.toHaveTextContent('conflicts with newer saves');
  });

  it('an invalid refusal leaves the polite region on the save’s own line', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue({
      ok: false, status: 400, reason: 'RISK_CHANGES_INVALID', ...refusalOf({ status: 400, reason: 'RISK_CHANGES_INVALID' }, { cells: 1 }),
      cells: [{ riskId: 'risk-1', field: 'riskStatement', reason: 'VALUE_REQUIRED' }],
    });
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', ' ');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await screen.findByRole('alert');
    expect(announcer()).toHaveTextContent('Saving 1 change…');
    expect(announcer()).not.toHaveTextContent('needs attention');
  });
});

/*
 * 18-REVIEW WG-04 (§2.5: "`Ctrl+S` | Save changes (in the grid and the bar only) | Commit, then save"): Ctrl+S in an open
 * editor commits it, then saves the committed set, and the browser's own Save Page never opens. A picker holds no value
 * until a choice, so there it only saves.
 */
describe('Ctrl+S while editing commits, then saves (WG-04)', () => {
  const ctrlS = (target: Element) => fireEvent.keyDown(target, { key: 's', ctrlKey: true });

  it('the text editor commits the typed value and the save sends it; the default is prevented', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue({ ok: true, result: savedResult() });
    renderTable();
    await enterGrid(user);
    await user.click(cellOf('RSK-0001', 'Risk statement'));
    await user.keyboard('{Enter}');
    const editor = await screen.findByRole('textbox');
    await user.clear(editor);
    await user.type(editor, 'A sharper statement');
    expect(ctrlS(editor)).toBe(false);
    await waitFor(() => expect(saveRiskChangesAction).toHaveBeenCalledTimes(1));
    expect(saveRiskChangesAction.mock.calls[0]![0].body.updates).toEqual([
      { riskId: 'risk-1', fields: { riskStatement: 'A sharper statement' }, bases: { riskStatement: 'Original statement 1' } },
    ]);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('the person picker saves the set as it stands and closes, with the default prevented', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue({ ok: true, result: savedResult() });
    renderTable({ searchPeople: vi.fn(async () => ({ ok: true as const, data: [] })) });
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(cellOf('RSK-0001', 'Risk owner'));
    await user.keyboard('{Enter}');
    const picker = await screen.findByRole('combobox', { name: 'RSK-0001 · Risk owner' });
    expect(ctrlS(picker)).toBe(false);
    await waitFor(() => expect(saveRiskChangesAction).toHaveBeenCalledTimes(1));
    expect(saveRiskChangesAction.mock.calls[0]![0].body.updates[0].fields).toEqual({ riskStatement: 'A sharper statement' });
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'RSK-0001 · Risk owner' })).toBeNull());
  });
});

/*
 * 18-REVIEW WG-03 (with W1's WD-05 deviation 8): while a save is in flight, a cell it sends takes no edit, so the person's
 * newer edit can't be lost to the older one (a value typed back to the stored one) or conflict with their own save. The
 * grid says the save is still going; the cell's other neighbours stay editable.
 */
describe('a cell the save in flight sends takes no edit until it answers (WG-03)', () => {
  it('opens no editor, types nothing and clears nothing on a sent cell, and the cell reads as saved once the save answers', async () => {
    const user = userEvent.setup();
    let answer: (value: unknown) => void = () => {};
    saveRiskChangesAction.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Risk statement', 'A sharper statement');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    await within(bar()).findByRole('button', { name: 'Saving…' });

    await user.click(cellOf('RSK-0001', 'Risk statement'));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.querySelector('[data-slot="risk-table-announcer"]')).toHaveTextContent('Saving 1 change…');
    await user.keyboard('O');
    expect(screen.queryByRole('textbox')).toBeNull();
    // Delete skips the sent cell as it skips any cell it can't clear now (the clear's approved line).
    await user.keyboard('{Delete}');
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('A sharper statement');
    expect(document.querySelector('[data-slot="risk-table-announcer"]')).toHaveTextContent('Cleared 0 cells. 1 read-only cell skipped.');

    // A cell the save does not send still takes an edit.
    await user.click(cellOf('RSK-0002', 'Risk statement'));
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('textbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await act(async () => answer({ ok: true, result: savedResult() }));
    await waitFor(() => expect(within(cellOf('RSK-0001', 'Risk statement')).queryByRole('img', { name: 'Unsaved change' })).toBeNull());
    expect(cellOf('RSK-0001', 'Risk statement')).toHaveTextContent('A sharper statement');
    expect(saveRiskChangesAction).toHaveBeenCalledTimes(1);
  });
});

/*
 * 18-REVIEW WG-01 (§3.5's flow: `Show conflicts`, then `Take all theirs`): a filter whose marks are all settled is no
 * filter, so the grid shows every row again rather than the first-use empty state; Discard takes the alert and the
 * filter away with the changes they were about.
 */
describe('a settled filter and a discarded alert (WG-01)', () => {
  it('Show conflicts, then Take all theirs, brings every row back, and Add row’s row shows', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue(conflictFailure([bobsConflict]));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Inherent likelihood', 'Likely');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: 'Show conflicts' }));
    expect(within(grid()).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['RSK-0001']);

    await user.click(within(alert).getByRole('button', { name: 'Take all theirs' }));
    await waitFor(() => expect(within(grid()).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['RSK-0001', 'RSK-0002', 'RSK-0003']));
    expect(screen.queryByText('No risks yet')).toBeNull();
    await user.click(screen.getAllByRole('button', { name: 'Add row' })[0]!);
    await waitFor(() => expect(within(grid()).getAllByRole('rowheader')).toHaveLength(4));
  });

  it('Discard with the conflicts alert up takes the alert away', async () => {
    const user = userEvent.setup();
    saveRiskChangesAction.mockResolvedValue(conflictFailure([bobsConflict]));
    renderTable();
    await enterGrid(user);
    await editCell(user, 'RSK-0001', 'Inherent likelihood', 'Likely');
    await user.click(within(bar()).getByRole('button', { name: 'Save changes' }));
    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: 'Show conflicts' }));
    await user.click(within(bar()).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.queryByText('All conflicts resolved. Save changes when ready.')).toBeNull();
    expect(within(grid()).getAllByRole('rowheader')).toHaveLength(3);
  });
});

/*
 * 18-REVIEW TE-01 (§11: no paste below 768px): with focus on a cell, a paste opens the preview only where the width gate
 * passes. The e2e check cannot fail (no cell takes focus at 375); this one isolates the gate itself.
 */
describe('the paste width gate (TE-01)', () => {
  const pasteAt = async (wide: boolean) => {
    const user = userEvent.setup();
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: wide && query.includes('min-width'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      const view = renderTable();
      await enterGrid(user);
      const cell = cellOf('RSK-0001', 'Risk number');
      cell.focus();
      expect(cell).toHaveFocus();
      fireEvent.paste(cell, { clipboardData: { getData: (type: string) => (type === 'text/plain' ? 'New statement\tNew cause' : '') } });
      // As long as the wide case takes to show the preview (its module loads on demand), then look.
      await new Promise((resolve) => { setTimeout(resolve, 1500); });
      const preview = screen.queryByRole('dialog', { name: /^Paste \d+ rows? by \d+ columns?$/ });
      view.unmount();
      return preview;
    } finally {
      window.matchMedia = matchMedia;
    }
  };

  it('opens no paste preview below 768px, with focus on a cell', async () => {
    expect(await pasteAt(false), 'a paste below 768px opened the preview').toBeNull();
  });

  it('opens the paste preview from 768px, with focus on a cell', async () => {
    const user = userEvent.setup();
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('min-width'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      renderTable();
      await enterGrid(user);
      const cell = cellOf('RSK-0001', 'Risk number');
      cell.focus();
      fireEvent.paste(cell, { clipboardData: { getData: (type: string) => (type === 'text/plain' ? 'New statement\tNew cause' : '') } });
      expect(await screen.findByRole('dialog', { name: /^Paste \d+ rows? by \d+ columns?$/ }, { timeout: 3000 })).toBeInTheDocument();
    } finally {
      window.matchMedia = matchMedia;
    }
  });
});

/*
 * 18-REVIEW WG-21 (the shared Toaster: danger toasts persist until dismissed): an empty clipboard's
 * `The clipboard holds no cells to paste.` is a danger toast that stays, and it is said once, by the toast.
 */
describe('nothing to paste (WG-21)', () => {
  it('is a persistent danger toast, not also said in the polite region', async () => {
    const user = userEvent.setup();
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('min-width'), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      renderTable();
      await enterGrid(user);
      fireEvent.paste(cellOf('RSK-0001', 'Risk number'), { clipboardData: { getData: () => '' } });
      await waitFor(() => expect(toastError).toHaveBeenCalledWith('The clipboard holds no cells to paste.', { duration: Infinity }));
      expect(document.querySelector('[data-slot="risk-table-announcer"]')).not.toHaveTextContent('The clipboard holds no cells to paste.');
    } finally {
      window.matchMedia = matchMedia;
    }
  });
});

/* 22-24 (22-UI-SPEC §11.2; D-23): a draft started without AI opens empty, saying what to add, with the table's add action. */
describe('the first-use state of a draft started without AI', () => {
  it('reads Add the risks this assessment covers. with Add row, only for a draft started without AI', () => {
    const { unmount } = renderTable({ rows: [], startedWithoutAi: true });
    const state = screen.getByRole('heading', { name: 'No risks yet' }).closest('[data-slot="data-table-state"]') as HTMLElement;
    expect(within(state).getByText('Add the risks this assessment covers.')).toBeInTheDocument();
    expect(within(state).getByRole('button', { name: 'Add row' })).toBeInTheDocument();
    expect(screen.queryByText('Add a row, paste from Excel or import a file.')).toBeNull();
    unmount();
    renderTable({ rows: [] });
    expect(screen.getByText('Add a row, paste from Excel or import a file.')).toBeInTheDocument();
    expect(screen.queryByText('Add the risks this assessment covers.')).toBeNull();
  });
});
