import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { RosterView } from '@/features/admin/classes/roster-view';
import { ClassReadRecovery } from '@/features/admin/classes/read-recovery';
import { classService, classJobPermissions, classPermissions, ClassFailure, checkClassSession } from '@/features/admin/classes/page-data';
import { classesReturn, classHref, invalidClassFilters, parseClassQuery } from '@/features/admin/classes/query';
export default async function RosterPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ classId }, search] = await Promise.all([params, searchParams]), back = classesReturn(search.return), path = classHref(classId, back, '/roster');
  if (invalidClassFilters({ page: search.page, pageSize: search.pageSize })) notFound();
  const { page, pageSize } = parseClassQuery(search), query = { page, pageSize };
  // Read this route's exact capability first. No loading boundary above this detail page.
  const roster = await classService().roster(classId, query); checkClassSession(roster.status, path);
  if (roster.status === 'not-found') notFound();
  if (roster.status === 'refused') return <ClassFailure result={roster} title="Roster" label="roster" path={path} retry="Retry roster" />;
  const permissions = await classPermissions(path), jobs = await classJobPermissions();
  const detail = permissions.detail ? await classService().detail(classId) : undefined;
  if (detail) checkClassSession(detail.status, path);
  if (detail?.status === 'not-found') notFound();
  return <><PageHeader title={detail?.status === 'available' ? `Roster for ${detail.data.className}` : 'Roster'} />
    <div className="grid min-w-0 gap-6"><Link className="lms-inline-link" href={back}>Return to Classes</Link>
      <nav aria-label="Class pages" className="flex flex-wrap gap-4">{permissions.detail && <Link className="lms-inline-link" href={classHref(classId, back)}>Overview</Link>}<Link aria-current="page" className="lms-inline-link" href={path}>Roster</Link></nav>
      {detail?.status === 'available' && <p className="break-words">{detail.data.campus.name} · {detail.data.academicPeriod.name}</p>}
      {roster.status === 'available' ? <RosterView classId={classId} back={back} query={query} page={roster.data} canReview={jobs.review} canList={jobs.enrolments} />
        : <ClassReadRecovery label="roster" retry="Retry roster" rateLimited={roster.status === 'rate-limited'} retryAt={roster.status === 'rate-limited' ? roster.retryAt : undefined} />}
    </div></>;
}
