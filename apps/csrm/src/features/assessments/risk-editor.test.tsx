import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AnalystAssessmentDetail, AnalystRiskDetail, RiskUpdateInput } from './assessment-schema';
import type { ServedCellValue } from '@/lib/api/transport/server-client';
import type { RiskAiProposalItem, RiskAiProposals, RiskAiRunFacts } from '@/features/risk-curation/risk-curation-domain';
import { causeChangeFixture, rewriteRunFixture, statementChangeFixture } from '@/features/risk-curation/test-fixtures';

/*
 * The Risk card's Phase 16 behaviour (16-UI-SPEC §4.2, §4.6, §6.1, §7, §12.3; D-17, D-45, UI-D8, UI-D17, UI-D28): Discard
 * new risk with Undo, the card actions, the `AI rewrite` slot and its link, and what the analyst who raised the request
 * keeps. Since 18-17 the card lives only in the record's Risks route, so these cases render that route's detail sheet for
 * the risk, with every surface real, the served risks and its on-open proposals read (W-4, pending the pilot's confirmation).
 */

const actionMocks = vi.hoisted(() => ({
  createControlImplementationAction: vi.fn(),
  createRiskAction: vi.fn(),
  deleteControlImplementationAction: vi.fn(),
  listControlImplementationsAction: vi.fn(),
  refreshAnalystAssessmentAction: vi.fn(),
  releaseAssessmentAction: vi.fn(),
  saveAssessmentAction: vi.fn(),
  updateControlImplementationAction: vi.fn(),
  updateRiskAction: vi.fn(),
}));
const curationActions = vi.hoisted(() => ({
  withdrawRisksAction: vi.fn(),
  reinstateRisksAction: vi.fn(),
  undoWithdrawalAction: vi.fn(),
  undoReinstatementAction: vi.fn(),
  readRiskHistoryAction: vi.fn(),
  startRiskSuggestionsAction: vi.fn(),
  startRiskRewriteAction: vi.fn(),
  readRiskProposalJobAction: vi.fn(),
  retryRiskProposalJobAction: vi.fn(),
  readRiskAiProposalsAction: vi.fn(),
  decideRiskProposalsAction: vi.fn(),
}));
vi.mock('./assessment-actions', () => actionMocks);
/* 18-17 (W-4): the card's cases render the Risks route's sheet, whose one on-open read is mocked here. */
const loadRiskSheetAction = vi.hoisted(() => vi.fn());
vi.mock('@/features/risk-table/risk-table-actions', () => ({ loadRiskSheetAction }));
vi.mock('@/features/ai-assistance/ai-assistance-actions', () => ({ decideAiProposalsAction: vi.fn() }));
vi.mock('@/features/risk-curation/risk-curation-actions', () => curationActions);
/* Phase 17 (17-15): the response stage's actions, which the editor's Participants section sends. */
vi.mock('@/features/responses/response-actions', () => ({ releaseForResponseAction: vi.fn(), closeResponseRoundAction: vi.fn(), nominateRiskOwnersAction: vi.fn(), readResponseRoundsAction: vi.fn(), decideResponseItemsAction: vi.fn() }));
/* Phase 17.1 (17.1-14): Participants names executive approvers through the acceptance actions. */
vi.mock('@/features/acceptance/acceptance-actions', () => ({ readAcceptanceRoundsAction: vi.fn(), recallAcceptanceRoundAction: vi.fn(), setExecutiveApproversAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/review/assessments/assessment-1',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', TestResizeObserver);

import { RiskDetailSheet, type RiskSheetContext } from '@/features/risk-table/risk-detail-sheet';
import { RiskAddSheetPanel } from '@/features/risk-table/risk-phone-surfaces';
import { RiskEditor, type NewRiskDraft } from './risk-editor';
import { publishedRiskScaleFixture } from '@/test/analyst-acceptance-fixtures';
import { NavigationGuardProvider, useNavigationGuard } from '@/components/csrm/navigation-guard';
import { analystAcceptanceFacts, withRiskAcceptance } from '@/test/analyst-acceptance-fixtures';

const analyst = { documentId: 'bob-id', displayName: 'Bob Doe' };
const riskValues: RiskUpdateInput = {
  issueStatement: 'Public endpoint', riskStatement: 'Files reconciled by hand', riskCategory: null, riskSubCategory: null,
  riskCause: 'Manual steps', potentialImpact: null, riskType: null, riskOwner: null, informationSystemImpacted: null,
  informationAssetImpacted: null, dataClassification: null, inherentLikelihood: null, highestInherentConsequence: null,
  inherentRating: null, inherentRatingRationale: null, residualLikelihood: null, highestResidualConsequence: null,
  residualRating: 'High', residualRatingRationale: null, controlEffectiveness: null, riskVelocity: null, identifiedDate: null,
  targetDate: null, closureDate: null, isExempted: null, exemptionReviewDate: null, escalationDetails: null, comments: null,
  riskCommunicationDate: null, treatmentAction: null, treatmentPlan: null, treatmentOwner: null, treatmentResolveDate: null,
  treatmentStatus: null,
};
const risk = { ...riskValues, documentId: 'r3', riskNumber: 'RSK-0003', riskStatement: 'Files reconciled by hand', inherentRating: null, residualRating: 'High', aiProvenance: null, withdrawal: null } as AnalystRiskDetail;
const withdrawnRisk: AnalystRiskDetail = { ...risk, documentId: 'r4', riskNumber: 'RSK-0004', withdrawal: { at: '2026-10-14T01:00:00.000Z', by: analyst, reason: 'Out of scope' } };
const assessment: AnalystAssessmentDetail = {
  // Plan 17-09 (D-06, D-10, D-13, D-37): the response stage, before any round.
  stage: 'not-shared' as const, participants: [], responseRounds: { current: null, latest: null, earlier: [], undecidedCount: 0 }, releaseForResponseReadiness: { ready: false, requirements: [], undecidedFromEarlierRounds: 0 }, releaseForResponse: { viewerMayAct: false, assignedAnalyst: null }, viewerParticipation: { parts: [], ownRiskIds: [], namedOwner: false },
  actor: 'analyst', released: false, documentId: 'assessment-1', assessmentNumber: 'ASM-0001', assessmentStatus: 'in-review', assessmentDate: null,
  generatedDate: '2026-10-01T01:00:00.000Z', nextReviewDate: null, approvalDate: null, summary: 'Payments assessment.',
  overallRating: 'High', overallControlEffectiveness: null, recommendationsSummary: null, overallRiskRationale: null,
  assessmentRequest: { documentId: 'request-1', requestNumber: 'RAR-0001', title: 'Payments review', requestStatus: 'under-review' },
  generatedBy: analyst, reviewedBy: null, approvedBy: null, risks: [withRiskAcceptance(risk), withRiskAcceptance(withdrawnRisk)], ownerLabels: [analyst], generation: null,
  aiProvenance: null, releaseReadiness: { ready: false, requirements: [] }, ...analystAcceptanceFacts,
};
const allowed = { allowed: true, reason: null } as const;
const changes = [statementChangeFixture, causeChangeFixture] as unknown as RiskAiProposalItem[];
const withChanges: RiskAiProposals = {
  assessmentId: 'assessment-1', editable: true, openCount: 2, openByRisk: [{ riskId: 'r3', count: 2 }], lastAskedAt: null,
  actions: { suggest: allowed, rewrite: allowed, decide: allowed }, runs: [rewriteRunFixture as unknown as RiskAiRunFacts], items: changes, jobs: [],
};
const noProposals: RiskAiProposals = { ...withChanges, openCount: 0, openByRisk: [], runs: [], items: [] };
const searchOwners = vi.fn(async () => ({ ok: true as const, data: [analyst] }));

/* The Risks route's sheet for one risk (risk r3 by default), and its on-open read: no controls, and the risk's proposals. */
const sheetOf = (riskId = 'r3', extra: { proposals?: RiskAiProposals | null; viewerRaisedRequest?: boolean } = {}) => {
  loadRiskSheetAction.mockResolvedValue({ ok: true, data: { implementations: [], proposals: extra.proposals === undefined ? noProposals : extra.proposals, viewerRaisedRequest: extra.viewerRaisedRequest ?? false, rounds: null, myResponse: null } });
  const context: RiskSheetContext = { assessment, riskTypes: [], riskListItems: [], relationLabels: {}, requestSystems: [], requestAssets: [], ownerKey: 'owner-a', viewer: null, searchOwners };
  return <RiskDetailSheet context={context} onChanged={() => {}} onClose={() => {}} onNavigate={() => {}} order={['r3', 'r4']} riskId={riskId} />;
};
/** Renders a sheet and waits for its card, which the on-open read fills. */
async function openCard(ui: ReactElement) {
  const view = render(ui);
  await waitFor(() => expect(document.querySelector('[data-risk-sheet] [data-risk-card]')).not.toBeNull());
  return view;
}
const card = () => document.getElementById('risk-r3')!;

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/app/review/assessments/assessment-1');
  actionMocks.refreshAnalystAssessmentAction.mockResolvedValue({ ok: true, data: assessment });
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  window.localStorage.clear();
});

/*
 * 18-17 (W-4): 'Discard new risk (16-UI-SPEC §7; D-17, UI-D28)' retired with its four cases: the Overview's Add Risk form
 * left with the cards, and a new risk is a new row of the record's Risks route. Covered there by risk-table-domain.test.ts
 * › 'rows: Add row, Duplicate and Remove new row (§3.7; D-16)' › 'removes an unsaved new row with its typed cells, its
 * controls and its marks' and 'saves a new row’s typed cells as its create, never as an update'; › 'undo and redo (§3.3)' ›
 * 'undoes and redoes each step by its name, and a new step empties the redo list'; and › 'kept changes: session storage
 * and the leave warning (§1.1, §3.1; D-12)'. See the 18-17 W-4 mapping.
 */

describe('the Risk card’s actions and AI rewrite (16-UI-SPEC §4.2, §4.6, §6.1)', () => {
  it('offers Rewrite this risk, History and Withdraw risk on an active card', async () => {
    await openCard(sheetOf());
    expect(within(card()).getByRole('button', { name: 'Rewrite this risk: RSK-0003' })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'History of RSK-0003' })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'Withdraw risk RSK-0003' })).toBeInTheDocument();
  });

  it('places the AI rewrite first in the card, linked from beside the Risk number', async () => {
    await openCard(sheetOf('r3', { proposals: withChanges }));

    const link = within(card()).getByRole('link', { name: '2 AI changes to review' });
    expect(link).toHaveAttribute('href', '#risk-r3-rewrite');
    const heading = await within(card()).findByRole('heading', { level: 3, name: 'AI rewrite' });
    const section = document.getElementById('risk-r3-rewrite')!;
    expect(section).toContainElement(heading);
    const riskForm = within(card()).getByRole('button', { name: 'Save risk' }).closest('form')!;
    expect(section.compareDocumentPosition(riskForm) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(section).getAllByRole('button', { name: /^Confirm: Risk statement on RSK-0003$/ }).length).toBeGreaterThan(0);
  });

  it('names the reason form each card action opens: Withdraw risk and Reinstate risk carry aria-controls (UI-01, Accessibility contract 4.1.2)', async () => {
    await openCard(sheetOf());
    const withdraw = within(card()).getByRole('button', { name: 'Withdraw risk RSK-0003' });
    expect(withdraw.getAttribute('aria-controls'), 'WITHDRAW_NO_ARIA_CONTROLS').toBeTruthy();
    await userEvent.click(withdraw);
    expect(withdraw).toHaveAttribute('aria-expanded', 'true');
    const withdrawForm = document.getElementById(withdraw.getAttribute('aria-controls')!);
    expect(withdrawForm, 'WITHDRAW_FORM_NOT_NAMED').not.toBeNull();
    expect(within(withdrawForm!).getByRole('textbox', { name: 'Reason for withdrawing' })).toBeInTheDocument();

    cleanup();
    await openCard(sheetOf('r4'));
    const reinstate = within(document.getElementById('risk-r4')!).getByRole('button', { name: 'Reinstate risk RSK-0004' });
    expect(reinstate.getAttribute('aria-controls'), 'REINSTATE_NO_ARIA_CONTROLS').toBeTruthy();
    await userEvent.click(reinstate);
    expect(reinstate).toHaveAttribute('aria-expanded', 'true');
    const reinstateForm = document.getElementById(reinstate.getAttribute('aria-controls')!);
    expect(reinstateForm, 'REINSTATE_FORM_NOT_NAMED').not.toBeNull();
    expect(within(reinstateForm!).getByRole('textbox', { name: 'Reason for reinstating' })).toBeInTheDocument();
  });

  it('withholds Confirm while the Risk form holds unsaved edits', async () => {
    await openCard(sheetOf('r3', { proposals: withChanges }));
    await within(card()).findByRole('heading', { level: 3, name: 'AI rewrite' });
    fireEvent.change(within(card()).getByRole('textbox', { name: 'Comments' }), { target: { value: 'Unsaved note' } });

    const section = document.getElementById('risk-r3-rewrite')!;
    await waitFor(() => expect(within(section).getByText('Save or discard your changes to this risk before you confirm AI changes.')).toBeInTheDocument());
    expect(within(section).queryByRole('button', { name: /^Confirm/ })).not.toBeInTheDocument();
  });

  it('asks the withdraw form to wait for unsaved edits (UI-D8)', async () => {
    await openCard(sheetOf());
    fireEvent.change(within(card()).getByRole('textbox', { name: 'Comments' }), { target: { value: 'Unsaved note' } });
    await userEvent.click(within(card()).getByRole('button', { name: 'Withdraw risk RSK-0003' }));

    expect(within(card()).getByText('This risk has unsaved changes. Save or discard them before you withdraw it.')).toBeInTheDocument();
    expect(within(card()).queryByRole('textbox', { name: 'Reason for withdrawing' })).not.toBeInTheDocument();
  });
});

describe('the requesting analyst’s Risk cards (16-UI-SPEC §12.3)', () => {
  it('the requesting analyst keeps editing, Withdraw risk, Reinstate risk and History, with no rewrite', async () => {
    const view = await openCard(sheetOf('r3', { proposals: null, viewerRaisedRequest: true }));

    expect(within(card()).queryByRole('button', { name: /^Rewrite this risk/ })).not.toBeInTheDocument();
    expect(within(card()).queryByRole('link', { name: /AI changes? to review/ })).not.toBeInTheDocument();
    expect(document.getElementById('risk-r3-rewrite')).toBeNull();
    expect(within(card()).getByRole('button', { name: 'Save risk' })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'Withdraw risk RSK-0003' })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'History of RSK-0003' })).toBeInTheDocument();

    // 18-17 (W-4): Discard new risk left with the Overview's Add Risk form; a new risk is a new row of Risks (risk-table-domain.test.ts, rows).
    view.unmount();
    await openCard(sheetOf('r4', { proposals: null, viewerRaisedRequest: true }));
    expect(within(document.getElementById('risk-r4')!).getByRole('button', { name: 'Reinstate risk RSK-0004' })).toBeInTheDocument();
  });
});

/*
 * Phase 18 (18-06; D-22): the server writes each stage's rating, so a save that changes a likelihood or consequence may
 * answer with a rating the form did not send. The form takes the served rating in place and still confirms the save.
 */
describe('a save the server derives a rating for (18-06, D-22)', () => {
  it('shows the derived rating and keeps Risk saved', async () => {
    actionMocks.updateRiskAction.mockResolvedValue({
      ok: true,
      data: { documentId: 'r3', riskNumber: 'RSK-0003', riskStatement: 'Files reconciled by hand', inherentRating: 'High', residualRating: 'High' },
    });
    await openCard(<NavigationGuardProvider>{sheetOf()}</NavigationGuardProvider>);
    const form = within(card()).getByRole('button', { name: 'Save risk' }).closest('form')!;
    // 18-15 (§4.1): the stage is set on the matrix picker, which leaves the rating to the matrix.
    await userEvent.click(within(form).getByRole('button', { name: /^Inherent rating for RSK-0003/ }));
    const matrix = await within(form).findByRole('radiogroup', { name: 'Inherent rating for RSK-0003' });
    await userEvent.click(within(matrix).getByRole('radio', { name: 'Likelihood Likely, consequence Major: 16, High' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Apply rating' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(form).getAllByRole('status').some((status) => /^Risk saved at /.test(status.textContent ?? ''))).toBe(true));
    expect(within(form).getByRole('button', { name: /^Inherent rating for RSK-0003/ })).toHaveTextContent('High');
  });
});

/*
 * 18-15 Task 3 (18-UI-SPEC §4.1, §6, §3.5; D-14, D-16, D-20, D-22; X-56, X-57): the Risk form's stage fields are one matrix
 * picker per stage on the served scale; Save sends a base for every changed field; a stale field shows X-56's line with
 * Keep mine and Take theirs under it; and while the table holds unsaved changes to the risk the form is read-only.
 */
describe('the Risk form on the served scale (18-15)', () => {
  const unavailable = async () => ({ ok: false as const, formError: 'unavailable' });
  const options = { riskTypes: [], users: [], requestSystems: [], requestAssets: [], relationLabels: {}, searchSystems: unavailable, searchAssets: unavailable };
  const scaled = { ...risk, residualLikelihood: 'Unlikely', highestResidualConsequence: 'Moderate', residualRating: 'Moderate' } as AnalystRiskDetail;
  const showForm = (extra: Partial<Parameters<typeof RiskEditor>[0]> = {}) => render(
    <NavigationGuardProvider>
      <RiskEditor assessmentId="assessment-1" mode="edit" options={options} riskScale={publishedRiskScaleFixture} risk={scaled} searchOwners={vi.fn()} {...extra} />
    </NavigationGuardProvider>,
  );
  const savedRisk = { documentId: 'r3', riskNumber: 'RSK-0003', riskStatement: 'Files reconciled by hand', inherentRating: 'Moderate', residualRating: 'Moderate' };

  beforeEach(() => {
    actionMocks.updateRiskAction.mockReset();
  });

  it('sets a stage on the matrix picker in place of its typed fields, and Save sends the three fields with their bases', async () => {
    actionMocks.updateRiskAction.mockResolvedValue({ ok: true, data: savedRisk });
    showForm();
    expect(screen.queryByRole('textbox', { name: 'Inherent likelihood' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Inherent rating' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Inherent rating for RSK-0003/ }));
    const matrix = await screen.findByRole('radiogroup', { name: 'Inherent rating for RSK-0003' });
    await userEvent.click(within(matrix).getByRole('radio', { name: 'Likelihood Possible, consequence Moderate: 9, Moderate' }));
    await userEvent.click(screen.getByRole('button', { name: 'Apply rating' }));
    expect(screen.queryByRole('radiogroup', { name: 'Inherent rating for RSK-0003' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Inherent rating for RSK-0003/ })).toHaveTextContent('Derived from Possible × Moderate = 9.');
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
    expect(actionMocks.updateRiskAction).toHaveBeenCalledWith(expect.objectContaining({
      riskId: 'r3',
      values: { inherentLikelihood: 'Possible', highestInherentConsequence: 'Moderate', inherentRating: 'Moderate' },
      bases: { inherentLikelihood: null, highestInherentConsequence: null, inherentRating: null },
    }));
  });

  /* WCAG 2.5.3 (axe label-content-name-mismatch): the trigger is named by its content, the picker's title first. */
  it('names each stage trigger by its content, its title first and its reading in its name', () => {
    showForm();
    const trigger = screen.getByRole('button', { name: /^Residual rating for RSK-0003/ });
    expect(trigger).not.toHaveAttribute('aria-label');
    expect(trigger).toHaveAccessibleName(/^Residual rating for RSK-0003: .*Derived from Unlikely × Moderate = 6\.$/);
  });

  it('shows a stale field’s conflict under it, and Keep mine saves again on the newer base', async () => {
    actionMocks.updateRiskAction.mockResolvedValueOnce({
      ok: false,
      formError: '1 change conflicts with newer saves',
      reason: 'RISK_CHANGES_CONFLICT',
      conflicts: [{ riskId: 'r3', field: 'residualLikelihood', base: 'Unlikely', current: 'Possible', changedBy: { documentId: 'cara-id', displayName: 'Cara Lee' }, changedAt: '2026-11-21T03:15:00.000Z' }],
    }).mockResolvedValueOnce({ ok: true, data: savedRisk });
    showForm();
    await userEvent.click(screen.getByRole('button', { name: /^Residual rating for RSK-0003/ }));
    const matrix = await screen.findByRole('radiogroup', { name: 'Residual rating for RSK-0003' });
    await userEvent.click(within(matrix).getByRole('radio', { name: 'Likelihood Likely, consequence Moderate: 12, High' }));
    await userEvent.click(screen.getByRole('button', { name: 'Apply rating' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    const line = await screen.findByText(/^Yours: Likely · Theirs: Possible, saved by Cara Lee \d{1,2} Nov 2026/);
    const conflict = line.closest('[data-slot="field-conflict"]') as HTMLElement;
    expect(within(conflict).getByRole('button', { name: 'Take theirs' })).toBeInTheDocument();
    await userEvent.click(within(conflict).getByRole('button', { name: 'Keep mine' }));
    expect(screen.queryByText(/^Yours: Likely/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(2));
    expect(actionMocks.updateRiskAction.mock.calls[1]![0]).toEqual(expect.objectContaining({
      values: expect.objectContaining({ residualLikelihood: 'Likely' }),
      bases: expect.objectContaining({ residualLikelihood: 'Possible' }),
    }));
  });

  it('Take theirs drops the edit and shows the newer value', async () => {
    actionMocks.updateRiskAction.mockResolvedValueOnce({
      ok: false,
      formError: '1 change conflicts with newer saves',
      reason: 'RISK_CHANGES_CONFLICT',
      conflicts: [{ riskId: 'r3', field: 'riskStatement', base: 'Files reconciled by hand', current: 'Files signed before upload', changedBy: { documentId: 'cara-id', displayName: 'Cara Lee' }, changedAt: '2026-11-21T03:15:00.000Z' }],
    });
    showForm();
    const statement = screen.getByRole('textbox', { name: 'Risk statement' });
    await userEvent.clear(statement);
    await userEvent.type(statement, 'Mine');
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    const line = await screen.findByText(/^Yours: Mine · Theirs: Files signed before upload, saved by Cara Lee/);
    await userEvent.click(within(line.closest('[data-slot="field-conflict"]') as HTMLElement).getByRole('button', { name: 'Take theirs' }));
    expect(statement).toHaveValue('Files signed before upload');
    expect(screen.queryByText(/^Yours: Mine/)).toBeNull();
  });

  /*
   * WR-01 (Critical; E-11; D-14): a newer read of the page must never move the base of a field the analyst is editing. The
   * store answers as Strapi's per-field compare-and-set does: a field whose base is not the stored value is a conflict and
   * is not written; otherwise the value is stored. Cara saves while the analyst edits, the page serves Cara's value (every
   * sheet open, Next and act re-reads it), and the analyst saves: Cara's value must survive, and the conflict must show.
   */
  describe('a newer read while a field is edited (WR-01)', () => {
    const cara = { documentId: 'cara-id', displayName: 'Cara Lee' };
    const strapiStore = (initial: Record<string, ServedCellValue>) => {
      const stored: Record<string, ServedCellValue> = { ...initial };
      actionMocks.updateRiskAction.mockImplementation(async ({ values, bases }: { values: Record<string, ServedCellValue>; bases: Record<string, ServedCellValue> }) => {
        const conflicts = Object.keys(values)
          .filter((field) => (bases[field] ?? null) !== (stored[field] ?? null))
          .map((field) => ({ riskId: 'r3', field, base: bases[field] ?? null, current: stored[field] ?? null, changedBy: cara, changedAt: '2026-11-21T03:15:00.000Z' }));
        if (conflicts.length > 0) return { ok: false, formError: `${conflicts.length} change conflicts with newer saves`, reason: 'RISK_CHANGES_CONFLICT', conflicts };
        Object.assign(stored, values);
        return { ok: true, data: { documentId: 'r3', riskNumber: 'RSK-0003', riskStatement: stored.riskStatement, inherentRating: stored.inherentRating ?? null, residualRating: stored.residualRating ?? null } };
      });
      return stored;
    };
    const editor = (props: Partial<Parameters<typeof RiskEditor>[0]>) => (
      <NavigationGuardProvider>
        <RiskEditor assessmentId="assessment-1" mode="edit" options={options} riskScale={publishedRiskScaleFixture} risk={scaled} searchOwners={vi.fn()} {...props} />
      </NavigationGuardProvider>
    );

    it('keeps a typed field’s base when the page serves a newer value, so the save meets the conflict and never overwrites it', async () => {
      const stored = strapiStore({ riskStatement: 'S0' });
      const s0 = { ...scaled, riskStatement: 'S0' } as AnalystRiskDetail;
      const { rerender } = render(editor({ risk: s0 }));
      const statement = screen.getByRole('textbox', { name: 'Risk statement' });
      await userEvent.clear(statement);
      await userEvent.type(statement, 'Mine');
      // Cara saves S1, and the page's next read serves it to the open form.
      stored.riskStatement = 'S1';
      rerender(editor({ risk: { ...s0, riskStatement: 'S1' } as AnalystRiskDetail }));
      expect(statement).toHaveValue('Mine');
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
      expect(stored.riskStatement, 'Cara’s newer Risk statement was silently overwritten').toBe('S1');
      expect(await screen.findByText(/^Yours: Mine · Theirs: S1, saved by Cara Lee/)).toBeInTheDocument();
    });

    it('after the analyst’s own save, the read that serves it is the base of the next edit (no conflict with oneself)', async () => {
      const stored = strapiStore({ riskStatement: 'S0' });
      const s0 = { ...scaled, riskStatement: 'S0' } as AnalystRiskDetail;
      const { rerender } = render(editor({ risk: s0 }));
      const statement = screen.getByRole('textbox', { name: 'Risk statement' });
      await userEvent.clear(statement);
      await userEvent.type(statement, 'Mine');
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      await waitFor(() => expect(stored.riskStatement).toBe('Mine'));
      rerender(editor({ risk: { ...s0, riskStatement: 'Mine' } as AnalystRiskDetail }));
      await userEvent.type(statement, ' again');
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(2));
      expect(stored.riskStatement).toBe('Mine again');
      expect(screen.queryByText(/^Yours:/)).toBeNull();
    });

    it('keeps the executive approver the pick was made from when the page serves a newer approver', async () => {
      const pat = { documentId: 'pat-id', displayName: 'Pat Zero' };
      const mia = { documentId: 'mia-id', displayName: 'Mia Mine' };
      const stored = strapiStore({ executiveApprover: pat.documentId });
      const searchOwners = vi.fn(async () => ({ ok: true as const, data: [mia] }));
      const approverOf = (current: { documentId: string; displayName: string }) => ({ required: true, current, neededAt: ['High', 'Critical'] as const, notEligibleFor: () => () => null });
      const { rerender } = render(editor({ approver: approverOf(pat), searchOwners }));
      const picker = await screen.findByRole('combobox', { name: 'Executive approver' });
      await userEvent.clear(picker);
      await userEvent.type(picker, 'Mi');
      await userEvent.click(await screen.findByRole('option', { name: /Mia Mine/ }));
      // Cara names herself, and the page's next read serves her as the approver.
      stored.executiveApprover = cara.documentId;
      rerender(editor({ approver: approverOf(cara), risk: { ...scaled } as AnalystRiskDetail, searchOwners }));
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
      expect(stored.executiveApprover, 'Cara’s newer executive approver was silently overwritten').toBe(cara.documentId);
    });

    /* WR-07 (R15: 18-15 decision 10 reversed): `Take theirs` on the approver takes theirs; the next save never puts the pick back. */
    it('Take theirs on the executive approver shows theirs, and the next save leaves their approver in place (WR-07)', async () => {
      const pat = { documentId: 'pat-id', displayName: 'Pat Zero' };
      const mia = { documentId: 'mia-id', displayName: 'Mia Mine' };
      // Cara named herself before the page was read again: the form still serves Pat.
      const stored = strapiStore({ executiveApprover: cara.documentId });
      const searchOwners = vi.fn(async () => ({ ok: true as const, data: [mia] }));
      render(editor({ approver: { required: true, current: pat, neededAt: ['High', 'Critical'], notEligibleFor: () => () => null }, options: { ...options, users: [pat, cara] }, searchOwners }));
      const picker = await screen.findByRole('combobox', { name: 'Executive approver' });
      await userEvent.clear(picker);
      await userEvent.type(picker, 'Mi');
      await userEvent.click(await screen.findByRole('option', { name: /Mia Mine/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      const line = await screen.findByText(/Theirs: Cara Lee, saved by Cara Lee/);
      const yours = line.textContent;
      await userEvent.click(within(line.closest('[data-slot="field-conflict"]') as HTMLElement).getByRole('button', { name: 'Take theirs' }));
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Save risk' })).toBeEnabled());
      expect(stored.executiveApprover, 'Take theirs saved the analyst’s own approver over theirs').toBe(cara.documentId);
      expect(screen.getByText(/^Selected .+: Cara Lee$/)).toBeInTheDocument();
      expect(screen.queryByText(/^Selected .+: Mia Mine$/)).toBeNull();
      // WR-08: the analyst's own pick is named too, never by its id.
      expect(yours).toMatch(/^Yours: Mia Mine · /);
    });

    /* WR-08 (R15): a conflict line never shows an id; the page is read again, and the line names theirs once it can. */
    it('never shows a person’s id in a conflict line, reads the page again, and names them once the read serves them (WR-08)', async () => {
      actionMocks.updateRiskAction.mockResolvedValueOnce({
        ok: false,
        formError: '1 change conflicts with newer saves',
        reason: 'RISK_CHANGES_CONFLICT',
        conflicts: [{ riskId: 'r3', field: 'riskOwner', base: null, current: 'u-unknown', changedBy: cara, changedAt: '2026-11-21T03:15:00.000Z' }],
      });
      const onConflict = vi.fn();
      const { rerender } = render(editor({ ...({ onConflict } as object) }));
      await userEvent.type(screen.getByRole('textbox', { name: 'Comments' }), 'Mine');
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      await waitFor(() => expect(document.querySelector('[data-slot="field-conflict"]')).not.toBeNull());
      expect(document.body.textContent, 'the conflict line shows the person’s id').not.toContain('u-unknown');
      expect(onConflict).toHaveBeenCalledTimes(1);
      rerender(editor({ ...({ onConflict } as object), options: { ...options, users: [{ documentId: 'u-unknown', displayName: 'Una Known' }] } }));
      expect(await screen.findByText(/^Yours: Not set · Theirs: Una Known, saved by Cara Lee/)).toBeInTheDocument();
    });

    it('keeps an override reason the picker set when the page serves a newer read of the risk', async () => {
      const stored = strapiStore({ riskStatement: 'Files reconciled by hand', residualRating: 'Moderate', residualRatingOverrideReason: null });
      const { rerender } = render(editor({}));
      await userEvent.click(screen.getByRole('button', { name: /^Residual rating for RSK-0003/ }));
      await screen.findByRole('radiogroup', { name: 'Residual rating for RSK-0003' });
      await userEvent.click(screen.getByRole('button', { name: 'Override the rating' }));
      await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Rating' }), 'High');
      await userEvent.type(screen.getByRole('textbox', { name: 'Reason for the override' }), 'Mine reason');
      await userEvent.click(screen.getByRole('button', { name: 'Apply rating' }));
      // Cara saves another field, and the page's next read serves the risk again.
      stored.riskStatement = 'Files signed before upload';
      rerender(editor({ risk: { ...scaled, riskStatement: 'Files signed before upload' } as AnalystRiskDetail }));
      await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
      await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
      expect(stored.residualRating).toBe('High');
      expect(stored.residualRatingOverrideReason, 'the typed override reason was dropped by the newer read').toBe('Mine reason');
    });
  });

  /* WR-11: the create form tells its surface whether it holds input, so the phone's Add risk sheet can ask before closing. */
  it('tells the page whether the create form holds input (WR-11)', async () => {
    const onHoldsInput = vi.fn();
    render(
      <NavigationGuardProvider>
        <RiskEditor assessmentId="assessment-1" mode="create" options={options} searchOwners={vi.fn()} {...({ onHoldsInput } as object)} />
      </NavigationGuardProvider>,
    );
    await userEvent.type(screen.getByRole('textbox', { name: 'Risk statement' }), 'A');
    await waitFor(() => expect(onHoldsInput).toHaveBeenLastCalledWith(true));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Risk statement' }));
    await waitFor(() => expect(onHoldsInput).toHaveBeenLastCalledWith(false));
  });

  /*
   * D-17 (Phase 16 validation audit, 2026-12-14): the phone's Add risk sheet still holds the create form, whose typed values
   * live in client state only, so a reload warns and an in-app link asks first in 16-UI-SPEC §7's words. 18-17 retired the
   * Overview form's case; the desktop's new rows are proven by risk-table.spec.ts.
   */
  it('warns on leaving the page while the create form holds input, and not while it is empty (D-17)', async () => {
    const reload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    // jsdom runs no router, so the case leaves as a guarded link does, through the guard's own navigate.
    function LeaveButton() {
      const guard = useNavigationGuard();
      return <button onClick={() => guard.navigate('/app/review/assessments')} type="button">Assessments</button>;
    }
    render(
      <NavigationGuardProvider>
        <LeaveButton />
        <RiskEditor assessmentId="assessment-1" mode="create" options={options} searchOwners={vi.fn()} />
      </NavigationGuardProvider>,
    );
    const statement = screen.getByRole('textbox', { name: 'Risk statement' });
    expect(reload(), 'LEAVE_WARNING_WHILE_UNTOUCHED').toBe(false);
    await userEvent.type(statement, 'Unsigned payment files');
    expect(reload(), 'NO_LEAVE_WARNING_WITH_INPUT').toBe(true);

    await userEvent.click(screen.getByRole('button', { name: 'Assessments' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Leave with a new risk not added?' });
    expect(dialog).toHaveAccessibleDescription('Your new risk hasn’t been added to this assessment. If you leave now, what you typed will be lost.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('textbox', { name: 'Risk statement' })).toHaveValue('Unsigned payment files');

    await userEvent.clear(screen.getByRole('textbox', { name: 'Risk statement' }));
    expect(reload(), 'LEAVE_WARNING_AFTER_CLEARING').toBe(false);
  });

  /*
   * 16-UI-SPEC §7 (D-17, UI-D28; Phase 16 validation audit, 2026-12-14) on the phone's Add risk sheet: a typed new risk
   * closes at once with a toast whose Undo reopens the sheet with what was typed; an untouched one closes silently; and a
   * newly opened sheet withdraws the toast, whose Undo could no longer reopen what was discarded (FE3-16).
   */
  describe('Discard new risk in the phone’s Add risk sheet (D-17, UI-D28)', () => {
    const context = {
      assessment: { documentId: 'assessment-1', assessmentRequest: { documentId: 'request-1' }, ownerLabels: [], releaseForResponse: { assignedAnalyst: null }, riskScale: null },
      riskTypes: [], requestSystems: [], requestAssets: [], relationLabels: {}, searchOwners: vi.fn(),
    } as unknown as RiskSheetContext;

    /* The Risks route's part: it holds whether the sheet is open and the draft it opens from. */
    function Host() {
      const [sheet, setSheet] = useState<{ draft: NewRiskDraft | null } | null>(null);
      return (
        <NavigationGuardProvider>
          <button data-risk-phone-more="" onClick={() => setSheet({ draft: null })} type="button">More</button>
          {sheet ? <RiskAddSheetPanel context={context} draft={sheet.draft} onClose={() => setSheet(null)} onCreated={vi.fn()} onReopen={(draft) => setSheet({ draft })} /> : null}
        </NavigationGuardProvider>
      );
    }
    const statement = () => screen.findByRole('textbox', { name: 'Risk statement' });

    it('closes a typed new risk at once, and Undo reopens it with what was typed', async () => {
      const success = vi.spyOn(toast, 'success').mockImplementation(() => 'discarded');
      try {
        render(<Host />);
        await userEvent.click(screen.getByRole('button', { name: 'More' }));
        await userEvent.type(await statement(), 'Unsigned payment files');
        await userEvent.click(screen.getByRole('button', { name: 'Discard new risk' }));

        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add risk' })).toBeNull());
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(screen.getByRole('button', { name: 'More' })).toHaveFocus();
        expect(success, 'DISCARD_DROPS_THE_TYPED_RISK').toHaveBeenCalledWith('New risk discarded.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }));

        const undo = success.mock.calls[0]![1]!.action as unknown as { onClick: (event: unknown) => void };
        act(() => undo.onClick({}));
        expect(await statement()).toHaveValue('Unsigned payment files');
        await waitFor(() => expect(screen.getByRole('textbox', { name: 'Issue statement' })).toHaveFocus());
        // Nothing is sent, so nothing is recorded.
        expect(actionMocks.createRiskAction).not.toHaveBeenCalled();
      } finally {
        success.mockRestore();
      }
    });

    it('closes an untouched form with no toast', async () => {
      const success = vi.spyOn(toast, 'success').mockImplementation(() => 'discarded');
      try {
        render(<Host />);
        await userEvent.click(screen.getByRole('button', { name: 'More' }));
        await statement();
        await userEvent.click(screen.getByRole('button', { name: 'Discard new risk' }));
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add risk' })).toBeNull());
        expect(success).not.toHaveBeenCalled();
      } finally {
        success.mockRestore();
      }
    });

    it('withdraws the discard’s toast once a new sheet opens, empty (FE3-16)', async () => {
      const success = vi.spyOn(toast, 'success').mockImplementation(() => 'discarded');
      const dismiss = vi.spyOn(toast, 'dismiss');
      try {
        render(<Host />);
        await userEvent.click(screen.getByRole('button', { name: 'More' }));
        await userEvent.type(await statement(), 'Unsigned payment files');
        await userEvent.click(screen.getByRole('button', { name: 'Discard new risk' }));
        await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
        const toastId = (success.mock.calls[0]![1] as { id: string }).id;
        expect(dismiss).not.toHaveBeenCalledWith(toastId);

        await userEvent.click(screen.getByRole('button', { name: 'More' }));
        expect(await statement()).toHaveValue('');
        expect(dismiss).toHaveBeenCalledWith(toastId);
      } finally {
        success.mockRestore();
        dismiss.mockRestore();
      }
    });
  });

  it('is read-only under the table’s unsaved changes, with Save changes and Discard changes to the risk', async () => {
    const save = vi.fn();
    const discard = vi.fn();
    showForm({ heldBy: { count: 2, save, discard } });
    expect(screen.getByText('2 unsaved table changes to RSK-0003')).toBeInTheDocument();
    expect(screen.getByText('Save or discard them to edit this risk here.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Risk statement' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save risk' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes to RSK-0003' }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it('is editable again once the table holds no change to the risk', () => {
    const { rerender } = showForm({ heldBy: { count: 1, save: vi.fn(), discard: vi.fn() } });
    expect(screen.getByText('1 unsaved table change to RSK-0003')).toBeInTheDocument();
    rerender(
      <NavigationGuardProvider>
        <RiskEditor assessmentId="assessment-1" heldBy={null} mode="edit" options={options} riskScale={publishedRiskScaleFixture} risk={scaled} searchOwners={vi.fn()} />
      </NavigationGuardProvider>,
    );
    expect(screen.queryByText(/unsaved table change/)).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Risk statement' })).toBeEnabled();
  });
});

/*
 * Phase 22 (22-22; D-18; 22-UI-SPEC §4.2, §12 AA3; X-77): the Risk Type choice offers the active types only; a risk that
 * holds a retired one keeps it selected, read `{name} (retired)`, and a type retired while the form was open is refused
 * at the field with the input kept.
 */
describe('a retired Risk Type in the Risk form (22-22)', () => {
  const unavailable = async () => ({ ok: false as const, formError: 'unavailable' });
  const riskTypes = [
    { documentId: 'type-1', name: 'Access', description: null, applicableControls: [] },
    { documentId: 'type-2', name: 'Resilience', description: null, applicableControls: [] },
  ];
  const options = { riskTypes, heldRiskTypes: [{ documentId: 'type-legacy', name: 'Legacy' }], users: [], requestSystems: [], requestAssets: [], relationLabels: {}, searchSystems: unavailable, searchAssets: unavailable };
  const showForm = (held: AnalystRiskDetail) => render(
    <NavigationGuardProvider>
      <RiskEditor assessmentId="assessment-1" mode="edit" options={options} risk={held} searchOwners={vi.fn()} />
    </NavigationGuardProvider>,
  );

  beforeEach(() => {
    actionMocks.updateRiskAction.mockReset();
  });

  it('offers the active types and keeps a held retired one selected as `{name} (retired)`', () => {
    showForm({ ...risk, riskType: 'type-legacy' } as AnalystRiskDetail);
    const select = screen.getByRole('combobox', { name: 'Risk type' }) as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.textContent)).toEqual(['Not specified', 'Legacy (retired)', 'Access', 'Resilience']);
    expect(select.value).toBe('type-legacy');
    expect(select.selectedOptions[0]).toHaveTextContent('Legacy (retired)');
  });

  it('offers no held option when the risk holds an active type', () => {
    showForm({ ...risk, riskType: 'type-2' } as AnalystRiskDetail);
    const select = screen.getByRole('combobox', { name: 'Risk type' }) as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.textContent)).toEqual(['Not specified', 'Access', 'Resilience']);
    expect(select.value).toBe('type-2');
  });

  it('words RISK_TYPE_RETIRED at the field, naming the chosen type, and keeps the choice', async () => {
    actionMocks.updateRiskAction.mockResolvedValue({ ok: false, formError: 'Choose an active Risk Type.', reason: 'RISK_TYPE_RETIRED', values: { riskType: 'type-1' } });
    showForm({ ...risk, riskType: null } as AnalystRiskDetail);
    const select = screen.getByRole('combobox', { name: 'Risk type' }) as HTMLSelectElement;
    await userEvent.selectOptions(select, 'type-1');
    await userEvent.click(screen.getByRole('button', { name: 'Save risk' }));
    await waitFor(() => expect(actionMocks.updateRiskAction).toHaveBeenCalledTimes(1));
    expect(await screen.findAllByText('“Access” is retired. Choose an active Risk Type.')).not.toHaveLength(0);
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(select.value).toBe('type-1');
  });
});
