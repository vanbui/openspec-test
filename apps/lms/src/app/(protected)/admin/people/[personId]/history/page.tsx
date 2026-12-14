import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice, UnavailableSection } from '@/features/shell/states';
import { HistoryView } from '@/features/admin/people/history-view';
import { parseHistoryFilters, historyHref } from '@/features/admin/people/history-query';
import { peopleReturn } from '@/features/admin/people/query';
import { peopleService, familyPermissions, checkPeopleSession } from '@/features/admin/people/page-data';
export default async function HistoryPage({ params, searchParams }: { params: Promise<{ personId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ personId }, search] = await Promise.all([params, searchParams]), back = peopleReturn(search.return), parsed = parseHistoryFilters(search);
  const href = historyHref(personId, back, parsed.filters);
  // Even invalid filter pages re-admit the fixed learner path before showing its context.
  const result = await peopleService().history(personId, parsed.query ?? { page: 1, pageSize: 25 }); checkPeopleSession(result.status, href);
  if (result.status === 'not-found') notFound();
  const detail = result.status === 'available' ? await peopleService().detail(personId) : undefined;
  if (detail) checkPeopleSession(detail.status, href);
  const name = detail?.status === 'available' ? detail.data.displayName : result.status === 'available' ? result.data.data.find(row => row.student)?.student?.displayName : undefined;
  return <><PageHeader title={name ? `History for ${name}` : 'Learner history'} />
    {result.status === 'available' ? <HistoryView personId={personId} back={back} filters={parsed.filters} error={parsed.error} page={parsed.error ? undefined : result.data} family={(await familyPermissions()).family} />
      : result.status === 'refused' ? <UnavailableSection message="You don’t have access to this page. Ask the centre to check your access." />
        : <FailureNotice message="We couldn’t load learner history."><Link className="lms-inline-link" href={href}>Retry learner history</Link></FailureNotice>}</>;
}
