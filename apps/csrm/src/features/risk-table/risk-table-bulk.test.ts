import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * 18-REVIEW WG-09 (§13: "AI confirmations apply at once and roll back with the reason"): `Confirm AI values ({a})` and the
 * cell menu's `Confirm AI value` send each cell's decision once. A second press while the first is on its way, or before
 * the page serves the decided provenance, sends nothing, so no danger toast follows the success toast. A refusal or an
 * Undo frees the cells again. Confirming stays a person's press: AI output is advisory.
 */
const decideAiProposalsAction = vi.hoisted(() => vi.fn());
vi.mock('@/features/ai-assistance/ai-assistance-actions', () => ({ decideAiProposalsAction }));
vi.mock('@/features/risk-curation/risk-curation-actions', () => ({
  withdrawRisksAction: vi.fn(), reinstateRisksAction: vi.fn(), undoWithdrawalAction: vi.fn(), undoReinstatementAction: vi.fn(),
}));
const toastError = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { error: toastError, warning: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }));
const successToast = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/success-toast', () => ({ successToast }));

const { confirmAiValues } = await import('./risk-table-bulk');

afterEach(() => {
  for (const mock of [decideAiProposalsAction, toastError, successToast]) mock.mockReset();
});

const input = (onChanged = vi.fn()) => ({
  assessmentId: 'assessment-1',
  cells: [{ riskId: 'risk-1', fields: ['inherentRating', 'residualRating'] }],
  riskNumberOf: () => 'RSK-0001',
  onChanged,
});

describe('Confirm AI values is sent once per cell (WG-09)', () => {
  it('a second press while the first is on its way sends nothing and shows no danger toast', async () => {
    let answer: (value: unknown) => void = () => {};
    // A repeated decision is refused by Strapi (already decided): the danger toast the guard must prevent.
    decideAiProposalsAction.mockResolvedValue({ ok: false, status: 409, formError: '', kind: 'conflict' });
    decideAiProposalsAction.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    const first = confirmAiValues(input());
    const second = confirmAiValues(input());
    answer({ ok: true, data: {} });
    await Promise.all([first, second]);
    expect(decideAiProposalsAction).toHaveBeenCalledTimes(1);
    expect(successToast).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();

    // Confirmed cells stay confirmed until the page serves them so: a later press sends nothing either.
    await confirmAiValues(input());
    expect(decideAiProposalsAction).toHaveBeenCalledTimes(1);
  });

  it('a refusal frees the cells, so the person can press again', async () => {
    decideAiProposalsAction.mockResolvedValueOnce({ ok: false, formError: 'x', kind: 'retryable' });
    await confirmAiValues({ ...input(), cells: [{ riskId: 'risk-2', fields: ['inherentRating'] }] });
    expect(toastError).toHaveBeenCalledTimes(1);
    decideAiProposalsAction.mockResolvedValueOnce({ ok: true, data: {} });
    await confirmAiValues({ ...input(), cells: [{ riskId: 'risk-2', fields: ['inherentRating'] }] });
    expect(decideAiProposalsAction).toHaveBeenCalledTimes(2);
    expect(successToast).toHaveBeenCalledTimes(1);
  });

  it('the toast’s Undo frees the cells once it is recorded', async () => {
    decideAiProposalsAction.mockResolvedValue({ ok: true, data: {} });
    const cells = [{ riskId: 'risk-3', fields: ['residualRating'] }];
    await confirmAiValues({ ...input(), cells });
    const undo = successToast.mock.calls[0]![1].action.onClick as () => void;
    undo();
    await vi.waitFor(() => expect(decideAiProposalsAction).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(successToast).toHaveBeenCalledTimes(2));
    await confirmAiValues({ ...input(), cells });
    expect(decideAiProposalsAction).toHaveBeenCalledTimes(3);
  });
});
