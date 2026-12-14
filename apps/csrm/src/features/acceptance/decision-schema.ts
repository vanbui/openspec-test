import { z } from 'zod';

/*
 * Phase 17.1 (17.1-09, moved here by 17.1-12; record 2, "What Participants Read"; D-52): the decision row
 * (RiskDecisionView: never a fingerprint or a snapshot) and the authority a rating needs (RiskAuthority), closed. The
 * assessment reads (assessment-server-schema.ts, server-only) and the Risk Register's risk detail (risk-schema.ts) parse
 * them with the one definition. Server code only: client modules take their types, never this runtime.
 */
export const decisionPersonSchema = z.object({ documentId: z.string(), displayName: z.string() }).strict();
export const decisionIdSchema = z.string().min(1).max(255);
export const decisionAuthoritySchema = z.enum(['risk-owner', 'risk-owner-with-executive-approval', 'executive-exception']);

/*
 * Phase 17.2 (D-14; 17.2-07): one server-built comparison (SnapshotComparison) of a stored snapshot with the
 * participant-visible content now: each field unchanged, changed or not recorded, and each control implementation by id.
 * The web formats the values; it never diffs.
 */
const comparedValueSchema = z.union([
  z.string(), z.number(), z.boolean(), z.null(),
  z.object({ documentId: z.string().min(1), label: z.string().nullable() }).strict(),
]);
const fieldComparisonSchema = z.object({
  key: z.string().min(1).max(64),
  state: z.enum(['unchanged', 'changed', 'not-recorded']),
  before: comparedValueSchema,
  after: comparedValueSchema,
}).strict();
export const snapshotComparisonSchema = z.object({
  fields: z.array(fieldComparisonSchema).max(64),
  controlImplementations: z.array(z.object({
    id: z.string().min(1),
    controlNumber: z.string().nullable(),
    controlName: z.string().nullable(),
    state: z.enum(['added', 'removed', 'changed', 'unchanged']),
    fields: z.array(fieldComparisonSchema).max(16),
  }).strict()).max(1_000),
  nothingChanged: z.boolean(),
}).strict();
export const riskDecisionViewSchema = z.object({
  id: decisionIdSchema,
  riskId: decisionIdSchema,
  riskNumber: z.string().nullable(),
  roundNumber: z.number().int().min(1).nullable(),
  act: z.enum(['decide', 'propose', 'approve', 'void']),
  part: z.enum(['risk-owner', 'executive-approver']).nullable(),
  actor: decisionPersonSchema.nullable(),
  choice: z.enum(['Accept', 'Treat']).nullable(),
  rationale: z.string().nullable(),
  comment: z.string().nullable(),
  treatmentPlan: z.string().nullable(),
  treatmentOwner: decisionPersonSchema.nullable(),
  treatmentResolveDate: z.iso.date().nullable(),
  reviewDate: z.iso.date().nullable(),
  authority: decisionAuthoritySchema.nullable(),
  residualRating: z.string().nullable(),
  revision: z.number().int().min(1).nullable(),
  supersedesId: decisionIdSchema.nullable(),
  approvesId: decisionIdSchema.nullable(),
  voidsIds: z.array(decisionIdSchema),
  voidCause: z.enum(['risk-changed', 'risk-withdrawn']).nullable(),
  voidRoundNumber: z.number().int().min(1).nullable(),
  recordedAt: z.iso.datetime({ offset: true }).nullable(),
  // Phase 17.2 (D-14; 17.2-07): served by the acceptance read only, on each of its rows; absent from every other read.
  comparison: snapshotComparisonSchema.nullable().optional(),
}).strict();
export const riskAuthoritySchema = z.object({
  kind: decisionAuthoritySchema,
  reviewIntervalMonths: z.number().int().min(1),
  exception: z.boolean(),
  executiveApproverRequired: z.boolean(),
  /* Phase 22 (22-07; D-14): whether the appetite the risk is judged under expects it treated; the Accept rationale asks why treatment isn't practicable when it does. */
  treatmentExpected: z.boolean(),
}).strict();

/** RegisterRiskDecision (D-52): a released Risk's decision group on the Risk Register's risk detail. */
export const registerRiskDecisionSchema = z.object({
  authority: riskAuthoritySchema.nullable(),
  decisions: z.array(riskDecisionViewSchema).max(1_000),
}).strict();
