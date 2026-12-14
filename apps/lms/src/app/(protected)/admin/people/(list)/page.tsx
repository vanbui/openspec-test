import Link from 'next/link';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice, UnavailableSection } from '@/features/shell/states';
import { PeopleView } from '@/features/admin/people/people-view';
import { parsePeopleQuery, peopleHref } from '@/features/admin/people/query';
import { peopleService, peoplePermissions, peopleCampuses, checkPeopleSession } from '@/features/admin/people/page-data';
export default async function PeoplePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = parsePeopleQuery(await searchParams), back = peopleHref(query);
  const result = await peopleService().list(query); checkPeopleSession(result.status, back);
  if (result.status !== 'available') return <><PageHeader title="People" />{result.status === 'refused' ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." /> : <FailureNotice message="We couldn’t load people."><Link className="lms-inline-link" href={back}>Retry people</Link></FailureNotice>}</>;
  const [campuses, can] = await Promise.all([peopleCampuses(back), peoplePermissions()]);
  return <><PageHeader title="People" /><PeopleView query={query} page={result.data} campuses={campuses} can={can} selfEmail={can.selfEmail} /></>;
}
