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
import { servedControlLabel } from '../assessments/control-label';
import type { MyResponse, ResponseDecision, ResponseDecisionResult, ResponseDraft, ResponseIssue, ResponseRound, ResponseRoundsView, RiskOwnerNominationResult, RiskOwnerPair } from './response-domain';
import {
  myResponseResponseSchema,
  responseDecisionResponseSchema,
  responseDraftSchema,
  responseIncompleteIssuesSchema,
  responseRoundResponseSchema,
  responseRoundsViewResponseSchema,
  riskOwnerNominationResponseSchema,
} from './responses-schema';

/*
 * The typed API layer for the analyst's side of the response stage (17-UI-SPEC §2 to §4; D-09, D-12, D-17; AGENTS.md:
 * no raw fetch, no facade). Each function names its literal contract path through the generated client and parses the
 * response with its closed parser; a refusal crosses only as the transport's closed reason. Strapi decides who may
 * nominate, release and close (17-05, 17-06, 17-09) and re-validates every input; nothing here is authorisation.
 * 17-16 adds the rounds read and the decision batch; 17-17 the participant's own response: its read, save and submission.
 */
const documentIdSchema = z.string().trim().min(1).max(255);
const roundNumberSchema = z.number().int().min(1).max(20);
/* RiskOwnerNominationRequest: 1 to 200 pairs, each Risk named once, the owner an id or null. */
const ownersSchema = z.array(z.object({ riskId: z.string().min(1).max(255), ownerId: z.string().min(1).max(255).nullable() }).strict())
  .min(1).max(200).refine((owners) => new Set(owners.map((owner) => owner.riskId)).size === owners.length);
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

const parseRound = (value: unknown): ResponseRound => responseRoundResponseSchema.parse(value).data;

/** Sets each named Risk's owner in one transaction, or clears it with null (D-17, D-19; 17-05). */
export async function nominateRiskOwners(assessmentId: string, owners: readonly RiskOwnerPair[]): Promise<TransportResult<RiskOwnerNominationResult>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const parsed = ownersSchema.safeParse(owners);
  if (!id.success || !parsed.success) return normalizeTransportError(undefined, 400);
  return call(
    'nominateRiskOwners',
    (client) => client.PUT('/v1/risk_assessments/{assessmentId}/risk_owners', { params: { path: { assessmentId: id.data } }, body: { owners: parsed.data } }),
    (value) => riskOwnerNominationResponseSchema.parse(value).data,
  );
}

/** Releases the assessment for response: opens its next round, with the optional message to participants (D-09, D-13). */
export async function openResponseRound(assessmentId: string, input: { readonly message?: string }): Promise<TransportResult<ResponseRound>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const message = input.message === undefined ? undefined : messageSchema.safeParse(input.message);
  if (!id.success || (message !== undefined && !message.success)) return normalizeTransportError(undefined, 400);
  const body = message === undefined ? {} : { message: message.data };
  return call(
    'openResponseRound',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/response_rounds', { params: { path: { assessmentId: id.data } }, body }),
    parseRound,
  );
}

/** Closes the open round, ending every outstanding participant's turn in it (D-12). */
export async function closeResponseRound(assessmentId: string, roundNumber: number): Promise<TransportResult<ResponseRound>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const round = roundNumberSchema.safeParse(roundNumber);
  if (!id.success || !round.success) return normalizeTransportError(undefined, 400);
  return call(
    'closeResponseRound',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/response_rounds/{roundNumber}/close', { params: { path: { assessmentId: id.data, roundNumber: round.data } }, body: {} }),
    parseRound,
  );
}

/* ResponseDecisionRequest: 1 to 200 decisions, each item named once; reject needs a reason (trimmed, 1 to 500). */
const reasonSchema = z.string().trim().min(1).max(500);
const decisionSchema = z.object({
  itemId: z.string().min(1).max(255),
  action: z.enum(['accept', 'reject', 'restore']),
  accept: z.object({
    controlId: z.string().min(1).max(255).optional(),
    controlStatus: z.enum(['Existing', 'Planned']).optional(),
    ownerId: z.string().min(1).max(255).nullable().optional(),
    dueDate: z.iso.date().nullable().optional(),
    evidence: z.string().min(1).max(2_000).nullable().optional(),
    effectivenessRating: z.enum(['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']).optional(),
  }).strict().optional(),
  reason: reasonSchema.optional(),
}).strict().refine((decision) => decision.action !== 'reject' || decision.reason !== undefined)
  .refine((decision) => decision.accept === undefined || decision.action === 'accept');
const decisionsSchema = z.array(decisionSchema).min(1).max(200)
  .refine((decisions) => new Set(decisions.map((decision) => decision.itemId)).size === decisions.length);

/*
 * F1 (17-UI-SPEC §8.2): the server serves an added control's label as `{number} · {name}`, and a seeded name repeats the
 * number. The read names it by the control label rule (control-label.ts), so every note, toast and refusal names the
 * control with its number once.
 */
function withControlLabels(view: ResponseRoundsView): ResponseRoundsView {
  return {
    rounds: view.rounds.map(({ round, responses }) => ({
      round,
      responses: responses.map((response) => ({
        ...response,
        items: response.items.map((item) => item.decision?.controlLabel
          ? { ...item, decision: { ...item.decision, controlLabel: servedControlLabel(item.decision.controlLabel) } }
          : item),
      })),
    })),
  };
}

/** Every response round of the assessment, newest first, with the responses submitted in it (D-36; 17-11). */
export async function listResponseRounds(assessmentId: string): Promise<TransportResult<ResponseRoundsView>> {
  const id = documentIdSchema.safeParse(assessmentId);
  if (!id.success) return normalizeTransportError(undefined, 400);
  return call(
    'listResponseRounds',
    (client) => client.GET('/v1/risk_assessments/{assessmentId}/response_rounds', { params: { path: { assessmentId: id.data } } }),
    (value) => withControlLabels(responseRoundsViewResponseSchema.parse(value).data),
  );
}

/** Decides items of submitted responses in one transaction: add a control, make an owner, reject, or Undo (D-38, D-39; 17-13). */
export async function decideResponseItems(assessmentId: string, decisions: readonly ResponseDecision[]): Promise<TransportResult<ResponseDecisionResult>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const parsed = decisionsSchema.safeParse(decisions);
  if (!id.success || !parsed.success) return normalizeTransportError(undefined, 400);
  return call(
    'decideResponseItems',
    (client) => client.POST('/v1/risk_assessments/{assessmentId}/response_decisions', { params: { path: { assessmentId: id.data } }, body: { decisions: parsed.data } }),
    (value) => responseDecisionResponseSchema.parse(value).data,
  );
}

/* ---- 17-17 (17-UI-SPEC §6.3, §6.4, §7; D-31 to D-35): the participant's own response ---- */

const expectedSavedAtSchema = z.iso.datetime({ offset: true }).nullable();
const parseMyResponse = (value: unknown): MyResponse => myResponseResponseSchema.parse(value).data;

/** The caller's own response in the open round, or else in the latest round, with the Risks they may respond on (D-31, D-34). */
export async function getMyResponse(assessmentId: string): Promise<TransportResult<MyResponse>> {
  const id = documentIdSchema.safeParse(assessmentId);
  if (!id.success) return normalizeTransportError(undefined, 400);
  return call(
    'getMyResponse',
    (client) => client.GET('/v1/risk_assessments/{assessmentId}/my_response', { params: { path: { assessmentId: id.data } } }),
    parseMyResponse,
  );
}

/**
 * Saves the whole draft against the savedAt last read: a save never fails for being incomplete (D-31). It names the round
 * the page shows, so the server refuses it with RESPONSE_ROUND_NOT_OPEN when that round is no longer the open one
 * (amendment item 4, 2026-11-07).
 */
export async function saveMyResponse(assessmentId: string, input: { readonly expectedSavedAt: string | null; readonly draft: ResponseDraft; readonly roundNumber: number }): Promise<TransportResult<MyResponse>> {
  const id = documentIdSchema.safeParse(assessmentId);
  const expectedSavedAt = expectedSavedAtSchema.safeParse(input.expectedSavedAt);
  const draft = responseDraftSchema.safeParse(input.draft);
  const round = roundNumberSchema.safeParse(input.roundNumber);
  if (!id.success || !expectedSavedAt.success || !draft.success || !round.success) return normalizeTransportError(undefined, 400);
  return call(
    'saveMyResponse',
    (client) => client.PUT('/v1/risk_assessments/{assessmentId}/my_response', { params: { path: { assessmentId: id.data } }, body: { expectedSavedAt: expectedSavedAt.data, draft: draft.data, roundNumber: round.data } }),
    parseMyResponse,
  );
}

/** A refused submission, with what it still needs when the server answers RESPONSE_INCOMPLETE (D-35). */
export type SubmitMyResponseResult = TransportResult<MyResponse> & { readonly issues?: readonly ResponseIssue[] };

function servedIssues(body: unknown): readonly ResponseIssue[] | undefined {
  const error = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined;
  const details = typeof error === 'object' && error !== null ? (error as { details?: unknown }).details : undefined;
  const issues = typeof details === 'object' && details !== null ? (details as { issues?: unknown }).issues : undefined;
  const parsed = responseIncompleteIssuesSchema.safeParse(issues);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Submits the draft saved at `expectedSavedAt` for the round the page shows (amendment item 4); the server checks
 * completeness again and answers what is missing.
 */
export async function submitMyResponse(assessmentId: string, input: { readonly expectedSavedAt: string | null; readonly roundNumber: number }): Promise<SubmitMyResponseResult> {
  const id = documentIdSchema.safeParse(assessmentId);
  const expectedSavedAt = expectedSavedAtSchema.safeParse(input.expectedSavedAt);
  const round = roundNumberSchema.safeParse(input.roundNumber);
  if (!id.success || !expectedSavedAt.success || !round.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.POST('/v1/risk_assessments/{assessmentId}/my_response/submit', { params: { path: { assessmentId: id.data } }, body: { expectedSavedAt: expectedSavedAt.data, roundNumber: round.data } });
    if (error !== undefined || data === undefined) {
      const refused = normalizeTransportError(error, response.status);
      const issues = refused.error?.reason === 'RESPONSE_INCOMPLETE' ? servedIssues(error) : undefined;
      return issues ? { ...refused, issues } : refused;
    }
    return { data: parseMyResponse(data), error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('submitMyResponse');
    return normalizeTransportError(error);
  }
}

export const contractResponseParsers: readonly ContractResponseParser[] = [
  { label: 'nominateRiskOwners', component: 'RiskOwnerNominationResponse', parser: riskOwnerNominationResponseSchema },
  { label: 'openResponseRound', component: 'ResponseRoundResponse', parser: responseRoundResponseSchema },
  { label: 'closeResponseRound', component: 'ResponseRoundResponse', parser: responseRoundResponseSchema },
  { label: 'listResponseRounds', path: '/v1/risk_assessments/{assessmentId}/response_rounds', method: 'get', parser: responseRoundsViewResponseSchema },
  { label: 'decideResponseItems', component: 'ResponseDecisionResponse', parser: responseDecisionResponseSchema },
  { label: 'getMyResponse', component: 'MyResponseResponse', parser: myResponseResponseSchema },
  { label: 'saveMyResponse', component: 'MyResponseResponse', parser: myResponseResponseSchema },
  { label: 'submitMyResponse', component: 'MyResponseResponse', parser: myResponseResponseSchema },
];

export const responseParserModule = {
  modulePath: 'features/responses/responses-service.ts',
  mode: 'parsers' as const,
  parsers: contractResponseParsers,
};
