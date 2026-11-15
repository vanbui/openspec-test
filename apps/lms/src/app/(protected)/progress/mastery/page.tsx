import { Suspense } from 'react';
import { ProgressView } from '@/features/progress/progress-view';
export default async function MasteryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<p role="status">Loading progress…</p>}><ProgressView query={await searchParams} masteryOnly /></Suspense>;
}
