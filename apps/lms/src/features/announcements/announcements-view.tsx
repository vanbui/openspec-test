import 'server-only';
import { cache, Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClassesService } from '@/features/classes/classes-service';
import { collectComplete } from '@/features/work/complete-collection';
import { EmptyState, FailureNotice, LoadingState, UnavailableSection } from '@/features/shell/states';
import type { Result } from '@/features/shell/result';
import { PageHeader } from '@/components/page/page-header';
import { WorkList } from '@/components/page/work-list';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { announcementAdmissionNotice, announcementIdentity, announcementsPageQuerySchema, createAnnouncementService, mergeClassInventories, pageOf, type Announcement, type ClassChoice, type ClassedAnnouncement } from './announcement-service';
import { announcementCapability } from '@/features/access/route-registry';

const options = () => ({ baseUrl: process.env.LMS_API_BASE_URL });
const expire = <T,>(result: Result<T>): Result<T> => {
  if (result.status === 'expired') redirect('/sign-in?reason=session-ended&returnTo=%2Fannouncements');
  return result;
};
/** Every enrolled class from complete reads; the class filter and every row's class come only from here (R9). */
const enrolledClasses = cache(async (): Promise<Result<ClassChoice[]>> => {
  const classes = expire(await collectComplete(async page => {
    const result = await createClassesService(options())({ page, pageSize: 100 });
    if (result.status !== 'available') return result;
    const p = result.data.pagination;
    return p ? { status: 'available', data: { rows: result.data.classes, page: p.page, pageSize: p.pageSize, pageCount: p.pageCount, total: p.total } } : { status: 'unavailable', reason: 'malformed' };
  }, row => row.href ?? row.title));
  if (classes.status !== 'available') return classes;
  const choices: ClassChoice[] = [];
  for (const row of classes.data) {
    const classId = row.href?.startsWith('/classes/') ? row.href.slice('/classes/'.length) : undefined;
    if (!classId || !/^[a-z0-9]{24}$/.test(classId)) return { status: 'unavailable', reason: 'malformed' };
    choices.push({ classId, title: row.title });
  }
  return { status: 'available', data: choices };
});
async function classInventory(classId: string): Promise<Result<Announcement[]>> {
  const service = createAnnouncementService(options());
  return expire(await collectComplete(async page => {
    const result = await service.list(classId, { page: String(page) });
    if (result.status !== 'available') return result;
    const { rows, pageCount, total } = result.data;
    return pageCount !== undefined && total !== undefined ? { status: 'available', data: { rows, page, pageSize: 25, pageCount, total } } : { status: 'unavailable', reason: 'malformed' };
  }, row => row.documentId));
}
type ListOutcome = Result<{ rows: ClassedAnnouncement[]; page: number; pageCount: number }>;
async function readList(classes: ClassChoice[], filter: ClassChoice | undefined, page: number): Promise<ListOutcome> {
  if (filter) {
    const result = expire(await createAnnouncementService(options()).list(filter.classId, { page: String(page) }));
    if (result.status !== 'available') return result;
    if (result.data.pageCount === undefined) return { status: 'unavailable', reason: 'malformed' };
    return { status: 'available', data: { rows: result.data.rows.map(announcement => ({ announcement, classId: filter.classId, className: filter.title })), page, pageCount: Math.max(1, result.data.pageCount) } };
  }
  const inventories: { choice: ClassChoice; rows: Announcement[] }[] = [];
  for (const choice of classes) {
    const result = await classInventory(choice.classId);
    if (result.status !== 'available') return result;
    inventories.push({ choice, rows: result.data });
  }
  const paged = pageOf(mergeClassInventories(inventories), page);
  return paged ? { status: 'available', data: paged } : { status: 'not-found' };
}

function pageHref(page: number, classId?: string) {
  const query = new URLSearchParams();
  if (classId) query.set('classId', classId);
  if (page > 1) query.set('page', String(page));
  const search = query.toString();
  return `/announcements${search ? `?${search}` : ''}`;
}

async function AnnouncementList({ classes, filter, page }: { classes: ClassChoice[]; filter?: ClassChoice; page: number }) {
  const result = await readList(classes, filter, page);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  if (result.status !== 'available') return <UnavailableSection tone="error" message="We couldn't load announcements. Please try again." action={<Link prefetch={false} href={pageHref(page, filter?.classId)} className="lms-inline-link">Retry announcements</Link>} />;
  const { rows, pageCount } = result.data;
  if (!rows.length) return filter
    ? <EmptyState title="No announcements match these filters" message="Try a different choice." action={<Link prefetch={false} href="/announcements" className="lms-inline-link">Clear filters</Link>} />
    : <EmptyState title="No announcements yet" message="Announcements for your classes will appear here." action={<Link prefetch={false} href="/classes" className="lms-inline-link">View my classes</Link>} />;
  return <>
    <WorkList label="Announcements" items={rows.map(({ announcement, classId, className }) => {
      const title = announcement.title?.trim() || 'Announcement';
      return { key: announcement.documentId, kind: 'announcement' as const, title, context: className, href: `/announcements/${announcement.documentId}?classId=${classId}`, actionLabel: 'Read announcement', linkName: `Read announcement: ${title}` };
    })} />
    {pageCount > 1 && <nav aria-label="Announcement pages" className="flex flex-wrap items-center gap-4">
      {page > 1 && <Link prefetch={false} className="lms-inline-link inline-flex min-h-11 items-center" href={pageHref(page - 1, filter?.classId)}>Previous page</Link>}
      {page < pageCount && <Link prefetch={false} className="lms-inline-link inline-flex min-h-11 items-center" href={pageHref(page + 1, filter?.classId)}>Next page</Link>}
    </nav>}
  </>;
}

/** R9: every announcement from the Student's own classes, with an optional verified class filter. */
export async function AnnouncementsPage({ query }: { query: Record<string, string | string[] | undefined> }) {
  const parsed = announcementsPageQuerySchema.safeParse(query);
  if (!parsed.success) notFound();
  const actor = await announcementIdentity();
  if (!actor || !actor.operations.includes(announcementCapability.operation)) {
    const notice = await announcementAdmissionNotice();
    if (notice?.tutor) return <section className="space-y-4"><PageHeader title="Announcements" /><FailureNotice message="Announcements open for Students from their class page."><Link href="/classes" className="lms-inline-link" prefetch={false}>View my classes</Link></FailureNotice></section>;
    if (notice) return <section className="space-y-4"><PageHeader title="Announcements" /><FailureNotice message={notice.message}>{notice.profile ? <Link href="/profile" className="lms-inline-link">View profile</Link> : <Link href="/announcements" className="lms-inline-link" prefetch={false}>{notice.label ?? 'Retry announcements'}</Link>}</FailureNotice></section>;
    notFound();
  }
  const classes = await enrolledClasses();
  if (classes.status === 'refused' || classes.status === 'not-found') notFound();
  if (classes.status !== 'available') return <section className="space-y-4"><PageHeader title="Announcements" /><UnavailableSection tone="error" message="We couldn't load announcements. Please try again." action={<Link prefetch={false} href={pageHref(1, parsed.data.classId)} className="lms-inline-link">Retry announcements</Link>} /></section>;
  // A class outside the complete enrolment is the uniform 404, revealing no label or count (R9).
  const filter = parsed.data.classId ? classes.data.find(choice => choice.classId === parsed.data.classId) : undefined;
  if (parsed.data.classId && !filter) notFound();
  return <div className="min-w-0 space-y-6 wrap-anywhere">
    <PageHeader title="Announcements" />
    {classes.data.length > 1 && <form method="get" action="/announcements" className="flex min-w-0 flex-wrap items-end gap-4">
      <div className="grid min-w-0 gap-2"><label htmlFor="announcement-class" className="lms-label">Class</label>
        <NativeSelect id="announcement-class" name="classId" defaultValue={filter?.classId ?? ''}><option value="">All your classes</option>{classes.data.map(choice => <option key={choice.classId} value={choice.classId}>{choice.title}</option>)}</NativeSelect></div>
      <Button type="submit" variant="outline">Show announcements</Button>
    </form>}
    <Suspense key={`${filter?.classId ?? 'all'}:${parsed.data.page}`} fallback={<LoadingState label="announcements" />}>
      <AnnouncementList classes={classes.data} filter={filter} page={parsed.data.page} />
    </Suspense>
  </div>;
}
