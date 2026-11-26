'use client';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { examRetryMessage } from './exam-schema';
import { UnavailableSection } from '@/features/shell/states';

/** A temporary failure, not a dead link: re-reads the page in place; the token stays only in the path. */
export function ExamRetry() {
  const router = useRouter();
  return <UnavailableSection announce="status" message={examRetryMessage} action={<Button variant="outline" onClick={() => router.refresh()}>Retry</Button>} />;
}
