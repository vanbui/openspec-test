import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  startRiskSuggestionsAction: vi.fn(),
  startRiskRewriteAction: vi.fn(),
  startResidualReassessmentAction: vi.fn(),
  readRiskProposalJobAction: vi.fn(),
  retryRiskProposalJobAction: vi.fn(),
  readRiskAiProposalsAction: vi.fn(),
  decideRiskProposalsAction: vi.fn(),
}));
const refresh = vi.hoisted(() => vi.fn());
const notifications = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }));
vi.mock('./risk-curation-actions', () => actions);
vi.mock('sonner', () => ({ toast: notifications }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

import { installTestResizeObserver } from '@/test/layout-stubs';
import { ResidualReassessmentForm } from './residual-reassessment-form';
import { RiskRewriteSection } from './risk-rewrite';
import type { RiskAiProposalItem, RiskAiRunFacts, RiskProposalJob } from './risk-curation-domain';
import { residualChangeFixture, rewriteRunFixture } from './test-fixtures';

/*
 * 17-UI-SPEC §10 (D-46 to D-50; UI-D18, UI-D19; orchestrator amendment 2): Reassess residual risk per risk and for the
 * assessment, and the proposals it makes: two changes per risk, the controls the rationale cites (17-16's execution
 * amendment) or `No control cited`, the planned controls it counts, and visible Confirm. Strapi decides every act.
 */

const job = {
  jobId: 'job-r',
  operation: 'residual-reassessment',
  assessmentId: 'a1',
  riskId: 'r3',
  status: 'queued',
  attempt: 1,
  queuedAt: '2026-11-07T04:00:00.000Z',
  startedAt: null,
  completedAt: null,
  runId: null,
  failureCode: null,
  failureMessage: null,
  initiatedBy: { documentId: 'analyst-1', displayName: 'Morgan Analyst' },
  initiatedByViewer: true,
  canRetry: false,
} as unknown as RiskProposalJob;

const HINT = 'Say what to weigh, for example “The file-signing control is planned for March”. The AI reads each risk, its ratings, its mitigation controls and the responses on it. It never changes the inherent rating.';

function phoneWidth() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
}

beforeEach(() => {
  installTestResizeObserver();
  for (const mock of [...Object.values(actions), refresh, notifications.success, notifications.error, notifications.dismiss]) mock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

/* §10.1: the controls and the form. */
describe('Reassess residual risk (§10.1; D-46, UI-D19)', () => {
  it('offers the risk card’s control named by the risk, and opens a popover from 768px with the X-25 instruction', async () => {
    const user = userEvent.setup();
    const onStarted = vi.fn();
    render(<ResidualReassessmentForm assessmentId="a1" eligible onStarted={onStarted} ownerKey="owner-a" riskId="r3" riskNumber="R-3" scope="risk" />);
    await user.click(screen.getByRole('button', { name: 'Reassess residual risk: R-3' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reassess residual risk: R-3' });
    expect(dialog).toHaveAttribute('data-residual-form', 'popover');
    expect(within(dialog).getByText(HINT)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep as is' })).toBeInTheDocument();
    let answer: (value: unknown) => void = () => {};
    actions.startResidualReassessmentAction.mockReturnValue(new Promise((resolveAnswer) => { answer = resolveAnswer; }));
    await user.type(within(dialog).getByRole('textbox'), 'The file-signing control is planned for March');
    await user.click(within(dialog).getByRole('button', { name: 'Reassess' }));
    expect(await within(dialog).findByRole('button', { name: 'Asking the AI…' })).toBeInTheDocument();
    answer({ ok: true, data: job });
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(job));
    expect(actions.startResidualReassessmentAction).toHaveBeenCalledWith({ assessmentId: 'a1', riskIds: ['r3'], riskNumber: 'R-3', instruction: 'The file-signing control is planned for March' });
  });

  it('offers the whole assessment’s control under the start form, named by the eligible count, with its caption', async () => {
    const user = userEvent.setup();
    actions.startResidualReassessmentAction.mockResolvedValue({ ok: true, data: { ...job, riskId: null } });
    render(<ResidualReassessmentForm assessmentId="a1" eligibleCount={3} onStarted={vi.fn()} ownerKey="owner-a" scope="assessment" />);
    expect(screen.getByText('For every risk with inherent ratings and a mitigation control (3).')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reassess residual risk for 3 risks' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reassess residual risk for 3 risks' });
    await user.click(within(dialog).getByRole('button', { name: 'Reassess' }));
    await waitFor(() => expect(actions.startResidualReassessmentAction).toHaveBeenCalledWith({ assessmentId: 'a1', instruction: '' }));
  });

  /* UR-23: the pending spinner stops for reduced motion, as every sibling spinner does. */
  it('stops the pending Reassess spinner for reduced motion (UR-23)', async () => {
    const user = userEvent.setup();
    actions.startResidualReassessmentAction.mockReturnValue(new Promise(() => undefined));
    render(<ResidualReassessmentForm assessmentId="a1" eligible onStarted={vi.fn()} ownerKey="owner-a" riskId="r3" riskNumber="R-3" scope="risk" />);
    await user.click(screen.getByRole('button', { name: 'Reassess residual risk: R-3' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reassess residual risk: R-3' });
    await user.click(within(dialog).getByRole('button', { name: 'Reassess' }));
    const pending = await within(dialog).findByRole('button', { name: 'Asking the AI…' });
    const spinner = pending.querySelector('svg.animate-spin');
    expect(spinner).not.toBeNull();
    expect(spinner).toHaveClass('motion-reduce:animate-none');
  });

  /* UR-19 (17-UI-SPEC R1 item 2): one eligible risk reads `{e} risk`, in the control's name and the form's title. */
  it('names the whole assessment’s control and form in the singular for one eligible risk (UR-19)', async () => {
    const user = userEvent.setup();
    render(<ResidualReassessmentForm assessmentId="a1" eligibleCount={1} onStarted={vi.fn()} ownerKey="owner-a" scope="assessment" />);
    await user.click(screen.getByRole('button', { name: 'Reassess residual risk for 1 risk' }));
    expect(await screen.findByRole('dialog', { name: 'Reassess residual risk for 1 risk' })).toBeInTheDocument();
  });

  it('shows the reason line instead of the control on an ineligible risk', () => {
    render(<ResidualReassessmentForm assessmentId="a1" eligible={false} onStarted={vi.fn()} ownerKey="owner-a" riskId="r3" riskNumber="R-3" scope="risk" />);
    expect(screen.getByText('Add inherent ratings and a mitigation control to reassess this risk’s residual risk.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reassess residual risk/ })).toBeNull();
  });

  it('opens a full-screen sheet with a title row and Close below 768px', async () => {
    phoneWidth();
    const user = userEvent.setup();
    render(<ResidualReassessmentForm assessmentId="a1" eligible onStarted={vi.fn()} ownerKey="owner-a" riskId="r3" riskNumber="R-3" scope="risk" />);
    await user.click(screen.getByRole('button', { name: 'Reassess residual risk: R-3' }));
    const sheet = await screen.findByRole('dialog', { name: 'Reassess residual risk: R-3' });
    expect(sheet).toHaveAttribute('data-residual-form', 'sheet');
    expect(within(sheet).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('keeps the form open with U5’s sentence when the AI cannot be asked', async () => {
    const user = userEvent.setup();
    actions.startResidualReassessmentAction.mockResolvedValue({ ok: false, kind: 'blocked', status: 409, reason: 'RESIDUAL_REASSESSMENT_NOT_ELIGIBLE', message: 'R-3 needs inherent ratings and a mitigation control before its residual risk can be reassessed.' });
    render(<ResidualReassessmentForm assessmentId="a1" eligible onStarted={vi.fn()} ownerKey="owner-a" riskId="r3" riskNumber="R-3" scope="risk" />);
    await user.click(screen.getByRole('button', { name: 'Reassess residual risk: R-3' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reassess residual risk: R-3' });
    await user.click(within(dialog).getByRole('button', { name: 'Reassess' }));
    expect(await within(dialog).findByText('R-3 needs inherent ratings and a mitigation control before its residual risk can be reassessed.')).toBeInTheDocument();
  });

  it('loads on demand from both hosts, each through next/dynamic with a loading option', () => {
    // 18-15 (F-B19): the editor's risk card, extracted from the editor, loads it.
    const editor = readFileSync(resolve(__dirname, '../assessments/risk-card.tsx'), 'utf8');
    expect(editor).toContain("import('@/features/risk-curation/residual-reassessment-form')");
    const section = readFileSync(resolve(__dirname, 'ai-proposals-section-client.tsx'), 'utf8');
    expect(section).toContain("import('./residual-reassessment-form')");
  });
});

/* §10.2: the proposals, on 16 §4.2's section, with exactly two changes. */
describe('Residual reassessment proposals (§10.2; D-49, D-50, UI-D18)', () => {
  const residualRun = {
    ...rewriteRunFixture,
    runId: 'run-r',
    operation: 'residual-reassessment',
    instruction: null,
    focus: null,
    adjustments: [{ code: 'residual-above-inherent-dropped', count: 1, detail: null }],
  } as unknown as RiskAiRunFacts;
  const rating = { ...residualChangeFixture, runId: 'run-r', itemKey: 'u-residual-rating-aa', unitKey: 'u-residual-rating' } as unknown as RiskAiProposalItem;
  const rationale = {
    ...residualChangeFixture,
    runId: 'run-r',
    itemKey: 'u-residual-rating-rationale-aa',
    unitKey: 'u-residual-rating-rationale',
    fields: ['residualRatingRationale'],
    current: { residualRatingRationale: null },
    proposed: { residualRatingRationale: 'Counting the planned firewall as in place, and with reconciliation effective, the likelihood falls.' },
    plannedControlsCounted: [{ controlImplementationId: 'ci-1', label: 'CTL-001 · Web application firewall' }],
    citedControls: [
      { controlImplementationId: 'ci-1', label: 'CTL-001 · Web application firewall', status: 'Planned' },
      { controlImplementationId: 'ci-2', label: 'CTL-002 · Payroll reconciliation', status: 'Existing' },
    ],
  } as unknown as RiskAiProposalItem;
  const risk = { id: 'r3', riskNumber: 'R-3', values: { residualRating: 'High', residualLikelihood: 'Likely', highestResidualConsequence: 'Major', treatmentPlan: 'Sign every file' }, controlImplementations: [] };

  function section(items: readonly RiskAiProposalItem[] = [rating, rationale], extra: Partial<Parameters<typeof RiskRewriteSection>[0]> = {}) {
    return render(
      <article id="risk-r3">
        <RiskRewriteSection assessmentId="a1" formHasUnsavedChanges={false} items={items} job={null} kind="residual" ownerKey="owner-a" requestId="request-1" risk={risk} run={residualRun} viewer={{ documentId: 'analyst-1', displayName: 'Morgan Analyst' }} {...extra} />
      </article>,
    );
  }

  it('shows Residual reassessment with its two changes, the cited controls as Sources and the planned controls it counts', () => {
    section();
    const heading = screen.getByRole('heading', { level: 3, name: 'Residual reassessment' });
    expect(heading.closest('section')).toHaveAttribute('id', 'risk-r3-residual');
    expect(screen.getByRole('heading', { level: 4, name: 'Morgan Analyst asked the AI to reassess residual risk on R-3' })).toBeInTheDocument();
    const table = document.querySelector<HTMLElement>('[data-comparison-layout="table"]')!;
    expect(within(table).getAllByText('Residual rating').length).toBeGreaterThan(0);
    expect(within(table).getByText('Residual rating rationale')).toBeInTheDocument();
    const sources = within(table).getByRole('list', { name: 'Sources for Residual rating rationale on R-3' });
    expect(within(sources).getByText('CTL-001 · Web application firewall')).toBeInTheDocument();
    expect(within(sources).getByText('CTL-002 · Payroll reconciliation')).toBeInTheDocument();
    expect(within(table).getByText('Counts these planned controls as in place: CTL-001 · Web application firewall.')).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Confirm: Residual rating on R-3' })).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Reject: Residual rating rationale on R-3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm all (2)' })).toBeInTheDocument();
  });

  it('shows No control cited for an uncited rationale', () => {
    const uncited = { ...rationale, plannedControlsCounted: undefined, citedControls: undefined, uncited: ['The likelihood stays as it is.'] } as unknown as RiskAiProposalItem;
    section([rating, uncited]);
    const table = document.querySelector<HTMLElement>('[data-comparison-layout="table"]')!;
    expect(within(table).getByText('No control cited')).toBeInTheDocument();
    expect(within(table).queryByText(/Counts these planned controls/)).toBeNull();
  });

  it('lists the dropped above-inherent rating under {a} left out', async () => {
    const user = userEvent.setup();
    section();
    await user.click(screen.getByRole('button', { name: '1 left out' }));
    expect(screen.getByText('A residual rating above the inherent rating, which CSRM never proposes.')).toBeInTheDocument();
  });

  it('says the AI is reassessing residual risk for the risk while the job runs', () => {
    section([], { job });
    expect(screen.getByText('The AI is reassessing residual risk for R-3')).toBeInTheDocument();
  });
});
