import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  setTreatmentProgress: vi.fn(),
  addProgressNote: vi.fn(),
  reviewDecision: vi.fn(),
  uploadEvidence: vi.fn(),
  setEvidenceRemoval: vi.fn(),
  closeRisk: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('./treatment-service', () => ({
  setTreatmentProgress: mocks.setTreatmentProgress, addProgressNote: mocks.addProgressNote, reviewDecision: mocks.reviewDecision,
  changeTreatment: vi.fn(), completeTreatment: vi.fn(), reopenTreatment: vi.fn(),
}));
vi.mock('./evidence-service', () => ({ uploadEvidence: mocks.uploadEvidence, setEvidenceRemoval: mocks.setEvidenceRemoval, downloadEvidence: vi.fn() }));
vi.mock('../risks/risk-service', () => ({ closeRisk: mocks.closeRisk }));
vi.mock('../assessments/assessment-service', () => ({}));

import { closeRiskAction } from '../risks/risk-actions';
import { setEvidenceRemovalAction, uploadEvidenceAction } from './evidence-actions';
import { addProgressNoteAction, reviewDecisionAction, setTreatmentProgressAction } from './treatment-actions';

/*
 * 20-REVIEW WT-19: a treatment is shown on the owner page, the register's risk detail and the register's Progress and
 * Resolve by columns, so an act on either surface revalidates both pages, the register and My risks.
 */
const SURFACES = ['/app/my-risks', '/app/my-risks/risk-1', '/app/risks', '/app/risks/risk-1'];
const revalidated = () => mocks.revalidatePath.mock.calls.map(([path]) => path as string);

afterEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('the treatment acts revalidate every surface that shows the treatment (WT-19)', () => {
  it('a progress change, a note and a decision review', async () => {
    mocks.setTreatmentProgress.mockResolvedValue({ data: {}, error: null });
    await setTreatmentProgressAction({ riskId: 'risk-1', progress: 'In Progress', base: { progress: 'Not Started' } });
    expect(revalidated()).toEqual(expect.arrayContaining(SURFACES));

    mocks.revalidatePath.mockReset();
    mocks.addProgressNote.mockResolvedValue({ data: {}, error: null });
    await addProgressNoteAction({ riskId: 'risk-1', text: 'Vendor booked.' });
    expect(revalidated()).toEqual(expect.arrayContaining(SURFACES));

    mocks.revalidatePath.mockReset();
    mocks.reviewDecision.mockResolvedValue({ data: { decisionReview: null }, error: null });
    await reviewDecisionAction({ riskId: 'risk-1', outcome: 'confirmed', rationale: 'Still within appetite.', base: { reviewDate: '2026-12-03' } });
    expect(revalidated()).toEqual(expect.arrayContaining(SURFACES));
  });

  it('an evidence upload and a removal', async () => {
    mocks.uploadEvidence.mockResolvedValue({ data: {}, error: null });
    const form = new FormData();
    form.set('riskId', 'risk-1');
    form.set('file', new File(['x'], 'proof.txt', { type: 'text/plain' }));
    await uploadEvidenceAction(form);
    expect(revalidated()).toEqual(expect.arrayContaining(SURFACES));

    mocks.revalidatePath.mockReset();
    mocks.setEvidenceRemoval.mockResolvedValue({ data: {}, error: null });
    await setEvidenceRemovalAction({ riskId: 'risk-1', evidenceId: 'ev-1', removed: true });
    expect(revalidated()).toEqual(expect.arrayContaining(SURFACES));
  });

  it('an analyst’s post-release act', async () => {
    mocks.closeRisk.mockResolvedValue({ error: null });
    await closeRiskAction({ riskId: 'risk-1', reason: 'Delivered.', base: { closureDate: null } });
    expect(revalidated()).toEqual(expect.arrayContaining(SURFACES));
  });

  it('revalidates nothing for a refused act', async () => {
    mocks.setTreatmentProgress.mockResolvedValue({ data: null, error: { status: 409, reason: 'TREATMENT_CHANGED' } });
    await setTreatmentProgressAction({ riskId: 'risk-1', progress: 'In Progress', base: { progress: 'Not Started' } });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
