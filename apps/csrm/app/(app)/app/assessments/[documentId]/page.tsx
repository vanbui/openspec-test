import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { HistoryLink } from '@/features/assessment-history/history-link';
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
import { contestTargetLabels } from '@/features/contest-points/contest-marker-text';
import { trackableRiskIds } from '@/features/my-risks/my-risks-service';
import { participantContestPoints } from '@/features/contest-points/participant-contest-points';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can } from '@/lib/capabilities/capability-adapter';
import { viewerCapabilities } from '@/lib/capabilities/viewer-capabilities';
import { recordRouteMetadata } from '@/lib/metadata/record-route-metadata';
import { draftOwnerKey } from '@/lib/session-drafts/draft-owner-key';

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
  const capabilities = await viewerCapabilities();
  const canExport = released && can('released-assessment:export', capabilities);
  /*
   * Phase 20 (20-18; D-21; 20-UI-SPEC §8): once released, the viewer's own risks link to their tracking, read through
   * Strapi's scoped my_risks?assessment= read; navigation only, the owner page is refused to anyone without a part.
   */
  const trackable = released && result.assessment.actor === 'participant' && can('my-risks:read', capabilities)
    ? [...await trackableRiskIds(documentId)]
    : [];
  const model = released ? toAssessmentReportModel({ actor: 'requestor', assessment: result.assessment, risks: result.risks, controlsByRisk: result.controlsByRisk }) : null;
  const actions = model ? releasedAssessmentActions({ canExport, documentId, model, reportHref: requestorReportHref(documentId) }) : null;
  /* Phase 17.2 (17.2-14; D-23; 17.2-UI-SPEC §9): `History`, rendered here on the server, for every participant from the gate on. */
  const history = result.assessment.actor === 'participant' && result.assessment.participation
    ? <HistoryLink href={`/app/assessments/${encodeURIComponent(documentId)}/history`} />
    : null;
  const query = (await searchParams) ?? {};
  const show = query.risks;
  /* Phase 17.2 (17.2-11; 17.2-UI-SPEC §4): the first page of contest points, read here from the first acceptance round on. */
  const vocabulary = result.assessment.actor === 'participant' ? result.assessment.participation?.contestTargetVocabulary ?? null : null;
  /* WC-04: the target keys the page names, as the view names them, so an unknown `target` is no filter on either side. */
  const targetKeys = Object.keys(contestTargetLabels({
    assessmentFields: vocabulary?.assessmentFields ?? [],
    riskFields: vocabulary?.riskFields ?? [],
    risks: result.risks.map((risk) => ({ documentId: risk.documentId, riskNumber: risk.riskNumber, controls: (result.controlsByRisk[risk.documentId] ?? []).map((implementation) => ({ documentId: implementation.documentId, name: '' })) })),
  }));
  const contestPoints = result.assessment.actor === 'participant' && result.assessment.participation
    ? await participantContestPoints(documentId, result.assessment.participation, query, result.risks.map((risk) => risk.documentId), targetKeys)
    : null;
  /*
   * Phase 17.1 (17.1-15; 17.1-UI-SPEC §7; D-34): while an acceptance round is open, the decider's prepared decisions are
   * kept in the session store under the signed-in person's opaque key, and a treatment owner is found by two letters.
   * The view shows controls only from each risk's served acts; Strapi decides every act.
   */
  const awaiting = result.assessment.stage === 'awaiting-acceptance';
  const session = awaiting ? await getSessionAdapter().current() : null;
  /* 17.2-11 (13 §9.3): an unsent contest reply is kept per person, under the same opaque owner key. */
  const contestSession = contestPoints ? session ?? await getSessionAdapter().current() : null;
  /* 18-18 (ruling 16): the participant grid keeps its columns and sort in this browser under the same opaque owner key. */
  const tableSession = contestSession ?? session ?? await getSessionAdapter().current();

  return (
    <ReleasedAssessmentDetailView
      assessment={result.assessment}
      contestPoints={contestPoints ? { assessmentId: documentId, ...contestPoints, draftOwnerKey: contestSession ? draftOwnerKey(contestSession) : null } : undefined}
      controlsByRisk={result.controlsByRisk}
      decisions={awaiting ? { assessmentId: documentId, ownerKey: session ? draftOwnerKey(session) : null, searchOwners: searchActiveUsersAction } : undefined}
      headerAction={actions ? <ReleasedAssessmentHeaderActions actions={actions} history={history} /> : undefined}
      historyLink={history ?? undefined}
      response={reads.state === 'populated'
        ? { assessmentId: documentId, myResponse: reads.myResponse, roundsView: reads.roundsView, searchOwners: searchActiveUsersAction }
        : undefined}
      risks={result.risks}
      riskTable={{ documentId, memoryKey: tableSession ? `csrm:participant-risk-table:${draftOwnerKey(tableSession)}` : null }}
      show={show === 'mine' || show === 'awaiting' ? show : undefined}
      state="populated"
      trackableRiskIds={trackable}
    />
  );
}
