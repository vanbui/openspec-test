import type { ReactNode } from 'react';

import { RecordHeaderActionsProvider } from '@/components/csrm/record-header-actions';
import { RecordLocalNav } from '@/components/csrm/record-local-nav';
import { AssessmentRecordHeader } from '@/features/assessments/assessment-record-header';
import { assessmentOverviewHref, assessmentRisksHref, readAnalystAssessmentRecord } from '@/features/risk-table/assessment-record';
import { canViewerReviewAssessments } from '@/lib/capabilities/analyst-review-gate';

/*
 * The analyst's assessment as one record in two routes (18-UI-SPEC §1.1; D-06; X-58; F-W17): the page header, then the
 * local navigation (`Overview`, `Risks ({n})`), then the route. The review gate comes before any read (D-23), and a refused
 * viewer gets the route alone, so each page shows its own permission state with no record fact. Otherwise one cached
 * analyst read (readAnalystAssessmentRecord) serves this layout, both pages and their titles, so a request reads the record
 * once. A failed read renders the route alone too, which shows its not-found, permission or error state. Presentation only:
 * Strapi authorises the read.
 *
 * The layout imports no editor or card module, so the Risks route's first load carries none of the Overview's code
 * (18-PLAN-CHECK ruling 17); its only client modules are the local navigation and the header's outlets.
 */

const countFormat = new Intl.NumberFormat('en-AU');

export default async function AssessmentRecordLayout({ children, params }: { children: ReactNode; params: Promise<{ documentId: string }> }) {
  if (!(await canViewerReviewAssessments())) return children;
  const { documentId } = await params;
  const { data: assessment } = await readAnalystAssessmentRecord(documentId);
  if (!assessment) return children;
  const activeRisks = assessment.risks.filter((risk) => risk.withdrawal === null).length;
  return (
    <RecordHeaderActionsProvider>
      {/* Block flow, not a grid: a grid track would grow to the risk table's width and the page would scroll across it (§2.1). */}
      <div className="min-w-0 space-y-6">
        <AssessmentRecordHeader assessment={assessment} />
        <RecordLocalNav
          items={[
            { href: assessmentOverviewHref(documentId), label: 'Overview', segment: null },
            { href: assessmentRisksHref(documentId), label: `Risks (${countFormat.format(activeRisks)})`, segment: 'risks' },
          ]}
          label={assessment.assessmentNumber}
        />
        {children}
      </div>
    </RecordHeaderActionsProvider>
  );
}
