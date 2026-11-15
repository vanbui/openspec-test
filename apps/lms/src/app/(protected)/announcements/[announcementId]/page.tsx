import { validatedReturnTo } from '@/lib/auth/return-to';
import { AnnouncementRefresh } from '@/features/announcements/announcement-refresh';
import { Suspense } from 'react';
import Link from 'next/link';
import { announcementAdmissionNotice, announcementDate, announcementDetailQuerySchema, createAnnouncementService } from '@/features/announcements/announcement-service';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
import { PrivateImage } from '@/features/media/private-image';
import type { RouteQuery } from '@/features/classes/classes-service';
async function Content({ announcementId, query }: { announcementId: string; query: RouteQuery }) {
  const parsed = announcementDetailQuerySchema.safeParse(query);
  const result = parsed.success ? await createAnnouncementService({ baseUrl: process.env.LMS_API_BASE_URL }).detail(announcementId, parsed.data.classId) : { status: 'refused' as const };
  const notice = result.status !== 'available' ? await announcementAdmissionNotice() : undefined;
  if (result.status !== 'available') return <section className="space-y-4"><h1 className="lms-page-title">Announcement unavailable</h1><p role="alert">{notice?.message ?? (result.status === 'expired' ? 'Your session has ended. Sign in again to continue.' : result.status === 'rate-limited' ? 'Please wait before trying again.' : result.status === 'unavailable' ? 'We could not load your announcement. Try loading it again.' : 'This announcement is not available to you.')}</p>{notice?.profile && <Link href="/profile" className="lms-inline-link">View profile</Link>}{result.status === 'expired' && <Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(validatedReturnTo(`/announcements/${announcementId}?classId=${parsed.success ? parsed.data.classId : ''}`))}`}>Sign in again</Link>}<p>Return to your classes to view work you can access.</p><Link href="/classes" className="lms-inline-link flex min-h-6 w-fit items-center">View my classes</Link>{parsed.success && <AnnouncementRefresh classId={parsed.data.classId} label={notice?.label ?? "Retry announcement"} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />}</section>;
  const { announcement: row, classId, scope } = result.data;
  return <div className="min-w-0 space-y-6 wrap-anywhere"><Link href={`/classes/${classId}`} className="lms-inline-link block w-fit">Return to class</Link>
    <AnnouncementContent key={`${scope}:${row.documentId}`}><article aria-label="Announcement content" className="min-w-0 space-y-4"><h1 className="lms-page-title">{row.title?.trim() || 'Announcement'}</h1>
      {row.startDate && <p>From <time dateTime={row.startDate}>{announcementDate(row.startDate)}</time></p>}{row.endDate && <p>Until <time dateTime={row.endDate}>{announcementDate(row.endDate)}</time></p>}
      <p className="lms-metadata">Audience: {row.targetAudience === 'ALL' ? 'Students and tutors' : 'Students'}</p>
      {row.body ? <div aria-label="Announcement body" role="region" className="whitespace-pre-wrap wrap-anywhere">{row.body}</div> : <p>Some announcement content could not be displayed.</p>}
      {row.image && <PrivateImage fileId={row.image.documentId} scope={scope} />}
    </article></AnnouncementContent>
    <AnnouncementRefresh classId={classId} label="Refresh announcement" />
  </div>;
}
export default async function AnnouncementPage({ params, searchParams }: { params: Promise<{ announcementId: string }>; searchParams: Promise<RouteQuery> }) {
  return <Suspense fallback={<p role="status">Loading announcement…</p>}><Content announcementId={(await params).announcementId} query={await searchParams} /></Suspense>;
}
