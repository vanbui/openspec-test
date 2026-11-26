import { Suspense } from 'react';
import { PracticeView } from '@/features/practice/practice-view';
import { LoadingState } from '@/features/shell/states';
export default async function PracticePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<LoadingState label="practice" />}><PracticeView query={await searchParams} /></Suspense>;
}
