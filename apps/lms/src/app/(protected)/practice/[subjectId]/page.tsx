import { Suspense } from 'react';
import { PracticeView } from '@/features/practice/practice-view';
export default async function SubjectPracticePage({ params, searchParams }: { params: Promise<{ subjectId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<p role="status">Loading practice…</p>}><PracticeView subjectId={(await params).subjectId} query={await searchParams} /></Suspense>;
}
