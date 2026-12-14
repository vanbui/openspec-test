import { Suspense } from 'react';
import { PracticeHome } from '@/features/practice/practice-view';
import { LoadingState } from '@/features/shell/states';
export default async function PracticePage() {
  return <Suspense fallback={<LoadingState label="subjects" />}><PracticeHome /></Suspense>;
}
