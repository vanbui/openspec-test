import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { AssessmentRecordErrorState, AssessmentRecordPermissionState } from '@/features/assessments/assessment-record-header';
import { searchActiveUsersAction, searchControlsAction } from '@/features/assessments/assessment-actions';
import { canMutateAssessment, relationLabelsFromRiskList } from '@/features/assessments/assessment-domain';
import { listAssessmentRisks, listRiskTypes } from '@/features/assessments/assessment-service';
import { ACCEPTANCE_ROUND_ID } from '@/features/acceptance/acceptance-domain';
import { HistoryLink } from '@/features/assessment-history/history-link';
import { AnalystRiskTable } from '@/features/risk-table/analyst-risk-table';
import { RiskTableBanner } from '@/features/risk-table/risk-table-banner';
import { OpenProposalsFigure } from '@/features/risk-table/open-proposals-figure';
import {
  assessmentRisksHref,
  contestCountsByRisk,
  readAnalystAssessmentRecord,
  readHeldRiskTypes,
  riskTableLookups,
  undecidedResponsesByRisk,
} from '@/features/risk-table/assessment-record';
import { standingReview } from '@/features/risk-table/risk-table-domain';
import { listRiskAiProposals } from '@/features/risk-curation/risk-curation-service';
import { riskTableColumns } from '@/features/risk-table/risk-table-columns';
import { presentView, riskTableRowFromRisk, RISK_TABLE_VIEW_KEY, savedViewSummary, stateFromAddress, viewFromSearchParams, withRoundDefaults } from '@/features/risk-table/risk-table-view';
import { listSavedViews } from '@/features/saved-views/saved-views-service';
import { listResponseRounds } from '@/features/responses/responses-service';
import { searchInformationAssetsAction, searchInformationSystemsAction } from '@/features/requests/request-actions';
import { servedAnalystViewer } from '@/features/requests/request-domain';
import { getRequest } from '@/features/requests/request-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { canViewerReviewAssessments } from '@/lib/capabilities/analyst-review-gate';
import { recordRouteMetadata } from '@/lib/metadata/record-route-metadata';
import { draftOwnerKey } from '@/lib/session-drafts/draft-owner-key';

/*
 * The analyst's Risks route (18-UI-SPEC §1.3; D-06, D-23, D-27; X-58): the assessment's risks in the grid, under the
 * page header and the record's local navigation, which the record's layout renders (18-17). It is gated like the Overview: the review gate comes before any read,
 * and it is presentation only, because Strapi authorises every read and re-runs the one guard on every write. The grid's
 * mode is the server's riskTableMode (18-04); the route never infers it.
 */

type AssessmentRisksPageProps = { params: Promise<{ documentId: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

/** The address's parameters as one URLSearchParams, repeated ones kept in order. */
function addressOf(query: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) for (const entry of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(name, entry);
  return params;
}

/* A viewer without assessment:review keeps the route's static title on every record route (18-UI-SPEC pilot amendment 7). */
const staticTitle = 'Risk Assessment Review | IdamBox CSRM';

/*
 * D-23: a refused viewer gets the static title and the assessment is never read, so an existing id and a missing one
 * look the same. For an analyst, a missing assessment takes the not-found's title, a read one `{assessment number} risks`,
 * and any other outcome the static title.
 */
export async function generateMetadata({ params }: AssessmentRisksPageProps): Promise<Metadata> {
  if (!(await canViewerReviewAssessments())) return { title: staticTitle };
  const read = readAnalystAssessmentRecord((await params).documentId);
  const metadata = await recordRouteMetadata(read, staticTitle);
  const { data } = await read;
  return data ? { title: `${data.assessmentNumber} risks | IdamBox CSRM` } : metadata;
}

/*
 * The route's states (10-UI-SPEC §11.1, §11.2; pilot amendment 9). The layout shows the record's header only for a record
 * it read, so a state after that read is `framed` and shows no second header.
 */
const RisksPermissionState = AssessmentRecordPermissionState;
function RisksErrorState({ documentId, framed = false }: { documentId: string; framed?: boolean }) {
  return <AssessmentRecordErrorState framed={framed} noun="the risks" retryHref={assessmentRisksHref(documentId)} />;
}

export default async function AssessmentRisksPage({ params, searchParams }: AssessmentRisksPageProps) {
  // The gate comes before any read (D-23). It is presentation only: Strapi authorises every read itself.
  if (!(await canViewerReviewAssessments())) return <RisksPermissionState refusal="role" />;
  const { documentId } = await params;
  const assessmentResult = await readAnalystAssessmentRecord(documentId);
  if (assessmentResult.error?.status === 404) notFound();
  if (assessmentResult.error?.status === 403) return <RisksPermissionState refusal="record" />;
  if (assessmentResult.error) return <RisksErrorState documentId={documentId} />;
  if (!assessmentResult.data) notFound();
  const assessment = assessmentResult.data;

  /*
   * The display names the grid shows in place of ids, from the Overview's own reads. A refusal shows the permission state
   * and any other failure the error state: a set owner, type, system or asset is never shown as `Not set`.
   */
  // The rounds are read only once one has opened: before that no response awaits a decision.
  const roundsOpened = assessment.responseRounds.latest !== null;
  // §6 (F-W17): the detail sheet's pickers suggest the originating request's selections while the assessment is editable.
  const mutable = canMutateAssessment(assessment);
  const [riskTypesResult, riskListResult, proposalsResult, session, roundsResult, savedViewsResult, query, requestResult] = await Promise.all([
    listRiskTypes(),
    listAssessmentRisks(documentId),
    listRiskAiProposals(documentId),
    getSessionAdapter().current(),
    roundsOpened ? listResponseRounds(documentId) : undefined,
    // The analyst's own views and those other analysts share (18-10): a failed read offers the built-in views only.
    listSavedViews(RISK_TABLE_VIEW_KEY),
    searchParams ?? Promise.resolve({}),
    mutable ? getRequest(assessment.assessmentRequest.documentId) : undefined,
  ]);
  const lookupResults = [riskTypesResult, riskListResult];
  if (lookupResults.some((result) => result.error?.status === 403)) return <RisksPermissionState framed refusal="record" />;
  if (lookupResults.some((result) => result.error)) return <RisksErrorState documentId={documentId} framed />;
  // 22-22 (X-77): the retired Risk Types the risks hold, named so each reads `{name} (retired)`; read only when one is held.
  const heldResult = await readHeldRiskTypes(assessment, riskTypesResult.data ?? []);
  if (heldResult.error?.status === 403) return <RisksPermissionState framed refusal="record" />;
  if (heldResult.error) return <RisksErrorState documentId={documentId} framed />;
  const heldRiskTypes = heldResult.data ?? [];

  // The Active list; the withdrawn rows join with the `Show` filter (§7.3).
  const activeRisks = assessment.risks.filter((risk) => risk.withdrawal === null);
  const lookups = riskTableLookups({ assessment, riskTypes: riskTypesResult.data ?? [], heldRiskTypes, riskList: riskListResult.data ?? [] });
  /*
   * The bar's AI facts (18-12; G-1; 16-UI-SPEC §12.3): a 403 OWN_REQUEST says the viewer raised the originating request, so
   * Confirm AI values is not offered and the open AI changes are not counted; a failed read offers no Confirm and counts
   * none, and the grid still loads. These are courtesies: Strapi refuses OWN_REQUEST and decides every act.
   */
  /*
   * The computed columns' facts (18-12; §2.3): 17.2's contest counts from the read, and 17's undecided response items on
   * the listed risks (an item on a withdrawn risk lapses, D-40). A failed rounds read leaves `Responses awaiting a
   * decision` unoffered rather than read as none.
   */
  const activeIds = new Set(activeRisks.map((risk) => risk.documentId));
  const undecided = !roundsOpened ? {} : roundsResult?.data ? undecidedResponsesByRisk(roundsResult.data) : null;
  const facts = {
    contestByRisk: contestCountsByRisk(assessment.contestPoints),
    responsesAwaitingByRisk: undecided && Object.fromEntries(Object.entries(undecided).filter(([riskId]) => activeIds.has(riskId))),
  };
  const proposals = proposalsResult.data ?? null;
  const aiReview = {
    mayConfirm: proposals !== null && proposals.editable,
    openChanges: proposals ? Object.fromEntries(proposals.openByRisk.map((entry) => [entry.riskId, entry.count])) : null,
  };

  /*
   * The address's view, applied here for the first render (D-08; X-10): a figure or readiness link opens its exact set,
   * and the grid's first load carries none of the view's code (18-14; E-1, E-6). A view only orders and narrows the rows
   * the read returned (T-18-41); the grid applies every later change itself, with the same module.
   */
  const columns = riskTableColumns({ actor: 'analyst', released: assessment.released, lookups, facts, scale: assessment.riskScale ?? null });
  const offeredKeys = columns.map((column) => column.key);
  const views = (savedViewsResult.data ?? []).map((view) => savedViewSummary(view, offeredKeys));
  const address = viewFromSearchParams(addressOf(query), offeredKeys);
  // §7.1: while a round is open the Decision column is a default column, as the server's mode says one is.
  const roundOpen = assessment.riskTableMode.reason === 'RESPONSE_ROUND_OPEN' || assessment.riskTableMode.reason === 'ACCEPTANCE_ROUND_OPEN';
  const opened = withRoundDefaults(stateFromAddress(address, views, offeredKeys), roundOpen);
  const initialView = presentView({
    rows: assessment.risks.map((risk) => riskTableRowFromRisk(risk, { scale: assessment.riskScale ?? null, lookups, facts })),
    state: opened.state,
    base: opened.base,
    columns,
    missing: opened.missing,
    keep: address.keep,
    addressed: address.addressed,
    roundDefaults: roundOpen,
  });

  /*
   * The risk detail sheet's inputs (18-UI-SPEC §6; D-27; F-W17): this request's reads, once, and the served viewer; the
   * sheet reads the rest of one risk on open, narrowed to it (loadRiskSheetAction). A failed request read leaves the
   * pickers searching only, as the Overview does.
   */
  const requestSelections = requestResult && !requestResult.error ? requestResult.data : undefined;
  const servedViewer = requestSelections ? servedAnalystViewer(requestSelections.assignment) : null;
  const riskListItems = riskListResult.data ?? [];
  const sheet = {
    assessment,
    riskTypes: riskTypesResult.data ?? [],
    heldRiskTypes,
    riskListItems,
    relationLabels: relationLabelsFromRiskList(riskListItems),
    requestSystems: requestSelections?.informationSystems ?? [],
    requestAssets: requestSelections?.informationAssets ?? [],
    ownerKey: session ? draftOwnerKey(session) : null,
    viewer: servedViewer?.documentId && session ? { documentId: servedViewer.documentId, displayName: servedViewer.displayName ?? session.displayName } : null,
    searchOwners: searchActiveUsersAction,
    searchControls: searchControlsAction,
    searchSystems: searchInformationSystemsAction,
    searchAssets: searchInformationAssetsAction,
    // 18-15 (§2.2): the toolbar's AI acts, as the served proposals read allows them (16 §2.4; 17 §10.1).
    aiActions: {
      suggest: Boolean(proposals?.editable && proposals.actions.suggest.allowed),
      reassess: Boolean(proposals?.editable && proposals.actions.rewrite.allowed),
    },
  };

  // Block flow, not a grid: a grid track would grow to the table's width and the page would scroll across it (§2.1, 1.4.10).
  return (
    <div className="min-w-0 space-y-6">
      {/* §1.3 item 2, §7.1: the mode banner above the toolbar, from the server's mode only. */}
      <RiskTableBanner
        assessmentNumber={assessment.assessmentNumber}
        mode={assessment.riskTableMode}
        roundHref={`/app/review/assessments/${encodeURIComponent(documentId)}#${ACCEPTANCE_ROUND_ID}`}
      />
      <AnalystRiskTable
        assessment={{ documentId, assessmentNumber: assessment.assessmentNumber }}
        aiReview={aiReview}
        densityUserId="risk-table"
        // The change set and typed reasons are kept for this tab per person (draft-owner-key.ts; T-13-32, T-18-36).
        draftOwnerKey={session ? draftOwnerKey(session) : null}
        facts={facts}
        // 18-19 (§2.2, §9): the record header's `History` (from the gate on, as the header's own), `Import` and `Export`.
        headerActions={{
          history: assessment.stage === 'not-shared' ? null : <HistoryLink href={`/app/review/assessments/${encodeURIComponent(documentId)}/history`} />,
        }}
        initialView={initialView}
        // The last view used is kept per person in this browser (§5.2), under the opaque draft owner key (T-13-32).
        viewMemoryKey={session ? `csrm:risk-table-view:${draftOwnerKey(session)}` : null}
        views={views}
        lookups={lookups}
        // The banner above says why (§7.1); a reason code never shows in the grid.
        mode={{ editable: assessment.riskTableMode.editable, reason: null }}
        released={assessment.released}
        // 17.1 D-07: while the review stands, the bar says what saving withdraws (18-11); D-20: the scale in use.
        review={standingReview(assessment.review, assessment.assessmentNumber)}
        riskScale={assessment.riskScale}
        // Every risk the read serves: `Show` keeps the withdrawn ones out of the Active list (§7.3; 16 D-08).
        rows={assessment.risks}
        // The person editor's search: 17-04's hardened people search, as the Overview's pickers use it (G-17).
        searchPeople={searchActiveUsersAction}
        // The record pickers' searches (X-2), as the Overview's editor uses them, and the Risk Types the route reads.
        riskTypes={riskTypesResult.data ?? []}
        heldRiskTypes={heldRiskTypes}
        searchAssets={searchInformationAssetsAction}
        searchControls={searchControlsAction}
        searchSystems={searchInformationSystemsAction}
        sheet={sheet}
        // 22-24 (§11.2; D-23): a draft started without AI reads its own first-use description.
        startedWithoutAi={assessment.generation?.manualStart != null}
        // 18-17 (§1.2; UI-D15): `{n} open AI {proposal|proposals}` while any are open, rendered here on the server.
        toolbarFigure={<OpenProposalsFigure assessmentId={documentId} proposals={proposals} />}
      />
    </div>
  );
}
