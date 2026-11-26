import Link from 'next/link';
import { examLinkStates, type ExamLinkStateKind } from './exam-schema';
import { PageHeader } from '@/components/page/page-header';

/**
 * UIX-03 exam-link outcomes under the uniform-refusal contract (P10-13..P10-16). A fresh visit cannot tell expired,
 * closed or used links apart, because Strapi answers every unusable token the same way, so they share the neutral
 * "can't be used" state. A malformed link is caught before any request. There is no Retry on a terminal state; the
 * optional sign-in link leaves the exam flow and is never needed to take a test.
 */
export function ExamLinkState({ kind }: { kind: ExamLinkStateKind }) {
  const state = examLinkStates[kind];
  return <section aria-labelledby="exam-state-title" className="lms-public-card lms-exam-state">
    <PageHeader title={state.title} headingId="exam-state-title" headingTabIndex={-1} />
    <p className="lms-sign-in-lead">{state.body}</p>
    <div className="lms-recovery-actions"><Link className="lms-inline-link" href="/sign-in">Go to sign in</Link></div>
  </section>;
}
