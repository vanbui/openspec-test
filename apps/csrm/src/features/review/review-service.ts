import 'server-only';

import { z } from 'zod';

import {
  createStrapiClient,
  normalizeResponseParserError,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import type { AcceptanceRound, AssessmentReviewState, ReviewPerson } from './review-domain';
import {
  acceptanceRoundResponseSchema,
  assessmentReviewResponseSchema,
  peerApproversResponseSchema,
} from './review-schema';

/*
 * The typed API layer for the review and the submission (Phase 17.1 D-05 to D-14, D-21; 17.1-UI-SPEC §2, §3; AGENTS.md:
 * no raw fetch, no facade). Each function names its literal contract path through the generated client and parses the
 * response with its closed parser; a refusal crosses only as the transport's closed reason. Strapi decides who may mark
 * reviewed, ask, approve and submit (17.1-05, 17.1-07) and re-validates every input; nothing here is authorisation.
 */
const documentIdSchema = z.string().trim().min(1).max(255);
const instantSchema = z.iso.datetime({ offset: true });
const personIdSchema = z.string().min(1).max(255).nullable();
const searchSchema = z.string().trim().min(1).max(100);
const messageSchema = z.string().max(2_000);

type ClientCall = (client: StrapiClient) => Promise<{ data?: unknown; error?: unknown; response: { status: number } }>;

/** One call: the client's response parsed, a refusal normalised, and a response outside the contract named by operation. */
async function call<T>(operation: string, request: ClientCall, parse: (value: unknown) => T): Promise<TransportResult<T>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await request(client);
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parse(data), error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError(operation);
    return normalizeTransportError(error);
  }
}

const parseReview = (value: unknown): AssessmentReviewState => assessmentReviewResponseSchema.parse(value).data;

/** Marks the assessment reviewed by the assigned analyst (D-05). */
export async function markReviewed(assessmentId: string): Promise<TransportResult<AssessmentReviewState>> {
  const id = documentIdSchema.safeParse(assessmentId);
  if (!id.success) return normalizeTransportError(undefined, 400);
  return call(
    'markReviewed',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/review', { params: { path: { assessmentId: id.data } }, body: {} }),
    parseReview,
  );
}

/** Withdraws the review recorded at `reviewedAt`, the Undo of Mark reviewed (D-06). */
export async function undoReview(assessmentId: string, reviewedAt: string): Promise<TransportResult<AssessmentReviewState>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const at = instantSchema.safeParse(reviewedAt);
  if (!id.success || !at.success) return normalizeTransportError(undefined, 400);
  return call(
    'undoReview',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/review/undo', { params: { path: { assessmentId: id.data } }, body: { reviewedAt: at.data } }),
    parseReview,
  );
}

/** The colleagues who may approve the current review, matched by part of a display name when one is typed (D-12). */
export async function listPeerApprovers(assessmentId: string, search?: string): Promise<TransportResult<ReviewPerson[]>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const q = search === undefined || search.trim() === '' ? undefined : searchSchema.safeParse(search);
  if (!id.success || (q !== undefined && !q.success)) return normalizeTransportError(undefined, 400);
  return call(
    'listPeerApprovers',
    (client) => client.GET('/v1/risk_assessments/{assessmentId}/peer_approvers', {
      params: { path: { assessmentId: id.data }, ...(q === undefined ? {} : { query: { q: q.data } }) },
    }),
    (value) => peerApproversResponseSchema.parse(value).data,
  );
}

/** Asks a colleague to approve the current review, or nobody (the ask's Undo), against the colleague last seen (D-11, D-13). */
export async function setPeerApprover(assessmentId: string, input: { readonly approverId: string | null; readonly expectedApproverId: string | null }): Promise<TransportResult<AssessmentReviewState>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const approverId = personIdSchema.safeParse(input.approverId);
  const expectedApproverId = personIdSchema.safeParse(input.expectedApproverId);
  if (!id.success || !approverId.success || !expectedApproverId.success) return normalizeTransportError(undefined, 400);
  return call(
    'setPeerApprover',
    (client) => client.PUT('/v1/risk_assessments/{assessmentId}/peer_approver', {
      params: { path: { assessmentId: id.data } },
      body: { approverId: approverId.data, expectedApproverId: expectedApproverId.data },
    }),
    parseReview,
  );
}

/** Approves the review recorded at `reviewedAt` as the named second Security Analyst (D-12, D-14). */
export async function approveAsPeer(assessmentId: string, reviewedAt: string): Promise<TransportResult<AssessmentReviewState>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const at = instantSchema.safeParse(reviewedAt);
  if (!id.success || !at.success) return normalizeTransportError(undefined, 400);
  return call(
    'approveAsPeer',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/peer_approval', { params: { path: { assessmentId: id.data } }, body: { reviewedAt: at.data } }),
    parseReview,
  );
}

/** Submits the final assessment: opens its next acceptance round, with the optional message to its deciders (D-21). */
export async function submitFinalAssessment(assessmentId: string, input: { readonly message?: string }): Promise<TransportResult<AcceptanceRound>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const message = input.message === undefined ? undefined : messageSchema.safeParse(input.message);
  if (!id.success || (message !== undefined && !message.success)) return normalizeTransportError(undefined, 400);
  const body = message === undefined ? {} : { message: message.data };
  return call(
    'submitFinalAssessment',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/acceptance_rounds', { params: { path: { assessmentId: id.data } }, body }),
    (value) => acceptanceRoundResponseSchema.parse(value).data,
  );
}

export const contractResponseParsers: readonly ContractResponseParser[] = [
  { label: 'markReviewed', component: 'AssessmentReviewResponse', parser: assessmentReviewResponseSchema },
  { label: 'undoReview', component: 'AssessmentReviewResponse', parser: assessmentReviewResponseSchema },
  { label: 'listPeerApprovers', component: 'PeerApproversResponse', parser: peerApproversResponseSchema },
  { label: 'setPeerApprover', component: 'AssessmentReviewResponse', parser: assessmentReviewResponseSchema },
  { label: 'approveAsPeer', component: 'AssessmentReviewResponse', parser: assessmentReviewResponseSchema },
  { label: 'submitFinalAssessment', component: 'AcceptanceRoundResponse', parser: acceptanceRoundResponseSchema },
];

export const responseParserModule = {
  modulePath: 'features/review/review-service.ts',
  mode: 'parsers' as const,
  parsers: contractResponseParsers,
};
