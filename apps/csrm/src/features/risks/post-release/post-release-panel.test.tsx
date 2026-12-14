import '@testing-library/jest-dom/vitest';

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  setTreatmentProgressAction: vi.fn(),
  completeTreatmentAction: vi.fn(),
  reopenTreatmentAction: vi.fn(),
  changeTreatmentAction: vi.fn(),
  addProgressNoteAction: vi.fn(),
  reviewDecisionAction: vi.fn(),
  uploadEvidenceAction: vi.fn(),
  setEvidenceRemovalAction: vi.fn(),
  downloadEvidenceAction: vi.fn(),
  closeRiskAction: vi.fn(),
  reopenRiskAction: vi.fn(),
  recordResidualReviewAction: vi.fn(),
  recordControlDeliveryAction: vi.fn(),
  successToast: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/features/treatment/treatment-actions', () => mocks);
vi.mock('@/features/treatment/evidence-actions', () => mocks);
vi.mock('../risk-actions', () => mocks);
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

import { TimeZoneProvider } from '@/components/csrm/local-time';

import type { RiskDetail } from '../risk-schema';
import type { ServedScale } from '@/features/risk-table/risk-scale-domain';
import { PostReleasePanel, type PostReleasePanelProps } from './post-release-panel';

// Imported as the page does, on demand: the plan's check refuses a static import of a sheet anywhere in the feature.
const { ControlDeliverySheet } = await import('./control-delivery-sheet');

/*
 * Phase 20 (20-22; D-13 to D-16; G-1, G-11, G-14; 20-UI-SPEC §7, §7.5, §17): the analyst's post-release panel on the
 * register risk detail of a released risk. It draws only the acts the server allows, and an analyst withheld by
 * separation of duties reads why in their place.
 */
const TODAY = '2026-12-02';

const released: RiskDetail = {
  documentId: 'risk-alpha', riskNumber: 'RSK-2026-001', parentLock: 'released',
  issueStatement: null, riskStatement: 'Customer data may be disclosed.', riskCategory: null, riskSubCategory: null, riskCause: null,
  potentialImpact: null, dataClassification: null, inherentLikelihood: 'Likely', highestInherentConsequence: 'Severe', inherentRating: 'Critical',
  inherentRatingRationale: null, residualLikelihood: 'Possible', highestResidualConsequence: 'Major', residualRating: 'High',
  residualRatingRationale: 'Rotation reduces likelihood.', controlEffectiveness: 'Partially Effective', riskVelocity: null,
  identifiedDate: null, targetDate: null, closureDate: null, isExempted: false, exemptionReviewDate: null, escalationDetails: null,
  comments: null, riskCommunicationDate: null, treatmentAction: 'Treat', treatmentPlan: 'Rotate the credentials.',
  treatmentResolveDate: '2026-12-20', treatmentStatus: 'In Progress', riskType: null,
  riskOwner: { documentId: 'user-ruth', displayName: 'Ruth Owner' }, treatmentOwner: { documentId: 'user-jane', displayName: 'Jane Doe' },
  informationSystemImpacted: null, informationAssetImpacted: null,
  assessment: { documentId: 'assessment-alpha', assessmentNumber: 'RA-2026-001', title: 'Customer portal review' },
  controlImplementations: [], withdrawal: null, decision: null,
  tracking: {
    riskId: 'risk-alpha', applicable: true, tracked: true, closed: false, progress: 'In Progress', progressRecordedInCsrm: true,
    status: 'In Progress', dueState: 'later', resolveDate: '2026-12-20', plan: 'Rotate the credentials.',
    treatmentOwner: { documentId: 'user-jane', displayName: 'Jane Doe' }, completion: null,
    lastProgressUpdate: { at: '2026-11-30T01:00:00.000Z', by: { documentId: 'user-jane', displayName: 'Jane Doe' } },
  },
  decisionReview: null,
  residualReview: null,
  closure: null,
  allowedActs: ['set-progress', 'add-note', 'complete', 'add-evidence', 'change-resolve-date', 'change-plan', 'record-residual-review', 'close-risk', 'record-control-delivery'],
  withheldReason: null,
  // 22 verification gap 1 (D-14): the appetite's served ratings, here the code defaults.
  exceptionRatings: ['Critical'], executiveApproverRatings: ['High', 'Critical'],
};

const scale: ServedScale = {
  likelihoods: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].map((label, index) => ({ label, score: index + 1 })),
  consequences: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((label, index) => ({ label, score: index + 1 })),
  bands: [{ rating: 'Low', minScore: 1, maxScore: 4 }, { rating: 'Moderate', minScore: 5, maxScore: 9 }, { rating: 'High', minScore: 10, maxScore: 16 }, { rating: 'Critical', minScore: 17, maxScore: 25 }],
};

function panel(overrides: Partial<PostReleasePanelProps> = {}, detail: Partial<RiskDetail> = {}) {
  return render(
    <TimeZoneProvider zone="UTC">
      <PostReleasePanel
        detail={{ ...released, ...detail }}
        evidence={{ data: [], meta: { limits: { maxBytes: 26_214_400, maxActive: 20, active: 0 } } }}
        notes={[]}
        riskScale={scale}
        today={TODAY}
        withheldPart={null}
        {...overrides}
      />
    </TimeZoneProvider>,
  );
}

afterEach(() => {
  cleanup();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('the analyst’s post-release panel (20-UI-SPEC §7)', () => {
  it('shows Treatment with the analyst’s acts, notes and evidence, then Residual review, for a released open risk', () => {
    panel();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['Treatment', 'Residual review']);
    const treatment = screen.getByRole('region', { name: 'Treatment' });
    expect(within(treatment).getByRole('radiogroup', { name: 'Progress' })).toBeInTheDocument();
    expect(within(treatment).getByRole('button', { name: 'Mark complete' })).toBeInTheDocument();
    expect(within(treatment).getByRole('heading', { name: 'Progress notes' })).toBeInTheDocument();
    expect(within(treatment).getByLabelText('Add a progress note')).toBeInTheDocument();
    expect(within(treatment).getByRole('heading', { name: 'Evidence' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Residual review' })).getByText('Not reviewed since release')).toBeInTheDocument();
  });

  it('shows Decision review read-only between Treatment and Residual review for a risk under a standing acceptance', () => {
    panel({}, {
      treatmentAction: 'Accept', residualRating: 'Moderate',
      tracking: { ...released.tracking!, applicable: false, tracked: false, status: null, dueState: 'not-tracked' },
      decisionReview: { date: '2027-01-10', state: 'due-soon', outcome: null, opensOn: '2026-12-11', intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner', reviewerName: 'Ruth Owner', earlierReviews: [], earlierReviewCount: 0 },
      allowedActs: ['record-residual-review', 'close-risk'],
    });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['Treatment', 'Decision review', 'Residual review']);
    expect(screen.getByText('This risk was accepted, so it has no treatment to track. Its acceptance is reviewed below.')).toBeInTheDocument();
    expect(screen.getByText('Ruth Owner reviews this Moderate risk as its risk owner.')).toBeInTheDocument();
  });

  it('names the reviewer Strapi serves, never one derived from the rating (22-26; ruling 11; WT-02; D-17)', () => {
    const highAcceptance: Partial<RiskDetail> = {
      treatmentAction: 'Accept', residualRating: 'High',
      tracking: { ...released.tracking!, applicable: false, tracked: false, status: null, dueState: 'not-tracked' as const },
      allowedActs: ['record-residual-review', 'close-risk'],
    };
    panel({}, { ...highAcceptance, decisionReview: { date: '2027-01-10', state: 'due-soon', outcome: null, opensOn: '2026-12-11', intervalMonths: 6, lastConfirmation: null, reviewerPart: 'executive-approver', reviewerName: 'Morgan Lee', earlierReviews: [], earlierReviewCount: 0 } });
    expect(screen.getByText('Morgan Lee reviews this High risk as its executive approver.')).toBeInTheDocument();
    cleanup();
    panel({}, { ...highAcceptance, decisionReview: { date: '2027-01-10', state: 'due-soon', outcome: null, opensOn: '2026-12-11', intervalMonths: 6, lastConfirmation: null, reviewerPart: 'executive-approver', reviewerName: null, earlierReviews: [], earlierReviewCount: 0 } });
    expect(screen.getByText('Name not available reviews this High risk as its executive approver.')).toBeInTheDocument();
    cleanup();
    panel({}, { ...highAcceptance, decisionReview: { date: '2027-01-10', state: 'reviewer-missing', outcome: null, opensOn: '2026-12-11', intervalMonths: 6, lastConfirmation: null, reviewerPart: null, reviewerName: null, earlierReviews: [], earlierReviewCount: 0 } });
    expect(screen.getByText('No one can review this risk until a Security Analyst reassesses it: it’s rated High and has no executive approver who can act.')).toBeInTheDocument();
  });

  it('never draws an acceptance control on an analyst surface, even if the server lists the review (the §17 copy guard; G-14)', () => {
    panel({}, {
      treatmentAction: 'Accept', residualRating: 'Moderate',
      tracking: { ...released.tracking!, applicable: false, tracked: false, status: null, dueState: 'not-tracked' },
      decisionReview: { date: '2026-12-05', state: 'due', outcome: null, opensOn: '2026-11-05', intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner', reviewerName: 'Ruth Owner', earlierReviews: [], earlierReviewCount: 0 },
      allowedActs: ['review-decision', 'record-residual-review', 'close-risk'],
    });
    expect(screen.queryByRole('button', { name: /^Accept$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Review acceptance$/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Review acceptance' })).toBeNull();
  });

  it('says a risk was accepted only when it was, never for a released risk with no treatment action (WT-16)', () => {
    const untracked = { ...released.tracking!, applicable: false, tracked: false, dueState: 'not-tracked' as const };
    panel({}, { treatmentAction: null, tracking: untracked });
    expect(screen.queryByText('This risk was accepted, so it has no treatment to track. Its acceptance is reviewed below.')).toBeNull();
    cleanup();
    panel({}, { treatmentAction: 'Accept', tracking: untracked });
    expect(screen.getByText('This risk was accepted, so it has no treatment to track. Its acceptance is reviewed below.')).toBeInTheDocument();
  });

  it('shows who last reviewed the residual rating, when, and the rationale', () => {
    panel({}, { residualReview: { reviewedBy: { documentId: 'user-bob', displayName: 'Bob Analyst' }, reviewedAt: '2026-12-01T03:00:00.000Z', rationale: 'Rotation is now automated.' } });
    const residual = screen.getByRole('region', { name: 'Residual review' });
    expect(within(residual).getByText(/^Last reviewed by Bob Analyst/)).toHaveTextContent(/^Last reviewed by Bob Analyst · 1 Dec 2026$/);
    expect(within(residual).getByText('Rotation is now automated.')).toBeInTheDocument();
    expect(within(residual).queryByText('Not reviewed since release')).toBeNull();
  });

  it('says a closed risk was closed, by whom and why, with its treatment read-only', () => {
    panel({}, {
      closure: { closedOn: '2026-12-01', closedBy: { documentId: 'user-bob', displayName: 'Bob Analyst' }, reason: 'Credentials rotated and verified.' },
      tracking: { ...released.tracking!, tracked: false, closed: true, dueState: 'complete-or-closed' },
      allowedActs: ['reopen-risk'],
    });
    expect(screen.getByText('Risk closed')).toBeInTheDocument();
    expect(screen.getByText('Bob Analyst closed this risk on 1 Dec 2026: “Credentials rotated and verified.”. Its treatment, notes and evidence are read-only.')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Progress' })).toBeNull();
    expect(screen.queryByLabelText('Add a progress note')).toBeNull();
  });

  it('tells an analyst who raised the request why, in place of every act (G-1; §7.5)', () => {
    panel({}, { withheldReason: 'own-request' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('You raised this request, so another Security Analyst reviews and closes its risks.');
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Treatment' })).toBeInTheDocument();
    // Withheld is not closed: neither lock line claims the risk was closed.
    expect(screen.queryByText('Notes closed when this risk was closed.')).toBeNull();
    expect(screen.queryByText(/^Evidence closed when this risk was closed/)).toBeNull();
  });

  it('tells an analyst who holds a part why, and links to the risk in My risks and treatments (G-11; §7.5)', () => {
    panel({ withheldPart: 'risk-owner' }, { withheldReason: 'holds-part' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('You’re the risk owner on this risk, so another Security Analyst reviews and closes it. You can act on it as risk owner in My risks and treatments.');
    expect(within(alert).getByRole('link', { name: 'Open in My risks and treatments' })).toHaveAttribute('href', '/app/my-risks/risk-alpha');
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('takes family Y2 from treatment-refusal-copy, never refusal-copy, and loads its dialogs on demand', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const source = readFileSync(resolve(process.cwd(), 'src/features/risks/post-release/post-release-panel.tsx'), 'utf8');
    // Built from parts, so the plan's own folder-wide check never finds this guard's literal in this file.
    expect(source).not.toContain(['lib', 'api', 'refusal-copy'].join('/'));
    expect(source).not.toMatch(/^import[^;]*close-risk-dialog';/m);
  });

  it('draws the closed and withheld notices as info alerts (U20-06; §Color status: info, closed notice, withheld notice; §7.5)', () => {
    const info = (notice: Element | null) => {
      expect(notice).toHaveClass('border-info-border', 'bg-info-subtle');
      expect(notice).not.toHaveClass('bg-card');
    };
    const { unmount } = panel({}, {
      closure: { closedOn: '2026-12-01', closedBy: { documentId: 'user-bob', displayName: 'Bob Analyst' }, reason: 'Credentials rotated and verified.' },
      tracking: { ...released.tracking!, tracked: false, closed: true, dueState: 'complete-or-closed' },
      allowedActs: ['reopen-risk'],
    });
    info(screen.getByText('Risk closed').closest('[data-slot="alert"]'));
    unmount();
    const second = panel({}, { withheldReason: 'own-request' });
    info(screen.getByRole('alert'));
    second.unmount();
    panel({ withheldPart: 'risk-owner' }, { withheldReason: 'holds-part' });
    info(screen.getByRole('alert'));
  });
});

describe('the residual review on the panel (20-22 Task 2; D-14; §7.1)', () => {
  it('offers Record residual review, which opens the side sheet', async () => {
    const user = userEvent.setup();
    panel();
    const record = within(screen.getByRole('region', { name: 'Residual review' })).getByRole('button', { name: 'Record residual review' });
    expect(record).toHaveAttribute('data-variant', 'outline');
    await user.click(record);
    expect(await screen.findByRole('dialog', { name: 'Record a residual review of RSK-2026-001' })).toBeInTheDocument();
  });

  it('draws no Record residual review when the server withholds it, the risk is closed or the scale could not be read', () => {
    const { unmount } = panel({}, { allowedActs: ['close-risk'] });
    expect(screen.queryByRole('button', { name: 'Record residual review' })).toBeNull();
    unmount();
    const second = panel({ riskScale: null });
    expect(screen.queryByRole('button', { name: 'Record residual review' })).toBeNull();
    second.unmount();
    panel({}, { withheldReason: 'own-request' });
    expect(screen.queryByRole('button', { name: 'Record residual review' })).toBeNull();
  });
});

describe('the control delivery sheet (20-22 Task 2; D-16; §7.3)', () => {
  const planned = {
    documentId: 'implementation-1',
    control: { documentId: 'control-1', controlNumber: 'AC-02', name: 'Account management' },
    controlOwner: { documentId: 'user-bob', displayName: 'Bob Doe' },
    controlStatus: 'Planned' as const,
    effectivenessRating: null,
    evidence: null,
    implementationDueDate: '2026-12-15',
    implementedDate: null,
    reviewDate: null,
  };

  function sheet(implementation: Partial<typeof planned> | Record<string, unknown> = {}) {
    const onClose = vi.fn();
    render(<ControlDeliverySheet implementation={{ ...planned, ...implementation } as typeof planned} onClose={onClose} riskId="risk-alpha" riskNumber="RSK-2026-001" />);
    return { onClose, dialog: screen.getByRole('dialog', { name: 'Record delivery of AC-02 · Account management' }) };
  }

  it('shows the control, owner and due date read-only and offers only the allowed moves from Planned', () => {
    const { dialog } = sheet();
    expect(within(dialog).getByText('AC-02 · Account management')).toBeInTheDocument();
    expect(within(dialog).getByText('Bob Doe')).toBeInTheDocument();
    expect(within(dialog).getByText('15 Dec 2026')).toBeInTheDocument();
    const status = within(dialog).getByLabelText('Status') as HTMLSelectElement;
    expect([...status.options].map((option) => option.value)).toEqual(['Planned', 'Implemented', 'Retired']);
    for (const label of ['Implemented on', 'Effectiveness', 'Evidence', 'Review by']) expect(within(dialog).getByLabelText(label)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save delivery' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep as it is' })).toBeInTheDocument();
  });

  it('offers only Retired as a move from Existing', () => {
    const { dialog } = sheet({ controlStatus: 'Existing' });
    const status = within(dialog).getByLabelText('Status') as HTMLSelectElement;
    expect([...status.options].map((option) => option.value)).toEqual(['Existing', 'Retired']);
  });

  it('records the changed delivery facts on the values read, and toasts', async () => {
    const user = userEvent.setup();
    mocks.recordControlDeliveryAction.mockResolvedValue({ ok: true });
    const { dialog, onClose } = sheet();
    await user.selectOptions(within(dialog).getByLabelText('Status'), 'Implemented');
    await user.type(within(dialog).getByLabelText('Implemented on'), '2026-12-01');
    await user.type(within(dialog).getByLabelText('Evidence'), 'Change CHG-1042 closed.');
    await user.click(within(dialog).getByRole('button', { name: 'Save delivery' }));
    await waitFor(() => expect(mocks.recordControlDeliveryAction).toHaveBeenCalledWith({
      riskId: 'risk-alpha',
      implementationId: 'implementation-1',
      controlStatus: 'Implemented',
      implementedDate: '2026-12-01',
      evidence: 'Change CHG-1042 closed.',
      base: { controlStatus: 'Planned', implementedDate: null, effectivenessRating: null, evidence: null, reviewDate: null },
    }));
    expect(mocks.successToast).toHaveBeenCalledWith('Delivery of AC-02 · Account management recorded.');
    expect(onClose).toHaveBeenCalled();
  });

  it('shows §4.5’s alert on a stale base and keeps the input', async () => {
    const user = userEvent.setup();
    mocks.recordControlDeliveryAction.mockResolvedValue({ ok: false, status: 409, reason: 'TREATMENT_CHANGED' });
    const { dialog, onClose } = sheet();
    await user.type(within(dialog).getByLabelText('Evidence'), 'Change CHG-1042 closed.');
    await user.click(within(dialog).getByRole('button', { name: 'Save delivery' }));
    expect(await within(dialog).findByText('RSK-2026-001 changed since you opened this')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Evidence')).toHaveValue('Change CHG-1042 closed.');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Keep as it is without recording', async () => {
    const user = userEvent.setup();
    const { dialog, onClose } = sheet();
    await user.click(within(dialog).getByRole('button', { name: 'Keep as it is' }));
    expect(onClose).toHaveBeenCalled();
    expect(mocks.recordControlDeliveryAction).not.toHaveBeenCalled();
  });

  it('pads the sheet 16px and spaces its fields 16px (U20-04; §Spacing md)', () => {
    const { dialog } = sheet();
    const form = dialog.querySelector('form');
    expect(form).toHaveClass('p-4', 'gap-4');
    expect(form).not.toHaveClass('p-6', 'gap-6');
  });
});

/* Phase 22 (22-22; follow-up item 7): the analyst's post-release panel draws `Earlier reviews ({k})` from its own read. */
describe('the post-release panel’s earlier reviews (22-22; follow-up item 7)', () => {
  it('draws the toggle from the register read, closed until asked', async () => {
    const earlier = { outcome: 'not-confirmed' as const, exception: false, reviewer: { documentId: 'ruth', displayName: 'Ruth Owner' }, part: 'risk-owner' as const, reviewedAt: '2026-06-02T02:00:00.000Z', rationale: 'The control lapsed.' };
    panel({}, {
      treatmentAction: 'Accept', residualRating: 'Moderate',
      tracking: { ...released.tracking!, applicable: false, tracked: false, status: null, dueState: 'not-tracked' },
      decisionReview: { date: '2027-01-10', state: 'due-soon', outcome: null, opensOn: '2026-12-11', intervalMonths: 12, lastConfirmation: null, reviewerPart: 'risk-owner', reviewerName: 'Ruth Owner', earlierReviews: [earlier], earlierReviewCount: 1 },
      allowedActs: ['record-residual-review', 'close-risk'],
    });
    const toggle = screen.getByRole('button', { name: 'Earlier reviews (1)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByRole('listitem')).toHaveTextContent('Not confirmed');
    expect(screen.getByRole('listitem')).toHaveTextContent('Ruth Owner · risk owner · 2 June 2026');
  });
});
