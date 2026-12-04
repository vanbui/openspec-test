import 'server-only';

import { z } from 'zod';

import {
  MY_RISK_NEXT_STEPS,
  MY_RISK_PARTS,
  MY_RISK_STAGES,
  type MyRiskItem,
  type MyRisksPagination,
} from './my-risks-domain';

/*
 * Phase 20 (20-18; D-20; the contract's MyRiskItem, MyRisksListResponse and MyRisksSummaryResponse): the list's closed
 * parsers, server-only, so the list's client component imports their types from the domain module and no zod reaches
 * the route's first load. Every bound is the contract's own.
 */
const personSchema = z.object({ documentId: z.string(), displayName: z.string().nullable(), isViewer: z.boolean() }).strict();

const trackingSchema = z.object({
  applicable: z.boolean(),
  status: z.string().nullable(),
  progress: z.enum(['Not Started', 'In Progress', 'Complete']),
  dueState: z.enum(['overdue', 'due-soon', 'later', 'no-target-date', 'complete-or-closed', 'not-tracked']),
  resolveDate: z.string().nullable(),
}).strict();

export const myRiskItemSchema: z.ZodType<MyRiskItem> = z.object({
  id: z.string().min(1).max(255),
  riskNumber: z.string().nullable(),
  riskStatement: z.string().nullable(),
  parts: z.array(z.enum(MY_RISK_PARTS)).max(4),
  residualRating: z.string().nullable(),
  stage: z.enum(MY_RISK_STAGES),
  closed: z.boolean(),
  tracking: trackingSchema.nullable(),
  treatmentOwner: personSchema.nullable(),
  decisionReview: z.object({
    date: z.string().nullable(),
    state: z.enum(['not-confirmed', 'reviewer-missing', 'overdue', 'due', 'due-soon', 'later']),
  }).strict().nullable(),
  nextStep: z.enum(MY_RISK_NEXT_STEPS).nullable(),
  assessment: z.object({ id: z.string(), assessmentNumber: z.string().nullable() }).strict(),
  destination: z.enum(['owner-page', 'decision-view']),
}).strict();

const paginationSchema: z.ZodType<MyRisksPagination> = z.object({
  page: z.number().int(),
  pageSize: z.number().int(),
  pageCount: z.number().int(),
  total: z.number().int(),
}).strict();

export const myRisksListResponseSchema = z.object({
  data: z.array(myRiskItemSchema).max(100),
  meta: z.object({ pagination: paginationSchema }).strict(),
}).strict();

export type MyRisksSummary = { readonly needsYou: number; readonly overdueTreatments: number; readonly dueSoonTreatments: number; readonly reviewsDue: number };

const countSchema = z.number().int().min(0);
export const myRisksSummaryResponseSchema = z.object({
  data: z.object({ needsYou: countSchema, overdueTreatments: countSchema, dueSoonTreatments: countSchema, reviewsDue: countSchema }).strict(),
}).strict();
