import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice, UnavailableSection } from '@/features/shell/states';
import { learnerName } from '@/features/admin/enrolments/model';
import { getEnrolmentDetail } from '@/features/admin/enrolments/page-data';
import { returnHref } from '@/features/admin/enrolments/query';
import { EnrolmentDetailView } from '@/features/admin/enrolments/view';

type Props = { params: Promise<{ enrolmentId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export default async function AdminEnrolmentPage({ params, searchParams }: Props) {
  const [{ enrolmentId }, search] = await Promise.all([params, searchParams]);
  const back = returnHref(search.return);
  const result = await getEnrolmentDetail(enrolmentId, typeof search.timetableDate === 'string' ? search.timetableDate : undefined);
  // Invalid, foreign or unknown records share the 404: no existence or eligibility is disclosed.
  if (result.status === 'not-found') notFound();
  if (result.status === 'available') return <>
    <PageHeader title={learnerName(result.data.enrolment)} headingTabIndex={-1} />
    <EnrolmentDetailView enrolment={result.data.enrolment} classes={result.data.classes} references={result.data.references} options={result.data.options} can={result.data.can} back={back} />
  </>;
  return <>
    <PageHeader title="Enrolment" headingTabIndex={-1} />
    {result.status === 'refused' ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." />
      : <FailureNotice message="We couldn’t load this enrolment."><Link className="lms-inline-link" href={`/admin/enrolments/${enrolmentId}`} prefetch={false}>Retry</Link></FailureNotice>}
  </>;
}
