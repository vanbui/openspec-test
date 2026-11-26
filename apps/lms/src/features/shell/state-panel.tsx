'use client';

import { useEffect, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import Link from 'next/link';
import { SignOutControl } from '@/components/shell/account-menu';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/page/page-header';
import { formatRetryTime } from './result';

export { EmptyState, ExpiredState, FailureNotice, LiveMessage, LoadingState, UnavailableSection, type StateAnnouncement } from './states';

export type SectionRetry = () => Promise<ReactNode>;
const subscribe = () => () => {};
const loadingMessages: Record<string, string> = {
  'Retry learner details': 'Loading learner details…',
  'Retry classes': 'Loading classes…',
  'Retry homework': 'Loading homework…',
  'Retry class access': 'Loading class access…',
};

/** A section refusal keeps the page's sole h1 and reuses the shell's sign-out recovery. */
export function SectionRefusal({ dashboardAllowed }: { dashboardAllowed: boolean }) {
  return <Alert tone="warning">
    <CircleAlert className="lms-state-icon" aria-hidden="true" />
    <h3 className="lms-section-title">Access unavailable</h3>
    <p>Your account does not have access to this page. If you expected access, contact your learning centre.</p>
    <div className="lms-recovery-actions">{dashboardAllowed && <Link className="lms-inline-link" href="/dashboard">Return to dashboard</Link>}<SignOutControl /></div>
  </Alert>;
}

/** Only the failed section is replaced. Time passing never issues a request. */
export function StatePanel({ message, retryLabel, retry, rateLimited = false, retryAt, title, children }: {
  message: string; retryLabel: string; retry: SectionRetry; rateLimited?: boolean; retryAt?: number; title?: string; children?: ReactNode;
}) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [replacement, setReplacement] = useState<ReactNode>();
  const [pending, startTransition] = useTransition();
  const [permitted, setPermitted] = useState(retryAt === undefined);
  const [time, setTime] = useState(retryAt === undefined ? '' : formatRetryTime(retryAt));
  useEffect(() => {
    if (retryAt === undefined) { setPermitted(true); return; }
    setTime(new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short' }).format(retryAt));
    setPermitted(Date.now() >= retryAt);
    const timer = window.setInterval(() => {
      if (Date.now() >= retryAt) { setPermitted(true); window.clearInterval(timer); }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  if (replacement !== undefined) return replacement;
  return <div aria-busy={pending}>
    {title && <PageHeader title={title} />}
    {pending && <p role="status" aria-live="polite">{loadingMessages[retryLabel] ?? 'Loading page…'}</p>}
    <Alert tone={rateLimited ? 'warning' : 'error'}>
      <CircleAlert className="lms-state-icon" aria-hidden="true" />
      <p>{rateLimited ? retryAt === undefined ? 'Please wait a moment, then try again.' : 'Please wait before trying again.' : message}</p>
      {!permitted && <p role="status">Try again after {time}</p>}
      {permitted && <Button variant="outline" disabled={!ready || pending} onClick={() => startTransition(async () => {
        try { setReplacement(await retry()); } catch { /* Keep this safe recovery available after transport failure. */ }
      })}>{rateLimited ? 'Retry page' : retryLabel}</Button>}
    </Alert>
    {children}
  </div>;
}

