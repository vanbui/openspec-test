import { Suspense } from 'react';
import { PracticeView } from '@/features/practice/practice-view';
export default async function PracticePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<p role="status">Loading practice…</p>}><PracticeView query={await searchParams} /></Suspense>;
}
