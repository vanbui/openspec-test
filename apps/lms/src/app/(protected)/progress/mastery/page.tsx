import { Suspense } from 'react';
import { ProgressView } from '@/features/progress/progress-view';
import { LoadingState } from '@/features/shell/states';
export default async function MasteryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<LoadingState label="progress" />}><ProgressView query={await searchParams} masteryOnly /></Suspense>;
}
