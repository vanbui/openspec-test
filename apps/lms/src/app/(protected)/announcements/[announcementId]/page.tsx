import { getClassContext } from '@/features/classes/class-context';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { AnnouncementRefresh } from '@/features/announcements/announcement-refresh';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { announcementAdmissionNotice, announcementDetailQuerySchema, createAnnouncementService } from '@/features/announcements/announcement-service';
import { AnnouncementBody, AnnouncementContent } from '@/features/announcements/announcement-content';
import { PrivateImage } from '@/features/media/private-image';
import { ContentRecovery } from '@/features/shell/content-recovery';
import type { RouteQuery } from '@/features/classes/classes-service';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { FailureNotice } from '@/features/shell/states';
async function Content({ announcementId, query }: { announcementId: string; query: RouteQuery }) {
  async function retry() { 'use server'; return <Content announcementId={announcementId} query={query} />; }
  const parsed = announcementDetailQuerySchema.safeParse(query);
  // P10-05: without its class the announcement cannot be read; no request is made and Retry is never offered.
  if (!parsed.success) return <ContentRecovery noun="announcement" outcome={{ kind: 'missing-context' }} retry={retry} retryLabel="Retry announcement" signInHref="/sign-in" />;
  const signInHref = `/sign-in?returnTo=${encodeURIComponent(validatedReturnTo(`/announcements/${announcementId}?classId=${parsed.data.classId}`))}`;
  const result = await createAnnouncementService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(announcementId, parsed.data.classId);
  if (result.status !== 'available') {
    const notice = await announcementAdmissionNotice();
    if (notice?.tutor) return <ContentRecovery noun="announcement" outcome={{ kind: 'for-students', action: { label: 'View my classes', href: '/classes' } }} retry={retry} retryLabel="Retry announcement" signInHref={signInHref} />;
    if (notice) return <section className="space-y-4"><PageHeader title="Announcement unavailable" /><FailureNotice message={notice.message}>{notice.profile ? <Link href="/profile" className="lms-inline-link">View profile</Link> : <AnnouncementRefresh classId={parsed.data.classId} label={notice.label ?? 'Retry announcement'} />}</FailureNotice></section>;
    // QA-06: refused and missing read the same, as a 404, decided before anything streams.
    if (result.status === 'refused' || result.status === 'not-found') notFound();
    return <ContentRecovery noun="announcement" outcome={{ kind: 'failure', failure: result }} retry={retry} retryLabel="Retry announcement" signInHref={signInHref} />;
  }
  const { announcement: row, classId, scope } = result.data;
  // The class crumb is verified from admitted reads, never a URL label (R10); without it the trail is Announcements only.
  const classCrumb = (await getClassContext({ classId, resourceId: announcementId, resource: 'announcement' })).find(crumb => crumb.href === `/classes/${classId}`);
  const title = row.title?.trim() || 'Announcement';
  const body = row.body?.trim();
  // R10: no audience, window dates, diagnostics or successful Refresh control; the full body stays open at every width.
  return <div className="min-w-0 space-y-6 wrap-anywhere">
    <AnnouncementContent key={`${scope}:${row.documentId}`}><article aria-label="Announcement content" className="min-w-0 space-y-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/announcements', label: 'Announcements' }, ...(classCrumb ? [classCrumb] : [])]} current={title} />} title={title} />
      {body ? <AnnouncementBody body={body} /> : <p>This announcement has no message. <Link href="/announcements" className="lms-inline-link" prefetch={false}>View announcements</Link></p>}
      {row.image && <PrivateImage fileId={row.image.documentId} scope={scope} />}
    </article></AnnouncementContent>
  </div>;
}
export default async function AnnouncementPage({ params, searchParams }: { params: Promise<{ announcementId: string }>; searchParams: Promise<RouteQuery> }) {
  return <Content announcementId={(await params).announcementId} query={await searchParams} />;
}
