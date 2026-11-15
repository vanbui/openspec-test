import { z } from 'zod';

import type { MyResponse, ResponseDecisionResult, ResponseDraft, ResponseIssue, ResponseRound, ResponseRoundsView, RiskOwnerNominationResult } from './response-domain';

/*
 * The closed parsers for the response stage's operations (17-UI-SPEC §2 to §4; D-09, D-12, D-17): exactly the
 * contract's RiskOwnerNominationResponse and ResponseRoundResponse, no stricter, so the parity inventory's boundary
 * values pass. Only the server-only typed service (responses-service.ts) loads this module, so no client module reaches
 * zod through it (zod-client-boundary.test.ts).
 */

const personSchema = z.object({ documentId: z.string(), displayName: z.string() }).strict();
const recordIdSchema = z.string().min(1).max(255);

export const responseRoundSchema = z.object({
  number: z.number().int().min(1).max(20),
  openedAt: z.iso.datetime({ offset: true }),
  openedBy: personSchema.nullable(),
  message: z.string().max(2_000).nullable(),
  closedAt: z.iso.datetime({ offset: true }).nullable(),
  closedBy: personSchema.nullable(),
  askedCount: z.number().int().min(0),
  submittedCount: z.number().int().min(0),
}).strict() satisfies z.ZodType<ResponseRound>;

export const responseRoundResponseSchema = z.object({ data: responseRoundSchema }).strict();

export const riskOwnerNominationResultSchema = z.object({
  applied: z.array(z.object({ riskId: recordIdSchema, previousOwnerId: recordIdSchema.nullable(), ownerId: recordIdSchema.nullable() }).strict()),
  unchanged: z.array(z.object({ riskId: recordIdSchema }).strict()),
}).strict() satisfies z.ZodType<RiskOwnerNominationResult>;

export const riskOwnerNominationResponseSchema = z.object({ data: riskOwnerNominationResultSchema }).strict();

/* ---- 17-16 (17-UI-SPEC §8, §9; D-36, D-38): the rounds read and the decision batch ---- */

const uniqueValues = (values: readonly string[]) => new Set(values).size === values.length;
const instantSchema = z.iso.datetime({ offset: true });

const responseItemDecisionViewSchema = z.object({
  decision: z.enum(['accepted', 'rejected', 'lapsed']),
  reason: z.string().max(500).nullable(),
  decidedBy: personSchema.nullable(),
  decidedAt: instantSchema.nullable(),
  changed: z.array(z.enum(['controlStatus', 'ownerId', 'dueDate', 'evidence'])).max(4).refine(uniqueValues, 'Changed values repeat.'),
  controlImplementationId: z.string().min(1).max(255).nullable(),
  controlLabel: z.string().max(520).nullable(),
  previousOwner: personSchema.nullable(),
}).strict();

const responseItemViewSchema = z.object({
  documentId: z.string(),
  riskId: z.string(),
  position: z.number().int().min(1),
  kind: z.enum(['proposed-control', 'proposed-owner', 'comment']),
  controlKey: z.string().nullable(),
  title: z.string().max(200).nullable(),
  description: z.string().max(2_000).nullable(),
  controlStatus: z.enum(['Existing', 'Planned']).nullable(),
  owner: personSchema.nullable(),
  dueDate: z.iso.date().nullable(),
  evidence: z.string().max(2_000).nullable(),
  reason: z.string().max(500).nullable(),
  text: z.string().max(2_000).nullable(),
  decision: responseItemDecisionViewSchema.nullable(),
}).strict();

const submittedResponseSchema = z.object({
  documentId: z.string(),
  responder: personSchema,
  parts: z.array(z.enum(['requestor', 'risk-owner'])).max(2).refine(uniqueValues, 'Parts repeat.'),
  former: z.boolean(),
  submittedAt: instantSchema,
  nothingToAdd: z.boolean(),
  items: z.array(responseItemViewSchema).max(500),
}).strict();

/** ResponseRoundsView (D-36): every round newest first, with the responses submitted in it. */
export const responseRoundsViewSchema = z.object({
  rounds: z.array(z.object({ round: responseRoundSchema, responses: z.array(submittedResponseSchema).max(1_001) }).strict()).max(20),
}).strict() satisfies z.ZodType<ResponseRoundsView>;

export const responseRoundsViewResponseSchema = z.object({ data: responseRoundsViewSchema }).strict();

/** ResponseDecisionResult (D-38): what the batch applied, in the request's order, and what it found already so. */
export const responseDecisionResultSchema = z.object({
  applied: z.array(z.object({
    itemId: z.string().min(1).max(255),
    action: z.enum(['accept', 'reject', 'restore']),
    controlImplementationId: z.string().min(1).max(255).optional(),
  }).strict()),
  unchanged: z.array(z.object({ itemId: z.string().min(1).max(255) }).strict()),
}).strict() satisfies z.ZodType<ResponseDecisionResult>;

export const responseDecisionResponseSchema = z.object({ data: responseDecisionResultSchema }).strict();

/* ---- 17-17 (17-UI-SPEC §6.3, §6.4, §7; D-31 to D-35): the participant's own response ---- */

/** ResponseDraftControl: one proposed mitigation control, saved however incomplete. */
const responseDraftControlSchema = z.object({
  key: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  title: z.string().max(200).optional(),
  description: z.string().max(2_000).optional(),
  status: z.enum(['Existing', 'Planned']),
  ownerId: z.string().min(1).max(255).optional(),
  dueDate: z.iso.date().optional(),
  evidence: z.string().max(2_000).optional(),
}).strict();

/** ResponseDraftRisk: what the participant proposes on one Risk, each control key once. */
const responseDraftRiskSchema = z.object({
  riskId: z.string().min(1).max(255),
  controls: z.array(responseDraftControlSchema).max(10).refine((controls) => uniqueValues(controls.map((control) => control.key)), 'Control keys repeat.'),
  proposedOwner: z.object({ ownerId: z.string().min(1).max(255), reason: z.string().max(500).optional() }).strict().optional(),
  comment: z.string().max(2_000).optional(),
}).strict();

/** ResponseDraft: the envelope v1, each Risk at most once. */
export const responseDraftSchema = z.object({
  schemaVersion: z.literal(1),
  nothingToAdd: z.boolean(),
  risks: z.array(responseDraftRiskSchema).max(500).refine((risks) => uniqueValues(risks.map((risk) => risk.riskId)), 'Risks repeat.'),
}).strict() satisfies z.ZodType<ResponseDraft>;

/** MyResponse (D-31, D-34): the caller's own response in the open round, or else in the latest round. */
export const myResponseSchema = z.object({
  round: z.object({ number: z.number().int().min(1).max(20), openedAt: instantSchema, closedAt: instantSchema.nullable() }).strict().nullable(),
  status: z.enum(['requested', 'draft', 'submitted', 'not-submitted']).nullable(),
  savedAt: instantSchema.nullable(),
  submittedAt: instantSchema.nullable(),
  nothingToAdd: z.boolean(),
  carriedFromRound: z.number().int().min(1).max(19).nullable(),
  draft: responseDraftSchema,
  permittedRiskIds: z.array(z.string().min(1)).max(1_000),
  people: z.array(personSchema).max(500),
  assignedAnalystId: z.string().min(1).max(255).nullable(),
}).strict() satisfies z.ZodType<MyResponse>;

export const myResponseResponseSchema = z.object({ data: myResponseSchema }).strict();

/** ResponseIncompleteErrorResponse's issues: what a submission still needs. */
export const responseIncompleteIssuesSchema = z.array(z.object({
  riskId: z.string().min(1).nullable(),
  key: z.string().min(1).optional(),
  field: z.enum(['title', 'ownerId', 'dueDate', 'evidence', 'reason', 'nothingToAdd']),
}).strict()).min(1).max(500) satisfies z.ZodType<ResponseIssue[]>;
