import { z } from 'zod';

import { snapshotComparisonSchema } from '@/features/acceptance/decision-schema';

/*
 * Phase 17.2 (17.2-10; D-15, D-19, D-20; ASSESS-26 criterion 4): the closed parser of the assessment history read,
 * exactly the contract's AssessmentHistory, HistoryWindowView and HistoryEventView, no stricter, so the parity
 * inventory's boundary values pass. The contract declares an event as one closed object whose kind names which of its
 * optional keys it carries, and this parser reads it the same way: the kind from the closed vocabulary, every key
 * known, any other refused. A void's comparison reads through decision-schema.ts's one SnapshotComparison parser.
 * Server code only: the typed service loads it, so no client module reaches zod through it (zod-client-boundary.test.ts).
 */

const timestampSchema = z.iso.datetime({ offset: true });
const roundNumberSchema = z.number().int().min(1);

/** HistoryEventKind: the history's closed event kinds; review-logged and rework-risks-changed are analyst-only. */
export const HISTORY_EVENT_KINDS = [
  'response-round-opened', 'response-submitted', 'response-round-closed',
  'acceptance-round-opened', 'acceptance-round-recalled', 'acceptance-round-returned', 'acceptance-round-completed',
  'decision-recorded', 'decision-voided',
  'contest-point-raised', 'contest-point-replied', 'contest-point-answered', 'contest-point-resolved', 'contest-point-withdrawn', 'contest-point-undone',
  'review-logged', 'rework-risks-changed',
] as const;
export const historyEventKindSchema = z.enum(HISTORY_EVENT_KINDS);

const historyPartsSchema = z.array(z.enum(['requestor', 'risk-owner', 'executive-approver', 'security-analyst'])).max(4)
  .refine((parts) => new Set(parts).size === parts.length, 'Parts repeat.');

/** HistoryEventView (D-15): the common facts, then the keys its kind carries. */
export const historyEventSchema = z.object({
  kind: historyEventKindSchema,
  at: timestampSchema,
  actorName: z.string().nullable(),
  parts: historyPartsSchema,
  roundNumber: roundNumberSchema.nullable(),
  message: z.string().max(2_000).nullable().optional(),
  reason: z.string().max(500).nullable().optional(),
  riskId: z.string().min(1).max(255).nullable().optional(),
  riskNumber: z.string().nullable().optional(),
  decision: z.object({
    act: z.enum(['decide', 'propose', 'approve', 'void']),
    choice: z.enum(['Accept', 'Treat']).nullable(),
    revision: roundNumberSchema.nullable(),
    roundNumber: roundNumberSchema.nullable(),
    approvesOwnerName: z.string().nullable(),
  }).strict().optional(),
  voidCause: z.string().nullable().optional(),
  comparison: snapshotComparisonSchema.nullable().optional(),
  pointNumber: roundNumberSchema.optional(),
  targetLabel: z.string().nullable().optional(),
  text: z.string().max(5_000).nullable().optional(),
  answerOutcome: z.enum(['changed', 'kept']).nullable().optional(),
  undoneKind: z.enum(['resolved', 'withdrawn']).nullable().optional(),
  viaUndo: z.boolean().optional(),
  reviewAction: z.enum(['reviewed', 'withdrawn', 'undone', 'peer-approval-requested', 'peer-approval-given']).optional(),
  // Phase 18 (ruling 2): a withdrawn entry's edit kind when its descriptor names a risk (the review log's closed kinds).
  reviewEditKind: z.enum(['fields', 'created', 'withdrawn', 'reinstated', 'owner', 'executive-approver', 'control-added', 'control-updated', 'control-removed', 'ai-accepted', 'response-accepted', 'table-saved', 'import-committed']).nullable().optional(),
  changedRisks: z.array(z.object({ riskId: z.string().min(1).max(255), riskNumber: z.string().nullable() }).strict()).optional(),
}).strict();

/** HistoryWindowView (D-15): a round's window, or for an analyst the period between two rounds; events oldest first. */
export const historyWindowSchema = z.object({
  kind: z.enum(['round', 'between']),
  round: z.object({
    kind: z.enum(['response', 'acceptance']),
    number: roundNumberSchema,
    outcome: z.string().nullable(),
    openedAt: timestampSchema,
    closedAt: timestampSchema.nullable(),
  }).strict(),
  between: z.object({ fromRoundNumber: roundNumberSchema, toRoundNumber: z.number().int().min(2) }).strict().nullable(),
  events: z.array(historyEventSchema),
}).strict();

/** AssessmentHistory (D-15): the selected windows, newest first, and how many earlier windows the read left out. */
export const assessmentHistorySchema = z.object({
  windows: z.array(historyWindowSchema),
  earlierWindowCount: z.number().int().min(0),
}).strict();

export const assessmentHistoryResponseSchema = z.object({ data: assessmentHistorySchema }).strict();

/** The history query (rounds, show), each from the contract's closed values; the defaults send nothing. */
export const assessmentHistoryQuerySchema = z.object({
  rounds: z.enum(['recent', 'all']).optional(),
  show: z.enum(['everything', 'contest-points', 'decisions-and-rounds']).optional(),
}).strict();

export type HistoryEventKind = z.infer<typeof historyEventKindSchema>;
export type HistoryEvent = z.infer<typeof historyEventSchema>;
export type HistoryWindow = z.infer<typeof historyWindowSchema>;
export type AssessmentHistory = z.infer<typeof assessmentHistorySchema>;
export type AssessmentHistoryQuery = z.input<typeof assessmentHistoryQuerySchema>;
