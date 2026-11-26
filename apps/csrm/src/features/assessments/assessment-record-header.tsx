import { AlertCircleIcon } from 'lucide-react';
import Link from 'next/link';

import { PageHeader } from '@/components/csrm/page-header';
import { RecordHeaderActionsOutlet, RecordHeaderStatusOutlet } from '@/components/csrm/record-header-actions';
import { StatusBadge } from '@/components/csrm/status-badge';
import { ErrorState } from '@/components/states/states';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { HistoryLink } from '@/features/assessment-history/history-link';
import type { AnalystAssessmentDetail } from './assessment-schema';

/*
 * The analyst record's page header (18-UI-SPEC §1.1; 16 §1 item 1, unchanged): the h1 `Risk assessment review`, the
 * assessment number and the status badge, rendered once by the record's layout above the local navigation, so the
 * Overview and Risks share it (D-06; X-58). A server module: the layout's first load gains no client code for it but the
 * two outlets. The route places its own actions (record-header-actions.tsx); 17.2-14's `History` belongs to the record
 * (17.2-UI-SPEC §9: from the gate on), so it is the header's fallback, and the Overview's released actions carry it
 * beside `Print report` once released, as before. Either way it shows once.
 */
export function AssessmentRecordHeader({ assessment }: {
  assessment: Pick<AnalystAssessmentDetail, 'documentId' | 'assessmentNumber' | 'assessmentStatus' | 'stage'>;
}) {
  const history = assessment.stage === 'not-shared'
    ? undefined
    : <HistoryLink href={`/app/review/assessments/${encodeURIComponent(assessment.documentId)}/history`} />;
  return (
    <PageHeader
      action={<RecordHeaderActionsOutlet fallback={history} />}
      description={assessment.assessmentNumber}
      status={(
        <RecordHeaderStatusOutlet served={assessment.assessmentStatus}>
          <StatusBadge family="assessment" value={assessment.assessmentStatus} />
        </RecordHeaderStatusOutlet>
      )}
      title="Risk assessment review"
    />
  );
}

/*
 * A record route's permission state (10-UI-SPEC §11.1, §11.2), in the Overview's words. `framed` says the layout already
 * shows the record's header (the record read, and a later read refused), so the state shows no second page header.
 */
export function AssessmentRecordPermissionState({ refusal, framed = false }: { refusal: 'role' | 'record'; framed?: boolean }) {
  const role = refusal === 'role';
  return (
    <div className="grid gap-5">
      {framed ? null : <PageHeader description="Review an authorised risk assessment." title="Risk assessment review" />}
      <Alert role="alert" variant="destructive">
        <AlertCircleIcon aria-hidden="true" />
        <AlertTitle>You don’t have permission to review this assessment</AlertTitle>
        <AlertDescription>
          {role
            ? 'Reviewing assessments is for Security Analysts. Assessments released to you are in My risk assessments.'
            : 'You can’t review this assessment with your current access. Choose another from the risk assessments.'}
        </AlertDescription>
      </Alert>
      <div>
        {role
          ? <Link className={buttonVariants({ variant: 'outline' })} href="/app/assessments">Go to My risk assessments</Link>
          : <Link className={buttonVariants({ variant: 'outline' })} href="/app/review/assessments">Back to risk assessments</Link>}
      </div>
    </div>
  );
}

/** A record route's read failed other than by a refusal or a missing record (18-UI-SPEC pilot amendment 9). */
export function AssessmentRecordErrorState({ noun, retryHref, framed = false }: { noun: string; retryHref: string; framed?: boolean }) {
  return (
    <div className="grid gap-5">
      {framed ? null : <PageHeader description="Review an authorised risk assessment." title="Risk assessment review" />}
      <ErrorState action={{ label: 'Try again', href: retryHref }} noun={noun} />
    </div>
  );
}
