import 'server-only';

import { z } from 'zod';

import type { ContractResponseParser } from '@/features/assessments/assessment-service';
import {
  createStrapiClient,
  normalizeResponseParserError,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '@/lib/api/transport/server-client';

import { acceptanceRoundResponseSchema } from '@/features/review/review-schema';
import type { AcceptanceRound } from '@/features/review/review-domain';

import {
  contestAnswerBodySchema,
  contestEntryResponseSchema,
  contestListQuerySchema,
  contestPointListResponseSchema,
  contestPointNumberSchema,
  contestPointQuerySchema,
  contestPointResponseSchema,
  contestReplyBodySchema,
  contestResolveBodySchema,
  contestUndoBodySchema,
  contestWithdrawBodySchema,
  raiseContestPointBodySchema,
  returnAcceptanceRoundBodySchema,
  type ContestAnswerBody,
  type ContestEntry,
  type ContestListQuery,
  type ContestPointDetail,
  type ContestPointList,
  type ContestPointQuery,
  type ContestReplyBody,
  type ContestResolveBody,
  type ContestUndoBody,
  type ContestWithdrawBody,
  type RaiseContestPointBody,
  type ReturnAcceptanceRoundBody,
} from './contest-schema';

/*
 * Phase 17.2 (17.2-10; D-02, D-04 to D-11, D-16, D-19; AGENTS.md: no raw fetch, no facade): the typed API layer for
 * every contest point act. Each function names its literal contract path through the generated client and reads the
 * response with its closed parser; a refusal crosses only as the transport's status and closed reason. Strapi decides
 * who may raise, reply, answer, resolve, withdraw, undo and send back, and re-validates every input; nothing here is
 * authorisation (T-17.2-31).
 */
const documentIdSchema = z.string().trim().min(1).max(255);
const roundNumberSchema = z.number().int().min(1).max(20);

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

/** Raises a point in the open acceptance round on a target the raiser can read (D-04, D-06). Answers 201 with the point. */
export async function raiseContestPoint(assessmentId: string, body: RaiseContestPointBody): Promise<TransportResult<ContestPointDetail>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const raise = raiseContestPointBodySchema.safeParse(body);
  if (!id.success || !raise.success) return normalizeTransportError(undefined, 400);
  return call(
    'raiseContestPoint',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/contest_points', { params: { path: { assessmentId: id.data } }, body: raise.data }),
    (value) => contestPointResponseSchema.parse(value).data,
  );
}

/** The panel filter as the list's query (§4): points as status, mine as 'true', and nothing for a filter not set. */
function listQuery(query: z.output<typeof contestListQuerySchema>): Record<string, string | number> {
  return {
    ...(query.points === undefined ? {} : { status: query.points }),
    ...(query.round === undefined ? {} : { round: query.round }),
    ...(query.riskId === undefined ? {} : { riskId: query.riskId }),
    ...(query.target === undefined ? {} : { target: query.target }),
    ...(query.mine ? { mine: 'true' } : {}),
    ...(query.page === undefined ? {} : { page: query.page }),
    ...(query.pageSize === undefined ? {} : { pageSize: query.pageSize }),
  };
}

/** Lists the assessment's points, open first, with the counts by status over every filter but status (D-05, D-16). */
export async function listContestPoints(assessmentId: string, query: ContestListQuery = {}): Promise<TransportResult<ContestPointList>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const filter = contestListQuerySchema.safeParse(query);
  if (!id.success || !filter.success) return normalizeTransportError(undefined, 400);
  const served = listQuery(filter.data);
  return call(
    'listContestPoints',
    (client) => client.GET('/v1/risk_assessments/{assessmentId}/contest_points', {
      params: { path: { assessmentId: id.data }, ...(Object.keys(served).length > 0 ? { query: served } : {}) },
    }),
    (value) => {
      const page = contestPointListResponseSchema.parse(value);
      return { points: page.data, pagination: page.meta.pagination, counts: page.meta.counts };
    },
  );
}

/** Reads one point with its snapshot, comparison, a page of its thread and the viewer's acts (D-05, D-14, D-16). */
export async function getContestPoint(assessmentId: string, pointNumber: number, query: ContestPointQuery = {}): Promise<TransportResult<ContestPointDetail>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const point = contestPointNumberSchema.safeParse(pointNumber);
  const page = contestPointQuerySchema.safeParse(query);
  if (!id.success || !point.success || !page.success) return normalizeTransportError(undefined, 400);
  return call(
    'getContestPoint',
    (client) => client.GET('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}', {
      params: { path: { assessmentId: id.data, pointNumber: point.data }, ...(Object.keys(page.data).length > 0 ? { query: page.data } : {}) },
    }),
    (value) => contestPointResponseSchema.parse(value).data,
  );
}

/** Appends a reply as the last entry the caller saw (D-07). Answers 201 with the entry. */
export async function replyToContestPoint(assessmentId: string, pointNumber: number, body: ContestReplyBody): Promise<TransportResult<ContestEntry>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const point = contestPointNumberSchema.safeParse(pointNumber);
  const reply = contestReplyBodySchema.safeParse(body);
  if (!id.success || !point.success || !reply.success) return normalizeTransportError(undefined, 400);
  return call(
    'replyToContestPoint',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies', { params: { path: { assessmentId: id.data, pointNumber: point.data } }, body: reply.data }),
    (value) => contestEntryResponseSchema.parse(value).data,
  );
}

/** A Security Analyst's answer, Changed or Kept, as the last entry they saw (D-08). Answers 201 with the entry. */
export async function answerContestPoint(assessmentId: string, pointNumber: number, body: ContestAnswerBody): Promise<TransportResult<ContestEntry>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const point = contestPointNumberSchema.safeParse(pointNumber);
  const answer = contestAnswerBodySchema.safeParse(body);
  if (!id.success || !point.success || !answer.success) return normalizeTransportError(undefined, 400);
  return call(
    'answerContestPoint',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers', { params: { path: { assessmentId: id.data, pointNumber: point.data } }, body: answer.data }),
    (value) => contestEntryResponseSchema.parse(value).data,
  );
}

/** The raiser resolves an answered point (D-09). */
export async function resolveContestPoint(assessmentId: string, pointNumber: number, body: ContestResolveBody): Promise<TransportResult<ContestPointDetail>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const point = contestPointNumberSchema.safeParse(pointNumber);
  const act = contestResolveBodySchema.safeParse(body);
  if (!id.success || !point.success || !act.success) return normalizeTransportError(undefined, 400);
  return call(
    'resolveContestPoint',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve', { params: { path: { assessmentId: id.data, pointNumber: point.data } }, body: act.data }),
    (value) => contestPointResponseSchema.parse(value).data,
  );
}

/** The raiser withdraws an open or answered point; with viaUndo it is the raise's Undo, at sequence 0 (D-06, D-09). */
export async function withdrawContestPoint(assessmentId: string, pointNumber: number, body: ContestWithdrawBody): Promise<TransportResult<ContestPointDetail>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const point = contestPointNumberSchema.safeParse(pointNumber);
  const act = contestWithdrawBodySchema.safeParse(body);
  if (!id.success || !point.success || !act.success) return normalizeTransportError(undefined, 400);
  return call(
    'withdrawContestPoint',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw', { params: { path: { assessmentId: id.data, pointNumber: point.data } }, body: act.data }),
    (value) => contestPointResponseSchema.parse(value).data,
  );
}

/** The raiser undoes their own last resolution or withdrawal while the window lasts (D-09). */
export async function undoContestPointAct(assessmentId: string, pointNumber: number, body: ContestUndoBody): Promise<TransportResult<ContestPointDetail>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const point = contestPointNumberSchema.safeParse(pointNumber);
  const act = contestUndoBodySchema.safeParse(body);
  if (!id.success || !point.success || !act.success) return normalizeTransportError(undefined, 400);
  return call(
    'undoContestPointAct',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo', { params: { path: { assessmentId: id.data, pointNumber: point.data } }, body: act.data }),
    (value) => contestPointResponseSchema.parse(value).data,
  );
}

/**
 * A risk owner or executive approver sends the open round back with an optional message (D-11). The round reads through
 * review-schema.ts's one AcceptanceRound parser (F-W6); a blank message is none, so it is not sent.
 */
export async function returnAcceptanceRound(assessmentId: string, roundNumber: number, body: ReturnAcceptanceRoundBody = {}): Promise<TransportResult<AcceptanceRound>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const round = roundNumberSchema.safeParse(roundNumber);
  const sendBack = returnAcceptanceRoundBodySchema.safeParse(body);
  if (!id.success || !round.success || !sendBack.success) return normalizeTransportError(undefined, 400);
  const message = sendBack.data.message;
  return call(
    'returnAcceptanceRound',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/acceptance_rounds/{roundNumber}/return', {
      params: { path: { assessmentId: id.data, roundNumber: round.data } },
      body: message ? { message } : {},
    }),
    (value) => acceptanceRoundResponseSchema.parse(value).data,
  );
}

export const contractResponseParsers: readonly ContractResponseParser[] = [
  { label: 'raiseContestPoint', component: 'ContestPointResponse', parser: contestPointResponseSchema },
  { label: 'listContestPoints', component: 'ContestPointListResponse', parser: contestPointListResponseSchema },
  { label: 'getContestPoint', component: 'ContestPointResponse', parser: contestPointResponseSchema },
  { label: 'replyToContestPoint', component: 'ContestEntryResponse', parser: contestEntryResponseSchema },
  { label: 'answerContestPoint', component: 'ContestEntryResponse', parser: contestEntryResponseSchema },
  { label: 'resolveContestPoint', component: 'ContestPointResponse', parser: contestPointResponseSchema },
  { label: 'withdrawContestPoint', component: 'ContestPointResponse', parser: contestPointResponseSchema },
  { label: 'undoContestPointAct', component: 'ContestPointResponse', parser: contestPointResponseSchema },
  { label: 'returnAcceptanceRound', component: 'AcceptanceRoundResponse', parser: acceptanceRoundResponseSchema },
];

export const responseParserModule = {
  modulePath: 'features/contest-points/contest-service.ts',
  mode: 'parsers' as const,
  parsers: contractResponseParsers,
};
