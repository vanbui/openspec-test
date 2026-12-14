import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice, UnavailableSection } from '@/features/shell/states';
import { ProfileForm } from '@/features/admin/people/profile-form';
import { peopleReturn, personHref } from '@/features/admin/people/query';
import { peopleService, peoplePermissions, peopleCampuses, checkPeopleSession } from '@/features/admin/people/page-data';
export default async function EditPersonPage({ params, searchParams }: { params: Promise<{ personId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ personId }, search] = await Promise.all([params, searchParams]), back = peopleReturn(search.return), path = personHref(personId, back, '/edit');
  const result = await peopleService().detail(personId); checkPeopleSession(result.status, path);
  if (result.status === 'not-found') notFound();
  if (result.status !== 'available') return <><PageHeader title="Edit learner profile" />{result.status === 'refused' ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." /> : <FailureNotice message="We couldn’t load this learner profile."><Link className="lms-inline-link" href={path}>Retry learner profile</Link></FailureNotice>}</>;
  const can = await peoplePermissions(result.data.email);
  return <><PageHeader title="Edit learner profile" />{!can.profile ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." />
    : <ProfileForm person={result.data} campuses={await peopleCampuses(path)} back={back} self={can.self} />}</>;
}
