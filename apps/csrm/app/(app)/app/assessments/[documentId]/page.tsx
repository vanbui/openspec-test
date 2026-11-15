import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { searchActiveUsersAction } from '@/features/assessments/assessment-actions';
import { ReleasedAssessmentDetailView } from '@/features/assessments/released-assessment';
import { ReleasedAssessmentHeaderActions } from '@/features/assessments/released-assessment-actions';
import {
  loadParticipantResponse,
  loadRequestorReleasedAssessment,
  logContractMismatch,
  readReleasedAssessment,
  releasedAssessmentActions,
  requestorReportHref,
  toAssessmentReportModel,
} from '@/features/assessments/released-assessment-report';
import { can } from '@/lib/capabilities/capability-adapter';
import { viewerCapabilities } from '@/lib/capabilities/viewer-capabilities';
import { recordRouteMetadata } from '@/lib/metadata/record-route-metadata';

type ReleasedAssessmentPageProps = {
  params: Promise<{ documentId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/*
 * Strapi answers another Requestor's assessment with 404, so the page renders the in-shell not-found.
 * The title follows it (Page not found | IdamBox CSRM) only because this metadata makes the same read, the shared
 * loader's cached readReleasedAssessment, so the title and the page make one detail read between them. UL-03 (17-UI-SPEC
 * UI-D6): participants read before release, so the title is Risk Assessment at every stage, never Released. UL-04 (§6.5,
 * D-24): a refused read is the not-found as well, so the title tells a refused reader from a missing record no more than
 * the page does.
 */
export async function generateMetadata({ params }: ReleasedAssessmentPageProps): Promise<Metadata> {
  return recordRouteMetadata(readReleasedAssessment((await params).documentId), 'Risk Assessment | IdamBox CSRM', { refusedAsMissing: true });
}

/*
 * Phase 17 (D-22 to D-27, D-69, D-72; 17-UI-SPEC §6): the participant page in every stage. It reads on the server: the
 * participant detail, its Risks (one being prepared masked) and their controls, then, once a round has opened, the
 * viewer's own response and the rounds. The client view renders the stage, the part and the round panel, and loads the
 * response form on demand. Strapi answers anyone who may not read with 404 at every stage: the in-shell not-found (D-24).
 */
export default async function ReleasedAssessmentPage({ params, searchParams }: ReleasedAssessmentPageProps) {
  const { documentId } = await params;
  // Phase 19 (D-23, W5): the reads and their branches live in the shared loader the report routes use too.
  const result = await loadRequestorReleasedAssessment(documentId, { beforeRelease: 'read' });
  if (result.state === 'not-found') notFound();
  if (result.state === 'contract-mismatch') {
    logContractMismatch(result.operation);
    return <ReleasedAssessmentDetailView state="contract-mismatch" />;
  }
  // UL-04 (17-UI-SPEC §6.5, D-24): anyone who may not read gets the in-shell not-found, at every stage.
  if (result.state === 'permission') notFound();
  if (result.state !== 'populated') return <ReleasedAssessmentDetailView state="error" />;

  const reads = await loadParticipantResponse(documentId, result.assessment);
  if (reads.state === 'not-found') notFound();
  if (reads.state === 'error') return <ReleasedAssessmentDetailView state="error" />;

  /*
   * 19-UI-SPEC §1, §4.1: Print report, then Export {number} when the session holds the export (read as Home reads it),
   * once released (17-UI-SPEC §6.6). Rendered here, after the reads, so no refused or failed state carries either; the
   * API is the control (D-16).
   */
  const released = result.assessment.stage === 'released';
  const canExport = released && can('released-assessment:export', await viewerCapabilities());
  const model = released ? toAssessmentReportModel({ actor: 'requestor', assessment: result.assessment, risks: result.risks, controlsByRisk: result.controlsByRisk }) : null;
  const actions = model ? releasedAssessmentActions({ canExport, documentId, model, reportHref: requestorReportHref(documentId) }) : null;
  const show = (await searchParams)?.risks;

  return (
    <ReleasedAssessmentDetailView
      assessment={result.assessment}
      controlsByRisk={result.controlsByRisk}
      headerAction={actions ? <ReleasedAssessmentHeaderActions actions={actions} /> : undefined}
      response={reads.state === 'populated'
        ? { assessmentId: documentId, myResponse: reads.myResponse, roundsView: reads.roundsView, searchOwners: searchActiveUsersAction }
        : undefined}
      risks={result.risks}
      showMine={show === 'mine'}
      state="populated"
    />
  );
}
