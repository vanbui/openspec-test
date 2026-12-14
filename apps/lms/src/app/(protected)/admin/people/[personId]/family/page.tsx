import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice, UnavailableSection } from '@/features/shell/states';
import { FamilyView } from '@/features/admin/people/family-view';
import { peopleReturn, personHref } from '@/features/admin/people/query';
import { peopleService, familyPermissions, checkPeopleSession } from '@/features/admin/people/page-data';
export default async function FamilyPage({ params, searchParams }: { params: Promise<{ personId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ personId }, search] = await Promise.all([params, searchParams]), back = peopleReturn(search.return), href = personHref(personId, back, '/family');
  const result = await peopleService().family(personId); checkPeopleSession(result.status, href);
  if (result.status === 'not-found') notFound();
  const detail = result.status === 'available' ? await peopleService().detail(personId) : undefined;
  if (detail) checkPeopleSession(detail.status, href);
  const can = await familyPermissions();
  return <><PageHeader title={result.status === 'available' ? `Family for ${result.data.student.displayName}` : 'Family'} />
    {result.status === 'available' ? <FamilyView family={result.data} back={back} can={can} history={can.history} version={detail?.status === 'available' ? detail.data.learnerProfile?.updatedAt : undefined} />
      : result.status === 'refused' ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." />
        : <FailureNotice message="We couldn’t load family records."><Link className="lms-inline-link" href={href}>Retry family</Link></FailureNotice>}</>;
}
