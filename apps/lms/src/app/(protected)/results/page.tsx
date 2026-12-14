import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { Pagination } from '@/components/ui/pagination';
import { WorkList } from '@/components/page/work-list';
import { EmptyState, FailureNotice } from '@/features/shell/states';
import Link from 'next/link';
import { getStudentWork } from '@/features/dashboard/dashboard-service';
import { resultItem } from '@/features/dashboard/dashboard-view';
import { selectResults } from '@/features/work/results-model';

const PAGE_SIZE = 25;
const pageOf = (value: string | string[] | undefined) => typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : value === undefined ? 1 : undefined;

/** Results (P18-15, UI18-12): every published mark and own test result, newest first; 404 without Student work. */
export default async function ResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const inventory = await getStudentWork();
  if (!inventory?.applicable) notFound();
  const page = pageOf((await searchParams).page);
  const results = selectResults(inventory, new Date());
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  if (page === undefined || page > pageCount) notFound();
  const rows = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader title="Results" lead="Every mark and test result, newest first." headingTabIndex={-1} />
    {!inventory.complete && <FailureNotice message="Some of your results couldn’t be loaded. Please try again."><Link className="lms-inline-link" href="/results" prefetch={false}>Retry results</Link></FailureNotice>}
    {rows.length > 0 ? <WorkList label="Results" items={rows.map(resultItem)} />
      : inventory.complete && <EmptyState title="No results yet" message="When your Tutor publishes a mark or you finish a test, it appears here." action={<Link className="lms-inline-link" href="/todo">View to do</Link>} />}
    <Pagination model={pageCount > 1 ? { label: `Page ${page} of ${pageCount}`, ...(page > 1 ? { previous: `/results?page=${page - 1}` } : {}), ...(page < pageCount ? { next: `/results?page=${page + 1}` } : {}) } : undefined} />
  </div>;
}
