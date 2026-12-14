import '@testing-library/jest-dom/vitest';

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  recordResidualReviewAction: vi.fn(),
  successToast: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('../risk-actions', () => mocks);
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

import type { ServedScale } from '@/features/risk-table/risk-scale-domain';

import type { RiskDetail } from '../risk-schema';
// Imported as the page does, on demand: the plan's check refuses a static import of a sheet anywhere in the feature.
const { ResidualReviewSheet } = await import('./residual-review-sheet');

/*
 * Phase 20 (20-22; D-14; X-57; 20-UI-SPEC §7.1, §4.5): the analyst's residual review of a released risk, in a side sheet:
 * 18's matrix picker and override rule, the optional control effectiveness, a required rationale and the three lines.
 */
const scale: ServedScale = {
  likelihoods: [
    { label: 'Rare', score: 1 }, { label: 'Unlikely', score: 2 }, { label: 'Possible', score: 3 }, { label: 'Likely', score: 4 }, { label: 'Almost certain', score: 5 },
  ],
  consequences: [
    { label: 'Insignificant', score: 1 }, { label: 'Minor', score: 2 }, { label: 'Moderate', score: 3 }, { label: 'Major', score: 4 }, { label: 'Severe', score: 5 },
  ],
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 }, { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 }, { rating: 'Critical', minScore: 17, maxScore: 25 },
  ],
};

const detail = {
  documentId: 'risk-alpha', riskNumber: 'RSK-2026-001', parentLock: 'released',
  residualLikelihood: 'Possible', highestResidualConsequence: 'Major', residualRating: 'High',
  controlEffectiveness: 'Partially Effective', isExempted: false, treatmentAction: 'Treat',
  riskOwner: { documentId: 'user-ruth', displayName: 'Ruth Owner' }, decision: null,
  // 22 verification gap 1: the appetite's facts as Strapi serves them on the detail, here the code defaults.
  exceptionRatings: ['Critical'], executiveApproverRatings: ['High', 'Critical'],
} as unknown as RiskDetail;

function sheet(overrides: Partial<RiskDetail> = {}) {
  const onClose = vi.fn();
  render(<ResidualReviewSheet detail={{ ...detail, ...overrides }} onClose={onClose} scale={scale} />);
  return { onClose, dialog: screen.getByRole('dialog', { name: `Record a residual review of RSK-2026-001` }) };
}

async function pick(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, cell: RegExp) {
  await user.click(within(dialog).getByRole('radio', { name: cell }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply rating' }));
}

afterEach(() => {
  cleanup();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('the residual review sheet (20-UI-SPEC §7.1)', () => {
  it('opens on the matrix picker with the derived rating, the optional effectiveness and the rationale', () => {
    const { dialog } = sheet();
    expect(within(dialog).getByRole('radiogroup', { name: 'Residual rating for RSK-2026-001' })).toBeInTheDocument();
    expect(within(dialog).getByText('Derived rating')).toBeInTheDocument();
    const effectiveness = within(dialog).getByLabelText('Control effectiveness (optional)');
    expect([...(effectiveness as HTMLSelectElement).options].map((option) => option.text)).toEqual(['Not specified', 'Effective', 'Partially effective', 'Ineffective', 'Not assessed']);
    expect(within(dialog).getByLabelText('Rationale')).toHaveAccessibleDescription('Why the residual rating is what it is now. Plain text, up to 2,000 characters.');
    expect(within(dialog).getByRole('button', { name: 'Record review' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep current rating' })).toBeInTheDocument();
  });

  it('asks for the rationale before recording', async () => {
    const user = userEvent.setup();
    const { dialog } = sheet();
    await user.click(within(dialog).getByRole('button', { name: 'Record review' }));
    expect(within(dialog).getByText('Write the rationale for this review.')).toBeInTheDocument();
    expect(mocks.recordResidualReviewAction).not.toHaveBeenCalled();
  });

  it('says an unchanged rating stays and is still recorded, then records it on the read values (D-14)', async () => {
    const user = userEvent.setup();
    mocks.recordResidualReviewAction.mockResolvedValue({ ok: true });
    const { dialog, onClose } = sheet();
    expect(within(dialog).getByText('The rating stays High. The review is still recorded.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Rationale'), 'Rotation runs weekly; likelihood holds.');
    await user.click(within(dialog).getByRole('button', { name: 'Record review' }));
    await waitFor(() => expect(mocks.recordResidualReviewAction).toHaveBeenCalledWith({
      riskId: 'risk-alpha',
      residualLikelihood: 'Possible',
      highestResidualConsequence: 'Major',
      residualRating: 'High',
      residualRatingRationale: 'Rotation runs weekly; likelihood holds.',
      base: { residualLikelihood: 'Possible', highestResidualConsequence: 'Major', residualRating: 'High' },
    }));
    expect(mocks.successToast).toHaveBeenCalledWith('Residual review of RSK-2026-001 recorded.');
    expect(onClose).toHaveBeenCalled();
  });

  it('records a new cell and a chosen effectiveness', async () => {
    const user = userEvent.setup();
    mocks.recordResidualReviewAction.mockResolvedValue({ ok: true });
    const { dialog } = sheet();
    await pick(user, dialog, /^Likelihood Unlikely, consequence Major/);
    expect(within(dialog).queryByText(/^The rating stays/)).toBeNull();
    await user.selectOptions(within(dialog).getByLabelText('Control effectiveness (optional)'), 'Effective');
    await user.type(within(dialog).getByLabelText('Rationale'), 'Rotation is automated.');
    await user.click(within(dialog).getByRole('button', { name: 'Record review' }));
    await waitFor(() => expect(mocks.recordResidualReviewAction).toHaveBeenCalledWith(expect.objectContaining({
      residualLikelihood: 'Unlikely', highestResidualConsequence: 'Major', residualRating: 'Moderate', controlEffectiveness: 'Effective',
    })));
  });

  it('keeps 18’s override rule: an override needs its reason (X-57)', async () => {
    const user = userEvent.setup();
    const { dialog } = sheet();
    await user.click(within(dialog).getByRole('button', { name: 'Override the rating' }));
    await user.selectOptions(within(dialog).getByLabelText('Rating'), 'Critical');
    await user.click(within(dialog).getByRole('button', { name: 'Apply rating' }));
    expect(within(dialog).getByText('Give a reason for overriding the derived rating (High).')).toBeInTheDocument();
  });

  it('says a review below Critical ends a time-limited exception', async () => {
    const user = userEvent.setup();
    const { dialog } = sheet({ residualLikelihood: 'Likely', highestResidualConsequence: 'Severe', residualRating: 'Critical', isExempted: true });
    expect(within(dialog).queryByText(/time-limited exception ends/)).toBeNull();
    await pick(user, dialog, /^Likelihood Possible, consequence Major/);
    expect(within(dialog).getByText('This review takes RSK-2026-001 below Critical, so its time-limited exception ends.')).toBeInTheDocument();
  });

  it('says an accepted risk raised to High with no executive approver can’t have its acceptance reviewed', async () => {
    const user = userEvent.setup();
    // Strapi serves reviewer-missing on a Moderate risk only when no executive approver who can act is named either (WT-15).
    const decisionReview = { date: '2027-03-01', state: 'reviewer-missing' as const, outcome: null, opensOn: null, intervalMonths: 12, lastConfirmation: null, reviewerPart: null, reviewerName: null, earlierReviews: [], earlierReviewCount: 0 };
    const { dialog } = sheet({ treatmentAction: 'Accept', residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate', decisionReview });
    await pick(user, dialog, /^Likelihood Possible, consequence Major/);
    expect(within(dialog).getByText('No one will be able to review its acceptance until it’s reassessed, because it has no executive approver.')).toBeInTheDocument();
  });

  it('never claims there is no executive approver where the detail can’t know it (WT-15)', async () => {
    const user = userEvent.setup();
    // A Moderate risk accepted by its risk owner, whose review has a reviewer: the risk may well have an executive approver.
    const decisionReview = { date: '2027-03-01', state: 'later' as const, outcome: null, opensOn: null, intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner' as const, reviewerName: 'Ruth Owner', earlierReviews: [], earlierReviewCount: 0 };
    const { dialog } = sheet({ treatmentAction: 'Accept', residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate', decisionReview });
    await pick(user, dialog, /^Likelihood Possible, consequence Major/);
    expect(within(dialog).queryByText(/because it has no executive approver/)).toBeNull();
  });

  /*
   * 22 verification gap 1 (P22-E3; D-14): the lines follow the served appetite, never fixed ratings. The Admin may give High
   * the executive approver's exception and Moderate an executive approval.
   */
  it('keeps a High exception that the review keeps High, and names the lowest exception rating when a review ends it (gap 1)', async () => {
    const user = userEvent.setup();
    const served = { exceptionRatings: ['High', 'Critical'], executiveApproverRatings: ['High', 'Critical'] } as unknown as Partial<RiskDetail>;
    const exempt = { ...served, residualLikelihood: 'Likely', highestResidualConsequence: 'Severe', residualRating: 'Critical', isExempted: true } as Partial<RiskDetail>;
    const kept = sheet(exempt);
    await pick(user, kept.dialog, /^Likelihood Possible, consequence Major/);
    expect(within(kept.dialog).queryByText(/time-limited exception ends/)).toBeNull();
    cleanup();
    const ended = sheet(exempt);
    await pick(user, ended.dialog, /^Likelihood Possible, consequence Moderate/);
    expect(within(ended.dialog).getByText('This review takes RSK-2026-001 below High, so its time-limited exception ends.')).toBeInTheDocument();
  });

  it('says the exception ends at any rating when the appetite makes no rating an exception (gap 1)', async () => {
    const user = userEvent.setup();
    const served = { exceptionRatings: [], executiveApproverRatings: ['High', 'Critical'] } as unknown as Partial<RiskDetail>;
    const { dialog } = sheet({ ...served, residualLikelihood: 'Likely', highestResidualConsequence: 'Severe', residualRating: 'Critical', isExempted: true });
    await pick(user, dialog, /^Likelihood Likely, consequence Major/);
    expect(within(dialog).getByText('This review takes RSK-2026-001 to High, so its time-limited exception ends.')).toBeInTheDocument();
  });

  /*
   * 22 review F LW-07: a review that keeps the rating moves nothing, so it never says it takes the risk anywhere. When the
   * appetite no longer allows an exception at that rating, the line says that instead.
   */
  it('says the appetite no longer allows the exception when a review keeps a rating that is no longer an exception rating', async () => {
    const user = userEvent.setup();
    const narrowed = { exceptionRatings: ['Critical'], executiveApproverRatings: ['High', 'Critical'] } as unknown as Partial<RiskDetail>;
    const kept = sheet({ ...narrowed, residualLikelihood: 'Likely', highestResidualConsequence: 'Major', residualRating: 'High', isExempted: true });
    await pick(user, kept.dialog, /^Likelihood Likely, consequence Major/);
    expect(within(kept.dialog).getByText('The rating stays High. The review is still recorded.')).toBeInTheDocument();
    expect(within(kept.dialog).getByText('The appetite no longer allows an exception at High, so its time-limited exception ends.')).toBeInTheDocument();
    expect(within(kept.dialog).queryByText(/This review takes/)).toBeNull();
    cleanup();

    const none = { exceptionRatings: [], executiveApproverRatings: ['High', 'Critical'] } as unknown as Partial<RiskDetail>;
    const critical = sheet({ ...none, residualLikelihood: 'Likely', highestResidualConsequence: 'Severe', residualRating: 'Critical', isExempted: true });
    await pick(user, critical.dialog, /^Likelihood Likely, consequence Severe/);
    expect(within(critical.dialog).getByText('The appetite no longer allows an exception at Critical, so its time-limited exception ends.')).toBeInTheDocument();
  });

  it('says nobody can review an acceptance raised to a rating the appetite gives an executive approver, and only then (gap 1)', async () => {
    const user = userEvent.setup();
    const decisionReview = { date: '2027-03-01', state: 'reviewer-missing' as const, outcome: null, opensOn: null, intervalMonths: 12, lastConfirmation: null, reviewerPart: null, reviewerName: null, earlierReviews: [], earlierReviewCount: 0 };
    const widened = { exceptionRatings: ['Critical'], executiveApproverRatings: ['Moderate', 'High', 'Critical'] } as unknown as Partial<RiskDetail>;
    const raised = sheet({ ...widened, treatmentAction: 'Accept', residualLikelihood: 'Rare', highestResidualConsequence: 'Minor', residualRating: 'Low', decisionReview });
    await pick(user, raised.dialog, /^Likelihood Possible, consequence Moderate/);
    expect(within(raised.dialog).getByText('No one will be able to review its acceptance until it’s reassessed, because it has no executive approver.')).toBeInTheDocument();
    cleanup();
    const narrowed = { exceptionRatings: ['Critical'], executiveApproverRatings: ['Critical'] } as unknown as Partial<RiskDetail>;
    const toHigh = sheet({ ...narrowed, treatmentAction: 'Accept', residualLikelihood: 'Possible', highestResidualConsequence: 'Moderate', residualRating: 'Moderate', decisionReview });
    await pick(user, toHigh.dialog, /^Likelihood Possible, consequence Major/);
    expect(within(toHigh.dialog).queryByText(/because it has no executive approver/)).toBeNull();
  });

  it('after a stale base, sends the current values read again, never the values it opened on (WT-05; §4.5)', async () => {
    const user = userEvent.setup();
    mocks.recordResidualReviewAction.mockResolvedValueOnce({ ok: false, status: 409, reason: 'TREATMENT_CHANGED' }).mockResolvedValueOnce({ ok: true });
    const onClose = vi.fn();
    const { rerender } = render(<ResidualReviewSheet detail={detail} onClose={onClose} scale={scale} />);
    const dialog = () => screen.getByRole('dialog', { name: 'Record a residual review of RSK-2026-001' });
    await user.type(within(dialog()).getByLabelText('Rationale'), 'Still high.');
    await user.click(within(dialog()).getByRole('button', { name: 'Record review' }));
    expect(await within(dialog()).findByText('RSK-2026-001 changed since you opened this')).toBeInTheDocument();
    // The page reads the risk again: another analyst raised it to Critical.
    const fresh = { ...detail, residualLikelihood: 'Likely', highestResidualConsequence: 'Severe', residualRating: 'Critical' } as RiskDetail;
    rerender(<ResidualReviewSheet detail={fresh} onClose={onClose} scale={scale} />);
    await user.click(within(dialog()).getByRole('button', { name: 'Record review' }));
    await waitFor(() => expect(mocks.recordResidualReviewAction).toHaveBeenCalledTimes(2));
    expect(mocks.recordResidualReviewAction.mock.calls[1]![0]).toMatchObject({
      residualLikelihood: 'Likely', highestResidualConsequence: 'Severe', residualRating: 'Critical',
      base: { residualLikelihood: 'Likely', highestResidualConsequence: 'Severe', residualRating: 'Critical' },
    });
  });

  it('says Y1’s retryable sentence and keeps the rationale when the review fails on the way (WT-07)', async () => {
    const user = userEvent.setup();
    mocks.recordResidualReviewAction.mockRejectedValue(new Error('network'));
    const { dialog, onClose } = sheet();
    await user.type(within(dialog).getByLabelText('Rationale'), 'Still high.');
    await user.click(within(dialog).getByRole('button', { name: 'Record review' }));
    expect(await within(dialog).findByText('We couldn’t save that. Your input is kept. Try again.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Rationale')).toHaveValue('Still high.');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows §4.5’s alert on a stale base and keeps the rationale', async () => {
    const user = userEvent.setup();
    mocks.recordResidualReviewAction.mockResolvedValue({ ok: false, status: 409, reason: 'TREATMENT_CHANGED' });
    const { dialog, onClose } = sheet();
    await user.type(within(dialog).getByLabelText('Rationale'), 'Still high.');
    await user.click(within(dialog).getByRole('button', { name: 'Record review' }));
    expect(await within(dialog).findByText('RSK-2026-001 changed since you opened this')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Rationale')).toHaveValue('Still high.');
    expect(onClose).not.toHaveBeenCalled();
    expect(mocks.successToast).not.toHaveBeenCalled();
  });

  it('closes on Keep current rating without recording', async () => {
    const user = userEvent.setup();
    const { dialog, onClose } = sheet();
    await user.click(within(dialog).getByRole('button', { name: 'Keep current rating' }));
    expect(onClose).toHaveBeenCalled();
    expect(mocks.recordResidualReviewAction).not.toHaveBeenCalled();
  });

  it('sets the risk number in tabular figures in the sheet’s title (U20-02; §Typography)', () => {
    const { dialog } = sheet();
    expect(within(dialog).getByRole('heading', { name: 'Record a residual review of RSK-2026-001' })).toHaveClass('tabular-nums');
  });

  it('pads the sheet and the matrix well 16px and spaces its fields 16px (U20-04; §Spacing md)', () => {
    const { dialog } = sheet();
    const form = dialog.querySelector('form');
    expect(form).toHaveClass('p-4', 'gap-4');
    expect(form).not.toHaveClass('p-6', 'gap-6');
    const well = within(dialog).getByRole('radiogroup', { name: 'Residual rating for RSK-2026-001' }).closest('.overflow-x-auto');
    expect(well).toHaveClass('p-4');
    expect(well).not.toHaveClass('p-3');
  });
});
