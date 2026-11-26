import { validatedReturnTo } from '@/lib/auth/return-to';
import { Suspense } from 'react';
import Link from 'next/link';
import { createPlaybackService } from '@/features/media/playback-service';
import { playbackContextSchema } from '@/features/media/playback-schema';
import { VideoViewer } from '@/features/media/video-viewer';
import { StatePanel } from '@/features/shell/state-panel';
import { LoadingState } from '@/features/shell/states';
import type { RouteQuery } from '@/features/classes/classes-service';
async function Content({ id, query }: { id: string; query: RouteQuery }) {
  async function retry() { 'use server'; return <Content id={id} query={query} />; }
  const context = playbackContextSchema.safeParse(query);
  const result = context.success ? await createPlaybackService({ baseUrl: process.env.LMS_API_BASE_URL }).homeworkVideo(id) : { status: 'refused' as const };
  const returnTo = context.success ? validatedReturnTo(`/homework-videos/${id}?classId=${context.data.classId}${context.data.moduleId ? `&moduleId=${context.data.moduleId}` : ''}`) : '/classes';
  if (result.status !== 'available') return <StatePanel title="Video unavailable" message={result.status === 'expired' ? 'Your session has ended. Sign in again to continue.' : 'This video is not available to you.'} retry={retry} retryLabel="Retry playback" retryAt={result.status === 'rate-limited' ? result.retryAt : undefined}><Link className="lms-inline-link" href="/classes">View my classes</Link>{result.status === 'expired' && <Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>Sign in again</Link>}</StatePanel>;
  return <VideoViewer initial={result.data} resource="homework-video" classId={context.success ? context.data.classId : ''} />;
}
export default async function Page({ params, searchParams }: { params: Promise<{ videoId: string }>; searchParams: Promise<RouteQuery> }) {
  return <Suspense fallback={<LoadingState label="video" />}><Content id={(await params).videoId} query={await searchParams} /></Suspense>;
}
