import Link from 'next/link';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice, UnavailableSection } from '@/features/shell/states';
import { getEnrolmentQueue, getEnrolmentFilterOptions } from '@/features/admin/enrolments/page-data';
import { enrolmentHref, parseEnrolmentQuery } from '@/features/admin/enrolments/query';
import { EnrolmentQueueView } from '@/features/admin/enrolments/view';

type Params = Record<string, string | string[] | undefined>;
export default async function AdminEnrolmentsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const query = parseEnrolmentQuery(await searchParams);
  const here = enrolmentHref(query);
  const result = await getEnrolmentQueue(query, here);
  const options = result.status === 'available' ? await getEnrolmentFilterOptions(here) : undefined;
  return <>
    <PageHeader title="Enrolments" headingTabIndex={-1} />
    {result.status === 'available' ? <EnrolmentQueueView query={query} page={result.data} options={options} />
      : result.status === 'refused' ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." />
      : <FailureNotice message="We couldn’t load enrolments."><Link className="lms-inline-link" href={here} prefetch={false}>Retry</Link></FailureNotice>}
  </>;
}
