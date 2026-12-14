import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { QuestionnaireList } from './questionnaire-list';
import { QuestionnaireDetail } from './questionnaire-detail';
import { QuestionnaireRenderer } from './questionnaire-renderer';
import { QuestionnaireReview, type QuestionnaireReviewProps } from './questionnaire-review';
import { QuestionnaireReviewList } from './questionnaire-review-list';
import type { QuestionnaireDefinition } from './questionnaire-schema';
import type { QuestionnaireSummary } from './questionnaire-service';
import { availableAssessmentRequest, parseKeptUnsavedAnswers, restorableUnsavedAnswers, unsavedAnswersRestoredCaption, type KeptUnsavedAnswer } from './questionnaire-domain';
import { rememberSavedQuestionnaire } from './use-answer-autosave';
import { submittedRowAnswered } from './questionnaire-submitted-answers';

vi.mock('./questionnaire-renderer', () => ({
  QuestionnaireRenderer: vi.fn(
    ({ documentId, mode }: { definition: QuestionnaireDefinition; documentId: string; mode: 'edit' | 'read-only' }) => (
      <div data-document-id={documentId} data-mode={mode}>Shared questionnaire renderer</div>
    ),
  ),
}));

vi.mock('./questionnaire-actions', () => ({
  revertQuestionnaireToDraftAction: vi.fn(),
}));

const questionnaireRenderer = vi.mocked(QuestionnaireRenderer);

vi.mock('next/link', () => ({
  default: ({ children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props}>{children}</a>,
}));

const replace = vi.hoisted(() => vi.fn());
const currentPathname = vi.hoisted(() => ({ value: '/app/questionnaires' }));
vi.mock('next/navigation', () => ({
  usePathname: () => currentPathname.value,
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams('view=cards&unsafe=discard'),
}));

const questionnaire: QuestionnaireSummary = {
  documentId: 'questionnaire/one',
  questionnaireNumber: 'QUES-DEV-001',
  title: 'Service security questionnaire',
  description: 'Tell us how the service is protected.',
  state: 'draft',
  progress: { answered: 3, total: 5, percent: 60 },
  assessmentRequest: { availability: 'available' as const,
    documentId: 'request-one',
    requestNumber: 'RAR-2026-X7K4Q2',
    title: 'Customer portal review',
    requestStatus: 'questionnaire-in-progress',
  },
  aiAssisted: false,
  updatedAt: '2026-08-29T10:00:00.000Z',
};

const submittedQuestionnaire: QuestionnaireSummary = {
  ...questionnaire,
  state: 'submitted',
  progress: { answered: 5, total: 5, percent: 100 },
};

const draftQuestionnaire: QuestionnaireSummary = {
  ...questionnaire,
  documentId: 'questionnaire-two',
  questionnaireNumber: 'QUES-DEV-002',
  title: 'Infrastructure security questionnaire',
};

const submittedDefinition: QuestionnaireDefinition = [
  {
    schemaVersion: 1,
    documentId: 'question-one',
    questionKey: 'service_name',
    questionText: 'What is the service name?',
    answerType: 'Text',
    section: { key: 'overview', title: 'Overview', order: 1 },
    order: 1,
    required: true,
    support: { status: 'supported' },
    answer: {
      schemaVersion: 1,
      value: 'Atlas',
      state: 'submitted',
      updatedAt: '2026-08-29T10:00:00.000Z',
      submittedAt: '2026-08-29T10:00:00.000Z',
    },
  },
];

describe('My Questionnaires discovery', () => {
  it('renders only the requestor-authorised request backlink and keeps absent and unavailable states distinct', () => {
    const definition = submittedDefinition;
    const view = render(<QuestionnaireDetail assessmentRequestHref="/app/requests/request-one" definition={definition} questionnaire={questionnaire} state="ready" />);

    expect(screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' })).toHaveAttribute('href', '/app/requests/request-one');
    expect(screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' })).toHaveClass('record-link');
    expect(screen.queryByText('RAR-2026-X7K4Q2 ·')).not.toBeInTheDocument();

    view.rerender(<QuestionnaireDetail definition={definition} questionnaire={{ ...questionnaire, assessmentRequest: { availability: 'absent' } }} state="ready" />);
    expect(screen.getByText('No assessment request is linked to this questionnaire.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /assessment request/i })).not.toBeInTheDocument();

    view.rerender(<QuestionnaireDetail definition={definition} questionnaire={{ ...questionnaire, assessmentRequest: { availability: 'unavailable' } }} state="ready" />);
    expect(screen.queryByText('No assessment request is linked to this questionnaire.')).not.toBeInTheDocument();
    expect(screen.queryByText('RAR-2026-X7K4Q2')).not.toBeInTheDocument();
  });

  const follows = (earlier: Element, later: Element) => Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('opens with the introduction, then the revert summary, the questions and the history (UI-SPEC §5.1)', () => {
    const returned: QuestionnaireSummary = { ...questionnaire, revertReason: 'Please add the hosting region.', revertedAt: '2026-08-28T10:00:00.000Z', revertedBy: { documentId: 'analyst-1', displayName: 'Morgan Analyst' }, events: [] };
    render(<QuestionnaireDetail assessmentRequestHref="/app/requests/request-one" definition={submittedDefinition} questionnaire={returned} state="ready" />);

    const order = [
      screen.getByRole('heading', { level: 1, name: questionnaire.title }),
      screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' }),
      screen.getByRole('heading', { level: 2, name: 'About this questionnaire' }),
      screen.getByRole('heading', { name: 'Last returned to draft' }),
      screen.getByText('Shared questionnaire renderer'),
      screen.getByRole('heading', { level: 2, name: 'Revision timeline' }),
    ];
    for (let index = 1; index < order.length; index += 1) expect(follows(order[index - 1]!, order[index]!), order[index]!.textContent ?? '').toBe(true);
    // The description moves into the introduction while the Requestor answers.
    expect(screen.getAllByText(questionnaire.description!)).toHaveLength(1);
    expect(within(screen.getByRole('region', { name: 'About this questionnaire' })).getByText(questionnaire.description!)).toBeInTheDocument();
  });

  it('introduces the questionnaire with the request’s purpose, the question count, saving and what to do when unsure (UI-SPEC §5.2)', () => {
    render(<QuestionnaireDetail definition={submittedDefinition} questionnaire={questionnaire} state="ready" />);
    const introduction = screen.getByRole('region', { name: 'About this questionnaire' });
    expect(within(introduction).getByText('A Security Analyst has sent you 1 question about this request so they can assess its cyber risk.')).toBeInTheDocument();
    expect(within(introduction).getByText('Your answers save automatically, so you can stop and finish later. Answer every question marked (required) before you submit. The Security Analyst sees your answers only after you submit.')).toBeInTheDocument();
    expect(within(introduction).getByText('Not sure of an answer? Give your best answer, and where a question asks for text, say what you don’t know. The Security Analyst can send the questionnaire back to you if they need more detail.')).toBeInTheDocument();
    expect(introduction).not.toHaveTextContent(/Depending on your answers/);
    // No "Not sure" choice is promised: generated "Not sure" choices are Phase 12 (D-13).
    expect(introduction).not.toHaveTextContent(/(choose|select|pick) ['‘“"]?Not sure/i);
  });

  it('counts the questions shown at load and says when more may appear', () => {
    const base = submittedDefinition[0]!;
    const conditional: QuestionnaireDefinition = [
      { ...base, answer: null },
      { ...base, documentId: 'question-two', questionKey: 'stores_data', questionText: 'Does the service store customer data?', answerType: 'Boolean', order: 2, answer: null },
      { ...base, documentId: 'question-three', questionKey: 'data_kinds', questionText: 'Which data does it store?', answerType: 'Long text', order: 3, answer: null, visibility: { questionKey: 'stores_data', operator: 'equals', value: true } },
    ];
    render(<QuestionnaireDetail definition={conditional} questionnaire={questionnaire} state="ready" />);
    expect(within(screen.getByRole('region', { name: 'About this questionnaire' })).getByText('A Security Analyst has sent you 2 questions about this request so they can assess its cyber risk. Depending on your answers, a few more may appear.')).toBeInTheDocument();
  });

  /*
   * IN-302: after Back or Forward the renderer starts from the newer save this tab remembers (D-11), so the
   * introduction counts from the same answers, and its count and the completion card's total agree (UI-SPEC §5.2).
   */
  it('counts from the newer save this tab remembers after Back or Forward, as the renderer does (IN-302)', () => {
    const base = submittedDefinition[0]!;
    const served: QuestionnaireDefinition = [
      { ...base, answer: null },
      { ...base, documentId: 'question-two', questionKey: 'stores_data', questionText: 'Does the service store customer data?', answerType: 'Boolean', order: 2, answer: null },
      { ...base, documentId: 'question-three', questionKey: 'data_kinds', questionText: 'Which data does it store?', answerType: 'Long text', order: 3, answer: null, visibility: { questionKey: 'stores_data', operator: 'equals', value: true } },
    ];
    const remembered: QuestionnaireDefinition = served.map((question) => question.questionKey === 'stores_data'
      ? { ...question, answer: { schemaVersion: 1 as const, value: true, state: 'draft' as const, updatedAt: '2026-08-29T10:05:00.000Z' } }
      : question);
    const backForward = { ...questionnaire, documentId: 'questionnaire/back-forward' };
    rememberSavedQuestionnaire(backForward.documentId, { updatedAt: '2026-08-29T10:05:00.000Z', answers: remembered });

    render(<QuestionnaireDetail definition={served} questionnaire={backForward} state="ready" />);

    expect(within(screen.getByRole('region', { name: 'About this questionnaire' })).getByText('A Security Analyst has sent you 3 questions about this request so they can assess its cyber risk. Depending on your answers, a few more may appear.')).toBeInTheDocument();
  });

  it('keeps the submitted order: Return to draft, the description, the revert summary, the answers, then the history', () => {
    const returned: QuestionnaireSummary = { ...submittedQuestionnaire, revertReason: 'Please add the hosting region.', revertedAt: '2026-08-28T10:00:00.000Z', events: [] };
    render(<QuestionnaireDetail definition={submittedDefinition} questionnaire={returned} state="submitted" />);
    expect(screen.queryByRole('heading', { name: 'About this questionnaire' })).not.toBeInTheDocument();
    const order = [
      screen.getByRole('button', { name: 'Return to draft' }),
      screen.getByText(questionnaire.description!),
      screen.getByRole('heading', { name: 'Last returned to draft' }),
      screen.getByText('Shared questionnaire renderer'),
      screen.getByRole('heading', { level: 2, name: 'Revision timeline' }),
    ];
    for (let index = 1; index < order.length; index += 1) expect(follows(order[index - 1]!, order[index]!), order[index]!.textContent ?? '').toBe(true);
  });

  it('uses the native questionnaire status filter and clears all active filters from page one', () => {
    replace.mockClear();
    currentPathname.value = '/app/questionnaires';
    const view = render(
      <QuestionnaireList
        questionnaires={[questionnaire]}
        pagination={{ page: 2, pageSize: 25, pageCount: 2, total: 26 }}
        query={{ q: 'portal', page: 2, pageSize: 25, sort: 'updatedAt:desc' }}
      />,
    );

    const status = screen.getByRole('combobox', { name: 'Filter by status' });
    expect(status).toBeInTheDocument();
    expect(status).toHaveTextContent('All statuses');
    expect(status).toHaveTextContent('Not started');
    expect(status).toHaveTextContent('Draft');
    expect(status).toHaveTextContent('Submitted');

    fireEvent.change(status, { target: { value: 'draft' } });
    expect(replace).toHaveBeenLastCalledWith(
      '/app/questionnaires?view=cards&q=portal&status=draft&sort=updatedAt%3Adesc&pageSize=25',
      { scroll: false },
    );

    view.rerender(
      <QuestionnaireList
        questionnaires={[]}
        pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }}
        query={{ q: 'portal', status: 'draft', page: 1, pageSize: 25, sort: 'updatedAt:desc' }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'No questionnaires match these filters' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1)!);
    expect(replace).toHaveBeenLastCalledWith(
      '/app/questionnaires?view=cards&sort=updatedAt%3Adesc&pageSize=25',
      { scroll: false },
    );
  });

  it('shows the Requestor detail status from the served state through the shared badge', () => {
    const headerBadge = (root: HTMLElement) => root.querySelector<HTMLElement>('.page-header > [data-slot="badge"]');
    const view = render(<QuestionnaireDetail definition={submittedDefinition} questionnaire={questionnaire} state="ready" />);
    expect(headerBadge(view.container)).toHaveTextContent(/^Draft$/);
    expect(headerBadge(view.container)).toHaveAttribute('data-tone', 'info');

    view.rerender(<QuestionnaireDetail definition={submittedDefinition} questionnaire={{ ...questionnaire, state: 'not-started', progress: { answered: 0, total: 5, percent: 0 } }} state="ready" />);
    expect(headerBadge(view.container)).toHaveTextContent(/^Not started$/);
    expect(headerBadge(view.container)).toHaveAttribute('data-tone', 'neutral');

    view.rerender(<QuestionnaireDetail definition={submittedDefinition} questionnaire={submittedQuestionnaire} state="submitted" />);
    expect(headerBadge(view.container)).toHaveTextContent(/^Submitted$/);
    expect(headerBadge(view.container)).toHaveAttribute('data-tone', 'success');
    expect(screen.queryByText('In progress')).not.toBeInTheDocument();
  });

  it('keeps a heading and recovery action in every safe requestor detail state', () => {
    const view = render(<QuestionnaireDetail state="permission" />);
    // UI-SPEC §2.3: the refusal names My questionnaires by its heading.
    expect(screen.getByRole('alert')).toHaveTextContent('You can open questionnaires sent to you about your own requests. Yours are listed in My questionnaires.');
    for (const state of ['permission', 'error', 'empty'] as const) {
      view.rerender(<QuestionnaireDetail state={state} />);
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
      expect(screen.getByRole('link')).toHaveAttribute('href', '/app/questionnaires');
    }
  });

  it('reaches page two with DataTable footer buttons and allowlisted URLs', () => {
    render(<QuestionnaireList
      questionnaires={[questionnaire]}
      pagination={{ page: 1, pageSize: 25, pageCount: 2, total: 26 }}
      query={{ page: 1, pageSize: 25, sort: 'updatedAt:desc' }}
    />);
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(replace).toHaveBeenCalledWith('/app/questionnaires?view=cards&sort=updatedAt%3Adesc&page=2&pageSize=25', { scroll: false });
    expect(JSON.stringify(replace.mock.calls)).not.toContain('unsafe');
  });

  it('keeps selected questionnaire status in server-backed pagination URLs only when active', () => {
    replace.mockClear();
    currentPathname.value = '/app/questionnaires';
    const view = render(
      <QuestionnaireList
        questionnaires={[questionnaire]}
        pagination={{ page: 2, pageSize: 25, pageCount: 3, total: 70 }}
        query={{ q: 'portal', status: 'draft', page: 2, pageSize: 25, sort: 'title:asc' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(replace).toHaveBeenLastCalledWith(
      '/app/questionnaires?view=cards&q=portal&status=draft&sort=title%3Aasc&pageSize=25',
      { scroll: false },
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '50' } });
    expect(replace).toHaveBeenLastCalledWith(
      '/app/questionnaires?view=cards&q=portal&status=draft&sort=title%3Aasc&pageSize=50',
      { scroll: false },
    );

    view.rerender(
      <QuestionnaireList
        questionnaires={[questionnaire]}
        pagination={{ page: 1, pageSize: 25, pageCount: 2, total: 26 }}
        query={{ page: 1, pageSize: 25, sort: 'updatedAt:desc' }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(replace).toHaveBeenLastCalledWith(
      '/app/questionnaires?view=cards&sort=updatedAt%3Adesc&page=2&pageSize=25',
      { scroll: false },
    );
  });

  it('renders an authorised questionnaire with request context and a safe direct link', () => {
    const { container } = render(<QuestionnaireList questionnaires={[questionnaire]} />);

    expect(screen.getByRole('table', { name: 'My questionnaires' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Service security questionnaire' })[0]).toHaveAttribute(
      'href',
      '/app/questionnaires/questionnaire%2Fone',
    );
    expect(screen.getAllByText('Customer portal review')).toHaveLength(2);
    expect(screen.getAllByText('RAR-2026-X7K4Q2')).toHaveLength(2);
    // The shared questionnaire badge, in the table and the card: Draft is work waiting on the Requestor.
    const draftBadges = screen.getAllByText('Draft');
    expect(draftBadges).toHaveLength(2);
    for (const badge of draftBadges) {
      expect(badge).toHaveAttribute('data-tone', 'info');
      expect(badge.querySelectorAll('svg')).toHaveLength(1);
    }
    expect(screen.getAllByText('3 of 5 answered')).toHaveLength(2);
    expect(screen.getByText('2 unanswered')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Service security questionnaire progress' })).toHaveAttribute('aria-valuenow', '60');
    expect(container.querySelector('[data-slot="data-table-desktop"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="data-table-mobile"]')).toBeInTheDocument();
  });

  it('renders loading and empty states with purposeful accessible content', () => {
    const view = render(<QuestionnaireList questionnaires={[]} state="loading" />);

    expect(screen.getByRole('status', { name: 'Loading questionnaires' })).toBeInTheDocument();
    expect(screen.getAllByTestId('data-table-skeleton-row')).toHaveLength(25);

    view.rerender(<QuestionnaireList questionnaires={[]} state="empty" />);
    expect(screen.getByRole('heading', { name: 'No questionnaires yet' })).toBeInTheDocument();
    // UI-SPEC §2.3 (UI-D1): the action names the page by its heading.
    expect(screen.getByRole('link', { name: 'View My requests' })).toHaveAttribute('href', '/app/requests');
  });

  it('renders recoverable error and content-safe permission states', () => {
    const view = render(<QuestionnaireList questionnaires={[]} state="error" />);

    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load questionnaires');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();

    view.rerender(<QuestionnaireList questionnaires={[questionnaire]} state="permission" />);
    expect(screen.getByRole('alert')).toHaveTextContent('access to questionnaires');
    expect(screen.queryByText(questionnaire.title)).not.toBeInTheDocument();
    expect(screen.queryByText(availableAssessmentRequest(questionnaire.assessmentRequest)?.title ?? '')).not.toBeInTheDocument();
    expect(screen.queryByText('3 of 5 answered')).not.toBeInTheDocument();
  });

  it('keeps the route server-owned behind the typed owner-scoped service', () => {
    const pagePath = resolve(process.cwd(), 'app/(app)/app/questionnaires/page.tsx');
    const source = readFileSync(pagePath, 'utf8');

    expect(source).toContain('listMyQuestionnaires');
    expect(source).not.toContain("'use client'");
  });

  it('shows direct questionnaire navigation only to a matching capability', async () => {
    const { CapabilityNavigation } = await import('@/components/shell/capability-navigation');
    const { rerender } = render(<CapabilityNavigation granted={new Set(['assessment-request:read'])} />);

    expect(screen.getByRole('link', { name: 'My questionnaires' })).toHaveAttribute('href', '/app/questionnaires');
    rerender(<CapabilityNavigation granted={new Set()} />);
    expect(screen.queryByRole('link', { name: 'My questionnaires' })).not.toBeInTheDocument();
  });
});

describe('Security Analyst questionnaire review', () => {
  it('uses the shared primary reversal trigger only for submitted questionnaire surfaces', () => {
    const view = render(<QuestionnaireDetail definition={submittedDefinition} questionnaire={submittedQuestionnaire} state="submitted" />);
    expect(screen.getByRole('button', { name: 'Return to draft' })).toHaveAttribute('data-variant', 'default');

    view.rerender(<QuestionnaireDetail definition={submittedDefinition} questionnaire={questionnaire} state="ready" />);
    expect(screen.queryByRole('button', { name: 'Return to draft' })).not.toBeInTheDocument();

    view.rerender(<QuestionnaireReview definition={submittedDefinition} questionnaire={submittedQuestionnaire} state="submitted" />);
    expect(screen.getByRole('button', { name: 'Return to draft' })).toHaveAttribute('data-variant', 'default');
  });

  it('offers both actors Return to draft only while the request is questionnaire-in-progress (UI-SPEC §10.1)', () => {
    const withRequest = (requestStatus: string): QuestionnaireSummary => ({
      ...submittedQuestionnaire,
      assessmentRequest: { availability: 'available', documentId: 'request-one', requestNumber: 'RAR-2026-X7K4Q2', title: 'Customer portal review', requestStatus },
    });
    const view = render(<QuestionnaireReview definition={submittedDefinition} questionnaire={withRequest('questionnaire-in-progress')} state="submitted" />);
    expect(screen.getByRole('button', { name: 'Return to draft' })).toBeInTheDocument();

    for (const questionnaireFacts of [
      withRequest('risk-assessment-drafted'),
      withRequest('under-review'),
      { ...submittedQuestionnaire, assessmentRequest: { availability: 'unavailable' as const } },
      { ...submittedQuestionnaire, assessmentRequest: { availability: 'absent' as const } },
    ]) {
      view.rerender(<QuestionnaireReview definition={submittedDefinition} questionnaire={questionnaireFacts} state="submitted" />);
      expect(screen.queryByRole('button', { name: 'Return to draft' }), JSON.stringify(questionnaireFacts.assessmentRequest)).not.toBeInTheDocument();
      view.rerender(<QuestionnaireDetail definition={submittedDefinition} questionnaire={questionnaireFacts} state="submitted" />);
      expect(screen.queryByRole('button', { name: 'Return to draft' }), JSON.stringify(questionnaireFacts.assessmentRequest)).not.toBeInTheDocument();
    }
  });

  it('passes each page’s submitted notice to the shared renderer (UI-SPEC §8.2)', () => {
    questionnaireRenderer.mockClear();
    const view = render(<QuestionnaireDetail definition={submittedDefinition} questionnaire={submittedQuestionnaire} state="submitted" />);
    expect(questionnaireRenderer).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'read-only', submittedNotice: 'requestor-revertible' }), undefined);

    const drafted: QuestionnaireSummary = { ...submittedQuestionnaire, assessmentRequest: { availability: 'available', documentId: 'request-one', requestNumber: 'RAR-2026-X7K4Q2', title: 'Customer portal review', requestStatus: 'risk-assessment-drafted' } };
    view.rerender(<QuestionnaireDetail definition={submittedDefinition} questionnaire={drafted} state="submitted" />);
    expect(questionnaireRenderer).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'read-only', submittedNotice: 'requestor-locked' }), undefined);

    // The analyst's review shows the same read-only answers the renderer shows once submitted, without the
    // Requestor's form, so its route downloads no zod (plan 11-09).
    questionnaireRenderer.mockClear();
    view.rerender(<QuestionnaireReview definition={submittedDefinition} questionnaire={drafted} state="submitted" />);
    expect(questionnaireRenderer).not.toHaveBeenCalled();
    expect(screen.getByText('Questionnaire submitted. These are the Requestor’s submitted answers.')).toBeInTheDocument();
  });

  it('describes the Security Analyst’s return to draft in plain words', async () => {
    const user = userEvent.setup();
    render(<QuestionnaireReview definition={submittedDefinition} questionnaire={submittedQuestionnaire} state="submitted" />);
    await user.click(screen.getByRole('button', { name: 'Return to draft' }));
    expect(screen.getByRole('alertdialog', { name: 'Return this questionnaire to draft?' })).toHaveAccessibleDescription('The Requestor’s answers go back to draft so they can change them and submit again. Their answers are kept.');
  });

  it('renders only the analyst-authorised review request backlink', () => {
    render(
      <QuestionnaireReview
        assessmentRequestHref="/app/review/requests/request-one"
        definition={submittedDefinition}
        questionnaire={submittedQuestionnaire}
        state="submitted"
      />,
    );

    expect(screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' })).toHaveAttribute(
      'href',
      '/app/review/requests/request-one',
    );
    expect(screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' })).toHaveClass('record-link');
    const badge = document.querySelector<HTMLElement>('.page-header > [data-slot="badge"]');
    expect(badge).toHaveTextContent(/^Submitted$/);
    expect(badge).toHaveAttribute('data-tone', 'success');
  });

  /*
   * Phase 13 D-16, D-25 (13-UI-SPEC §11): the page renders who holds the request and its notes figure on the server and hands
   * them here as a slot, set under the request link in every state that names the request.
   */
  it.each([
    ['submitted', () => <QuestionnaireReview assessmentRequestHref="/app/review/requests/request-one" definition={submittedDefinition} questionnaire={submittedQuestionnaire} requestContext={<p data-testid="request-context">Assigned to Bob Doe</p>} state="submitted" />],
    ['awaiting submission', () => <QuestionnaireReview assessmentRequestHref="/app/review/requests/request-one" questionnaire={questionnaire} requestContext={<p data-testid="request-context">Assigned to Bob Doe</p>} state="awaiting-submission" />],
  ])('sets the request context slot under the request link while %s', (_label, view) => {
    render(view());
    const link = screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' });
    const context = screen.getByTestId('request-context');
    expect(link.parentElement).toContainElement(context);
    expect(link.compareDocumentPosition(context) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('retains the safe analyst backlink while a questionnaire awaits submission', () => {
    render(
      <QuestionnaireReview
        assessmentRequestHref="/app/review/requests/request-one"
        questionnaire={questionnaire}
        state="awaiting-submission"
      />,
    );

    expect(screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' })).toHaveAttribute(
      'href',
      '/app/review/requests/request-one',
    );
    expect(screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' })).toHaveClass('record-link');
    // The heading names the questionnaire's served state; its draft answers stay private.
    const badge = document.querySelector<HTMLElement>('.page-header > [data-slot="badge"]');
    expect(badge).toHaveTextContent(/^Draft$/);
    expect(badge).toHaveAttribute('data-tone', 'info');
  });

  it('lists each question once, grouped by section, with no renderer and no Submitted alert in analyst review', () => {
    const questionDefaults = {
      schemaVersion: 1 as const,
      support: { status: 'supported' as const },
      answer: null,
      required: true,
    };
    const definition: QuestionnaireDefinition = [
      { ...questionDefaults, documentId: 'question-hosting', questionKey: 'hosting', questionText: 'Where is the service hosted?', answerType: 'Single select', choices: [{ value: 'cloud', label: 'Cloud' }, { value: 'on-premises', label: 'On premises' }], section: { key: 'hosting', title: 'Hosting', order: 2 }, order: 1, required: false },
      { ...questionDefaults, documentId: 'question-name', questionKey: 'service_name', questionText: 'What is the service name?', answerType: 'Text', section: { key: 'overview', title: 'Overview', order: 1 }, order: 1 },
      { ...questionDefaults, documentId: 'question-data', questionKey: 'stores_data', questionText: 'Does the service store customer data?', answerType: 'Boolean', section: { key: 'overview', title: 'Overview', order: 1 }, order: 2 },
    ];
    const unreleased: QuestionnaireSummary = { ...questionnaire, state: 'not-started', progress: { answered: 0, total: 3, percent: 0 }, release: null };
    // If the read-only renderer were mounted it would list every question a second time.
    const original = questionnaireRenderer.getMockImplementation();
    questionnaireRenderer.mockClear();
    questionnaireRenderer.mockImplementation(({ definition: rendered }) => <div>{rendered.map((question) => <p key={question.questionKey}>{question.questionText}</p>)}</div>);
    try {
      const { container } = render(
        <QuestionnaireReview assessmentRequestHref="/app/review/requests/request-one" definition={definition} questionnaire={unreleased} state="analyst-review" />,
      );

      const badge = container.querySelector<HTMLElement>('.page-header > [data-slot="badge"]');
      expect(badge).toHaveTextContent(/^Analyst review$/);
      expect(badge).toHaveAttribute('data-tone', 'warning');

      for (const question of definition) expect(screen.getAllByText(question.questionText), question.questionText).toHaveLength(1);
      const governance = screen.getByRole('region', { name: 'Questionnaire governance' });
      expect([...governance.querySelectorAll('h4.micro-label')].map((heading) => heading.textContent)).toEqual(['Overview', 'Hosting']);
      expect(screen.getByText('Text · Required')).toBeInTheDocument();
      expect(screen.getByText('Boolean · Required')).toBeInTheDocument();
      expect(screen.getByText('Single select · Optional')).toBeInTheDocument();
      expect(screen.getByText('Choices: Cloud, On premises')).toBeInTheDocument();

      expect(questionnaireRenderer).not.toHaveBeenCalled();
      expect(screen.queryByText(/Questionnaire submitted\. This questionnaire is read-only/)).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Assessment request RAR-2026-X7K4Q2' })).toHaveAttribute('href', '/app/review/requests/request-one');
    } finally {
      if (original) questionnaireRenderer.mockImplementation(original);
    }
  });
  it('opens a questionnaire started without AI on its question editor, which asks for the first question (22-25; G-20)', () => {
    const empty: QuestionnaireSummary = { ...questionnaire, state: 'not-started', progress: { answered: 0, total: 0, percent: 0 }, release: null };
    render(<QuestionnaireReview definition={[]} placements={[]} questionnaire={empty} state="analyst-review" />);

    const governance = screen.getByRole('region', { name: 'Questionnaire governance' });
    expect(within(governance).getByRole('button', { name: 'Add question' })).toBeInTheDocument();
    expect(within(governance).getByText('No questions yet')).toBeInTheDocument();
    expect(screen.queryByText('No submitted answers are available')).not.toBeInTheDocument();
  });
  it('preserves questionnaire-native status filters on the review route and clears them from page one', () => {
    replace.mockClear();
    currentPathname.value = '/app/review/questionnaires';
    const view = render(
      <QuestionnaireReviewList
        questionnaires={[submittedQuestionnaire]}
        pagination={{ page: 2, pageSize: 25, pageCount: 2, total: 26 }}
        query={{ q: 'portal', page: 2, pageSize: 25, sort: 'updatedAt:desc' }}
      />,
    );

    const status = screen.getByRole('combobox', { name: 'Filter by status' });
    expect(status).toBeInTheDocument();
    // The filter keeps the three served states; Analyst review is a derived label, not a filter value.
    expect([...status.querySelectorAll('option')].map((option) => [option.value, option.textContent])).toEqual([
      ['', 'All statuses'], ['not-started', 'Not started'], ['draft', 'Draft'], ['submitted', 'Submitted'],
    ]);

    fireEvent.change(status, { target: { value: 'submitted' } });
    expect(replace).toHaveBeenLastCalledWith(
      '/app/review/questionnaires?view=cards&q=portal&status=submitted&sort=updatedAt%3Adesc&pageSize=25',
      { scroll: false },
    );

    view.rerender(
      <QuestionnaireReviewList
        questionnaires={[]}
        pagination={{ page: 1, pageSize: 25, pageCount: 0, total: 0 }}
        query={{ status: 'submitted', page: 1, pageSize: 25, sort: 'updatedAt:desc' }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'No questionnaires to review match these filters' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1)!);
    expect(replace).toHaveBeenLastCalledWith(
      '/app/review/questionnaires?view=cards&sort=updatedAt%3Adesc&pageSize=25',
      { scroll: false },
    );
  });

  it('lists questionnaire review work with safe direct links and one derived status per questionnaire', () => {
    const release = { releasedAt: '2026-08-29T09:00:00.000Z', releasedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' } };
    const unreleased: QuestionnaireSummary = {
      ...draftQuestionnaire,
      documentId: 'questionnaire-three',
      questionnaireNumber: 'QUES-DEV-003',
      title: 'Unreleased questionnaire',
      state: 'not-started',
      progress: { answered: 0, total: 5, percent: 0 },
      release: null,
    };
    const { container } = render(<QuestionnaireReviewList questionnaires={[{ ...submittedQuestionnaire, release }, { ...draftQuestionnaire, release }, unreleased]} />);

    expect(screen.getByRole('table', { name: 'Questionnaires for review' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Service security questionnaire' }).at(0)).toHaveAttribute('href', '/app/review/questionnaires/questionnaire%2Fone');
    // An unreleased questionnaire is in analyst review; a released one shows its served state.
    for (const [label, tone] of [['Submitted', 'success'], ['Draft', 'info'], ['Analyst review', 'warning']] as const) {
      const badges = screen.getAllByText(label, { exact: true });
      expect(badges, label).toHaveLength(2);
      for (const badge of badges) expect(badge, label).toHaveAttribute('data-tone', tone);
    }
    expect(screen.queryByText('Ready for review')).not.toBeInTheDocument();
    expect(screen.queryByText('Awaiting submission')).not.toBeInTheDocument();
    expect(screen.getAllByText('Customer portal review')).toHaveLength(6);
    expect(container.querySelector('[data-slot="data-table-mobile"]')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('Atlas');
    expect(container.querySelector('[data-slot="data-table-desktop"]')).toBeInTheDocument();
  });

  it('renders analyst loading, empty, recoverable error, and content-safe permission states', () => {
    const view = render(<QuestionnaireReviewList questionnaires={[]} state="loading" />);

    expect(screen.getByRole('status', { name: 'Loading questionnaire reviews' })).toBeInTheDocument();
    expect(screen.getAllByTestId('data-table-skeleton-row')).toHaveLength(25);

    view.rerender(<QuestionnaireReviewList questionnaires={[]} state="empty" />);
    expect(screen.getByRole('heading', { name: 'No questionnaires to review yet' })).toBeInTheDocument();

    view.rerender(<QuestionnaireReviewList questionnaires={[]} state="error" />);
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load questionnaire reviews');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();

    view.rerender(<QuestionnaireReviewList questionnaires={[submittedQuestionnaire]} state="permission" />);
    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have access to questionnaire reviews');
    expect(screen.queryByText(submittedQuestionnaire.title)).not.toBeInTheDocument();
    // W-3: the refusal alone, as the Risk Register's is: no search, filter, total or pager around it.
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText(/^\d+ results?$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Page \d+ of \d+$/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Previous page|Next page|Use (compact|default) density)$/ })).not.toBeInTheDocument();
    expect(screen.queryByText(availableAssessmentRequest(submittedQuestionnaire.assessmentRequest)?.title ?? '')).not.toBeInTheDocument();
  });

  it('composes submitted answers through the shared read-only answers, never the Requestor’s form', () => {
    questionnaireRenderer.mockClear();
    render(
      <QuestionnaireReview
        definition={submittedDefinition}
        questionnaire={submittedQuestionnaire}
        state="submitted"
      />,
    );

    expect(screen.getByRole('heading', { name: submittedQuestionnaire.title })).toBeInTheDocument();
    // The read-only view the renderer itself shows once submitted, rendered here on its own (plan 11-09).
    expect(questionnaireRenderer).not.toHaveBeenCalled();
    expect(screen.getByText('Submitted', { selector: '[data-slot="alert-title"]' })).toBeInTheDocument();
    expect(screen.getByText('Questionnaire submitted. These are the Requestor’s submitted answers.')).toBeInTheDocument();
    for (const question of submittedDefinition) expect(screen.getByRole('heading', { name: question.questionText })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save|submit/i })).not.toBeInTheDocument();
  });

  it('never composes or reveals draft answers before an authoritative submitted batch', () => {
    questionnaireRenderer.mockClear();
    render(
      <QuestionnaireReview
        definition={submittedDefinition}
        questionnaire={questionnaire}
        state="awaiting-submission"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Awaiting questionnaire submission');
    expect(screen.queryByText('Atlas')).not.toBeInTheDocument();
    expect(questionnaireRenderer).not.toHaveBeenCalled();
  });

  it('shows the analyst a released questionnaire’s questions and the Requestor’s progress, with no answer (D-07)', () => {
    questionnaireRenderer.mockClear();
    const release = { releasedAt: '2026-08-29T09:00:00.000Z', releasedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' } };
    const hosting = { key: 'hosting', title: 'Hosting', order: 2 };
    const released: QuestionnaireDefinition = [
      // A draft answer the analyst is never shown before submission, even if one were served.
      { ...submittedDefinition[0]!, answer: { schemaVersion: 1, value: 'Atlas draft', state: 'draft', updatedAt: '2026-08-29T10:00:00.000Z' } },
      { ...submittedDefinition[0]!, documentId: 'question-two', questionKey: 'hosting_model', questionText: 'Where is it hosted?', answerType: 'Single select', choices: [{ value: 'cloud', label: 'Cloud' }, { value: 'on-premises', label: 'On premises' }], section: hosting, order: 1, required: false, answer: null },
      { ...submittedDefinition[0]!, documentId: 'question-three', questionKey: 'internet_facing', questionText: 'Is it internet facing?', answerType: 'Boolean', section: hosting, order: 2, answer: null },
    ];
    render(<QuestionnaireReview definition={released} placements={[]} questionnaire={{ ...questionnaire, release }} state="awaiting-submission" />);

    const awaiting = screen.getByRole('alert');
    expect(awaiting).toHaveTextContent('Awaiting questionnaire submission');
    expect(awaiting).toHaveTextContent('The Requestor’s answers stay private until they submit the questionnaire. Their progress is shown below.');
    const section = screen.getByRole('region', { name: 'Released questions' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Released questions' })).toBeInTheDocument();
    expect(within(section).getByText('3 of 5 answered')).toHaveClass('tabular-nums');
    expect(within(section).getByRole('progressbar', { name: '3 of 5 questions answered by the Requestor' })).toBeInTheDocument();
    expect(within(section).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Overview', 'Hosting']);
    expect(within(within(section).getByRole('list', { name: 'Hosting' })).getAllByRole('listitem').map((item) => item.querySelector('p')?.textContent)).toEqual(['Where is it hosted?', 'Is it internet facing?']);
    expect(within(section).getByText('Text · Required')).toBeInTheDocument();
    expect(within(section).getByText('Single select · Optional')).toBeInTheDocument();
    expect(within(section).getByText('Choices: Cloud, On premises')).toBeInTheDocument();
    // No answer content crosses before submission: no value, no checked state, no control to answer or edit with.
    expect(screen.queryByText(/Atlas/)).not.toBeInTheDocument();
    for (const role of ['checkbox', 'radio', 'textbox', 'button'] as const) expect(within(section).queryAllByRole(role), role).toHaveLength(0);
    expect(questionnaireRenderer).not.toHaveBeenCalled();
    // The governance panel still comes first, then the awaiting alert, then the released questions (UI-SPEC §2.1).
    const governance = screen.getByRole('region', { name: 'Questionnaire governance' });
    expect(governance.compareDocumentPosition(awaiting) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(awaiting.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('offers Return to analyst review only before an assessment exists (D-22, UI-SPEC §2.3)', () => {
    const release = { releasedAt: '2026-08-29T09:00:00.000Z', releasedBy: null };
    const atStatus = (requestStatus: 'questionnaire-in-progress' | 'risk-assessment-drafted'): QuestionnaireSummary => ({
      ...submittedQuestionnaire,
      release,
      assessmentRequest: { ...(submittedQuestionnaire.assessmentRequest as Extract<QuestionnaireSummary['assessmentRequest'], { availability: 'available' }>), requestStatus },
    });
    const view = render(<QuestionnaireReview definition={submittedDefinition} placements={[]} questionnaire={atStatus('questionnaire-in-progress')} state="submitted" />);
    let governance = screen.getByRole('region', { name: 'Questionnaire governance' });
    expect(within(governance).getByRole('heading', { name: 'Released to Requestor' })).toBeInTheDocument();
    expect(within(governance).getByText('Return it to analyst review before changing its questions.')).toBeInTheDocument();
    expect(within(governance).getByRole('button', { name: 'Return to analyst review' })).toBeInTheDocument();

    view.rerender(<QuestionnaireReview definition={submittedDefinition} placements={[]} questionnaire={atStatus('risk-assessment-drafted')} state="submitted" />);
    governance = screen.getByRole('region', { name: 'Questionnaire governance' });
    expect(within(governance).getByRole('heading', { name: 'Released to Requestor' })).toBeInTheDocument();
    expect(within(governance).getByText('An assessment has been drafted from the Requestor’s answers, so these questions can no longer change.')).toBeInTheDocument();
    expect(within(governance).queryByText('Return it to analyst review before changing its questions.')).not.toBeInTheDocument();
    expect(within(governance).queryByRole('button')).not.toBeInTheDocument();
  });

  /*
   * Phase 15 D-33: the AI proposals panel is one slot in every state. A return to analyst review re-renders this review in
   * its analyst-review layout; the panel stays mounted there, so the focus its return dialog lands on the status line (D3)
   * survives the refresh, and a remount never lands on the page's #ai-proposals fragment again.
   */
  it('keeps the AI proposals panel mounted, with its focus, when a submitted questionnaire returns to analyst review', () => {
    const panel = <section aria-labelledby="ai-proposals-heading" id="ai-proposals" tabIndex={-1}><h2 id="ai-proposals-heading">AI proposals</h2><p data-ai-proposals-status="" tabIndex={-1}>3 open proposals</p></section>;
    const view = render(<QuestionnaireReview aiProposals={panel} definition={submittedDefinition} placements={[]} questionnaire={submittedQuestionnaire} state="submitted" />);
    const status = screen.getByText('3 open proposals');
    status.focus();
    expect(status).toHaveFocus();

    view.rerender(<QuestionnaireReview aiProposals={panel} definition={submittedDefinition} placements={[]} questionnaire={{ ...submittedQuestionnaire, release: null }} state="analyst-review" />);
    expect(screen.getByRole('heading', { level: 2, name: 'AI proposals' })).toBeInTheDocument();
    expect(document.querySelector('.page-header > [data-slot="badge"]')).toHaveTextContent(/^Analyst review$/);
    expect(screen.getByText('3 open proposals'), 'the same panel, not a remounted copy').toBe(status);
    expect(status).toHaveFocus();
  });

  /*
   * The same slot across the awaiting-submission view (19.1-PILOT-RULINGS, "The gate on the merged HEAD"): a release, a
   * return to analyst review from awaiting submission and a return to draft each re-render this review in another state's
   * layout. The panel stays mounted across all three, so the focus a dialog lands on its status line survives the refresh,
   * and a remount never lands on the page's #ai-proposals fragment again.
   */
  const awaitingRelease = { releasedAt: '2026-08-29T09:00:00.000Z', releasedBy: { documentId: 'analyst-1', displayName: 'Bob Doe' } };
  const inAnalystReview: Pick<QuestionnaireReviewProps, 'questionnaire' | 'state'> = { questionnaire: { ...questionnaire, state: 'not-started', release: null }, state: 'analyst-review' };
  const awaitingSubmission: Pick<QuestionnaireReviewProps, 'questionnaire' | 'state'> = { questionnaire: { ...questionnaire, release: awaitingRelease }, state: 'awaiting-submission' };
  const submittedAndReleased: Pick<QuestionnaireReviewProps, 'questionnaire' | 'state'> = { questionnaire: { ...submittedQuestionnaire, release: awaitingRelease }, state: 'submitted' };
  it.each([
    ['an analyst-review questionnaire is released', inAnalystReview, awaitingSubmission, 'Draft'],
    ['a questionnaire awaiting submission returns to analyst review', awaitingSubmission, inAnalystReview, 'Analyst review'],
    ['a submitted questionnaire returns to draft', submittedAndReleased, awaitingSubmission, 'Draft'],
  ] as const)('keeps the AI proposals panel mounted, with its focus, when %s', (_transition, before, after, badge) => {
    const panel = <section aria-labelledby="ai-proposals-heading" id="ai-proposals" tabIndex={-1}><h2 id="ai-proposals-heading">AI proposals</h2><p data-ai-proposals-status="" tabIndex={-1}>3 open proposals</p></section>;
    const view = render(<QuestionnaireReview aiProposals={panel} definition={submittedDefinition} placements={[]} {...before} />);
    const status = screen.getByText('3 open proposals');
    status.focus();
    expect(status).toHaveFocus();

    view.rerender(<QuestionnaireReview aiProposals={panel} definition={submittedDefinition} placements={[]} {...after} />);
    expect(document.querySelector('.page-header > [data-slot="badge"]')).toHaveTextContent(new RegExp(`^${badge}$`));
    expect(screen.getByText('3 open proposals'), 'the same panel, not a remounted copy').toBe(status);
    expect(status).toHaveFocus();
  });

  it('discards supplied questionnaire and answer content in safe detail states', () => {
    questionnaireRenderer.mockClear();
    const view = render(
      <QuestionnaireReview
        definition={submittedDefinition}
        questionnaire={submittedQuestionnaire}
        state="permission"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('You don’t have permission to review this questionnaire');
    expect(screen.getByRole('alert')).toHaveTextContent('You can’t review this questionnaire with your current access. Choose another from the questionnaire reviews.');
    expect(screen.getByRole('heading', { level: 1, name: 'Questionnaire review' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to questionnaire reviews' })).toHaveAttribute('href', '/app/review/questionnaires');
    expect(screen.queryByText(submittedQuestionnaire.title)).not.toBeInTheDocument();
    expect(screen.queryByText('Atlas')).not.toBeInTheDocument();

    view.rerender(
      <QuestionnaireReview definition={submittedDefinition} questionnaire={submittedQuestionnaire} state="error" />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load this questionnaire review');
    expect(screen.queryByText(submittedQuestionnaire.title)).not.toBeInTheDocument();

    view.rerender(
      <QuestionnaireReview definition={submittedDefinition} questionnaire={submittedQuestionnaire} state="empty" />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('No submitted answers are available');
    expect(screen.queryByText('Atlas')).not.toBeInTheDocument();
    expect(questionnaireRenderer).not.toHaveBeenCalled();
  });

  it('keeps both analyst routes server-owned behind explicit typed analyst services', () => {
    const listPage = resolve(process.cwd(), 'app/(app)/app/review/questionnaires/page.tsx');
    const detailPage = resolve(process.cwd(), 'app/(app)/app/review/questionnaires/[documentId]/page.tsx');
    const listSource = readFileSync(listPage, 'utf8');
    const detailSource = readFileSync(detailPage, 'utf8');

    expect(listSource).toContain('listQuestionnairesForReview');
    expect(detailSource).toContain('getQuestionnaire');
    // One read gives the editor the active questions and every question's placement (D-05).
    expect(detailSource).toContain('getQuestionnaireGovernanceQuestions');
    expect(`${listSource}\n${detailSource}`).not.toContain("'use client'");
  });

  it('uses the exact actor capability and route pair for questionnaire request backlinks', () => {
    const requestorPage = readFileSync(resolve(process.cwd(), 'app/(app)/app/questionnaires/[documentId]/page.tsx'), 'utf8');
    const analystPage = readFileSync(resolve(process.cwd(), 'app/(app)/app/review/questionnaires/[documentId]/page.tsx'), 'utf8');

    expect(requestorPage).toContain("can('assessment-request:read', granted)");
    expect(requestorPage).toContain('`/app/requests/${encodeURIComponent(request.documentId)}`');
    // The analyst route reuses the route gate (D-23), so its request backlink needs no second capability read.
    expect(analystPage).toContain('canViewerReviewAssessments');
    expect(analystPage).toContain('`/app/review/requests/${encodeURIComponent(request.documentId)}`');
  });
});

/* Phase 15 (15-UI-SPEC §11.2; D-25, D-07, UI-D25; U4): what the Requestor's kept answers may restore into. */
describe('restoring a Requestor’s unsaved answers', () => {
  const base = { schemaVersion: 1, section: { key: 's', title: 'S', order: 1 }, order: 1, required: false, answer: null, support: { status: 'supported' } } as const;
  const questions = [
    { ...base, questionKey: 'name', questionText: 'Name', answerType: 'Text' },
    { ...base, questionKey: 'audience', questionText: 'Audience', answerType: 'Single select', choices: [{ value: 'staff', label: 'Staff' }, { value: 'public', label: 'Public' }] },
    { ...base, questionKey: 'saved', questionText: 'Saved', answerType: 'Text', answer: { schemaVersion: 1, value: 'Kept on the server', state: 'draft', updatedAt: '2026-10-12T00:00:00.000Z' } },
    { ...base, questionKey: 'retyped', questionText: 'Retyped', answerType: 'Long text' },
  ] as unknown as QuestionnaireDefinition;
  const kept = (questionKey: string, answerType: string, value: KeptUnsavedAnswer['value'], choicesSignature = ''): KeptUnsavedAnswer => ({ questionKey, answerType, choicesSignature, value });

  it('restores a kept answer into the same key, active, with the same type and choices and no saved answer', () => {
    expect(restorableUnsavedAnswers([kept('name', 'Text', 'Portal'), kept('audience', 'Single select', 'public', JSON.stringify(['staff', 'public']))], questions))
      .toEqual([kept('name', 'Text', 'Portal'), kept('audience', 'Single select', 'public', JSON.stringify(['staff', 'public']))]);
  });

  it('drops one whose question was removed, whose answer type or choices changed, or which now holds a saved answer', () => {
    expect(restorableUnsavedAnswers([
      kept('gone', 'Text', 'x'),
      kept('retyped', 'Text', 'x'),
      kept('audience', 'Single select', 'public', JSON.stringify(['staff', 'public', 'partners'])),
      kept('saved', 'Text', 'Newer here'),
    ], questions)).toEqual([]);
  });

  it('reads a kept value defensively: one that does not parse, or holds entries of another shape, is nothing', () => {
    expect(parseKeptUnsavedAnswers(null)).toBeNull();
    expect(parseKeptUnsavedAnswers('{not json')).toBeNull();
    expect(parseKeptUnsavedAnswers(JSON.stringify({ questionKey: 'name' }))).toBeNull();
    expect(parseKeptUnsavedAnswers(JSON.stringify([{ questionKey: 'name', answerType: 'Text', choicesSignature: '', value: 7 }]))).toBeNull();
    expect(parseKeptUnsavedAnswers(JSON.stringify([kept('name', 'Text', 'Portal'), kept('m', 'Multi select', ['a'], '["a"]'), kept('b', 'Boolean', false), kept('d', 'Date', null)]))).toHaveLength(4);
  });

  it('captions the restore with its count', () => {
    expect(unsavedAnswersRestoredCaption(2)).toBe('2 unsaved answers were restored from earlier in this session. Check them before you carry on.');
    expect(unsavedAnswersRestoredCaption(1)).toBe('1 unsaved answer was restored from earlier in this session. Check it before you carry on.');
  });

  it('hands the renderer the draft owner key, and the Requestor’s view renders no AI proposal, instruction, Answered note or rewrite control', () => {
    for (const state of ['draft', 'submitted'] as const) {
      const { unmount } = render(<QuestionnaireDetail definition={submittedDefinition} draftOwnerKey="owner-a" questionnaire={{ ...questionnaire, state }} state={state === 'submitted' ? 'submitted' : 'ready'} />);
      expect(questionnaireRenderer).toHaveBeenLastCalledWith(expect.objectContaining({ ownerKey: 'owner-a' }), undefined);
      expect(document.body.textContent).not.toMatch(/AI proposal|Instruction for the AI|Rewrite in plain language|Suggest follow-up questions/);
      expect(screen.queryByText('Answered')).toBeNull();
      unmount();
    }
    const requestorModules = ['src/features/questionnaires/questionnaire-detail.tsx', 'src/features/questionnaires/questionnaire-renderer.tsx', 'app/(app)/app/questionnaires/[documentId]/page.tsx'];
    for (const path of requestorModules) expect(readFileSync(resolve(process.cwd(), path), 'utf8')).not.toContain('questionnaire-ai');
    expect(readFileSync(resolve(process.cwd(), 'app/(app)/app/questionnaires/[documentId]/page.tsx'), 'utf8')).toContain('draftOwnerKey');
  });
});

/* Phase 15 (D-05; 15-UI-SPEC §7.1): a submitted row with an answer is answered, so it never offers a rewrite. */
describe('a submitted row’s answered state', () => {
  it('reads the served flag, or the submitted answer itself', () => {
    expect(submittedRowAnswered({ answered: true, answer: null })).toBe(true);
    expect(submittedRowAnswered({ answer: { value: 'Yes' } })).toBe(true);
    expect(submittedRowAnswered({ answer: { value: ['a'] } })).toBe(true);
    expect(submittedRowAnswered({ answer: { value: false } })).toBe(true);
    expect(submittedRowAnswered({ answer: { value: '  ' } })).toBe(false);
    expect(submittedRowAnswered({ answer: { value: [] } })).toBe(false);
    expect(submittedRowAnswered({ answered: false, answer: null })).toBe(false);
  });
});
