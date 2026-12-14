import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { ChildCards } from '@/features/family/family-view';
import { getChildren } from '@/features/family/family-service';
import { UnavailableSection } from '@/features/shell/states';

export const dynamic = 'force-dynamic';

/** UI20-03: a Parent's linked children (FAM-01). Strapi decides which children these are. */
export default async function ChildrenPage() {
  const result = await getChildren();
  if (result.status === 'expired') redirect('/sign-in?reason=session-ended&returnTo=%2Fchildren');
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const header = <PageHeader title="My children" headingTabIndex={-1} />;
  if (result.status !== 'available') return <div className="grid min-w-0 gap-6">{header}
    <UnavailableSection announce="status" message="We couldn't load your children. Try again." action={<Link className="lms-inline-link" href="/children" prefetch={false}>Retry</Link>} /></div>;
  return <div className="grid min-w-0 gap-6">{header}<ChildCards family={result.data} /></div>;
}
