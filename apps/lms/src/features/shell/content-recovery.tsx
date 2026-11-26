import Link from 'next/link';
import { CircleAlert } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { StatePanel, type SectionRetry } from './state-panel';
import { canRetryFailure, type Failure } from './result';
import { PageHeader } from '@/components/page/page-header';

/**
 * P10-05..P10-08: one honest next step for a content page that cannot show its record.
 * Missing context and deterministic refusals link back to classes; only transient failures offer Retry.
 */
export type ContentOutcome =
  | { kind: 'missing-context' }
  | { kind: 'for-students'; action?: { label: string; href: string } }
  | { kind: 'failure'; failure: Failure };

export function ContentRecovery({ noun, outcome, retry, retryLabel, signInHref }: {
  /** Lower-case item name, e.g. "material". */
  noun: string; outcome: ContentOutcome; retry: SectionRetry; retryLabel: string; signInHref: string;
}) {
  const title = `${noun.charAt(0).toUpperCase()}${noun.slice(1)} unavailable`;
  const classes = <Link href="/classes" className="lms-inline-link">View my classes</Link>;
  if (outcome.kind === 'missing-context') {
    return <RecoveryPanel title="Open this from your class" message={`This link is missing its class, so the ${noun} can't be shown. Open it from your class page instead.`}>{classes}</RecoveryPanel>;
  }
  if (outcome.kind === 'for-students') {
    return <RecoveryPanel title={title} message={`This ${noun} opens for Students from their class page.`}>
      {outcome.action ? <Link href={outcome.action.href} className="lms-inline-link">{outcome.action.label}</Link> : classes}
    </RecoveryPanel>;
  }
  const { failure } = outcome;
  if (failure.status === 'expired') {
    return <RecoveryPanel title={title} message="Your session has ended. Sign in again to continue."><Link href={signInHref} className="lms-inline-link">Sign in again</Link></RecoveryPanel>;
  }
  if (canRetryFailure(failure)) {
    return <StatePanel title={title} message={`We couldn't load this ${noun}. Please try again.`} retry={retry} retryLabel={retryLabel}
      rateLimited={failure.status === 'rate-limited'} retryAt={failure.status === 'rate-limited' ? failure.retryAt : undefined}>{classes}</StatePanel>;
  }
  return <RecoveryPanel title={title} message={`This ${noun} isn't available. Return to your classes to find work you can open.`}>{classes}</RecoveryPanel>;
}

function RecoveryPanel({ title, message, children }: { title: string; message: string; children: React.ReactNode }) {
  return <section className="grid gap-4">
    <PageHeader title={title} headingTabIndex={-1} />
    <Alert tone="warning"><CircleAlert className="lms-state-icon" aria-hidden="true" /><p>{message}</p></Alert>
    <div className="lms-recovery-actions">{children}</div>
  </section>;
}
