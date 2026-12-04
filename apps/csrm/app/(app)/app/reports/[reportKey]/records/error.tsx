'use client';

import { ErrorState } from '@/components/states/states';
import { ReportsPageHeader } from '@/features/reports/reports-page-header';

/*
 * The boundary cannot know which figure failed, so it keeps the Reports header, as the report route's does. retry
 * re-fetches and re-renders the segment (Next.js 16.3).
 */
export default function ReportRecordsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <>
      <ReportsPageHeader />
      <ErrorState noun="these records" retry={retry} />
    </>
  );
}
