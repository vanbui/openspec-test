import { TriangleAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AssessmentRecordErrorState, AssessmentRecordPermissionState } from '@/features/assessments/assessment-record-header';
import type { RiskTableMode } from '@/features/assessments/assessment-server-schema';
import { riskImportColumns } from '@/features/exports/export-vocabulary';
import { assessmentRisksHref, readAnalystAssessmentRecord } from '@/features/risk-table/assessment-record';
import { RiskImportFlow } from '@/features/risk-table/risk-import-flow';
import { guidanceColumnsOf } from '@/features/risk-table/risk-import-model';
import { standingReview } from '@/features/risk-table/risk-table-domain';
import { riskImportRefusal, riskTableSaveRefusal } from '@/lib/api/risk-table-refusal-copy';
import { canViewerReviewAssessments } from '@/lib/capabilities/analyst-review-gate';
import { recordRouteMetadata } from '@/lib/metadata/record-route-metadata';

/*
 * The analyst's risk import route (18-UI-SPEC §9.1; D-23; 19-UI-SPEC §5), in the record's layout under its page header
 * and local navigation (18-17). Gated like the Overview and Risks: the review gate comes before any read, and it is
 * presentation only, because Strapi authorises every step and re-runs the one editable guard on every preview and
 * commit. While the table is read-only (the server's riskTableMode) the route says why, with X3's `imported` wording,
 * and offers no file field. The Guidance's columns are built here, so the route's first load carries no vocabulary.
 */

type RiskImportPageProps = { params: Promise<{ documentId: string }> };

/* A viewer without assessment:review keeps the route's static title on every record route (18-UI-SPEC pilot amendment 7). */
const staticTitle = 'Risk Assessment Review | IdamBox CSRM';

/* D-23: a refused viewer gets the static title and the assessment is never read; a read record `{assessment number} import`. */
export async function generateMetadata({ params }: RiskImportPageProps): Promise<Metadata> {
  if (!(await canViewerReviewAssessments())) return { title: staticTitle };
  const read = readAnalystAssessmentRecord((await params).documentId);
  const metadata = await recordRouteMetadata(read, staticTitle);
  const { data } = await read;
  return data ? { title: `${data.assessmentNumber} import | IdamBox CSRM` } : metadata;
}

const importHref = (documentId: string) => `${assessmentRisksHref(documentId)}/import`;

/** Why the table can't take an import now, in X3's words (round and release) or X1's with `imported`. */
function blockedLine(mode: RiskTableMode, assessmentNumber: string): string {
  if (mode.reason === 'ASSESSMENT_NOT_MUTABLE' || mode.reason === 'RESPONSE_ROUND_OPEN' || mode.reason === 'ACCEPTANCE_ROUND_OPEN') {
    return riskImportRefusal({ case: 'paused-or-released', reason: mode.reason, assessmentNumber }).body;
  }
  return riskTableSaveRefusal({ status: 409, ...(mode.reason ? { reason: mode.reason } : {}) }, { assessmentNumber, verb: 'imported' }).body;
}

export default async function RiskImportPage({ params }: RiskImportPageProps) {
  // The gate comes before any read (D-23). It is presentation only: Strapi authorises every read and step itself.
  if (!(await canViewerReviewAssessments())) return <AssessmentRecordPermissionState refusal="role" />;
  const { documentId } = await params;
  const read = await readAnalystAssessmentRecord(documentId);
  if (read.error?.status === 404) notFound();
  if (read.error?.status === 403) return <AssessmentRecordPermissionState refusal="record" />;
  if (read.error) return <AssessmentRecordErrorState noun="the risks" retryHref={importHref(documentId)} />;
  if (!read.data) notFound();
  const assessment = read.data;
  const risksHref = assessmentRisksHref(documentId);

  return (
    <section aria-labelledby="risk-import-heading" className="grid min-w-0 gap-6">
      <div className="grid gap-1">
        <h2 className="text-heading-md text-foreground" id="risk-import-heading">{`Import risks into ${assessment.assessmentNumber}`}</h2>
        <p className="text-sm text-foreground-secondary">Import a CSV or Excel file of risks or mitigation controls. You review every row before anything is created or updated.</p>
      </div>
      {assessment.riskTableMode.editable ? (
        <RiskImportFlow
          assessment={{ documentId, assessmentNumber: assessment.assessmentNumber }}
          guidance={{
            risks: guidanceColumnsOf(riskImportColumns('assessment-risks').columns),
            mitigation_controls: guidanceColumnsOf(riskImportColumns('assessment-mitigation-controls').columns),
          }}
          // 17.1 D-07: an import that changes something withdraws a standing review, and the confirm step says so.
          reviewStands={standingReview(assessment.review, assessment.assessmentNumber) !== null}
          risksHref={risksHref}
        />
      ) : (
        <div className="grid gap-4">
          <Alert variant="warning">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>{blockedLine(assessment.riskTableMode, assessment.assessmentNumber)}</AlertDescription>
          </Alert>
          <div>
            <Button asChild variant="outline"><Link href={risksHref}>Open risks</Link></Button>
          </div>
        </div>
      )}
    </section>
  );
}
