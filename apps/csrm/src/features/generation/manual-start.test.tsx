import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const actions = vi.hoisted(() => ({ startQuestionnaireWithoutAiAction: vi.fn(), startAssessmentWithoutAiAction: vi.fn() }));
vi.mock('../assessments/assessment-actions', () => actions);
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
/* 22 review F IN-02: the confirmation goes through successToast, with the project's duration and announcement. */
const successToast = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/success-toast', () => ({ successToast }));

import type { ManualStartState } from '../ai-assistance/ai-assistance-domain';
import { ManualStart } from './manual-start';

const policy = { requestClassification: 'Restricted', ceiling: 'Internal' } as const;
const assignee = { documentId: 'bob-id', displayName: 'Bob Doe' };
const refused: ManualStartState = { available: true, reason: 'AI_CLASSIFICATION_ABOVE_CEILING', viewerMayStart: true, blockedBy: null, assignee };

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
  toast.success.mockReset();
  successToast.mockReset();
});

/*
 * 22-24 (G-20; D-22, D-23; X-80; 22-UI-SPEC §11.1, §11.2): the start without AI in the questionnaire card. Every
 * condition is the served state's; the component restates none of the server's rules.
 */
describe('ManualStart for a questionnaire (X-80)', () => {
  it('offers the assigned analyst Start without AI as an outline pill, with no failed-run line for a policy refusal', () => {
    render(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={refused} />);
    const button = screen.getByRole('button', { name: 'Start without AI' });
    expect(button).toHaveAttribute('data-variant', 'outline');
    expect(button.querySelector('svg')).not.toBeNull();
    expect(screen.queryByText(/^Or start without AI/)).not.toBeInTheDocument();
  });

  it('confirms with the served reason and the body, waits for the server, then opens the editor and toasts (§11.2)', async () => {
    let settle!: (value: unknown) => void;
    actions.startQuestionnaireWithoutAiAction.mockReturnValue(new Promise((resolve) => { settle = resolve; }));
    render(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={refused} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start without AI' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Start the questionnaire without AI?' });
    expect(dialog).toHaveTextContent('AI generation isn’t available: this request’s information is classified Restricted, above the Internal limit.');
    expect(dialog).toHaveTextContent('You’ll get an empty questionnaire and write its questions yourself. CSRM records that you started it without AI, and why. If the AI data policy allows it later, you can still ask the AI for proposals.');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start without AI' }));
    expect(actions.startQuestionnaireWithoutAiAction).toHaveBeenCalledWith({ requestId: 'request-one' });
    // It waits for the server: nothing opens and nothing is announced until Strapi answers.
    expect(router.push).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    settle({ ok: true, data: { documentId: 'questionnaire-new', href: '/app/review/questionnaires/questionnaire-new' } });
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/app/review/questionnaires/questionnaire-new'));
    expect(successToast).toHaveBeenCalledWith('Started the questionnaire without AI. Add the first question.');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('states the not-configured policy as its served reason', async () => {
    render(<ManualStart kind="questionnaire" policy={{ requestClassification: 'Internal', ceiling: null }} recordId="request-one" state={{ ...refused, reason: 'AI_POLICY_NOT_CONFIGURED' }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start without AI' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('AI generation isn’t available: no classification is approved for the AI provider.');
  });

  it('adds the failed-run line before the pill when the latest run failed or was interrupted (§11.1)', async () => {
    const { rerender } = render(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={{ ...refused, reason: 'GENERATION_FAILED' }} />);
    const line = screen.getByText('Or start without AI and write the questionnaire yourself.');
    expect(line.compareDocumentPosition(screen.getByRole('button', { name: 'Start without AI' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Start without AI' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('The last generation failed.');
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    rerender(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={{ ...refused, reason: 'GENERATION_INTERRUPTED' }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start without AI' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('The last generation was interrupted.');
  });

  it('tells another analyst who can start it, with no pill (D-22)', () => {
    render(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={{ ...refused, viewerMayStart: false, blockedBy: 'NOT_ASSIGNED_ANALYST' }} />);
    expect(screen.getByText('Bob Doe, the assigned Security Analyst, can start it without AI.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start without AI' })).not.toBeInTheDocument();
  });

  it('says a Security Analyst who picks the request up can start it, while nobody holds it', () => {
    render(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={{ ...refused, viewerMayStart: false, blockedBy: 'REQUEST_UNASSIGNED', assignee: null }} />);
    expect(screen.getByText('Once a Security Analyst picks up this request, they can start it without AI.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start without AI' })).not.toBeInTheDocument();
  });

  it('gives the analyst who raised the request family K’s OWN_REQUEST line', () => {
    render(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={{ ...refused, viewerMayStart: false, blockedBy: 'OWN_REQUEST' }} />);
    expect(screen.getByText('A Security Analyst can’t pick up or assign a request they raised. Another Security Analyst picks it up.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start without AI' })).not.toBeInTheDocument();
  });

  it('shows nothing while generation is allowed, running or the record exists, or with no served state', () => {
    const { container, rerender } = render(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={{ available: false, reason: null, viewerMayStart: false, blockedBy: null, assignee }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={{ available: false, reason: null, viewerMayStart: false, blockedBy: 'NOT_ASSIGNED_ANALYST', assignee }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ManualStart kind="questionnaire" policy={policy} recordId="request-one" state={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

/* 22-24 Task 2 (§11.1, §11.2): the assessment draft's start without AI, after a failed run. */
describe('ManualStart for an assessment draft (X-80)', () => {
  const failed: ManualStartState = { ...refused, reason: 'GENERATION_FAILED' };

  it('offers the failed-run line and the pill, confirms with the served reason, then opens the draft’s risks and toasts', async () => {
    actions.startAssessmentWithoutAiAction.mockResolvedValue({ ok: true, data: { documentId: 'assessment-new', href: '/app/review/assessments/assessment-new/risks' } });
    render(<ManualStart kind="assessmentDraft" policy={policy} recordId="questionnaire-one" state={failed} />);
    expect(screen.getByText('Or start without AI and write the draft yourself.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start without AI' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Start the assessment draft without AI?' });
    expect(dialog).toHaveTextContent('The last generation failed.');
    expect(dialog).toHaveTextContent('You’ll get an empty draft and add its risks yourself. CSRM records that you started it without AI, and why. If the AI data policy allows it later, you can still ask the AI for proposals.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start without AI' }));
    expect(actions.startAssessmentWithoutAiAction).toHaveBeenCalledWith({ questionnaireId: 'questionnaire-one' });
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/app/review/assessments/assessment-new/risks'));
    expect(successToast).toHaveBeenCalledWith('Started the assessment draft without AI. Add the first risk.');
  });
});

/*
 * 22-UI-SPEC §12 AA4: a refused start reads its sentence. A blocked refusal closes the confirmation and stays in the card,
 * with Refresh page where AA4 offers it; a retryable one stays in the confirmation.
 */
describe('a refused start without AI (family AA4)', () => {
  async function refuse(kind: 'questionnaire' | 'assessmentDraft', failure: object) {
    const action = kind === 'questionnaire' ? actions.startQuestionnaireWithoutAiAction : actions.startAssessmentWithoutAiAction;
    action.mockResolvedValue({ ok: false, formError: 'unused', ...failure });
    render(<ManualStart kind={kind} policy={policy} recordId="record-one" state={refused} />);
    await userEvent.click(screen.getByRole('button', { name: 'Start without AI' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Start without AI' }));
  }

  it.each([
    ['questionnaire', 'generation-allowed', 'AI generation is available for this request, so start it with Generate questionnaire.'],
    ['assessmentDraft', 'generation-allowed', 'AI generation is available for this request, so start it with Generate assessment draft.'],
    ['questionnaire', 'job-running', 'A generation is running for this request. Wait for it to finish or fail.'],
    ['questionnaire', 'record-exists', 'A questionnaire already exists for this request. Refresh the page to open it.'],
    ['assessmentDraft', 'record-exists', 'A draft already exists for this request. Refresh the page to open it.'],
  ] as const)('%s, MANUAL_START_NOT_AVAILABLE because %s, reads its sentence with Refresh page', async (kind, because, sentence) => {
    await refuse(kind, { status: 409, reason: 'MANUAL_START_NOT_AVAILABLE', because });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(sentence);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await userEvent.click(within(alert).getByRole('button', { name: 'Refresh page' }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 403, reason: 'NOT_ASSIGNED_ANALYST' }, 'Only Bob Doe, the assigned Security Analyst, can start this without AI.'],
    [{ status: 409, reason: 'REQUEST_UNASSIGNED' }, 'Pick up this request first, then start it without AI.'],
    [{ status: 403, reason: 'OWN_REQUEST' }, 'You raised this request, so another Security Analyst starts it.'],
  ] as const)('reads %o as AA4’s blocked sentence, with no Refresh page', async (failure, sentence) => {
    await refuse('questionnaire', failure);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(sentence);
    expect(within(alert).queryByRole('button', { name: 'Refresh page' })).not.toBeInTheDocument();
  });

  it('keeps a failure that never reached a refusal in the confirmation, to try again', async () => {
    await refuse('questionnaire', { status: 503 });
    const dialog = screen.getByRole('alertdialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('We couldn’t start it without AI. Try again.');
  });
});
