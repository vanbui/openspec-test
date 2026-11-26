import { LoadingState } from '@/features/shell/states';
/** Rendered inside the exam layout's frame while the test loads. */
export default function ExamLoading() {
  return <LoadingState label="your test" rows={2} />;
}
