import { Suspense } from 'react';
import { PracticeView } from '@/features/practice/practice-view';
import { LoadingState } from '@/features/shell/states';
export default async function SubjectPracticePage({ params, searchParams }: { params: Promise<{ subjectId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Suspense fallback={<LoadingState label="practice" />}><PracticeView subjectId={(await params).subjectId} query={await searchParams} /></Suspense>;
}
