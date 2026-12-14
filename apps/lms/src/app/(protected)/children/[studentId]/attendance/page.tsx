import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Pagination } from '@/components/ui/pagination';
import { childContext } from '@/features/family/family-page';
import { childHref } from '@/features/family/family-model';
import { getChildAttendance } from '@/features/family/family-service';
import { ChildFrame, ChildUnavailable } from '@/features/family/family-view';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { AttendanceList } from '@/features/timetable/attendance-list';
import { summaryLine } from '@/features/timetable/timetable-model';

export const dynamic = 'force-dynamic';
const pageOf = (value: string | string[] | undefined) => typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : value === undefined ? 1 : undefined;

/** UI20-09: the child's attendance (SCH-05 for parents), never the Tutor note. */
export default async function ChildAttendancePage({ params, searchParams }: { params: Promise<{ studentId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { studentId } = await params;
  const page = pageOf((await searchParams).page);
  if (page === undefined) notFound();
  const self = childHref(studentId, 'attendance');
  const context = await childContext(studentId, self);
  if (context.status !== 'available') return <ChildUnavailable href={self} what="this child" />;
  const result = await getChildAttendance(studentId, page);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  if (result.status === 'available' && page > Math.max(1, result.data.meta.pagination.pageCount)) notFound();
  const link = (target: number) => target > 1 ? `${self}?page=${target}` : self;
  return <ChildFrame child={context.child} family={context.children} tab="attendance">
    {result.status !== 'available'
      ? <UnavailableSection announce="status" message={`We couldn't load ${context.child.firstName}'s attendance. Try again.`} action={<Link className="lms-inline-link" href={link(page)} prefetch={false}>Retry</Link>} />
      : <><p className="lms-metadata">{summaryLine(result.data.meta.counts)}</p>
        {result.data.data.length ? <AttendanceList rows={result.data.data} label={`${context.child.firstName}'s attendance`} /> : <EmptyState message="No attendance recorded yet." />}
        {(() => { const { pageCount } = result.data.meta.pagination; return <Pagination model={pageCount > 1 ? { label: `Page ${page} of ${pageCount}`, ...(page > 1 ? { previous: link(page - 1) } : {}), ...(page < pageCount ? { next: link(page + 1) } : {}) } : undefined} />; })()}</>}
  </ChildFrame>;
}
