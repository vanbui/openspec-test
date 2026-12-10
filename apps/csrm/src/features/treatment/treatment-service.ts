import 'server-only';

import {
  createStrapiClient,
  normalizeTransportError,
  type StrapiClient,
  type TransportError,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import type { RiskHistoryPage } from '../risk-curation/risk-curation-domain';
import {
  ownerRiskDetailResponseSchema,
  ownerRiskHistoryResponseSchema,
  progressNoteResponseSchema,
  riskReviewStateResponseSchema,
  treatmentConflictResponseSchema,
  treatmentTrackingResponseSchema,
  type OwnerRiskDetail,
  type ProgressNote,
  type RiskReviewState,
  type TreatmentTracking,
} from './treatment-schema';

/*
 * Phase 20 (20-16; D-08, D-10, D-19 to D-21): the owner risk page's reads and treatment acts, through the typed server
 * client only. Strapi decides every act (Role → Function → FunctionAPI and the part held on the risk); this module only
 * carries the answer. A 409 TREATMENT_CHANGED also returns the current tracking facts the server sent, so a stale form
 * shows them with the typed input kept (20-UI-SPEC §4.5).
 */
export const responseParserModule = {
  modulePath: 'features/treatment/treatment-service.ts',
  mode: 'parsers' as const,
  parsers: [
    {
      label: 'treatment.getMyRisk',
      component: 'OwnerRiskDetailResponse',
      parser: ownerRiskDetailResponseSchema,
      // The contract leaves lastConfirmation an open object; the owner read serves the register detail's shape (20-10).
      narrowedPaths: ['data.decisionReview.lastConfirmation.by', 'data.decisionReview.lastConfirmation.at', 'data.decisionReview.lastConfirmation.outcome'],
    },
    { label: 'treatment.setTreatmentProgress', component: 'TreatmentTrackingResponse', parser: treatmentTrackingResponseSchema },
    { label: 'treatment.completeTreatment', component: 'TreatmentTrackingResponse', parser: treatmentTrackingResponseSchema },
    { label: 'treatment.reopenTreatment', component: 'TreatmentTrackingResponse', parser: treatmentTrackingResponseSchema },
    { label: 'treatment.changeTreatment', component: 'TreatmentTrackingResponse', parser: treatmentTrackingResponseSchema },
    { label: 'treatment.addProgressNote', component: 'ProgressNoteResponse', parser: progressNoteResponseSchema },
    { label: 'treatment.reviewDecision', component: 'RiskReviewStateResponse', parser: riskReviewStateResponseSchema },
    {
      label: 'treatment.getMyRiskHistory',
      component: 'OwnerRiskHistoryResponse',
      parser: ownerRiskHistoryResponseSchema,
      // The contract leaves pagination an open object; the owner read serves the analyst history's four counts (16).
      narrowedPaths: ['meta.pagination.page', 'meta.pagination.pageSize', 'meta.pagination.pageCount', 'meta.pagination.total'],
    },
  ] as const satisfies readonly ContractResponseParser[],
};

type ClientResponse = { data?: unknown; error?: unknown; response: { status: number } };

export type TreatmentActResult =
  | { data: TreatmentTracking; error: null; current?: undefined }
  | { data: null; error: TransportError; current?: TreatmentTracking };

async function read<T>(invoke: (client: StrapiClient) => Promise<ClientResponse>, parse: (payload: unknown) => T): Promise<TransportResult<T>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await invoke(client);
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parse(data), error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

async function act(invoke: (client: StrapiClient) => Promise<ClientResponse>): Promise<TreatmentActResult> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await invoke(client);
    if (error !== undefined || data === undefined) {
      const failure = normalizeTransportError(error, response.status).error as TransportError;
      const conflict = response.status === 409 ? treatmentConflictResponseSchema.safeParse(error) : null;
      return conflict?.success ? { data: null, error: failure, current: conflict.data.error.details.current } : { data: null, error: failure };
    }
    return { data: treatmentTrackingResponseSchema.parse(data).data, error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

export function getMyRisk(riskId: string): Promise<TransportResult<OwnerRiskDetail>> {
  return read(
    (client) => client.GET('/v1/my_risks/{riskId}', { params: { path: { riskId } } }) as Promise<ClientResponse>,
    (payload) => ownerRiskDetailResponseSchema.parse(payload).data,
  );
}

export function setTreatmentProgress(riskId: string, input: { progress: 'Not Started' | 'In Progress'; base: { progress: TreatmentTracking['progress'] } }): Promise<TreatmentActResult> {
  return act((client) => client.PUT('/v1/risks/{riskId}/treatment/progress', { params: { path: { riskId } }, body: input }) as Promise<ClientResponse>);
}

export function completeTreatment(riskId: string, input: { evidenceStatement: string; base: { progress: TreatmentTracking['progress'] } }): Promise<TreatmentActResult> {
  return act((client) => client.POST('/v1/risks/{riskId}/treatment/completion', { params: { path: { riskId } }, body: input }) as Promise<ClientResponse>);
}

export function reopenTreatment(riskId: string, input: { reason?: string; undo?: true; base: { completedAt: string | null } }): Promise<TreatmentActResult> {
  return act((client) => client.POST('/v1/risks/{riskId}/treatment/reopening', { params: { path: { riskId } }, body: input }) as Promise<ClientResponse>);
}

export type TreatmentChangeField = 'treatmentResolveDate' | 'treatmentPlan' | 'treatmentOwner';

export function changeTreatment(riskId: string, input: { field: TreatmentChangeField; value: string; reason: string; base: { value: string | null } }): Promise<TreatmentActResult> {
  return act((client) => client.PATCH('/v1/risks/{riskId}/treatment', { params: { path: { riskId } }, body: input }) as Promise<ClientResponse>);
}

/** Phase 20 (20-17; D-11): one plain-text progress note on a released risk's treatment. */
export function addProgressNote(riskId: string, text: string): Promise<TransportResult<ProgressNote>> {
  return read(
    (client) => client.POST('/v1/risks/{riskId}/treatment/notes', { params: { path: { riskId } }, body: { text } }) as Promise<ClientResponse>,
    (payload) => progressNoteResponseSchema.parse(payload).data,
  );
}

/** Phase 20 (20-17; D-17): the reviewer confirms, or does not confirm, a standing acceptance or exception. */
export function reviewDecision(riskId: string, input: { outcome: 'confirmed' | 'not-confirmed'; rationale: string; base: { reviewDate: string | null } }): Promise<TransportResult<RiskReviewState>> {
  return read(
    (client) => client.POST('/v1/risks/{riskId}/decision_reviews', { params: { path: { riskId } }, body: input }) as Promise<ClientResponse>,
    (payload) => riskReviewStateResponseSchema.parse(payload).data,
  );
}

/** Phase 20 (20-17; D-19): one page of a released risk's history after release, newest first, for the risk's people. */
export function getMyRiskHistory(riskId: string, query: { page?: number; pageSize?: number }): Promise<TransportResult<RiskHistoryPage>> {
  return read(
    (client) => client.GET('/v1/my_risks/{riskId}/history', { params: { path: { riskId }, query } }) as Promise<ClientResponse>,
    (payload) => {
      const { data, meta } = ownerRiskHistoryResponseSchema.parse(payload);
      return { events: data, pagination: meta.pagination, recordedFrom: meta.recordedFrom };
    },
  );
}
