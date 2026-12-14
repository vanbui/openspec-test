import { getClassContext } from '@/features/classes/class-context';
import { validatedReturnTo } from '@/lib/auth/return-to';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createPlaybackService } from '@/features/media/playback-service';
import { playbackContextSchema } from '@/features/media/playback-schema';
import { VideoViewer } from '@/features/media/video-viewer';
import { StatePanel } from '@/features/shell/state-panel';
import { ExpiredState } from '@/features/shell/states';
import type { RouteQuery } from '@/features/classes/classes-service';

/** Admission resolves before anything streams, so a refused or missing homework video answers 404 (QA-06). */
async function Content({ id, query }: { id: string; query: RouteQuery }) {
  async function retry() { 'use server'; return <Content id={id} query={query} />; }
  const context = playbackContextSchema.safeParse(query);
  if (!context.success) notFound();
  const result = await createPlaybackService({ baseUrl: process.env.LMS_API_BASE_URL }).homeworkVideo(id);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const returnTo = validatedReturnTo(`/homework-videos/${id}?classId=${context.data.classId}${context.data.moduleId ? `&moduleId=${context.data.moduleId}` : ''}`);
  if (result.status === 'expired') return <ExpiredState message="Your session has ended. Sign in again to continue." action={<Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>Sign in again</Link>} />;
  // STU-16: the backend answers 503 both while a video is processing and when the provider is unavailable, so the copy
  // stays neutral, and never reads as a refusal to a member.
  if (result.status !== 'available') return <StatePanel title="Video unavailable" message={result.status === 'unavailable' && result.reason === 'malformed' ? "We couldn't load this video. Try again." : "We couldn't play this homework video. Try again later."} retry={retry} retryLabel="Retry playback" rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined}><Link className="lms-inline-link" href="/classes">View my classes</Link></StatePanel>;
  const trail = await getClassContext({ ...context.data, resourceId: id, resource: 'homeworkVideos' });
  return <VideoViewer initial={result.data} resource="homework-video" trail={trail} />;
}
export default async function Page({ params, searchParams }: { params: Promise<{ videoId: string }>; searchParams: Promise<RouteQuery> }) {
  return <Content id={(await params).videoId} query={await searchParams} />;
}
