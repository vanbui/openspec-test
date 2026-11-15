import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({
  releaseQuestionnaireAction: vi.fn(),
  returnQuestionnaireToAnalystReviewAction: vi.fn(),
  revertQuestionnaireToDraftAction: vi.fn(),
  addQuestionnaireQuestionAction: vi.fn(),
  editQuestionnaireQuestionAction: vi.fn(),
  deleteQuestionnaireQuestionAction: vi.fn(),
}));
vi.mock('./questionnaire-actions', () => actions);
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../questionnaire-ai/questionnaire-ai-actions', () => ({
  decideQuestionnaireAiProposalsAction: vi.fn(),
  startQuestionnaireAiProposalsAction: vi.fn(),
  getQuestionnaireProposalJobAction: vi.fn(),
  retryQuestionnaireProposalJobAction: vi.fn(),
  listQuestionnaireAiProposalsAction: vi.fn(),
  startQuestionRewriteAction: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() } }));

import { AiProposalsPanel } from '../questionnaire-ai/ai-proposals-panel';
import type { ProposalQuestionnaireState, QuestionnaireAiProposalsView } from '../questionnaire-ai/questionnaire-ai-domain';
import { proposalsFixture } from '../questionnaire-ai/test-fixtures';
import type { QuestionPlacement } from './questionnaire-placement';
import { QuestionnaireReview } from './questionnaire-review';
import type { QuestionnaireDefinition } from './questionnaire-schema';
import type { QuestionnaireSummary } from './questionnaire-service';

/*
 * The questionnaire review page's state transitions, with the AI proposals panel in its slot and #ai-proposals in the URL
 * (19.1-PILOT-RULINGS, "The gate on the merged HEAD (2026-10-25)"). The page re-renders the review in the new state's
 * layout once the dialog's action succeeds; a test does that with `rerender`, after the dialog has closed and landed its
 * focus, as the router's refresh follows the dialog in the browser. The panel stays mounted across each transition, so
 * a dialog's focus on its status line survives and the panel never lands on the fragment again. A fresh load still does.
 */

type ReviewState = 'analyst-review' | 'awaiting-submission' | 'submitted';

const reviewPath = '/app/review/questionnaires/questionnaire-1';
const request = { availability: 'available' as const, documentId: 'request-1', requestNumber: 'RAR-1', title: 'Request', requestStatus: 'questionnaire-in-progress' as const };
const release = { releasedAt: '2026-10-20T00:00:00.000Z', releasedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' } };
const facts = { documentId: 'questionnaire-1', questionnaireNumber: 'QUES-1', title: 'Questionnaire', progress: { answered: 0, total: 1, percent: 0 }, assessmentRequest: request, updatedAt: '2026-10-20T00:00:00.000Z', aiAssisted: false };
const questionnaireIn: Record<ReviewState, QuestionnaireSummary> = {
  'analyst-review': { ...facts, state: 'not-started', release: null },
  'awaiting-submission': { ...facts, state: 'draft', release },
  submitted: { ...facts, state: 'submitted', progress: { answered: 1, total: 1, percent: 100 }, release },
};
const definition: QuestionnaireDefinition = [{ schemaVersion: 1, documentId: 'question-1', questionKey: 'protected', questionText: 'Is it protected?', answerType: 'Boolean', section: { key: 'general', title: 'General', order: 0 }, order: 0, required: true, answer: null, support: { status: 'supported' } }];
const placements: QuestionPlacement[] = definition.map((question) => ({ documentId: question.documentId ?? question.questionKey, questionKey: question.questionKey, questionText: question.questionText, section: question.section, order: question.order, removed: false }));

const proposals = proposalsFixture as unknown as QuestionnaireAiProposalsView;
function viewIn(state: ProposalQuestionnaireState): QuestionnaireAiProposalsView {
  return { ...proposals, state, openCount: 0, runs: [], items: [], jobs: [], fixedQuestions: [] };
}

/** The review as the page renders it in `state`, with the panel the page renders on the server for that state. */
function review(state: ReviewState) {
  const panel = <AiProposalsPanel outcome={{ kind: 'view', view: viewIn(state) }} ownerKey="owner-a" requestId="request-1" />;
  return <QuestionnaireReview aiProposals={panel} definition={definition} placements={placements} questionnaire={questionnaireIn[state]} releaseGate={{ openCount: 0, activeJob: false }} state={state} />;
}

const region = () => screen.getByRole('region', { name: 'AI proposals' });
const governance = () => screen.getByRole('region', { name: 'Questionnaire governance' });
const statusLine = () => screen.findByText('No open AI proposals', { selector: '[data-ai-proposals-status]' });

/** A fresh load of the review with #ai-proposals in the URL: the panel's code has arrived and landed on the region. */
async function openWithFragment(state: ReviewState) {
  window.history.replaceState(null, '', `${reviewPath}#ai-proposals`);
  const view = render(review(state));
  const status = await statusLine();
  await waitFor(() => expect(region()).toHaveFocus());
  return { view, status };
}

function confirmReturnToAnalystReview() {
  const dialog = screen.getByRole('alertdialog', { name: 'Return questionnaire to analyst review?' });
  fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Adding the questions the note calls for.' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Return to analyst review' }));
}

/** Radix moves focus once the dialog has gone, in a task after its content unmounts. */
async function afterTheDialogCloses() {
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

/** The router's refresh: the page renders the review again in the questionnaire's new state. */
async function refreshInto(view: ReturnType<typeof render>, state: ReviewState) {
  view.rerender(review(state));
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  return await statusLine();
}

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('the AI proposals panel across the questionnaire review’s transitions, with #ai-proposals in the URL', () => {
  it('still lands a fresh load on the #ai-proposals region', async () => {
    await openWithFragment('awaiting-submission');
    expect(region()).toHaveFocus();
  });

  it.each([
    ['the AI proposals panel’s', region],
    ['the governance panel’s', governance],
  ])('keeps focus on the status line after %s return to analyst review from awaiting submission', async (_owner, owner) => {
    actions.returnQuestionnaireToAnalystReviewAction.mockResolvedValueOnce({ ok: true });
    const { view, status } = await openWithFragment('awaiting-submission');
    fireEvent.click(within(owner()).getByRole('button', { name: 'Return to analyst review' }));
    confirmReturnToAnalystReview();
    await afterTheDialogCloses();
    await waitFor(() => expect(status).toHaveFocus());

    const after = await refreshInto(view, 'analyst-review');
    expect(within(governance()).getByRole('heading', { level: 2, name: 'Analyst review' })).toBeInTheDocument();
    expect(region(), 'a remounted panel lands on #ai-proposals again').not.toHaveFocus();
    expect(after, 'the same panel, not a remounted copy').toBe(status);
    expect(status).toHaveFocus();
  });

  /*
   * A release and a return to draft remove their dialog's trigger, so focus would fall to the page once the refresh lands.
   * They take the return dialog's D3 rule (15-PILOT-RULINGS): the panel's status line, else the governance heading.
   */
  it('lands a release on the status line, not the region', async () => {
    actions.releaseQuestionnaireAction.mockResolvedValueOnce({ ok: true });
    const { view, status } = await openWithFragment('analyst-review');
    fireEvent.click(within(governance()).getByRole('button', { name: 'Release questionnaire' }));
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Release this questionnaire?' })).getByRole('button', { name: 'Release questionnaire' }));
    await afterTheDialogCloses();

    const after = await refreshInto(view, 'awaiting-submission');
    expect(within(governance()).getByRole('heading', { level: 2, name: 'Released to Requestor' })).toBeInTheDocument();
    expect(after, 'the same panel, not a remounted copy').toBe(status);
    expect(status, 'the release removed its trigger, so focus lands on the status line').toHaveFocus();
  });

  it('lands a return to draft on the status line, not the region', async () => {
    actions.revertQuestionnaireToDraftAction.mockResolvedValueOnce({ ok: true });
    const { view, status } = await openWithFragment('submitted');
    fireEvent.click(screen.getByRole('button', { name: 'Return to draft' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Return this questionnaire to draft?' });
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'The Requestor asked to change an answer.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Return questionnaire to draft' }));
    await afterTheDialogCloses();

    const after = await refreshInto(view, 'awaiting-submission');
    expect(screen.getByRole('alert')).toHaveTextContent('Awaiting questionnaire submission');
    expect(after, 'the same panel, not a remounted copy').toBe(status);
    expect(status, 'the return to draft removed its trigger, so focus lands on the status line').toHaveFocus();
  });

  it('lands a release on the governance heading when the panel has no status line', async () => {
    actions.releaseQuestionnaireAction.mockResolvedValueOnce({ ok: true });
    // A requesting analyst's panel is one line (D-32), with no status line; a failed proposals read has none either.
    const withoutStatus = (state: ReviewState) => <QuestionnaireReview aiProposals={<AiProposalsPanel outcome={{ kind: 'requesting-analyst' }} ownerKey="owner-a" requestId="request-1" />} definition={definition} placements={placements} questionnaire={questionnaireIn[state]} state={state} />;
    const view = render(withoutStatus('analyst-review'));
    fireEvent.click(within(governance()).getByRole('button', { name: 'Release questionnaire' }));
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Release this questionnaire?' })).getByRole('button', { name: 'Release questionnaire' }));
    await afterTheDialogCloses();

    view.rerender(withoutStatus('awaiting-submission'));
    expect(within(governance()).getByRole('heading', { level: 2, name: 'Released to Requestor' })).toHaveFocus();
  });
});
