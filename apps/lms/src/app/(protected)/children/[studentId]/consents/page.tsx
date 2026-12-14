import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ConsentForm } from '@/features/family/consent-form';
import { childContext } from '@/features/family/family-page';
import { childHref } from '@/features/family/family-model';
import { getChildConsents } from '@/features/family/family-service';
import { ChildFrame, ChildUnavailable } from '@/features/family/family-view';
import { UnavailableSection } from '@/features/shell/states';

export const dynamic = 'force-dynamic';

/** UI20-10: a guardian's consents for one child (FAM-04); every change is kept in the learner's history. */
export default async function ChildConsentsPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const self = childHref(studentId, 'consents');
  const context = await childContext(studentId, self);
  if (context.status !== 'available') return <ChildUnavailable href={self} what="this child" />;
  const result = await getChildConsents(studentId);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  return <ChildFrame child={context.child} family={context.children} tab="consents">
    <h2 className="lms-section-title">Consents for {context.child.firstName}</h2>
    {result.status !== 'available'
      ? <UnavailableSection announce="status" message="We couldn't load these consents. Try again." action={<Link className="lms-inline-link" href={self} prefetch={false}>Retry</Link>} />
      : <ConsentForm key={result.data.map(row => row.updatedAt ?? '').join('|')} studentId={studentId} firstName={context.child.firstName} initial={result.data} />}
    <p><Link className="lms-inline-link inline-flex min-h-11 items-center" href="/enrol/privacy">How we use and keep your family&apos;s information</Link></p>
  </ChildFrame>;
}
