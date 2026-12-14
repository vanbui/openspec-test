import type { WorkStatus } from '@/components/page/work-list';
import { testWindow, type ListedTest, type OwnTestState } from './test-schema';
import { centreDateText } from '@/lib/format';

/** The one personal-state presentation shared by tests, modules, the dashboard and To do (UI16-02). */
export type TestStateView = {
  personal: WorkStatus;
  /** Availability is separate from personal state; absent for a submitted test. */
  availability?: WorkStatus;
  href?: string;
  actionLabel?: string;
  note?: string;
  /** True when the Student still has something to do online or offline. */
  actionable: boolean;
};

export const offlineInstruction = 'Your Tutor will tell you how to complete this test.';

function scoreLabel(state: Extract<OwnTestState, { state: 'SUBMITTED' }>): string {
  return state.score === null ? 'Score unavailable' : `${Math.round(state.score * 100) / 100}%`;
}

/**
 * Submitted, then In progress, then Missed, then Not started, exactly as the server decided; the browser never infers
 * an attempt. Missed has no Start; an in-progress test resumes the same attempt even past its window; an offline test
 * is an instruction, never an online action; a submitted test has one destination, its result.
 */
export function testStateView(test: Pick<ListedTest, 'documentId' | 'deliveryMode' | 'startDate' | 'endDate' | 'ownAttempt'>, now: Date): TestStateView {
  const own = test.ownAttempt;
  const offline = test.deliveryMode !== 'ONLINE';
  if (!own) return { personal: { label: 'Test status unavailable', tone: 'warning' }, actionable: false, note: 'We couldn’t confirm your progress on this test.' };
  if (own.state === 'SUBMITTED') {
    return { personal: { label: 'Submitted', tone: 'info' }, availability: { label: scoreLabel(own), tone: 'neutral' },
      href: `/tests/${test.documentId}/result`, actionLabel: 'View result', actionable: false };
  }
  const window = testWindow(test, now);
  const availability: WorkStatus = offline ? { label: 'Offline' } : window === 'open' ? { label: 'Open', tone: 'success' }
    : window === 'upcoming' ? { label: test.startDate ? `Opens ${centreDateText(test.startDate) ?? ''}`.trim() : 'Upcoming', tone: 'info' } : { label: 'Closed' };
  if (own.state === 'IN_PROGRESS') {
    return { personal: { label: 'In progress', tone: 'warning' }, availability,
      ...(offline ? { note: offlineInstruction } : { href: `/tests/${test.documentId}`, actionLabel: 'Resume test' }), actionable: true };
  }
  if (own.state === 'MISSED') return { personal: { label: 'Missed', tone: 'warning' }, availability: { label: 'Closed' }, actionable: false };
  if (offline) return { personal: { label: 'Not started', tone: 'neutral' }, availability, note: offlineInstruction, actionable: true };
  if (window === 'closed') return { personal: { label: 'Not started', tone: 'neutral' }, availability, actionable: false };
  return { personal: { label: 'Not started', tone: 'neutral' }, availability, href: `/tests/${test.documentId}`,
    actionLabel: window === 'upcoming' ? 'View test' : 'Start test', actionable: true };
}
