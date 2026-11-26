import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AssessmentHistory, HistoryEvent, HistoryWindow } from './history-schema';

/*
 * Phase 17.2 (17.2-14; D-15, D-23, D-24, D-26; X-52; 17.2-UI-SPEC §9, orchestrator amendment 4 and pilot amendment 3):
 * the assessment history, round by round. The wording module words every event per kind, nameless when no name is
 * served; the participant route reads the typed history on the server, renders the in-shell not-found on 404, and the
 * error and empty states otherwise; the participant page links `History` from the gate on.
 */

const mocks = vi.hoisted(() => ({
  getAssessmentHistory: vi.fn(),
  getAnalystAssessment: vi.fn(),
  canViewerReviewAssessments: vi.fn(),
  readReleasedAssessment: vi.fn(),
  loadRequestorReleasedAssessment: vi.fn(),
  loadParticipantResponse: vi.fn(),
  participantContestPoints: vi.fn(),
  notFound: vi.fn(),
  replace: vi.fn(),
  viewerCapabilities: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  usePathname: () => '/app/assessments/assessment-1/history',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('./history-service', () => ({ getAssessmentHistory: mocks.getAssessmentHistory }));
vi.mock('@/features/assessments/released-assessment-report', () => ({
  readReleasedAssessment: mocks.readReleasedAssessment,
  loadRequestorReleasedAssessment: mocks.loadRequestorReleasedAssessment,
  loadParticipantResponse: mocks.loadParticipantResponse,
  logContractMismatch: vi.fn(),
  releasedAssessmentActions: ({ reportHref }: { reportHref: string }) => ({ reportHref, export: null, documentId: 'assessment-1', assessmentNumber: 'ASM-0042' }),
  requestorReportHref: (documentId: string) => `/app/assessments/${documentId}/report`,
  toAssessmentReportModel: () => ({}),
}));
vi.mock('@/features/assessments/assessment-actions', () => ({ searchActiveUsersAction: vi.fn() }));
vi.mock('@/features/exports/export-actions', () => ({ exportReleasedAssessmentAction: vi.fn() }));
vi.mock('@/features/contest-points/participant-contest-points', () => ({ participantContestPoints: mocks.participantContestPoints }));
vi.mock('@/lib/auth/development-session-adapter', () => ({ getSessionAdapter: () => ({ current: async () => null }) }));
vi.mock('@/lib/capabilities/viewer-capabilities', () => ({ viewerCapabilities: mocks.viewerCapabilities }));
vi.mock('@/lib/capabilities/analyst-review-gate', () => ({ canViewerReviewAssessments: mocks.canViewerReviewAssessments }));
vi.mock('@/features/assessments/assessment-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/assessments/assessment-service')>()),
  getAnalystAssessment: mocks.getAnalystAssessment,
}));

type RouteProps = { params: Promise<{ documentId: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };
type PageModule = {
  default: (props: RouteProps) => Promise<ReactElement<Record<string, unknown>>>;
  generateMetadata: (props: RouteProps) => Promise<{ title?: unknown }>;
};

async function load<T>(path: string): Promise<T> {
  return import(/* @vite-ignore */ path) as Promise<T>;
}

const historyPagePath = '../../../app/(app)/app/assessments/[documentId]/history/page';
const participantPagePath = '../../../app/(app)/app/assessments/[documentId]/page';
const analystHistoryPagePath = '../../../app/(app)/app/review/assessments/[documentId]/history/page';
const props = (query: Record<string, string> = {}): RouteProps => ({ params: Promise.resolve({ documentId: 'assessment-1' }), searchParams: Promise.resolve(query) });

const AT = '2026-11-16T01:00:00.000Z';
const LATER = '2026-11-16T03:00:00.000Z';

function event(kind: HistoryEvent['kind'], keys: Partial<HistoryEvent> = {}): HistoryEvent {
  return { kind, at: AT, actorName: 'Riley Chen', parts: ['risk-owner'], roundNumber: 1, ...keys };
}

const decide = { act: 'decide' as const, choice: 'Accept' as const, revision: 1, roundNumber: 1, approvesOwnerName: null };

const participantDetail = {
  actor: 'participant' as const,
  assessmentNumber: 'ASM-0042',
  stage: 'awaiting-acceptance' as const,
  assessmentRequest: { documentId: 'request-1', requestNumber: 'RAR-2026-0042', title: 'Customer portal', requestStatus: 'in-review' },
  participation: { parts: ['risk-owner'], request: { title: 'Customer portal' } },
};

const roundTwo: HistoryWindow = {
  kind: 'round',
  round: { kind: 'acceptance', number: 2, outcome: null, openedAt: LATER, closedAt: null },
  between: null,
  events: [
    event('acceptance-round-opened', { actorName: 'Bob Doe', parts: ['security-analyst'], roundNumber: 2, at: LATER, message: null }),
    event('decision-voided', { roundNumber: 2, at: LATER, riskId: 'risk-2', riskNumber: 'R-002', decision: decide, voidCause: 'risk-changed', comparison: null }),
  ],
};
const roundOne: HistoryWindow = {
  kind: 'round',
  round: { kind: 'acceptance', number: 1, outcome: 'returned', openedAt: AT, closedAt: LATER },
  between: null,
  events: [
    event('acceptance-round-opened', { actorName: 'Bob Doe', parts: ['security-analyst'], message: 'Please decide by Friday.' }),
    event('contest-point-raised', { pointNumber: 1, targetLabel: 'R-002 · Treatment plan', text: 'No owner is named for the plan.' }),
    event('acceptance-round-returned', { message: 'Point 1 needs an owner.' }),
  ],
};
const twoRounds: AssessmentHistory = { windows: [roundTwo, roundOne], earlierWindowCount: 0 };

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.notFound.mockImplementation(() => {
    throw new Error('NEXT_NOT_FOUND');
  });
  mocks.readReleasedAssessment.mockResolvedValue({ data: participantDetail, error: null });
  mocks.viewerCapabilities.mockResolvedValue(new Set());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('historyEventSentence (17.2-UI-SPEC §9; X-52)', () => {
  it('words each event per kind with the name served', async () => {
    const { historyEventSentence } = await import('./history-domain');
    expect(historyEventSentence(event('acceptance-round-returned', { message: 'Point 1 needs an owner.' }), 'participant')?.text)
      .toBe('Riley Chen sent the assessment back, closing acceptance round 1 as returned.');
    expect(historyEventSentence(event('contest-point-raised', { pointNumber: 1, targetLabel: 'R-002 · Treatment plan', text: 'Why?' }), 'participant')?.text)
      .toBe('Riley Chen raised contest point 1 on R-002 · Treatment plan.');
    expect(historyEventSentence(event('contest-point-answered', { actorName: 'Bob Doe', parts: ['security-analyst'], pointNumber: 2, targetLabel: null, text: 'As planned.', answerOutcome: 'kept' }), 'participant')?.text)
      .toBe('Bob Doe answered contest point 2: Kept.');
    expect(historyEventSentence(event('decision-voided', { roundNumber: 2, riskId: 'risk-2', riskNumber: 'R-002', decision: decide, voidCause: 'risk-changed', comparison: null }), 'participant')?.text)
      .toBe('Riley Chen’s decision on R-002 from round 1 was voided because the risk changed.');
    expect(historyEventSentence(event('decision-recorded', { riskId: 'risk-2', riskNumber: 'R-002', decision: decide }), 'participant')?.text)
      .toBe('Riley Chen decided R-002: Accept.');
    expect(historyEventSentence(event('contest-point-undone', { pointNumber: 3, targetLabel: null, undoneKind: 'withdrawn' }), 'participant')?.text)
      .toBe('Riley Chen undid the withdrawal of contest point 3.');
  });

  /* 17.2-PLAN-CHECK ruling 43 (WC-11's form): the raise's inline target is set apart, so the entry isolates it in bdi. */
  it('sets the raise’s inline target apart in both forms, keeping the sentence’s words, and nothing apart without one', async () => {
    const { historyEventSentence } = await import('./history-domain');
    const named = historyEventSentence(event('contest-point-raised', { pointNumber: 1, targetLabel: 'R-002 · Treatment plan', text: 'Why?' }), 'participant')!;
    expect(named.isolated).toEqual({ before: ' raised contest point 1 on ', label: 'R-002 · Treatment plan', after: '.' });
    expect(`${named.name}${named.isolated!.before}${named.isolated!.label}${named.isolated!.after}`).toBe(named.text);
    const nameless = historyEventSentence(event('contest-point-raised', { actorName: null, pointNumber: 1, targetLabel: 'R-002 · Treatment plan', text: 'Why?' }), 'participant')!;
    expect(nameless.isolated).toEqual({ before: 'Contest point 1 was raised on ', label: 'R-002 · Treatment plan', after: '.' });
    expect(historyEventSentence(event('contest-point-raised', { pointNumber: 1, targetLabel: null, text: 'Why?' }), 'participant')?.isolated).toBeUndefined();
  });

  it('puts the actor’s name apart, so the entry renders it at weight 500', async () => {
    const { historyEventSentence } = await import('./history-domain');
    expect(historyEventSentence(event('contest-point-resolved', { pointNumber: 4, targetLabel: null, viaUndo: false }), 'participant'))
      .toEqual({ name: 'Riley Chen', rest: ' resolved contest point 4.', text: 'Riley Chen resolved contest point 4.' });
  });

  it('reads pilot amendment 3’s nameless form when the name is blank, and never an empty name', async () => {
    const { historyEventSentence } = await import('./history-domain');
    const blank = { actorName: '   ' };
    expect(historyEventSentence(event('acceptance-round-returned', { ...blank, message: null }), 'participant')?.text)
      .toBe('The assessment was sent back, closing acceptance round 1 as returned.');
    expect(historyEventSentence(event('contest-point-raised', { ...blank, pointNumber: 1, targetLabel: 'R-002 · Treatment plan', text: 'Why?' }), 'participant')?.text)
      .toBe('Contest point 1 was raised on R-002 · Treatment plan.');
    expect(historyEventSentence(event('contest-point-answered', { actorName: null, pointNumber: 2, targetLabel: null, text: 'As planned.', answerOutcome: 'kept' }), 'participant')?.text)
      .toBe('Contest point 2 was answered: Kept.');
    expect(historyEventSentence(event('decision-voided', { ...blank, roundNumber: 2, riskId: 'risk-2', riskNumber: 'R-002', decision: decide, voidCause: 'risk-changed', comparison: null }), 'participant')?.text)
      .toBe('The decision on R-002 from round 1 was voided because the risk changed.');
    const approval = { act: 'approve' as const, choice: 'Accept' as const, revision: 1, roundNumber: 1, approvesOwnerName: 'Riley Chen' };
    expect(historyEventSentence(event('decision-recorded', { ...blank, parts: ['executive-approver'], riskId: 'risk-2', riskNumber: 'R-002', decision: approval }), 'participant')?.text)
      .toBe('Riley Chen’s decision on R-002 was approved.');
    expect(historyEventSentence(event('decision-recorded', { actorName: 'Ola Exec', parts: ['executive-approver'], riskId: 'risk-2', riskNumber: 'R-002', decision: { ...approval, approvesOwnerName: ' ' } }), 'participant')?.text)
      .toBe('Ola Exec approved the decision on R-002.');
    expect(historyEventSentence(event('decision-recorded', { ...blank, parts: ['executive-approver'], riskId: 'risk-2', riskNumber: 'R-002', decision: { ...approval, approvesOwnerName: null } }), 'participant')?.text)
      .toBe('The decision on R-002 was approved.');
    expect(historyEventSentence(event('response-submitted', blank), 'participant')).toEqual({ name: null, rest: 'A response was submitted.', text: 'A response was submitted.' });
  });

  /* 17.2-PLAN-CHECK ruling 35; 17.2-UI-SPEC pilot amendment 7: the review log's lines, named then nameless, each a whole sentence. */
  it('words the analyst’s review log as pilot amendment 7 holds, the nameless undo as The review was undone.', async () => {
    const { historyEventSentence } = await import('./history-domain');
    const review = (reviewAction: HistoryEvent['reviewAction'], actorName: string | null, riskNumber: string | null = null) =>
      historyEventSentence(event('review-logged', { actorName, parts: ['security-analyst'], roundNumber: null, reviewAction, riskId: riskNumber ? 'risk-2' : null, riskNumber }), 'analyst')?.text;
    expect(review('reviewed', 'Bob Doe')).toBe('Bob Doe marked the assessment reviewed.');
    expect(review('reviewed', null)).toBe('The assessment was marked reviewed.');
    expect(review('withdrawn', 'Bob Doe', 'R-002')).toBe('Bob Doe changed R-002, which withdrew the review.');
    expect(review('withdrawn', null, 'R-002')).toBe('R-002 changed, which withdrew the review.');
    expect(review('withdrawn', 'Bob Doe')).toBe('Bob Doe changed the assessment details, which withdrew the review.');
    expect(review('withdrawn', ' ')).toBe('The assessment details changed, which withdrew the review.');
    expect(review('undone', 'Bob Doe')).toBe('Bob Doe undid the review.');
    expect(review('undone', null)).toBe('The review was undone.');
    expect(review('undone', ' ')).toBe('The review was undone.');
    expect(review('peer-approval-requested', 'Bob Doe')).toBe('Bob Doe asked a second Security Analyst to approve the assessment.');
    expect(review('peer-approval-requested', null)).toBe('A second Security Analyst was asked to approve the assessment.');
    expect(review('peer-approval-given', 'Sam Analyst')).toBe('Sam Analyst approved the assessment as the second Security Analyst.');
    expect(review('peer-approval-given', null)).toBe('The assessment was approved by the second Security Analyst.');
  });

  /* Phase 18 (ruling 2; 18-UI-SPEC pilot amendment 13): a table save and an import commit, in amendment 4's words without {at}. */
  it('words a table save’s and an import commit’s withdrawal as pilot amendment 13 holds, named and nameless; other kinds keep 17.2’s line', async () => {
    const { historyEventSentence } = await import('./history-domain');
    const withdrawn = (reviewEditKind: HistoryEvent['reviewEditKind'], actorName: string | null) =>
      historyEventSentence(event('review-logged', { actorName, parts: ['security-analyst'], roundNumber: null, reviewAction: 'withdrawn', riskId: 'risk-2', riskNumber: 'R-002', reviewEditKind }), 'analyst')?.text;
    expect(withdrawn('table-saved', 'Bob Doe')).toBe('Bob Doe saved changes in the risk table, which withdrew the review. The first changed risk is R-002.');
    expect(withdrawn('import-committed', 'Bob Doe')).toBe('Bob Doe imported changes from a spreadsheet, which withdrew the review. The first changed risk is R-002.');
    expect(withdrawn('table-saved', null)).toBe('Changes saved in the risk table withdrew the review. The first changed risk is R-002.');
    expect(withdrawn('import-committed', ' ')).toBe('Changes imported from a spreadsheet withdrew the review. The first changed risk is R-002.');
    expect(withdrawn('fields', 'Bob Doe')).toBe('Bob Doe changed R-002, which withdrew the review.');
    expect(withdrawn(undefined, 'Bob Doe')).toBe('Bob Doe changed R-002, which withdrew the review.');
  });

  /* 17.2-UI-SPEC pilot amendment 8 (R4; WH-06): the group between rounds and its rework row read from the round they follow. */
  it('names the group between rounds and its rework row by the round it follows, of either kind', async () => {
    const { historyEventSentence, historyGroupHeading } = await import('./history-domain');
    const after = (kind: 'response' | 'acceptance', number: number): HistoryWindow => ({
      kind: 'between',
      round: { kind, number, outcome: null, openedAt: AT, closedAt: LATER },
      between: { fromRoundNumber: number, toRoundNumber: number + 1 },
      events: [],
    });
    const rework = (count: number) => event('rework-risks-changed', { actorName: null, parts: [], changedRisks: Array.from({ length: count }, (_, index) => ({ riskId: `risk-${index}`, riskNumber: `R-00${index}` })) });
    expect(historyGroupHeading(after('response', 1))).toBe('After response round 1');
    expect(historyGroupHeading(after('acceptance', 1))).toBe('After acceptance round 1');
    expect(historyGroupHeading(after('acceptance', 3))).toBe('After acceptance round 3');
    expect(historyEventSentence(rework(1), 'analyst', after('response', 1).round)?.text).toBe('1 risk changed after response round 1:');
    expect(historyEventSentence(rework(2), 'analyst', after('acceptance', 1).round)?.text).toBe('2 risks changed after acceptance round 1:');
  });

  it('words every kind a participant reads with no empty name, named or nameless', async () => {
    const { historyEventSentence } = await import('./history-domain');
    const participantKinds = [
      'response-round-opened', 'response-submitted', 'response-round-closed', 'acceptance-round-opened', 'acceptance-round-recalled',
      'acceptance-round-returned', 'acceptance-round-completed', 'contest-point-replied', 'contest-point-withdrawn',
    ] as const;
    for (const kind of participantKinds) {
      for (const actorName of ['Riley Chen', '', null]) {
        const sentence = historyEventSentence(event(kind, { actorName, pointNumber: 1, targetLabel: null }), 'participant');
        expect(sentence?.text, `${kind} ${String(actorName)}`).toMatch(/^[A-Z].*\.$/);
        expect(sentence?.text).not.toMatch(/^ |  |’s decision on|null|undefined/);
      }
    }
  });
});

describe('historyEventIcon (orchestrator amendment 4: confirmed lucide icons only)', () => {
  it('maps every kind to an icon of the confirmed list, with the recorded substitutions', async () => {
    const { historyEventIcon } = await import('./history-domain');
    const { HISTORY_EVENT_KINDS } = await import('./history-schema');
    const confirmed = ['MessageSquareWarning', 'MessageSquareQuote', 'MessageSquareCheck', 'MessageSquareOff', 'MessagesSquare', 'CornerDownLeft', 'Undo2', 'History', 'GitCompareArrows', 'CircleCheckBig', 'RotateCcw', 'Lock', 'Printer', 'ChevronRight'];
    for (const kind of HISTORY_EVENT_KINDS) expect(confirmed, kind).toContain(historyEventIcon(kind));
    expect(historyEventIcon('acceptance-round-opened')).toBe('ChevronRight');
    expect(historyEventIcon('decision-recorded')).toBe('CircleCheckBig');
    expect(historyEventIcon('response-round-opened')).toBe('MessagesSquare');
    expect(historyEventIcon('response-submitted')).toBe('CircleCheckBig');
    expect(historyEventIcon('response-round-closed')).toBe('Lock');
    expect(historyEventIcon('acceptance-round-recalled')).toBe('Undo2');
    expect(historyEventIcon('acceptance-round-completed')).toBe('Lock');
    expect(historyEventIcon('review-logged')).toBe('History');
    expect(historyEventIcon('rework-risks-changed')).toBe('GitCompareArrows');
  });
});

describe('the participant history route (17.2-UI-SPEC §9)', () => {
  async function renderPage(history: AssessmentHistory, query: Record<string, string> = {}) {
    mocks.getAssessmentHistory.mockResolvedValue({ data: history, error: null });
    const page = await load<PageModule>(historyPagePath);
    return render(await page.default(props(query)));
  }

  it('titles the document History, and takes the not-found title for a refused or missing read', async () => {
    const page = await load<PageModule>(historyPagePath);
    await expect(page.generateMetadata(props())).resolves.toEqual({ title: 'History | IdamBox CSRM' });
    mocks.readReleasedAssessment.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });
    await expect(page.generateMetadata(props())).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('renders the header, the rounds newest first and each round’s events oldest first, with who, part and when', async () => {
    await renderPage(twoRounds);
    expect(screen.getByRole('heading', { level: 1, name: 'History' })).toBeInTheDocument();
    expect(screen.getByText('ASM-0042')).toBeInTheDocument();
    expect(screen.getByText('Customer portal')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the risk assessment' })).toHaveAttribute('href', '/app/assessments/assessment-1');
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();

    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['Acceptance round 2', 'Acceptance round 1']);

    const roundOneSection = screen.getByRole('region', { name: 'Acceptance round 1' });
    expect(within(roundOneSection).getByText('Returned')).toBeInTheDocument();
    const entries = within(roundOneSection).getAllByRole('listitem').map((item) => item.textContent ?? '');
    expect(entries[0]).toContain('Bob Doe submitted the final assessment, opening acceptance round 1.');
    expect(entries[1]).toContain('Riley Chen raised contest point 1 on R-002 · Treatment plan.');
    expect(entries[2]).toContain('Riley Chen sent the assessment back, closing acceptance round 1 as returned.');
    expect(entries[1]).toContain('Risk owner · ');
    expect(entries[0]).toContain('Security Analyst · ');

    const raised = within(roundOneSection).getAllByRole('listitem')[1]!;
    expect(within(raised).getByText('Riley Chen')).toHaveClass('font-medium');
    expect(within(raised).getByText('“No owner is named for the plan.”')).toBeInTheDocument();
    expect(within(raised).getByRole('link', { name: 'Point 1' })).toHaveAttribute('href', '/app/assessments/assessment-1#point-1');
    expect(within(roundOneSection).getByText('“Point 1 needs an owner.”')).toBeInTheDocument();

    const roundTwoSection = screen.getByRole('region', { name: 'Acceptance round 2' });
    const voided = within(roundTwoSection).getAllByRole('listitem')[1]!;
    expect(voided.textContent).toContain('Riley Chen’s decision on R-002 from round 1 was voided because the risk changed.');
    expect(voided.textContent).toContain('Recorded when round 2 opened · ');
    expect(within(voided).getByRole('link', { name: 'R-002' })).toHaveAttribute('href', '/app/assessments/assessment-1#risk-risk-2');

    /* U-02 (17.2-UI-SPEC Typography): every round number, point number and count in tabular-nums. */
    for (const heading of screen.getAllByRole('heading', { level: 2 })) expect(heading).toHaveClass('tabular-nums');
    expect(within(raised).getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Riley Chen raised contest point 1 on R-002 · Treatment plan.')).toHaveClass('tabular-nums');
    expect(within(raised).getByRole('link', { name: 'Point 1' }).closest('.tabular-nums')).not.toBeNull();
    expect(within(voided).getByText(/^Recorded when round 2 opened ·/)).toHaveClass('tabular-nums');
  });

  /* 17.2-PLAN-CHECK ruling 43 (WC-11's form): the raise's inline target label is isolated in bdi; the words are unchanged. */
  it('isolates the raised point’s inline target in bdi, keeping the sentence’s words', async () => {
    await renderPage(twoRounds);
    const raised = within(screen.getByRole('region', { name: 'Acceptance round 1' })).getAllByRole('listitem')[1]!;
    const line = within(raised).getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Riley Chen raised contest point 1 on R-002 · Treatment plan.');
    expect(within(line).getByText('R-002 · Treatment plan', { selector: 'bdi' })).toBeInTheDocument();
    expect(within(line).getByText('Riley Chen')).toHaveClass('font-medium');
  });

  /* WH-09: 17.2-UI-SPEC Typography, panel and history h2 at --text-heading-sm (16px over a 24px line), as the skeleton draws it. */
  it('sets each group’s h2 at text-heading-sm, the 24px line the loading skeleton’s group heading draws', async () => {
    await renderPage(twoRounds);
    for (const heading of screen.getAllByRole('heading', { level: 2 })) {
      expect(heading).toHaveClass('text-heading-sm');
      expect(heading).not.toHaveClass('text-heading-md');
    }
    const loading = await load<{ default: () => ReactElement }>('../../../app/(app)/app/assessments/[documentId]/history/loading');
    const { container } = render(loading.default());
    for (const group of container.querySelectorAll('[data-skeleton-part="group"]')) expect(group.firstElementChild).toHaveClass('h-6');
  });

  it('renders quoted text as plain text, never as markup', async () => {
    await renderPage({ windows: [{ ...roundOne, events: [event('contest-point-raised', { pointNumber: 1, targetLabel: null, text: '<b>bold</b> **not markdown**' })] }], earlierWindowCount: 0 });
    expect(screen.getByText('“<b>bold</b> **not markdown**”')).toBeInTheDocument();
    expect(document.querySelector('main b, b')).toBeNull();
  });

  it('reads the history with the address’s closed values only', async () => {
    await renderPage(twoRounds, { rounds: 'all', show: 'contest-points' });
    expect(mocks.getAssessmentHistory).toHaveBeenLastCalledWith('assessment-1', { rounds: 'all', show: 'contest-points' });
    await renderPage(twoRounds, { rounds: 'many', show: 'nonsense' });
    expect(mocks.getAssessmentHistory).toHaveBeenLastCalledWith('assessment-1', {});
  });

  it('renders the in-shell not-found on a 404 from the history read', async () => {
    mocks.getAssessmentHistory.mockResolvedValue({ data: null, error: { status: 404, message: 'Not Found' } });
    const page = await load<PageModule>(historyPagePath);
    await expect(page.default(props())).rejects.toThrow('NEXT_NOT_FOUND');
  });

  /* WH-11: a refused history read can never succeed on a retry, so it reads as the detail read's refusal does. */
  it('renders the in-shell not-found on a 403 from the history read, never Try again', async () => {
    mocks.getAssessmentHistory.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });
    const page = await load<PageModule>(historyPagePath);
    await expect(page.default(props())).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('renders the in-shell not-found when the assessment read is missing or refused (Maya, a former participant)', async () => {
    mocks.readReleasedAssessment.mockResolvedValue({ data: null, error: { status: 404, message: 'Not Found' } });
    const page = await load<PageModule>(historyPagePath);
    await expect(page.default(props())).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.getAssessmentHistory).not.toHaveBeenCalled();
  });

  it('renders the error state with Try again on any other failure', async () => {
    mocks.getAssessmentHistory.mockResolvedValue({ data: null, error: { status: 500, message: 'raw internal detail' } });
    const page = await load<PageModule>(historyPagePath);
    render(await page.default(props({ show: 'contest-points' })));
    expect(screen.getByRole('heading', { name: 'We couldn’t load the history' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/app/assessments/assessment-1/history?show=contest-points');
    expect(screen.queryByText('raw internal detail')).toBeNull();
  });

  it('renders No history yet before any round, with no action', async () => {
    await renderPage({ windows: [], earlierWindowCount: 0 });
    expect(screen.getByRole('heading', { name: 'No history yet' })).toBeInTheDocument();
    expect(screen.getByText('Events show here once the assessment is released for response or submitted for acceptance.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Clear filters' })).toBeNull();
  });

  it('shows no analyst-only event or between-rounds group to a participant (D-15)', async () => {
    const between: HistoryWindow = {
      kind: 'between',
      round: { kind: 'acceptance', number: 1, outcome: 'returned', openedAt: AT, closedAt: LATER },
      between: { fromRoundNumber: 1, toRoundNumber: 2 },
      events: [event('rework-risks-changed', { actorName: null, parts: [], changedRisks: [{ riskId: 'risk-2', riskNumber: 'R-002' }] })],
    };
    await renderPage({ windows: [{ ...roundTwo, events: [...roundTwo.events, event('review-logged', { actorName: 'Bob Doe', parts: ['security-analyst'], roundNumber: null, reviewAction: 'reviewed', riskId: null, riskNumber: null })] }, between, roundOne], earlierWindowCount: 0 });
    expect(screen.queryByText(/marked the assessment reviewed/)).toBeNull();
    expect(screen.queryByText(/^After (response|acceptance) round/)).toBeNull();
    expect(screen.queryByText(/changed after (response|acceptance) round/)).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Acceptance round 2', 'Acceptance round 1']);
  });

  /* 17.2-PLAN-CHECK ruling 23: a returned round reads as returned in the history, named and nameless. */
  it('reads a returned round as returned, with its badge, dates and the sender’s nameless sentence', async () => {
    await renderPage({ windows: [{ ...roundOne, events: [event('acceptance-round-returned', { actorName: '', message: null })] }], earlierWindowCount: 0 });
    const section = screen.getByRole('region', { name: 'Acceptance round 1' });
    expect(within(section).getByText('Returned')).toBeInTheDocument();
    expect(section.textContent).toContain('The assessment was sent back, closing acceptance round 1 as returned.');
    expect(section.textContent).toMatch(/ to /);
    expect(section.textContent).not.toContain('Open since');
  });
});

describe('the participant page’s History link (D-23; 17.2-UI-SPEC §9)', () => {
  async function headerActionOf(stage: 'awaiting-acceptance' | 'released'): Promise<ReactNode> {
    const assessment = { ...participantDetail, stage };
    mocks.loadRequestorReleasedAssessment.mockResolvedValue({ state: 'populated', assessment, risks: [], controlsByRisk: {} });
    mocks.loadParticipantResponse.mockResolvedValue({ state: 'none' });
    mocks.participantContestPoints.mockResolvedValue(null);
    const page = await load<PageModule>(participantPagePath);
    const element = await page.default(props());
    return (stage === 'released' ? element.props.headerAction : element.props.historyLink) as ReactNode;
  }

  it.each(['awaiting-acceptance', 'released'] as const)('links History to the participant history route (%s)', async (stage) => {
    render(<>{await headerActionOf(stage)}</>);
    expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute('href', '/app/assessments/assessment-1/history');
    expect(screen.queryAllByRole('link', { name: 'Print report' })).toHaveLength(stage === 'released' ? 1 : 0);
  });
});

/* ---- Task 2: the analyst's history, the filters, paging, density, print and states (D-15, D-24; F-W6) ---- */

const analystDetail = {
  actor: 'analyst' as const,
  documentId: 'assessment-1',
  assessmentNumber: 'ASM-0042',
  stage: 'awaiting-acceptance' as const,
  assessmentRequest: { documentId: 'request-1', requestNumber: 'RAR-2026-0042', title: 'Customer portal', requestStatus: 'in-review' },
};

const betweenOneAndTwo: HistoryWindow = {
  kind: 'between',
  round: { kind: 'acceptance', number: 1, outcome: 'returned', openedAt: AT, closedAt: LATER },
  between: { fromRoundNumber: 1, toRoundNumber: 2 },
  events: [
    event('contest-point-answered', { actorName: 'Bob Doe', parts: ['security-analyst'], pointNumber: 1, targetLabel: 'R-002 · Treatment plan', text: 'Changed the plan.', answerOutcome: 'changed' }),
    event('review-logged', { actorName: 'Bob Doe', parts: ['security-analyst'], roundNumber: null, reviewAction: 'reviewed', riskId: null, riskNumber: null }),
    event('review-logged', { actorName: ' ', parts: ['security-analyst'], roundNumber: null, reviewAction: 'reviewed', riskId: null, riskNumber: null }),
    event('rework-risks-changed', { actorName: null, parts: [], changedRisks: [{ riskId: 'risk-2', riskNumber: 'R-002' }] }),
  ],
};
const analystHistory: AssessmentHistory = { windows: [roundTwo, betweenOneAndTwo, roundOne], earlierWindowCount: 0 };

describe('the analyst history route (17.2-UI-SPEC §9)', () => {
  beforeEach(() => {
    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    mocks.getAnalystAssessment.mockResolvedValue({ data: analystDetail, error: null });
  });

  async function renderAnalystPage(history: AssessmentHistory, query: Record<string, string> = {}) {
    mocks.getAssessmentHistory.mockResolvedValue({ data: history, error: null });
    const page = await load<PageModule>(analystHistoryPagePath);
    return render(await page.default(props(query)));
  }

  it('titles the document History and renders the header with the way back to the analyst page', async () => {
    const page = await load<PageModule>(analystHistoryPagePath);
    await expect(page.generateMetadata(props())).resolves.toEqual({ title: 'History | IdamBox CSRM' });
    await renderAnalystPage(analystHistory);
    expect(screen.getByRole('heading', { level: 1, name: 'History' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the risk assessment' })).toHaveAttribute('href', '/app/review/assessments/assessment-1');
  });

  /* 18-17 (ruling 18; D-06): the analyst's risk links open the risk's sheet on the Risks route; the participant's stay on the card. */
  it('links an event’s risk to its detail sheet on the Risks route, through riskSheetHref', async () => {
    await renderAnalystPage(analystHistory);
    const roundTwoSection = screen.getByRole('region', { name: 'Acceptance round 2' });
    const voided = within(roundTwoSection).getAllByRole('listitem')[1]!;
    expect(within(voided).getByRole('link', { name: 'R-002' })).toHaveAttribute('href', '/app/review/assessments/assessment-1/risks?risk=R-002');
    expect(within(voided).getByRole('link', { name: 'R-002' }).getAttribute('href')).not.toContain('#');
  });

  /* 17.2-UI-SPEC pilot amendment 8 (R4): the group between rounds is named by the round it follows. */
  it('shows the group after acceptance round 1 with the changed answer, the review log and the rework row linking each risk’s history', async () => {
    await renderAnalystPage(analystHistory);
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Acceptance round 2', 'After acceptance round 1', 'Acceptance round 1']);
    const between = screen.getByRole('region', { name: 'After acceptance round 1' });
    expect(between.textContent).toContain('Bob Doe answered contest point 1: Changed.');
    expect(between.textContent).toContain('Bob Doe marked the assessment reviewed.');
    expect(between.textContent).toContain('The assessment was marked reviewed.');
    expect(between.textContent).toContain('1 risk changed after acceptance round 1:');
    expect(within(between).getByRole('button', { name: 'R-002' })).toHaveAttribute('aria-haspopup', 'dialog');
    expect(within(between).getByRole('link', { name: 'Point 1' })).toHaveAttribute('href', '/app/review/assessments/assessment-1#point-1');
    expect(document.body.textContent).not.toMatch(/Between rounds|changed between rounds/);
  });

  /* WH-06: after response round 1 the next round is acceptance round 1, so no group may name a round 2 that never was. */
  it('names the group after a response round from that round, never Between rounds 1 and 2', async () => {
    const responseRoundOne: HistoryWindow = {
      kind: 'round',
      round: { kind: 'response', number: 1, outcome: null, openedAt: AT, closedAt: LATER },
      between: null,
      events: [event('response-round-opened', { actorName: 'Bob Doe', parts: ['security-analyst'] }), event('response-round-closed', { actorName: 'Bob Doe', parts: ['security-analyst'], at: LATER })],
    };
    const afterResponseOne: HistoryWindow = {
      kind: 'between',
      round: responseRoundOne.round,
      between: { fromRoundNumber: 1, toRoundNumber: 2 },
      events: [
        event('review-logged', { actorName: 'Bob Doe', parts: ['security-analyst'], roundNumber: null, reviewAction: 'reviewed', riskId: null, riskNumber: null, at: LATER }),
        event('rework-risks-changed', { actorName: null, parts: [], at: LATER, changedRisks: [{ riskId: 'risk-2', riskNumber: 'R-002' }, { riskId: 'risk-3', riskNumber: 'R-003' }] }),
      ],
    };
    const acceptanceRoundOne: HistoryWindow = {
      kind: 'round',
      round: { kind: 'acceptance', number: 1, outcome: null, openedAt: LATER, closedAt: null },
      between: null,
      events: [event('acceptance-round-opened', { actorName: 'Bob Doe', parts: ['security-analyst'], at: LATER, message: null })],
    };
    await renderAnalystPage({ windows: [acceptanceRoundOne, afterResponseOne, responseRoundOne], earlierWindowCount: 0 });
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Acceptance round 1', 'After response round 1', 'Response round 1']);
    const after = screen.getByRole('region', { name: 'After response round 1' });
    expect(after.textContent).toContain('2 risks changed after response round 1:');
    expect(screen.queryByRole('heading', { level: 2, name: 'Between rounds 1 and 2' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Between rounds|changed between rounds|round 2/);
  });

  it('renders the in-shell not-found for a reader without the review capability, before any read', async () => {
    mocks.canViewerReviewAssessments.mockResolvedValue(false);
    const page = await load<PageModule>(analystHistoryPagePath);
    await expect(page.default(props())).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.getAnalystAssessment).not.toHaveBeenCalled();
  });

  it('renders the in-shell not-found on a 404 or a 403 (WH-11) and the error state on another failure', async () => {
    mocks.getAssessmentHistory.mockResolvedValue({ data: null, error: { status: 404, message: 'Not Found' } });
    const page = await load<PageModule>(analystHistoryPagePath);
    await expect(page.default(props())).rejects.toThrow('NEXT_NOT_FOUND');
    mocks.getAssessmentHistory.mockResolvedValue({ data: null, error: { status: 403, message: 'Forbidden' } });
    await expect(page.default(props())).rejects.toThrow('NEXT_NOT_FOUND');
    mocks.getAssessmentHistory.mockResolvedValue({ data: null, error: { status: 503, message: 'Unavailable' } });
    render(await page.default(props()));
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', '/app/review/assessments/assessment-1/history');
  });

  it('shows the participant route none of the analyst extras for the same data', async () => {
    mocks.getAssessmentHistory.mockResolvedValue({ data: analystHistory, error: null });
    const page = await load<PageModule>(historyPagePath);
    render(await page.default(props()));
    expect(screen.queryByText(/^After (response|acceptance) round/)).toBeNull();
    expect(screen.queryByText(/marked the assessment reviewed/)).toBeNull();
    expect(screen.queryByText(/changed after (response|acceptance) round/)).toBeNull();
  });
});

describe('the history’s filters, paging, density and print (§9; F-W6)', () => {
  async function renderHistory(history: AssessmentHistory, query: Record<string, string> = {}) {
    mocks.getAssessmentHistory.mockResolvedValue({ data: history, error: null });
    const page = await load<PageModule>(historyPagePath);
    return render(await page.default(props(query)));
  }

  it('writes Show to the address with router.replace, keeping rounds, and stacks the group below 768px', async () => {
    await renderHistory(twoRounds, { rounds: 'all' });
    const group = screen.getByRole('radiogroup', { name: 'Show' });
    expect(within(group).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Everything', 'Contest points', 'Decisions and rounds']);
    expect(group).toHaveClass('grid-flow-row');
    fireEvent.click(within(group).getByRole('radio', { name: 'Contest points' }));
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/assessment-1/history?rounds=all&show=contest-points', { scroll: false });
  });

  /* WH-03: a search-param navigation keeps the page's client state, so Show must follow the address it renders. */
  it('checks the Show option the address holds after Clear filters, back and forward', async () => {
    const page = await load<PageModule>(historyPagePath);
    mocks.getAssessmentHistory.mockResolvedValue({ data: twoRounds, error: null });
    const checked = () => within(screen.getByRole('radiogroup', { name: 'Show' })).getAllByRole('radio').filter((radio) => radio.getAttribute('aria-checked') === 'true').map((radio) => radio.textContent);
    const { rerender } = render(await page.default(props({ show: 'contest-points' })));
    expect(checked()).toEqual(['Contest points']);
    rerender(await page.default(props({})));
    expect(checked()).toEqual(['Everything']);
    rerender(await page.default(props({ show: 'decisions-and-rounds' })));
    expect(checked()).toEqual(['Decisions and rounds']);
  });

  /* WH-04: the groups are numbered from the newest, so a group keeps its id when earlier ones load. */
  it('pages the earlier rounds with the query before the fragment, and lands on the first new heading', async () => {
    const view = await renderHistory({ ...twoRounds, earlierWindowCount: 1 });
    const href = screen.getByRole('link', { name: 'Show earlier rounds (1)' }).getAttribute('href') ?? '';
    expect(href).toBe('/app/assessments/assessment-1/history?rounds=all#round-3');
    /* U-02 (17.2-UI-SPEC Typography): the earlier rounds' count in tabular-nums. */
    expect(screen.getByRole('link', { name: 'Show earlier rounds (1)' })).toHaveClass('tabular-nums');
    expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 2' })).toHaveAttribute('id', 'round-1');
    expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 1' })).toHaveAttribute('id', 'round-2');
    view.unmount();

    const roundZero: HistoryWindow = { ...roundOne, round: { ...roundOne.round, number: 1, outcome: 'recalled' }, events: [event('acceptance-round-recalled', { roundNumber: 1 })] };
    const renumbered: HistoryWindow = { ...roundOne, round: { ...roundOne.round, number: 2 }, events: roundOne.events.map((entry) => ({ ...entry, roundNumber: 2 })) };
    const latest: HistoryWindow = { ...roundTwo, round: { ...roundTwo.round, number: 3 } };
    window.location.hash = href.slice(href.indexOf('#'));
    try {
      await renderHistory({ windows: [latest, renumbered, roundZero], earlierWindowCount: 0 }, { rounds: 'all' });
      expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 3' })).toHaveAttribute('id', 'round-1');
      expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 1' })).toHaveFocus();
    } finally {
      window.location.hash = '';
    }
  });

  /* WH-04: an analyst's read holds round views and the groups between them, so the first new group may be one between rounds. */
  it('lands the analyst on the first new group, a group between rounds included, and keeps the shown groups’ ids', async () => {
    mocks.canViewerReviewAssessments.mockResolvedValue(true);
    mocks.getAnalystAssessment.mockResolvedValue({ data: analystDetail, error: null });
    const acceptance = (number: number, closed: boolean): HistoryWindow => ({
      kind: 'round',
      round: { kind: 'acceptance', number, outcome: closed ? 'returned' : null, openedAt: AT, closedAt: closed ? LATER : null },
      between: null,
      events: [event('acceptance-round-opened', { actorName: 'Bob Doe', parts: ['security-analyst'], roundNumber: number, message: null })],
    });
    const after = (number: number): HistoryWindow => ({
      kind: 'between',
      round: acceptance(number, true).round,
      between: { fromRoundNumber: number, toRoundNumber: number + 1 },
      events: [event('review-logged', { actorName: 'Bob Doe', parts: ['security-analyst'], roundNumber: null, reviewAction: 'reviewed', riskId: null, riskNumber: null, at: LATER })],
    });
    const renderAnalyst = async (history: AssessmentHistory, query: Record<string, string> = {}) => {
      mocks.getAssessmentHistory.mockResolvedValue({ data: history, error: null });
      const page = await load<PageModule>(analystHistoryPagePath);
      return render(await page.default(props(query)));
    };

    const view = await renderAnalyst({ windows: [acceptance(3, false), after(2), acceptance(2, true)], earlierWindowCount: 1 });
    const href = screen.getByRole('link', { name: 'Show earlier rounds (1)' }).getAttribute('href') ?? '';
    expect(href).toBe('/app/review/assessments/assessment-1/history?rounds=all#round-4');
    const idsOf = () => Object.fromEntries(screen.getAllByRole('heading', { level: 2 }).map((heading) => [heading.textContent, heading.id]));
    const before = idsOf();
    view.unmount();

    window.location.hash = href.slice(href.indexOf('#'));
    try {
      await renderAnalyst({ windows: [acceptance(3, false), after(2), acceptance(2, true), after(1), acceptance(1, true)], earlierWindowCount: 0 }, { rounds: 'all' });
      expect(screen.getByRole('heading', { level: 2, name: 'After acceptance round 1' })).toHaveFocus();
      expect(idsOf()).toMatchObject(before);
    } finally {
      window.location.hash = '';
    }
  });

  /* WH-04: a filter can leave the named group with no event, so the landing falls back to the next older group shown. */
  it('lands on the next older group shown when a filter left the named one empty', async () => {
    const empty: HistoryWindow = { ...roundOne, round: { ...roundOne.round, number: 2 }, events: [] };
    const oldest: HistoryWindow = { ...roundOne, events: [event('contest-point-raised', { pointNumber: 1, targetLabel: null, text: 'Why?' })] };
    window.location.hash = '#round-2';
    try {
      const latest: HistoryWindow = { ...roundTwo, round: { ...roundTwo.round, number: 3 }, events: [event('contest-point-raised', { pointNumber: 2, roundNumber: 3, targetLabel: null, text: 'And this?' })] };
      await renderHistory({ windows: [latest, empty, oldest], earlierWindowCount: 0 }, { rounds: 'all', show: 'contest-points' });
      expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 3' })).toHaveAttribute('id', 'round-1');
      expect(screen.queryByRole('heading', { level: 2, name: 'Acceptance round 2' })).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 1' })).toHaveAttribute('id', 'round-3');
      expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 1' })).toHaveFocus();
    } finally {
      window.location.hash = '';
    }
  });

  it('moves focus to the round heading the fragment names', async () => {
    window.location.hash = '#round-1';
    try {
      await renderHistory({ windows: [roundOne], earlierWindowCount: 0 }, { rounds: 'all' });
      expect(screen.getByRole('heading', { level: 2, name: 'Acceptance round 1' })).toHaveFocus();
    } finally {
      window.location.hash = '';
    }
  });

  it('shows the filtered empty state with Clear filters', async () => {
    await renderHistory({ windows: [], earlierWindowCount: 0 }, { show: 'decisions-and-rounds', rounds: 'all' });
    expect(screen.getByRole('heading', { name: 'No events match these filters' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/app/assessments/assessment-1/history?rounds=all');
    expect(screen.queryByRole('link', { name: /^Show earlier rounds/ })).toBeNull();
  });

  /* WH-05: the newest rounds may hold nothing the filter shows while an earlier one does, so the way to it stays. */
  it('keeps Show earlier rounds under the filtered empty state while earlier rounds are left out', async () => {
    const roundTwoEmpty: HistoryWindow = { ...roundOne, round: { ...roundOne.round, number: 2, outcome: 'recalled' }, events: [] };
    const roundThreeEmpty: HistoryWindow = { ...roundTwo, round: { ...roundTwo.round, number: 3 }, events: [] };
    await renderHistory({ windows: [roundThreeEmpty, roundTwoEmpty], earlierWindowCount: 1 }, { show: 'contest-points' });
    expect(screen.getByRole('heading', { name: 'No events match these filters' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/app/assessments/assessment-1/history');
    expect(screen.getByRole('link', { name: 'Show earlier rounds (1)' })).toHaveAttribute('href', '/app/assessments/assessment-1/history?rounds=all&show=contest-points#round-3');
  });

  it('clamps a long answer to four lines with Show full text, and compact density collapses it behind Show text', async () => {
    window.localStorage.removeItem('csrm:assessment-history-density');
    const long = 'A'.repeat(3_000);
    await renderHistory({ windows: [{ ...roundOne, events: [event('contest-point-answered', { actorName: 'Bob Doe', parts: ['security-analyst'], pointNumber: 1, targetLabel: null, text: long, answerOutcome: 'kept' })] }], earlierWindowCount: 0 });
    const quote = screen.getByText(`“${long}”`);
    expect(quote).toHaveClass('line-clamp-4');
    fireEvent.click(screen.getByRole('button', { name: 'Show full text' }));
    expect(quote).not.toHaveClass('line-clamp-4');

    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Density' })).getByRole('radio', { name: 'Compact' }));
    expect(screen.getByRole('button', { name: 'Show text' })).toBeInTheDocument();
    expect(screen.getByText(`“${long}”`)).toHaveClass('hidden', 'print:block');
    expect(window.localStorage.getItem('csrm:assessment-history-density')).toBe('compact');
    fireEvent.click(screen.getByRole('button', { name: 'Show text' }));
    expect(screen.getByText(`“${long}”`)).not.toHaveClass('hidden');
    window.localStorage.removeItem('csrm:assessment-history-density');
  });

  it('Print loads every round first, then prints', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const { HistoryPrintButton } = await import('./history-controls');
    const { rerender } = render(<HistoryPrintButton allHref="/app/assessments/assessment-1/history?rounds=all" allShown={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(mocks.replace).toHaveBeenLastCalledWith('/app/assessments/assessment-1/history?rounds=all', { scroll: false });
    expect(print).not.toHaveBeenCalled();
    await act(async () => {
      rerender(<HistoryPrintButton allHref="/app/assessments/assessment-1/history?rounds=all" allShown />);
    });
    expect(print).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['the participant route', '../../../app/(app)/app/assessments/[documentId]/history/loading'],
    ['the analyst route', '../../../app/(app)/app/review/assessments/[documentId]/history/loading'],
  ])('%s’s loading state renders a header, a filter row and two groups of four entries', async (_route, path) => {
    const loading = await load<{ default: () => ReactElement }>(path);
    const { container } = render(loading.default());
    expect(container.querySelectorAll('[data-skeleton-part="header"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-skeleton-part="filters"]')).toHaveLength(1);
    const groups = container.querySelectorAll('[data-skeleton-part="group"]');
    expect(groups).toHaveLength(2);
    for (const group of groups) expect(group.querySelectorAll('[data-skeleton-part="entry"]')).toHaveLength(4);
  });
});
