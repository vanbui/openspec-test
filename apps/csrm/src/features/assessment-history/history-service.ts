import 'server-only';

import { z } from 'zod';

import type { ContractResponseParser } from '@/features/assessments/assessment-service';
import {
  createStrapiClient,
  normalizeResponseParserError,
  normalizeTransportError,
  type TransportResult,
} from '@/lib/api/transport/server-client';

import { assessmentHistoryQuerySchema, assessmentHistoryResponseSchema, type AssessmentHistory, type AssessmentHistoryQuery } from './history-schema';

/*
 * Phase 17.2 (17.2-10; D-15, D-19, D-20; ASSESS-26; AGENTS.md: no raw fetch, no facade): the typed read of an
 * assessment's history, round by round. It names its literal contract path through the generated client and reads the
 * response with its closed parser; a refusal crosses only as the transport's status and closed reason. Strapi decides
 * who may read which events (a participant never receives the review log), so nothing here is authorisation.
 */
const documentIdSchema = z.string().trim().min(1).max(255);

/** The history's windows, newest first: the two newest (recent, the default) or all, every event or one kind of them. */
export async function getAssessmentHistory(assessmentId: string, query: AssessmentHistoryQuery = {}): Promise<TransportResult<AssessmentHistory>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const selection = assessmentHistoryQuerySchema.safeParse(query);
  if (!id.success || !selection.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.GET('/v1/risk_assessments/{assessmentId}/history', {
      params: { path: { assessmentId: id.data }, ...(Object.keys(selection.data).length > 0 ? { query: selection.data } : {}) },
    });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: assessmentHistoryResponseSchema.parse(data).data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('getAssessmentHistory');
    return normalizeTransportError(error);
  }
}

export const contractResponseParsers: readonly ContractResponseParser[] = [
  { label: 'getAssessmentHistory', component: 'AssessmentHistoryResponse', parser: assessmentHistoryResponseSchema },
];

export const responseParserModule = {
  modulePath: 'features/assessment-history/history-service.ts',
  mode: 'parsers' as const,
  parsers: contractResponseParsers,
};
