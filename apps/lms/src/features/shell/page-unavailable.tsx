import Link from 'next/link';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice } from './states';

/** The uniform refusal (QA-06): the same words whether the record is missing or not the reader's. */
export const PAGE_UNAVAILABLE = "This page isn't available.";

export function PageUnavailable({ action = 'dashboard' }: { action?: 'dashboard' | 'classes' }) {
  return <section className="grid gap-6">
    <PageHeader title="Page unavailable" headingTabIndex={-1} />
    <FailureNotice announce="none" message={PAGE_UNAVAILABLE}>
      {action === 'classes'
        ? <Link className="lms-inline-link" href="/classes">View my classes</Link>
        : <Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link>}
    </FailureNotice>
  </section>;
}
