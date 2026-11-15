'use client';

import { PageHeader } from '@/components/csrm/page-header';
import { ErrorState } from '@/components/states/states';
import { pageHeadings } from '@/config/navigation/page-headings';

export default function AssessmentsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <>
      <PageHeader title={pageHeadings.myRiskAssessments} description="Risk assessments you take part in, as the Requestor or a risk owner. Open one to read it, and respond while it’s released for response." />
      {/* UL-13 (17-UI-SPEC §15, My risk assessments, Error): `We couldn’t load risk assessments` · `Try again`. */}
      <ErrorState noun="risk assessments" retry={retry} />
    </>
  );
}
