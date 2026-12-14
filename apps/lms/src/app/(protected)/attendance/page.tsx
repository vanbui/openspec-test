import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { Pagination } from '@/components/ui/pagination';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { AttendanceList } from '@/features/timetable/attendance-list';
import { summaryLine } from '@/features/timetable/timetable-model';
import { getOwnAttendance } from '@/features/timetable/timetable-service';

export const dynamic = 'force-dynamic';
const pageOf = (value: string | string[] | undefined) => typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : value === undefined ? 1 : undefined;

/** A Student's own attendance, newest first (SCH-05; UI19-07). The Tutor note never reaches this page. */
export default async function AttendancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const page = pageOf(query.page);
  const classId = typeof query.classId === 'string' ? query.classId : undefined;
  if (page === undefined || (query.classId !== undefined && !documentIdSchema.safeParse(query.classId).success)) notFound();
  const result = await getOwnAttendance(page, classId);
  const self = `/attendance${classId ? `?classId=${classId}` : ''}`;
  if (result.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(self)}`);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const header = <PageHeader title="Attendance" lead="Your attendance, newest first." headingTabIndex={-1} />;
  if (result.status !== 'available') return <div className="grid min-w-0 gap-6">{header}
    <UnavailableSection announce="status" message="We couldn't load your attendance. Try again." action={<Link className="lms-inline-link" href={self} prefetch={false}>Retry attendance</Link>} /></div>;
  const { data, meta } = result.data;
  const { pageCount } = meta.pagination;
  if (page > Math.max(1, pageCount)) notFound();
  const link = (target: number) => `/attendance?${new URLSearchParams({ ...(classId ? { classId } : {}), ...(target > 1 ? { page: String(target) } : {}) })}`.replace(/\?$/, '');
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    {header}
    {classId && <p><Link className="lms-inline-link inline-flex min-h-11 items-center" href="/attendance">Show all classes</Link></p>}
    <p className="lms-metadata">{summaryLine(meta.counts)}</p>
    {data.length ? <AttendanceList rows={data} label="Attendance" /> : <EmptyState message="No attendance recorded yet." />}
    <Pagination model={pageCount > 1 ? { label: `Page ${page} of ${pageCount}`, ...(page > 1 ? { previous: link(page - 1) } : {}), ...(page < pageCount ? { next: link(page + 1) } : {}) } : undefined} />
  </div>;
}
