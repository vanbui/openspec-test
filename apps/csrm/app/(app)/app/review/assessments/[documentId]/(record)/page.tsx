import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { RegisterRecordHeaderActions } from '@/components/csrm/record-header-actions';

import { AssessmentEditor, AssessmentEditorSkeleton } from '@/features/assessments/assessment-editor';
import { canMutateAssessment, relationLabelsFromRiskList } from '@/features/assessments/assessment-domain';
import { listAssessmentRisks, listRiskTypes } from '@/features/assessments/assessment-service';
import { searchActiveUsersAction, searchControlsAction } from '@/features/assessments/assessment-actions';
import { searchInformationAssetsAction, searchInformationSystemsAction } from '@/features/requests/request-actions';
import { getRequest } from '@/features/requests/request-service';
import { servedAnalystViewer } from '@/features/requests/request-domain';
import { viewerIsNamedPeer } from '@/features/review/review-domain';
import { assessmentProvenanceHeaderProps } from '@/features/ai-assistance/ai-provenance-domain';
import { aiInputsChangedSlot, assessmentSignalProps } from '@/features/ai-assistance/ai-inputs-changed';
import { RequestContextLines } from '@/features/assessments/request-context-lines';
import { analystReportHref, releasedAssessmentActions } from '@/features/assessments/assessment-report-model';
import { contestCountsByRisk, readAnalystAssessmentRecord, readHeldRiskTypes, riskTableLookups } from '@/features/risk-table/assessment-record';
import { risksForwardHref } from '@/features/risk-table/risk-table-arrival';
import { RisksForward } from '@/features/risk-table/risks-forward';
import { riskTableColumns } from '@/features/risk-table/risk-table-columns';
import { riskTableRowFromRisk } from '@/features/risk-table/risk-table-view';
import { RisksSummary } from '@/features/risk-table/risks-summary';
import { ReleasedAssessmentHeaderActions } from '@/features/assessments/released-assessment-actions';
import { HistoryLink } from '@/features/assessment-history/history-link';
import { latestSuggestionsAskedAt, riskSheetHref } from '@/features/risk-curation/risk-curation-domain';
import { listRiskAiProposals } from '@/features/risk-curation/risk-curation-service';
import { SuggestMoreRisksButton } from '@/features/risk-curation/suggest-more-risks-button';
import { acceptancePausedLines } from '@/features/acceptance/acceptance-lines';
import { roundPauseLine } from '@/features/responses/response-domain';
import { getMyResponse } from '@/features/responses/responses-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { draftOwnerKey } from '@/lib/session-drafts/draft-owner-key';
import { canViewerReviewAssessments } from '@/lib/capabilities/analyst-review-gate';
import { can } from '@/lib/capabilities/capability-adapter';
import { viewerCapabilities } from '@/lib/capabilities/viewer-capabilities';
import { recordRouteMetadata } from '@/lib/metadata/record-route-metadata';

type AssessmentReviewPageProps = {
  params: Promise<{ documentId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/* A viewer without assessment:review keeps the route's static title on every record route (18-UI-SPEC pilot amendment 7). */
const title = 'Risk Assessment Review | IdamBox CSRM';

/*
 * A viewer without assessment:review keeps the static title and the assessment is never read (D-23), so an
 * existing id and a missing one look the same. For an analyst, an assessment id that does not exist takes the
 * not-found's title, a read one `{assessment number} overview` (pilot amendment 7), and any other outcome the route's.
 * The read is the record's one cached read, shared with the record's layout and this page (18-17).
 */
export async function generateMetadata({ params }: AssessmentReviewPageProps): Promise<Metadata> {
  if (!(await canViewerReviewAssessments())) return { title };
  const read = readAnalystAssessmentRecord((await params).documentId);
  const metadata = await recordRouteMetadata(read, title);
  const { data } = await read;
  return data ? { title: `${data.assessmentNumber} overview | IdamBox CSRM` } : metadata;
}

export async function AssessmentEditorContent({ params, searchParams }: AssessmentReviewPageProps) {
  // The gate comes before any read (D-23). It is presentation only: Strapi authorises every read itself.
  if (!(await canViewerReviewAssessments())) return <AssessmentEditor refusal="role" state="permission" />;
  const { documentId } = await params;
  /*
   * 18-17 (ruling 18): the Overview lists no risks, so its old addresses open the Risks route after the gate: Phase 16's
   * `?risks=withdrawn` its Withdrawn view, and 17.1's `?risks=awaiting` the active risks awaiting a decision. WR-22: the
   * forward comes before this page's own read, but the (record) layout above it has already read the record; parity holds
   * because the gate runs first in both.
   */
  const listed = (await searchParams)?.risks;
  const forward = risksForwardHref(documentId, listed);
  // WR-03: the withdrawn form carries a risk's fragment, which only the browser holds, so it forwards there.
  if (forward && listed === 'withdrawn') return <><RisksForward href={forward} /><AssessmentEditorSkeleton /></>;
  if (forward) redirect(forward);
  const assessmentResult = await readAnalystAssessmentRecord(documentId);
  if (assessmentResult.error?.status === 404) notFound();
  if (assessmentResult.error) return <AssessmentEditor state={assessmentResult.error.status === 403 ? 'permission' : 'error'} />;
  if (!assessmentResult.data) notFound();

  // No option list is loaded whole (D-28): the Control picker searches the library (D-29) and each Risk Type
  // carries its applicable controls (D-31); the system and asset pickers search the inventory and offer the
  // originating request's selections first (D-30). The served Risk list names each Risk's system and asset, and
  // a released assessment reads as it does for the Requestor (D-34), so no editor ever shows an id.
  const mutable = canMutateAssessment(assessmentResult.data);
  /* Phase 17 (17-UI-SPEC §5.3; D-37): an analyst who takes part reads their own response once a round has opened. */
  const { responseRounds: rounds, viewerParticipation } = assessmentResult.data;
  const participates = Boolean(viewerParticipation?.parts.length) && Boolean(rounds?.current ?? rounds?.latest);
  /*
   * Code review WD-01 (17.1-UI-SPEC §3): the request read serves the signed-in analyst as Strapi resolved them, their IdamBox
   * User documentId, which the named colleague's not-eligible reason compares. It is read for an editable assessment, as
   * before, and for the colleague the served act names as the peer approver at any stage.
   */
  const readsRequest = mutable || viewerIsNamedPeer(assessmentResult.data);
  const [riskTypesResult, riskListResult, requestResult, proposalsResult, session, myResponseResult] = await Promise.all([
    listRiskTypes(),
    listAssessmentRisks(documentId),
    readsRequest ? getRequest(assessmentResult.data.assessmentRequest.documentId) : undefined,
    // Phase 16 D-41 (16-UI-SPEC §1, §2): the AI proposals read, beside the assessment. Strapi decides who may read it.
    listRiskAiProposals(documentId),
    getSessionAdapter().current(),
    participates ? getMyResponse(documentId) : undefined,
  ]);
  /*
   * WR-206: only the reads the editor cannot work without block it. The Risk Types always do. The served Risk list
   * does when the assessment is read-only, because the released view reads it (D-34); for an editable assessment
   * it only names the saved systems and assets, so its failure leaves those names unavailable (never an id), while
   * Strapi refusing it still shows the permission state. The originating request only feeds the pickers'
   * suggestions (D-30): a failed or refused request read leaves the editor searching only, as the Risk Register's
   * Risk page does (research Open Question 2).
   */
  const riskListBlocks = !mutable || riskListResult.error?.status === 403;
  const blocking = [riskTypesResult, ...(riskListBlocks ? [riskListResult] : [])];
  // The record's layout already shows its header for the record read above, so a later state shows no second one.
  if (blocking.some((result) => result.error?.status === 403)) return <AssessmentEditor framed state="permission" />;
  if (blocking.some((result) => result.error)) return <AssessmentEditor framed state="error" />;
  // 22-22 (X-77): the retired Risk Types the risks hold, named so each reads `{name} (retired)`; read only when one is held.
  const heldRiskTypes = await readHeldRiskTypes(assessmentResult.data, riskTypesResult.data ?? []);
  if (heldRiskTypes.error?.status === 403) return <AssessmentEditor framed state="permission" />;
  if (heldRiskTypes.error) return <AssessmentEditor framed state="error" />;
  const riskListItems = riskListResult.error ? [] : riskListResult.data ?? [];
  const requestSelections = mutable && requestResult && !requestResult.error ? requestResult.data : undefined;
  const servedViewer = requestResult && !requestResult.error ? servedAnalystViewer(requestResult.data.assignment) : null;
  const viewer = session ? { documentId: servedViewer?.documentId ?? null, displayName: servedViewer?.displayName ?? session.displayName } : null;

  const risks = assessmentResult.data.risks;
  const ownerKey = session ? draftOwnerKey(session) : null;
  /*
   * 18-17 (18-UI-SPEC §1.2; D-06, D-27; X-10): the Risks section's figures, rendered here from the rows and columns the
   * Risks route builds from the same read (its names, the contest facts and the scale in use), so each figure's link opens
   * exactly the risks it counts. The analyst read serves each risk's control summary, so no control implementation list
   * and no control library is read.
   */
  const scale = assessmentResult.data.riskScale ?? null;
  const lookups = riskTableLookups({ assessment: assessmentResult.data, riskTypes: riskTypesResult.data ?? [], heldRiskTypes: heldRiskTypes.data ?? [], riskList: riskListItems });
  const facts = { contestByRisk: contestCountsByRisk(assessmentResult.data.contestPoints) };
  const rows = risks.map((risk) => riskTableRowFromRisk(risk, { scale, lookups, facts }));
  const offeredKeys = riskTableColumns({ actor: 'analyst', released: assessmentResult.data.released, lookups, facts, scale }).map((column) => column.key);
  /* 17 §5.1, 17.1 §5.2: the section opens with the open round's pause line, as the risk list did (18-17). */
  const openResponseRound = assessmentResult.data.responseRounds?.current ?? null;
  const openAcceptanceRound = assessmentResult.data.acceptanceRound?.current ?? null;
  const pauseLine = openResponseRound
    ? roundPauseLine(openResponseRound.number)
    : mutable && openAcceptanceRound ? acceptancePausedLines(openAcceptanceRound.number).risks : null;
  const risksSummary = <RisksSummary assessmentId={documentId} draftOwnerKey={ownerKey} editable={assessmentResult.data.riskTableMode.editable} offeredKeys={offeredKeys} pauseLine={pauseLine} rows={rows} />;
  // D-23: who asked for an AI generation and how much review remains, rendered here on the server.
  const provenance = assessmentProvenanceHeaderProps(assessmentResult.data, (risk) => riskSheetHref({ assessmentId: documentId, riskNumber: risk.riskNumber, riskId: risk.documentId, withdrawn: Boolean(risk.withdrawal) }));
  /*
   * Phase 13 D-29 (13-UI-SPEC §10.2): which notes changed the draft's AI inputs since it was generated, rendered here on the
   * server and handed to the editor's provenance header as a slot, so the editor's first load carries none of its code
   * (D-34). Strapi serves the signal to human Security Analysts only.
   */
  const originatingRequest = assessmentResult.data.assessmentRequest;
  /*
   * Phase 16 (16-UI-SPEC §1, §2.4, §12.3; T-16-39): a 403 with OWN_REQUEST says the viewer raised the originating request,
   * so the editor shows that analyst's state and is handed no proposal; any other failure shows the section's compact
   * error while readiness still shows the served item and Strapi still refuses a release with open proposals.
   */
  const proposals = proposalsResult.data ?? null;
  const viewerRaisedRequest = proposalsResult.error?.status === 403 && proposalsResult.error.reason === 'OWN_REQUEST';
  const proposalsError = proposals === null && !viewerRaisedRequest;
  /*
   * §10.2 (UI-D26): the signal's heading follows the latest Suggest more risks request, and it offers that request where the
   * read allows a start; the analyst who raised the request reads the caption in its place.
   */
  const suggestAllowed = mutable && proposals !== null && proposals.editable && proposals.actions.suggest.allowed;
  const aiInputsChanged = aiInputsChangedSlot({
    requestId: originatingRequest.documentId,
    signal: assessmentResult.data.generation?.aiInputsChanged,
    target: 'draft',
    ...assessmentSignalProps({
      askedAt: proposals ? latestSuggestionsAskedAt(proposals.runs) : null,
      generatedAt: assessmentResult.data.generation?.generatedAt ?? null,
      viewerRaisedRequest,
      action: suggestAllowed ? <SuggestMoreRisksButton assessmentId={documentId} /> : undefined,
    }),
  });
  // Phase 13 D-16, D-25 (13-UI-SPEC §11) and Phase 14 D-27 (14-UI-SPEC §6.1): who holds the request, its notes figure and its
  // files figure, under its link, rendered here too.
  const requestContext = <RequestContextLines assignment={originatingRequest.assignment} files={originatingRequest.files} notes={originatingRequest.notes} requestId={originatingRequest.documentId} />;
  /*
   * Phase 19 (D-15, D-21; 19-UI-SPEC §1, §4.1): Print report, then Export {number}, only when the analyst detail's
   * server-computed `released` says so (Strapi's one released-assessment record-read check), Export only with
   * released-assessment:export. Its counts are the analyst read's own (18-06's per-risk control summary, D-27), so they
   * match the report and the file: active Risks only, and no control implementation list is read for them. The record's
   * header shows them in place of its own `History`, which they carry (18-17). Presentation only; the export is the control.
   */
  const activeRisks = risks.filter((risk) => risk.withdrawal === null);
  const headerAction = assessmentResult.data.released
    ? <ReleasedAssessmentHeaderActions actions={releasedAssessmentActions({
      canExport: can('released-assessment:export', await viewerCapabilities()),
      documentId,
      model: {
        assessmentNumber: assessmentResult.data.assessmentNumber,
        controlCount: activeRisks.reduce((total, risk) => total + risk.controlImplementations.length, 0),
        risks: activeRisks,
      },
      reportHref: analystReportHref(documentId),
    })} history={<HistoryLink href={`/app/review/assessments/${encodeURIComponent(documentId)}/history`} />} />
    : undefined;

  const editor = (
    <AssessmentEditor
      aiInputsChanged={aiInputsChanged}
      assessment={assessmentResult.data}
      provenance={provenance}
      relationLabels={relationLabelsFromRiskList(riskListItems)}
      requestContext={requestContext}
      requestAssets={requestSelections?.informationAssets ?? []}
      requestSystems={requestSelections?.informationSystems ?? []}
      risks={risks}
      riskListItems={riskListItems}
      risksSummary={risksSummary}
      riskTypes={riskTypesResult.data ?? []}
      heldRiskTypes={heldRiskTypes.data ?? []}
      ownerKey={ownerKey}
      proposals={proposals}
      proposalsError={proposalsError}
      viewer={viewer}
      viewerRaisedRequest={viewerRaisedRequest}
      myResponse={myResponseResult?.data ?? null}
      /* UL-07 (17-UI-SPEC Review amendment R1 item 5): a failed own-response read is said in the round panel. */
      myResponseError={participates && Boolean(myResponseResult?.error)}
      searchOwners={searchActiveUsersAction}
      searchControls={searchControlsAction}
      searchSystems={searchInformationSystemsAction}
      searchAssets={searchInformationAssetsAction}
    />
  );
  // The released actions go to the record's header (18-17), which shows them in place of its own `History`.
  return headerAction ? <><RegisterRecordHeaderActions>{headerAction}</RegisterRecordHeaderActions>{editor}</> : editor;
}

export default function AssessmentReviewPage({ params, searchParams }: AssessmentReviewPageProps) {
  return <Suspense fallback={<AssessmentEditorSkeleton />}><AssessmentEditorContent params={params} searchParams={searchParams} /></Suspense>;
}
