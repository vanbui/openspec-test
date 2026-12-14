import { AnnouncementRefresh } from './announcement-refresh';
import Link from 'next/link';
import { announcementAdmissionNotice, createAnnouncementService } from './announcement-service';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
export async function ClassAnnouncements({ classId, page }: { classId: string; page?: string | string[] }) {
  const result = await createAnnouncementService({ baseUrl: process.env.LMS_API_BASE_URL }).list(classId, page === undefined ? {} : { page });
  const notice = result.status !== 'available' ? await announcementAdmissionNotice() : undefined;
  // Class announcements are a Student view here; a class member without Student enrolment gets no section rather than an enrolment notice.
  if (notice?.profile || notice?.tutor) return null;
  const base = `/classes/${classId}`;
  return <section aria-labelledby="announcements-title" className="min-w-0 space-y-4 wrap-anywhere"><h2 id="announcements-title" className="lms-section-title">Announcements</h2>
    {result.status !== 'available' ? <UnavailableSection headingLevel={3} message={notice?.message ?? (result.status === 'refused' || result.status === 'not-found' ? 'This announcement is not available to you.' : result.status === 'expired' ? 'Your session has ended. Sign in again to continue.' : result.status === 'rate-limited' ? 'Please wait before trying again.' : 'We could not load your announcements. Try loading it again.')}
      action={<>{notice?.profile && <Link href="/profile" className="lms-inline-link">View profile</Link>}<AnnouncementRefresh action={base} label={notice?.label ?? "Retry announcements"} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} /></>} />
      : <>{!result.data.rows.length ? <EmptyState message="No announcements are available for this class yet." /> : <ul className="space-y-4">{result.data.rows.map(row => <li key={row.documentId}><Link prefetch={false} className="lms-inline-link" href={`/announcements/${row.documentId}?classId=${classId}`}>{row.title?.trim() || 'Announcement'}</Link></li>)}</ul>}
      {/* Plan 16-13: every announcement for this class, through the verified class filter. */}
      <Link prefetch={false} className="lms-inline-link inline-flex min-h-11 items-center" href={`/announcements?classId=${classId}`}>View all announcements</Link>
      {result.data.pageCount !== undefined && result.data.pageCount > 1 && <nav aria-label="Announcement pages" className="flex flex-wrap gap-4"><p>Page {result.data.page} of {result.data.pageCount}</p>{result.data.page > 1 && <Link prefetch={false} className="lms-inline-link" href={`${base}?announcementPage=${result.data.page - 1}`}>Previous announcements</Link>}{result.data.page < result.data.pageCount && <Link prefetch={false} className="lms-inline-link" href={`${base}?announcementPage=${result.data.page + 1}`}>Next announcements</Link>}</nav>}</>}
  </section>;
}
