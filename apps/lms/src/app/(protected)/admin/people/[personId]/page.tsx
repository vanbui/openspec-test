import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice, UnavailableSection } from '@/features/shell/states';
import { PersonView } from '@/features/admin/people/people-view';
import { peopleReturn, personHref } from '@/features/admin/people/query';
import { peopleService, peoplePermissions, familyPermissions, peopleCampuses, checkPeopleSession } from '@/features/admin/people/page-data';
export default async function PersonPage({ params, searchParams }: { params: Promise<{ personId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ personId }, search] = await Promise.all([params, searchParams]), back = peopleReturn(search.return);
  const result = await peopleService().detail(personId); checkPeopleSession(result.status, personHref(personId, back));
  if (result.status === 'not-found') notFound();
  return <><PageHeader title={result.status === 'available' ? result.data.displayName : 'Person'} />
    {result.status === 'available' ? <PersonView person={result.data} can={await peoplePermissions(result.data.email)} {...await familyPermissions()} back={back} campuses={await peopleCampuses(personHref(personId, back))} />
      : result.status === 'refused' ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." />
        : <FailureNotice message="We couldn’t load this person."><Link className="lms-inline-link" href={personHref(personId, back)}>Retry person</Link></FailureNotice>}</>;
}
