import { validatedReturnTo } from '@/lib/auth/return-to';
import { AnnouncementRefresh } from '@/features/announcements/announcement-refresh';
import { Suspense } from 'react';
import Link from 'next/link';
import { announcementAdmissionNotice, announcementDetailQuerySchema, createAnnouncementService } from '@/features/announcements/announcement-service';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { PrivateImage } from '@/features/media/private-image';
import { ContentRecovery } from '@/features/shell/content-recovery';
import type { RouteQuery } from '@/features/classes/classes-service';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb, classTrail } from '@/components/ui/breadcrumb';
import { FailureNotice, LoadingState } from '@/features/shell/states';
import { LocalTime } from '@/components/page/local-time';
async function Content({ announcementId, query }: { announcementId: string; query: RouteQuery }) {
  async function retry() { 'use server'; return <Content announcementId={announcementId} query={query} />; }
  const parsed = announcementDetailQuerySchema.safeParse(query);
  // P10-05: without its class the announcement cannot be read; no request is made and Retry is never offered.
  if (!parsed.success) return <ContentRecovery noun="announcement" outcome={{ kind: 'missing-context' }} retry={retry} retryLabel="Retry announcement" signInHref="/sign-in" />;
  const signInHref = `/sign-in?returnTo=${encodeURIComponent(validatedReturnTo(`/announcements/${announcementId}?classId=${parsed.data.classId}`))}`;
  const result = await createAnnouncementService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(announcementId, parsed.data.classId);
  if (result.status !== 'available') {
    const notice = await announcementAdmissionNotice();
    if (notice?.tutor) return <ContentRecovery noun="announcement" outcome={{ kind: 'for-students', action: { label: 'Return to class', href: `/classes/${parsed.data.classId}` } }} retry={retry} retryLabel="Retry announcement" signInHref={signInHref} />;
    if (notice) return <section className="space-y-4"><PageHeader title="Announcement unavailable" /><FailureNotice message={notice.message}>{notice.profile ? <Link href="/profile" className="lms-inline-link">View profile</Link> : <AnnouncementRefresh classId={parsed.data.classId} label={notice.label ?? 'Retry announcement'} />}</FailureNotice></section>;
    return <ContentRecovery noun="announcement" outcome={{ kind: 'failure', failure: result }} retry={retry} retryLabel="Retry announcement" signInHref={signInHref} />;
  }
  const { announcement: row, classId, scope } = result.data;
  return <div className="min-w-0 space-y-6 wrap-anywhere">
    <AnnouncementContent key={`${scope}:${row.documentId}`}><article aria-label="Announcement content" className="min-w-0 space-y-4"><PageHeader breadcrumb={<Breadcrumb trail={classTrail(classId)} current={row.title?.trim() || 'Announcement'} />} title={row.title?.trim() || 'Announcement'} />
      {row.startDate && <p><LocalTime value={row.startDate} prefix="From" /></p>}{row.endDate && <p><LocalTime value={row.endDate} prefix="Until" /></p>}
      <p className="lms-metadata">Audience: {row.targetAudience === 'ALL' ? 'Students and tutors' : 'Students'}</p>
      {row.body ? <div aria-label="Announcement body" role="region" className="whitespace-pre-wrap wrap-anywhere">{row.body}</div> : <p>Some announcement content could not be displayed.</p>}
      {row.image && <PrivateImage fileId={row.image.documentId} scope={scope} />}
    </article></AnnouncementContent>
    <AnnouncementRefresh classId={classId} label="Refresh announcement" />
  </div>;
}
export default async function AnnouncementPage({ params, searchParams }: { params: Promise<{ announcementId: string }>; searchParams: Promise<RouteQuery> }) {
  return <Suspense fallback={<LoadingState label="announcement" />}><Content announcementId={(await params).announcementId} query={await searchParams} /></Suspense>;
}
