import 'server-only';

import { cache } from 'react';

import { canViewerReviewAssessments } from '@/lib/capabilities/analyst-review-gate';
import type { MyResponse, ResponseRoundsView } from '@/features/responses/response-domain';
import { getMyResponse, listResponseRounds } from '@/features/responses/responses-service';

import type { AnalystAssessmentDetail, AssessmentRiskListItem, ControlImplementation, ParticipantRiskListItem, ReleasedAssessmentDetailForActor } from './assessment-schema';
import type { DecisionBlock } from '@/features/acceptance/decision-record-model';

import type { ControlsByRisk } from './assessment-report-model';
import {
  getAnalystAssessment,
  getParticipantAssessment,
  listAssessmentRisks,
  listControlImplementations,
  listReleasedAssessmentRisks,
  listReleasedControlImplementations,
  type TransportResult,
} from './assessment-service';

export {
  analystReportHref,
  releasedAssessmentActions,
  releasedAssessmentScopeSentence,
  requestorReportHref,
  toAssessmentReportModel,
  type AssessmentReportModel,
  type ControlsByRisk,
  type ReleasedAssessmentActions,
} from './assessment-report-model';

/*
 * The released assessment's one loader (Phase 19 D-14, D-23; the pilot's ruling W5 of 2026-10-16), shared by the
 * Requestor's released page and both report routes, so they make the same reads and branch the same way. Every read
 * goes through Strapi, which gates the released reads with the one released-assessment record-read check: another
 * person's assessment, or an unreleased one, is the missing record's 404.
 */

/** One detail read per request, shared by a route's generateMetadata and its page. */
export const readReleasedAssessment = cache(getParticipantAssessment);

type TransportFailure = { status?: number; kind?: string; operation?: string };

export type RequestorReleasedAssessment =
  | { readonly state: 'not-found' }
  | { readonly state: 'contract-mismatch'; readonly operation: string }
  | { readonly state: 'permission' }
  | { readonly state: 'error' }
  | { readonly state: 'unavailable' }
  /* Phase 17 (D-29; 17-UI-SPEC §6.6): a participant reads the assessment, but it is not released yet, so the report waits. */
  | { readonly state: 'not-yet-available' }
  | {
    readonly state: 'populated';
    readonly assessment: ReleasedAssessmentDetailForActor;
    /** Released Risks; before release (`beforeRelease: 'read'`), a Risk being prepared carries `beingPrepared` (D-26). */
    readonly risks: readonly ParticipantViewRisk[];
    readonly controlsByRisk: ControlsByRisk;
  };

/**
 * A Risk as the participant page renders it: the released item, or a masked one being prepared (D-26), with (Phase 17.1,
 * D-51) its decision block: its authority and its decision rows, as the reader is served them.
 */
export type ParticipantViewRisk = AssessmentRiskListItem & { readonly beingPrepared?: boolean; readonly decision?: DecisionBlock | null } & ParticipantRiskAcceptance;

/*
 * Phase 17.1 (17.1-15; record 2, "What Participants Read"): a participant risk's decision facts before release, which
 * the decider's area and the risk card's Decision group read: the recommendation, the executive approver, the decision
 * state, the authority, the rows and the viewer's own acts. Kept as the parse serves them.
 */
export type ParticipantRiskAcceptance = Partial<Pick<ParticipantRiskListItem, 'recommendation' | 'executiveApprover' | 'acceptanceState' | 'authority' | 'decisions' | 'viewerActs'>>;

const notFoundResult = { state: 'not-found' } as const;

function stateForStatus(status: number | undefined): { readonly state: 'permission' | 'error' } {
  return { state: status === 403 ? 'permission' : 'error' };
}

/** UI-SPEC §15.3: the reader sees the ordinary error state; the failing operation stays in the server log. */
export function logContractMismatch(operation: string): void {
  console.error(`[csrm-contract] response contract mismatch: ${operation}`);
}

async function readControlsByRisk(
  risks: readonly AssessmentRiskListItem[],
  read: (riskId: string) => Promise<TransportResult<readonly ControlImplementation[]>>,
): Promise<{ readonly state: 'populated'; readonly controlsByRisk: ControlsByRisk } | { readonly state: 'not-found' | 'permission' | 'error' }> {
  const results = await Promise.all(risks.map(async (risk) => ({ result: await read(risk.documentId), riskId: risk.documentId })));
  if (results.some(({ result }) => result.error?.status === 404)) return notFoundResult;
  const failed = results.find(({ result }) => result.error || !result.data);
  if (failed) return stateForStatus(failed.result.error?.status ?? 500);
  const controlsByRisk: ControlsByRisk = Object.fromEntries(results.map(({ result, riskId }) => [riskId, result.data ?? []]));
  return { state: 'populated', controlsByRisk };
}

const RISKS_OPERATION = 'GET /v1/risk_assessments/{assessmentId}/risks';

/*
 * Phase 17 (D-26; "The loader's risks"): a released assessment's participant risk items as the report's
 * AssessmentRiskListItem. Release readiness refuses unconfirmed AI, so a released assessment holds no risk being
 * prepared: one that does, or one without its number, is the risk list's contract mismatch (null), never rendered.
 */
function releasedRisksOf(items: readonly ParticipantRiskListItem[], allowPrepared = false): ParticipantViewRisk[] | null {
  const risks: ParticipantViewRisk[] = [];
  for (const item of items) {
    if ((item.beingPrepared && !allowPrepared) || !item.documentId || !item.riskNumber) return null;
    const { issueStatement: _issue, riskCause: _cause, potentialImpact: _impact, inherentRatingRationale: _inherent, residualRatingRationale: _residual, beingPrepared, ...risk } = item;
    // The parse always serves the rows; a read without them leaves the block unknown, never empty.
    const decision: { decision?: DecisionBlock } = Array.isArray(item.decisions) ? { decision: { authority: item.authority, decisions: item.decisions } } : {};
    risks.push(beingPrepared ? { ...risk, beingPrepared, ...decision } : { ...risk, ...decision });
  }
  return risks;
}

type RisksRead =
  | { readonly state: 'populated'; readonly risks: readonly ParticipantViewRisk[] }
  | { readonly state: 'not-found' | 'permission' | 'error' | 'unavailable' }
  | { readonly state: 'contract-mismatch'; readonly operation: string };

/* One risk list read as the loader branches on it; the route logs a contract mismatch, as it does the detail's. */
function risksRead<T>(result: TransportResult<readonly T[]>, project: (items: readonly T[]) => ParticipantViewRisk[] | null): RisksRead {
  if (result.error?.status === 404) return notFoundResult;
  if (result.error) return stateForStatus(result.error.status ?? 500);
  if (!result.data) return { state: 'unavailable' };
  const risks = project(result.data);
  return risks ? { state: 'populated', risks } : { state: 'contract-mismatch', operation: RISKS_OPERATION };
}

/**
 * The Requestor's released reads exactly as the released page made them before 19-12: the detail, the risks, then each
 * Risk's control implementations. Any 404 is not-found; a contract mismatch at the detail names its operation.
 *
 * Phase 17 (D-27, D-29; 17-17): a participant reads the assessment from the gate on. The report route keeps the default,
 * so an unreleased assessment is `not-yet-available` (§6.6); the participant page passes `beforeRelease: 'read'` and
 * reads it in its stage, a Risk being prepared masked (D-26), each other Risk with its control implementations.
 */
export async function loadRequestorReleasedAssessment(documentId: string, { beforeRelease = 'not-yet-available' }: { beforeRelease?: 'read' | 'not-yet-available' } = {}): Promise<RequestorReleasedAssessment> {
  const assessmentResult = await readReleasedAssessment(documentId);
  if (assessmentResult.error?.status === 404) return notFoundResult;
  if (assessmentResult.error?.kind === 'response-contract-mismatch') {
    return { state: 'contract-mismatch', operation: assessmentResult.error.operation ?? 'unknown operation' };
  }
  if (assessmentResult.error) return stateForStatus(assessmentResult.error.status ?? 500);
  if (!assessmentResult.data) return notFoundResult;
  const released = assessmentResult.data.stage === 'released';
  if (!released && beforeRelease === 'not-yet-available') return { state: 'not-yet-available' };

  /*
   * WD-01 (D-27): Strapi serves an analyst (who reads here only once released) the analyst's risk items, and every other
   * reader the participant's, so the risks are read as the reader is served them.
   */
  const detail = assessmentResult.data;
  // Phase 17.1 (D-51): the analyst's risk list carries no decisions; the analyst detail's risks do.
  const analystDecision = (riskId: string) => (detail.actor === 'analyst' ? detail.decisionsByRisk?.[riskId] ?? null : null);
  const read = assessmentResult.data.actor === 'analyst'
    ? risksRead(await listAssessmentRisks(documentId), (items) => items.map((item) => ({ ...item, decision: analystDecision(item.documentId) })))
    : risksRead(await listReleasedAssessmentRisks(documentId), (items) => releasedRisksOf(items, !released));
  if (read.state !== 'populated') return read;
  const { risks } = read;

  const descendants = await readControlsByRisk(risks.filter((risk) => !risk.beingPrepared), listReleasedControlImplementations);
  if (descendants.state !== 'populated') return descendants;
  return { state: 'populated', assessment: assessmentResult.data, risks, controlsByRisk: descendants.controlsByRisk };
}

/** The participant's own response and the rounds they read (17-UI-SPEC §6.3, §8; D-31, D-36), or why they could not be read. */
export type ParticipantResponseReads =
  | { readonly state: 'none' }
  | { readonly state: 'not-found' | 'error' }
  | { readonly state: 'populated'; readonly myResponse: MyResponse; readonly roundsView: ResponseRoundsView };

/**
 * Phase 17 (17-17): the participant page's second reads, made only for a participant once a round has opened (a legacy
 * released assessment has none): their own response (`getMyResponse`) and every round with its submitted responses. A
 * 404 is the page's not-found, as the detail's is; any other failure its error state.
 */
export async function loadParticipantResponse(documentId: string, assessment: ReleasedAssessmentDetailForActor): Promise<ParticipantResponseReads> {
  if (assessment.actor !== 'participant' || !assessment.participation?.responseRound) return { state: 'none' };
  const [mine, rounds] = await Promise.all([getMyResponse(documentId), listResponseRounds(documentId)]);
  if (mine.error?.status === 404 || rounds.error?.status === 404) return { state: 'not-found' };
  if (mine.error || !mine.data || rounds.error || !rounds.data) return { state: 'error' };
  return { state: 'populated', myResponse: mine.data, roundsView: rounds.data };
}

/*
 * The analyst's own cached detail read, as the analyst page makes it. Wrapped lazily so a module that never calls it
 * (the Requestor's routes) never touches the analyst read.
 */
export const readAnalystReleasedAssessment = cache((documentId: string) => getAnalystAssessment(documentId));

export type AnalystReleasedAssessment = {
  readonly assessment: AnalystAssessmentDetail;
  readonly risks: readonly AssessmentRiskListItem[];
  readonly controlsByRisk: ControlsByRisk;
};

/**
 * The analyst's released reads (D-14, D-15): the review gate first, then the analyst detail and its server-computed
 * `released`, then the released risks read and each Risk's control implementations. Null when the gate, the read or
 * the released flag refuses: the report route renders the in-shell not-found. A failure that is not a refusal throws,
 * so the route's error boundary renders.
 */
export async function loadAnalystReleasedAssessment(documentId: string): Promise<AnalystReleasedAssessment | null> {
  if (!(await canViewerReviewAssessments())) return null;
  const assessmentResult = await readAnalystReleasedAssessment(documentId);
  const refused = (error: TransportFailure | null) => error?.status === 404 || error?.status === 403;
  if (refused(assessmentResult.error) || (!assessmentResult.error && !assessmentResult.data)) return null;
  if (assessmentResult.error) {
    if (assessmentResult.error.kind === 'response-contract-mismatch') logContractMismatch(assessmentResult.error.operation ?? 'unknown operation');
    throw new Error('The released assessment could not be read.');
  }
  if (!assessmentResult.data?.released) return null;

  const risksResult = await listAssessmentRisks(documentId);
  if (refused(risksResult.error)) return null;
  if (risksResult.error || !risksResult.data) throw new Error('The released assessment’s risks could not be read.');

  const descendants = await readControlsByRisk(risksResult.data, listControlImplementations);
  if (descendants.state === 'not-found' || descendants.state === 'permission') return null;
  if (descendants.state !== 'populated') throw new Error('The released assessment’s mitigation controls could not be read.');
  return { assessment: assessmentResult.data, risks: risksResult.data, controlsByRisk: descendants.controlsByRisk };
}
