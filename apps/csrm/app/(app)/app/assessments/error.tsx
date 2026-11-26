'use client';

import { PageHeader } from '@/components/csrm/page-header';
import { ErrorState } from '@/components/states/states';
import { pageDescriptions } from '@/config/navigation/page-descriptions';
import { pageHeadings } from '@/config/navigation/page-headings';

export default function AssessmentsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <>
      <PageHeader title={pageHeadings.myRiskAssessments} description={pageDescriptions.myRiskAssessments} />
      {/* UL-13 (17-UI-SPEC §15, My risk assessments, Error): `We couldn’t load risk assessments` · `Try again`. */}
      <ErrorState noun="risk assessments" retry={retry} />
    </>
  );
}
