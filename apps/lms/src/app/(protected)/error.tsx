'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CircleAlert, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SignOutControl } from '@/components/shell/account-menu';
import { PageHeader } from '@/components/page/page-header';
import { LiveMessage } from '@/features/shell/states';
import { Alert } from '@/components/ui/alert';

export function AccessRecovery({ refused = false, retryAt, rateLimited = false, dashboardAllowed = false }: { refused?: boolean; retryAt?: number; rateLimited?: boolean; dashboardAllowed?: boolean }) {
  const router = useRouter();
  const [permitted, setPermitted] = useState(retryAt === undefined || Date.now() >= retryAt);
  const [time, setTime] = useState('');
  useEffect(() => {
    if (retryAt === undefined) return;
    setPermitted(Date.now() >= retryAt);
    setTime(new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short' }).format(retryAt));
    const timer = window.setInterval(() => { if (Date.now() >= retryAt) { setPermitted(true); window.clearInterval(timer); } }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  return <Alert tone="error">
    <CircleAlert className="lms-state-icon" aria-hidden="true" />
    {refused ? <><PageHeader title="Access unavailable" /><p>Your account does not have access to this page. If you expected access, contact your learning centre.</p></>
      : <p>{rateLimited ? retryAt === undefined ? 'Please wait a moment, then try again.' : 'Please wait before trying again.' : 'We couldn’t check your LMS access. Please try again.'}</p>}
    {retryAt !== undefined && !permitted && <LiveMessage>Try again after {time || new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(retryAt) + ' UTC'}</LiveMessage>}
    <div className="lms-recovery-actions">{refused && dashboardAllowed && <Link className="lms-inline-link" href="/dashboard">Return to dashboard</Link>}{!refused && permitted && <Button variant="outline" onClick={() => router.refresh()}>{rateLimited ? 'Retry page' : 'Retry access'}</Button>}<SignOutControl /></div>
  </Alert>;
}

export function MembershipNotice() {
  const router = useRouter();
  return <section className="lms-membership-notice" role="status"><Info className="lms-state-icon" aria-hidden="true" /><p>We couldn’t check your enrolment. Some navigation is unavailable.</p><Button variant="outline" onClick={() => router.refresh()}>Retry enrolment check</Button></section>;
}

export default function ProtectedError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <Alert tone="error"><CircleAlert className="lms-state-icon" aria-hidden="true" /><p>We couldn’t load this page. Please try again.</p><Button variant="outline" onClick={reset}>Retry page</Button></Alert>;
}
