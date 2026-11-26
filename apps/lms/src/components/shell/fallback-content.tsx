import Link from 'next/link';
import type { ReactNode } from 'react';
import { PublicCard } from './public-frame';
import { PageHeader } from '@/components/page/page-header';

/*
 * UIX-03 (P10-11): branded fallback content for unknown URLs and application failures. It shows no exception text,
 * digest or stack, and gives one working next step.
 */
export function FallbackCard({ title, message, children }: { title: string; message: string; children: ReactNode }) {
  return <PublicCard labelledBy="fallback-title">
    <PageHeader title={title} headingId="fallback-title" headingTabIndex={-1} />
    <p className="lms-sign-in-lead">{message}</p>
    <div className="lms-recovery-actions">{children}</div>
  </PublicCard>;
}

export function NotFoundContent() {
  return <FallbackCard title="Page not found" message="We couldn't find that page. It may have moved, or the link may be incomplete.">
    <Link className="lms-inline-link" href="/sign-in">Go to sign in</Link>
  </FallbackCard>;
}

export function ApplicationErrorContent() {
  return <FallbackCard title="Something went wrong" message="IdamBox LMS couldn't show this page. Your saved work is kept. Sign in again to continue.">
    <Link className="lms-inline-link" href="/sign-in">Go to sign in</Link>
  </FallbackCard>;
}
