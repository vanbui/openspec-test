import { z } from 'zod';

/*
 * Phase 20 (20-10; D-13 to D-17; 20-UI-SPEC §7): the register detail's post-release block, the living state of a
 * released risk as the analyst reads it (RiskDetail's tracking, decisionReview, residualReview, closure, allowedActs and
 * withheldReason). Every field is null, or the acts empty, for a risk under assessment.
 */
const personSchema = z.object({ documentId: z.string().min(1).max(255), displayName: z.string().nullable() }).strict();
const isoDate = z.iso.date();

export const treatmentTrackingSchema = z.object({
  riskId: z.string().min(1).max(255),
  applicable: z.boolean(),
  tracked: z.boolean(),
  closed: z.boolean(),
  progress: z.enum(['Not Started', 'In Progress', 'Complete']),
  progressRecordedInCsrm: z.boolean(),
  status: z.enum(['Not Started', 'In Progress', 'Overdue', 'Complete']).nullable(),
  dueState: z.enum(['overdue', 'due-soon', 'later', 'no-target-date', 'complete-or-closed', 'not-tracked']),
  resolveDate: isoDate.nullable(),
  plan: z.string().nullable(),
  treatmentOwner: personSchema.nullable(),
  completion: z.object({
    at: z.string(),
    by: personSchema.nullable(),
    part: z.enum(['treatment-owner', 'risk-owner', 'executive-approver', 'control-owner', 'security-analyst']).nullable(),
    statement: z.string().nullable(),
  }).strict().nullable(),
  lastProgressUpdate: z.object({ at: z.string(), by: personSchema.nullable() }).strict().nullable(),
}).strict();

export const riskPostReleaseShape = {
  tracking: treatmentTrackingSchema.nullable(),
  decisionReview: z.object({
    date: isoDate.nullable(),
    state: z.enum(['not-confirmed', 'reviewer-missing', 'overdue', 'due', 'due-soon', 'later']),
    outcome: z.string().nullable(),
    opensOn: isoDate.nullable(),
    intervalMonths: z.number().int().nullable(),
    lastConfirmation: z.object({ by: personSchema.nullable(), at: z.string(), outcome: z.string().nullable() }).strict().nullable(),
  }).strict().nullable(),
  residualReview: z.object({ reviewedBy: personSchema.nullable(), reviewedAt: z.string().nullable(), rationale: z.string().nullable() }).strict().nullable(),
  closure: z.object({ closedOn: isoDate, closedBy: personSchema.nullable(), reason: z.string().nullable() }).strict().nullable(),
  allowedActs: z.array(z.string()).max(20),
  withheldReason: z.enum(['own-request', 'holds-part']).nullable(),
} as const;
