import { SubjectPractice } from '@/features/practice/practice-view';
/** R8: admission (enrolment, level and topic verification) resolves before anything streams. */
export default async function SubjectPracticePage({ params, searchParams }: { params: Promise<{ subjectId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <SubjectPractice subjectId={(await params).subjectId} query={await searchParams} />;
}
