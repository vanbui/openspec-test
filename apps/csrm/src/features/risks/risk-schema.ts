import { z } from 'zod';

import { parseAdministrationListPayload } from '../administration/administration-schema';
import { registerRiskDecisionSchema } from '../acceptance/decision-schema';
import { riskWithdrawalSchema } from '../assessments/assessment-schema';
import { riskPostReleaseShape } from './risk-post-release-schema';
import {
  calendarDate,
  riskRegisterEffectivenessValues,
  riskRegisterImpactedSystemValues,
  riskRegisterMitigationStatuses,
  riskRegisterRatingFilterValues,
  riskRegisterRatings,
  riskRegisterSortValues,
  riskRegisterStages,
  riskRegisterStates,
  riskRegisterTreatmentStatusFilterValues,
  riskRegisterTreatmentStatuses,
  riskRegisterAssessmentTypes,
  riskRegisterDecisionReviewFilters,
  riskRegisterExceptionValues,
  registerPositionValue,
  riskRegisterProgressValues,
  riskRegisterTreatmentActionFilters,
  riskTreatmentActions,
  riskTreatmentDueStates,
  type RiskPickerOption,
} from './risk-domain';

// The vocabularies live in the zod-free risk-domain.ts, so client components can read them without zod.
export {
  formatRiskTargetDate,
  riskRegisterEffectivenessLabels,
  riskRegisterEffectivenessValues,
  riskRegisterImpactedSystemValues,
  riskRegisterMitigationStatusLabels,
  riskRegisterMitigationStatuses,
  riskRegisterRatingFilterValues,
  riskRegisterRatings,
  riskRegisterSortValues,
  riskRegisterStageLabels,
  riskRegisterStages,
  riskRegisterStateLabels,
  riskRegisterStates,
  riskRegisterTreatmentStatusFilterValues,
  riskRegisterTreatmentStatuses,
  riskTreatmentActions,
  riskTreatmentDueStateLabels,
  riskTreatmentDueStates,
  type RiskPickerOption,
  type RiskRegisterStage,
  type RiskTreatmentAction,
  type RiskTreatmentDueState,
} from './risk-domain';

/*
 * Phase 20 (D-03 item 6, D-09; 20-04): the closed parser takes exactly the published dueState vocabulary, in the one
 * rule's order (TREATMENT_DUE_STATES, specification TreatmentDueState), so 'not-tracked' parses on the row and in the
 * query; the type check fails the build if the list drifts from that order.
 */
const riskRegisterDueStates = riskTreatmentDueStates satisfies readonly ['overdue', 'due-soon', 'later', 'no-target-date', 'complete-or-closed', 'not-tracked'];

const firstValue = (value: unknown): unknown => Array.isArray(value) ? value[0] : value;
const queryText = z.preprocess(firstValue, z.string().trim().max(200).catch(''));
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(firstValue, z.enum(values).optional().catch(undefined));
const optionalOpaqueId = z.preprocess(firstValue, z.string().trim().min(1).max(200)
  .regex(/^[A-Za-z0-9_-]+$/).optional().catch(undefined));
/** Phase 20 (D-22): a division or business unit, trimmed, 1 to 200 characters; anything else is absent. */
const optionalScopeText = z.preprocess(firstValue, z.string().trim().min(1).max(200).optional().catch(undefined));
/** Phase 21 (21-12; D-03 item 5): a position filter, read by the domain's one reader so the loading state reads alike. */
const optionalPosition = z.preprocess(registerPositionValue, z.string().optional());
const queryPage = z.preprocess((value) => {
  const parsed = Number(firstValue(value));
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 1_000_000 ? parsed : 1;
}, z.number().int().min(1).max(1_000_000));
const queryPageSize = z.preprocess((value) => {
  const parsed = Number(firstValue(value));
  return parsed === 10 || parsed === 25 || parsed === 50 ? parsed : 25;
}, z.union([z.literal(10), z.literal(25), z.literal(50)]));

const targetDateQuerySchema = z.string()
  .refine((value) => calendarDate(value) === value, 'Target date must be a valid calendar date.')
  .optional();

export const riskRegisterQuerySchema = z.object({
  q: queryText.default(''),
  treatmentStatus: optionalEnum(riskRegisterTreatmentStatusFilterValues),
  inherentRating: optionalEnum(riskRegisterRatingFilterValues),
  residualRating: optionalEnum(riskRegisterRatingFilterValues),
  riskOwner: optionalOpaqueId,
  treatmentOwner: optionalOpaqueId,
  assessment: optionalOpaqueId,
  system: optionalOpaqueId,
  asset: optionalOpaqueId,
  stage: optionalEnum(riskRegisterStages),
  treatmentAction: optionalEnum(riskRegisterTreatmentActionFilters),
  dueState: optionalEnum(riskRegisterDueStates),
  assessmentType: optionalEnum(riskRegisterAssessmentTypes),
  division: optionalScopeText,
  businessUnit: optionalScopeText,
  control: optionalOpaqueId,
  riskType: optionalOpaqueId,
  progress: optionalEnum(riskRegisterProgressValues),
  decisionReview: optionalEnum(riskRegisterDecisionReviewFilters),
  // Phase 21 (21-12; D-03 item 5; rulings 12 and 14): the positions and the recorded exemption.
  inherentLikelihood: optionalPosition,
  inherentConsequence: optionalPosition,
  residualLikelihood: optionalPosition,
  residualConsequence: optionalPosition,
  exception: optionalEnum(riskRegisterExceptionValues),
  mitigationEffectiveness: optionalEnum(riskRegisterEffectivenessValues),
  impactedSystem: optionalEnum(riskRegisterImpactedSystemValues),
  mitigationStatus: optionalEnum(riskRegisterMitigationStatuses),
  state: optionalEnum(riskRegisterStates),
  targetDateFrom: targetDateQuerySchema,
  targetDateTo: targetDateQuerySchema,
  sort: z.preprocess(firstValue, z.enum(riskRegisterSortValues).catch('targetDate:asc')).default('targetDate:asc'),
  page: queryPage.default(1),
  pageSize: queryPageSize.default(25),
}).strip().superRefine(({ targetDateFrom, targetDateTo }, context) => {
  if (targetDateFrom && targetDateTo && targetDateFrom > targetDateTo) {
    context.addIssue({
      code: 'custom',
      path: ['targetDateTo'],
      message: 'Target date to must not precede Target date from.',
    });
  }
}).overwrite((query) => {
  // Research Pitfall 21: no impacted system never travels with a chosen system, which Strapi refuses; the system wins.
  if (!query.system || !query.impactedSystem) return query;
  const { impactedSystem: _dropped, ...withSystem } = query;
  return withSystem;
});

export type RiskRegisterQuery = z.infer<typeof riskRegisterQuerySchema>;
export type RiskRegisterApiQuery = Omit<RiskRegisterQuery, 'q'> & { q?: string };

export function parseRiskRegisterQuery(input: unknown): RiskRegisterQuery {
  return riskRegisterQuerySchema.parse(input);
}

export function parseRiskOwnerSearch(input: unknown): string {
  return z.string().catch('').parse(input).trim().slice(0, 100);
}

export function serializeRiskRegisterQuery(query: RiskRegisterQuery): RiskRegisterApiQuery {
  const parsed = riskRegisterQuerySchema.parse(query);
  return {
    ...(parsed.q ? { q: parsed.q } : {}),
    ...(parsed.treatmentStatus ? { treatmentStatus: parsed.treatmentStatus } : {}),
    ...(parsed.inherentRating ? { inherentRating: parsed.inherentRating } : {}),
    ...(parsed.residualRating ? { residualRating: parsed.residualRating } : {}),
    ...(parsed.riskOwner ? { riskOwner: parsed.riskOwner } : {}),
    ...(parsed.treatmentOwner ? { treatmentOwner: parsed.treatmentOwner } : {}),
    ...(parsed.assessment ? { assessment: parsed.assessment } : {}),
    ...(parsed.system ? { system: parsed.system } : {}),
    ...(parsed.asset ? { asset: parsed.asset } : {}),
    ...(parsed.stage ? { stage: parsed.stage } : {}),
    ...(parsed.treatmentAction ? { treatmentAction: parsed.treatmentAction } : {}),
    ...(parsed.dueState ? { dueState: parsed.dueState } : {}),
    ...(parsed.assessmentType ? { assessmentType: parsed.assessmentType } : {}),
    ...(parsed.division ? { division: parsed.division } : {}),
    ...(parsed.businessUnit ? { businessUnit: parsed.businessUnit } : {}),
    ...(parsed.control ? { control: parsed.control } : {}),
    ...(parsed.riskType ? { riskType: parsed.riskType } : {}),
    ...(parsed.progress ? { progress: parsed.progress } : {}),
    ...(parsed.decisionReview ? { decisionReview: parsed.decisionReview } : {}),
    ...(parsed.inherentLikelihood ? { inherentLikelihood: parsed.inherentLikelihood } : {}),
    ...(parsed.inherentConsequence ? { inherentConsequence: parsed.inherentConsequence } : {}),
    ...(parsed.residualLikelihood ? { residualLikelihood: parsed.residualLikelihood } : {}),
    ...(parsed.residualConsequence ? { residualConsequence: parsed.residualConsequence } : {}),
    ...(parsed.exception ? { exception: parsed.exception } : {}),
    ...(parsed.mitigationEffectiveness ? { mitigationEffectiveness: parsed.mitigationEffectiveness } : {}),
    ...(parsed.impactedSystem ? { impactedSystem: parsed.impactedSystem } : {}),
    ...(parsed.mitigationStatus ? { mitigationStatus: parsed.mitigationStatus } : {}),
    ...(parsed.state ? { state: parsed.state } : {}),
    ...(parsed.targetDateFrom ? { targetDateFrom: parsed.targetDateFrom } : {}),
    ...(parsed.targetDateTo ? { targetDateTo: parsed.targetDateTo } : {}),
    sort: parsed.sort,
    page: parsed.page,
    pageSize: parsed.pageSize,
  };
}

const documentIdSchema = z.string().trim().min(1).max(255);
const boundedText = z.string().max(65_535);
const ratingSchema = z.enum(riskRegisterRatings);
const userSchema = z.object({
  documentId: documentIdSchema,
  displayName: z.string().trim().min(1).max(255),
}).strict();
const assessmentSchema = z.object({
  documentId: documentIdSchema,
  assessmentNumber: z.string().trim().min(1).max(255),
  title: z.string().trim().min(1).max(255),
}).strict();
const selectedLabelSchema = z.object({
  documentId: documentIdSchema,
  label: z.string().trim().min(1).max(255),
}).strict();
const selectedAssessmentLabelSchema = selectedLabelSchema.extend({
  // Two valid 255-character fields joined by " · ", matching the assessment picker.
  label: z.string().trim().min(1).max(513),
});

export const riskRegisterItemSchema = z.object({
  documentId: documentIdSchema,
  riskNumber: z.string().trim().min(1).max(255),
  riskStatement: boundedText.nullable(),
  inherentRating: ratingSchema.nullable(),
  residualRating: ratingSchema.nullable(),
  treatmentStatus: z.enum(riskRegisterTreatmentStatuses).nullable(),
  treatmentOwner: userSchema.nullable(),
  targetDate: z.iso.date().nullable(),
  treatmentDueState: z.enum(riskRegisterDueStates),
  assessment: assessmentSchema,
  // D-44: the server decides the stage from the Risk's assessment; the client only says it in words.
  stage: z.enum(riskRegisterStages),
  treatmentAction: z.enum(riskTreatmentActions).nullable(),
  accepted: z.boolean(),
  // Phase 20 (D-22, D-23): through the request, and the living state after release.
  assessmentType: z.enum(['Project', 'BAU', 'Other']).nullable(),
  division: z.string().nullable(),
  businessUnit: z.string().nullable(),
  treatmentProgress: z.enum(riskRegisterProgressValues).nullable(),
  resolveDate: z.iso.date().nullable(),
  decisionReview: z.object({
    date: z.iso.date().nullable(),
    state: z.enum(['not-confirmed', 'reviewer-missing', 'overdue', 'due', 'due-soon', 'later']),
  }).strict().nullable(),
  closedOn: z.iso.date().nullable(),
  decision: z.object({
    decidedBy: z.object({ documentId: documentIdSchema, displayName: z.string() }).strict(),
    authority: z.enum(['risk-owner', 'executive-approver']),
  }).strict().nullable(),
}).strict();

/*
 * The served scale (RiskScale), as the register and its heat map read it. The analyst detail's parser is server-only
 * (assessment-server-schema.ts), so the register's closed copy lives here, bounded from above as that one is, its labels
 * free text of the served scale.
 */
const scaleTextSchema = z.string().min(1).max(500);
/** A level's label, read from the served scale: no label is spelled here (Phase 22 configures them; 17.1 D-58). */
const scaleLabelSchema = z.string().min(1).max(64);
export const registerRiskScaleSchema = z.object({
  schemaVersion: z.literal(1),
  likelihoods: z.array(z.object({
    label: scaleLabelSchema,
    score: z.number().int().min(1).max(5),
    description: scaleTextSchema,
  }).strict()).max(5),
  consequences: z.array(z.object({
    label: scaleLabelSchema,
    score: z.number().int().min(1).max(5),
    descriptions: z.object({
      financial: scaleTextSchema, operational: scaleTextSchema, regulatoryLegal: scaleTextSchema,
      reputational: scaleTextSchema, privacy: scaleTextSchema, safety: scaleTextSchema,
    }).strict(),
  }).strict()).max(5),
  bands: z.array(z.object({
    rating: ratingSchema,
    minScore: z.number().int().min(1).max(25),
    maxScore: z.number().int().min(1).max(25),
  }).strict()).max(4),
}).strict();

export const riskRegisterPayloadSchema = z.object({
  data: z.array(riskRegisterItemSchema).max(50),
  meta: z.object({
    pagination: z.object({
      page: z.number().int().min(1).max(1_000_000),
      pageSize: z.union([z.literal(10), z.literal(25), z.literal(50)]),
      pageCount: z.number().int().nonnegative(),
      total: z.number().int().nonnegative(),
    }).strict(),
    selectedLabels: z.object({
      riskOwner: selectedLabelSchema.optional(),
      treatmentOwner: selectedLabelSchema.optional(),
      assessment: selectedAssessmentLabelSchema.optional(),
      system: selectedLabelSchema.optional(),
      asset: selectedLabelSchema.optional(),
    }).strict(),
    // Phase 21 (21-12; F-W17; 17.1 D-58): the served scale, whose labels the position filters take.
    scale: registerRiskScaleSchema,
  }).strict(),
}).strict();

export type RiskRegisterPayload = z.infer<typeof riskRegisterPayloadSchema>;

/*
 * Phase 21 (21-12; D-03 item 4, D-15, D-16; RiskHeatMapResponse): the register's heat map for one query, closed. Each
 * side is the 25 cells of the served scale with their band and count, and the axes' counts off the scale; both sides are
 * present when the map is available, and the matched total is served either way. The cells are bounded from above only,
 * as the contract-instance generator the parity test uses does not honour minItems.
 */
const heatMapCountSchema = z.number().int().nonnegative();
const riskMatrixCountsSchema = z.object({
  cells: z.array(z.object({
    likelihood: z.string().min(1).max(64),
    consequence: z.string().min(1).max(64),
    band: ratingSchema,
    count: heatMapCountSchema,
  }).strict()).max(25),
  offScale: z.object({ likelihood: heatMapCountSchema, consequence: heatMapCountSchema, total: heatMapCountSchema }).strict(),
}).strict();

export const riskHeatMapSchema = z.object({
  available: z.boolean(),
  total: heatMapCountSchema,
  scale: registerRiskScaleSchema,
  inherent: riskMatrixCountsSchema.optional(),
  residual: riskMatrixCountsSchema.optional(),
}).strict();
export const riskHeatMapResponseSchema = z.object({ data: riskHeatMapSchema }).strict();
export type RiskHeatMap = z.infer<typeof riskHeatMapSchema>;

export function parseRiskHeatMapPayload(payload: unknown): RiskHeatMap {
  return riskHeatMapResponseSchema.parse(payload).data;
}
export type RiskRegisterItem = z.infer<typeof riskRegisterItemSchema>;

export function parseRiskRegisterPayload(payload: unknown): RiskRegisterPayload {
  return riskRegisterPayloadSchema.parse(payload);
}

const nullableText = boundedText.nullable();
const nullableDate = z.iso.date().nullable();
const nullableTimestamp = z.iso.datetime({ offset: true }).nullable();
const detailUserSchema = userSchema;
const detailNamedRelationSchema = z.object({
  documentId: documentIdSchema,
  name: z.string().trim().min(1).max(255),
}).strict();
const detailRiskTypeSchema = detailNamedRelationSchema.extend({ description: nullableText }).strict();
const detailAssessmentSchema = assessmentSchema;
const detailControlSchema = z.object({
  documentId: documentIdSchema,
  controlNumber: z.string().trim().min(1).max(255),
  name: z.string().trim().min(1).max(255),
}).strict();
const detailControlImplementationSchema = z.object({
  documentId: documentIdSchema,
  control: detailControlSchema,
  controlOwner: detailUserSchema.nullable(),
  controlStatus: z.enum(['Existing', 'Planned', 'Implemented', 'Retired']).nullable(),
  effectivenessRating: z.enum(['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']).nullable(),
  evidence: nullableText,
  implementationDueDate: nullableDate,
  implementedDate: nullableDate,
  reviewDate: nullableDate,
}).strict();

export const riskDetailSchema = z.object({
  documentId: documentIdSchema,
  riskNumber: z.string().trim().min(1).max(255),
  parentLock: z.enum(['mutable', 'released']),
  issueStatement: nullableText,
  riskStatement: nullableText,
  riskCategory: nullableText,
  riskSubCategory: nullableText,
  riskCause: nullableText,
  potentialImpact: nullableText,
  dataClassification: z.enum(['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive']).nullable(),
  inherentLikelihood: nullableText,
  highestInherentConsequence: nullableText,
  inherentRating: ratingSchema.nullable(),
  inherentRatingRationale: nullableText,
  residualLikelihood: nullableText,
  highestResidualConsequence: nullableText,
  residualRating: ratingSchema.nullable(),
  residualRatingRationale: nullableText,
  controlEffectiveness: z.enum(['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']).nullable(),
  riskVelocity: z.enum(['Low', 'Moderate', 'High', 'Very High']).nullable(),
  identifiedDate: nullableDate,
  targetDate: nullableDate,
  closureDate: nullableDate,
  isExempted: z.boolean().nullable(),
  exemptionReviewDate: nullableTimestamp,
  escalationDetails: nullableText,
  comments: nullableText,
  riskCommunicationDate: nullableDate,
  treatmentAction: z.enum(['Accept', 'Treat']).nullable(),
  treatmentPlan: nullableText,
  treatmentResolveDate: nullableDate,
  treatmentStatus: z.enum(riskRegisterTreatmentStatuses).nullable(),
  riskType: detailRiskTypeSchema.nullable(),
  riskOwner: detailUserSchema.nullable(),
  treatmentOwner: detailUserSchema.nullable(),
  informationSystemImpacted: detailNamedRelationSchema.nullable(),
  informationAssetImpacted: detailNamedRelationSchema.nullable(),
  assessment: detailAssessmentSchema,
  controlImplementations: z.array(detailControlImplementationSchema).max(1_000),
  /** Null on an active Risk; who withdrew it, when and why otherwise (Phase 16 D-45). */
  withdrawal: riskWithdrawalSchema.nullable(),
  /**
   * Phase 17.1 (D-52; RegisterRiskDecision): a released Risk's decision group, its authority and its decision rows; null
   * under assessment and for a Risk released before risk owners recorded decisions in CSRM.
   */
  decision: registerRiskDecisionSchema.nullable(),
  ...riskPostReleaseShape,
  /*
   * 22 verification gap 1 (P22-E3; D-14): the residual ratings the appetite in force makes the executive approver's
   * exception, and those it gives an executive approver, in scale order, for the residual review's lines.
   */
  exceptionRatings: z.array(ratingSchema).max(4),
  executiveApproverRatings: z.array(ratingSchema).max(4),
}).strict();

export const riskDetailPayloadSchema = z.object({ data: riskDetailSchema }).strict();
export type RiskDetail = z.infer<typeof riskDetailSchema>;

export function parseRiskDetailPayload(payload: unknown): RiskDetail {
  return riskDetailPayloadSchema.parse(payload).data;
}

const relationSchema = z.object({ documentId: documentIdSchema, name: z.string().trim().min(1).max(255) }).strict();
/* D-31: the controls that apply to a Risk Type, with RiskTypeApplicableControl's exact bounds (no trim). */
const riskTypeApplicableControlSchema = z.object({
  documentId: z.string().min(1).max(255),
  controlNumber: z.string().min(1).max(255),
  name: z.string().min(1).max(255),
  framework: z.string().min(1).max(255),
}).strict();
const riskTypeSchema = relationSchema.extend({
  description: boundedText.nullable(),
  applicableControls: z.array(riskTypeApplicableControlSchema).max(1_000),
}).strict();
const controlSchema = relationSchema.extend({
  controlNumber: z.string().trim().min(1).max(255),
  description: boundedText.nullable(),
}).strict();
const assessmentSummarySchema = z.object({
  documentId: documentIdSchema,
  assessmentNumber: z.string().trim().min(1).max(255),
  assessmentStatus: z.enum(['draft', 'in-review', 'approved', 'closed']),
  summary: boundedText.nullable(),
  overallRating: ratingSchema.nullable(),
  generatedDate: z.iso.datetime({ offset: true }).nullable(),
  generatedBy: userSchema.nullable(),
  approvalDate: z.iso.datetime({ offset: true }).nullable(),
  requestTitle: z.string().min(1).max(255).nullable(),
  riskCount: z.number().int().nonnegative(),
  highestResidualRating: ratingSchema.nullable(),
  // Phase 17 (D-06): /v1/risk_assessments serves each item's derived stage (AssessmentStage); Phase 17.1 adds awaiting-acceptance.
  stage: z.enum(['not-shared', 'released-for-response', 'with-security-analyst', 'released', 'awaiting-acceptance']),
  // Phase 17.1 (UI-D14): an open acceptance round with every risk decided.
  readyToReleaseAndClose: z.boolean(),
  // Phase 17.2 (17.2-07; D-16): the assessment's open contest points.
  openContestPointCount: z.number().int().nonnegative(),
  // Phase 20 (20-10; D-22): the request's type, division and business unit.
  assessmentType: z.enum(['Project', 'BAU', 'Other']).nullable().optional(),
  division: z.string().nullable().optional(),
  businessUnit: z.string().nullable().optional(),
}).strict();

const pickerSchemas = {
  owners: z.array(userSchema).max(20),
  assessments: z.array(assessmentSummarySchema).max(1_000),
  riskTypes: z.array(riskTypeSchema).max(1_000),
  controls: z.array(controlSchema).max(5_000),
  systems: z.array(relationSchema).max(100),
  assets: z.array(relationSchema).max(100),
} as const;

export type RiskPickerKind = keyof typeof pickerSchemas;

/**
 * The collection routes these pickers read are paged now and answer with
 * pagination meta beside the rows. The schema stays closed; it just knows the
 * envelope it is actually served.
 */
const pickerPaginationSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(1_000),
  pageCount: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
}).strict();

function pickerResponseSchema(kind: RiskPickerKind) {
  return z.object({
    data: pickerSchemas[kind],
    meta: z.object({ pagination: pickerPaginationSchema }).strict().optional(),
  }).strict();
}

/**
 * Exposed to the contract parity guard: these pickers read shared collection
 * routes, so their envelope drifts whenever those routes change shape.
 */
export const riskPickerContractParsers = [
  { label: 'listRiskRegisterAssessments', component: 'AssessmentListResponse', parser: pickerResponseSchema('assessments') },
  { label: 'listRiskRegisterRiskTypes', component: 'RiskTypeListResponse', parser: pickerResponseSchema('riskTypes') },
  { label: 'listRiskRegisterControls', component: 'ControlListResponse', parser: pickerResponseSchema('controls') },
] as const;

export const responseParserModule = {
  modulePath: 'features/risks/risk-schema.ts',
  mode: 'parsers' as const,
  parsers: riskPickerContractParsers,
};

/** A control's picker label, `{control number} — {name}`, which the register's Control chip reads its number from. */
export const controlPickerLabel = (controlNumber: string, name: string): string => `${controlNumber} — ${name}`;

export function parseRiskPickerPayload(kind: RiskPickerKind, payload: unknown): RiskPickerOption[] {
  const data = kind === 'systems' || kind === 'assets'
    ? parseAdministrationListPayload(kind === 'systems' ? 'information-systems' : 'information-assets', payload).data
    : pickerResponseSchema(kind).parse(payload).data as unknown[];
  const options = data.map((entry) => {
    const value = entry as Record<string, unknown>;
    // X-4: an assessment reads `{assessment number} · {request title}`, or its number alone without a title (D-32).
    const label = kind === 'owners' ? value.displayName
      : kind === 'assessments' ? (value.requestTitle ? `${String(value.assessmentNumber)} · ${String(value.requestTitle)}` : value.assessmentNumber)
        : kind === 'controls' ? controlPickerLabel(String(value.controlNumber), String(value.name))
          : value.name;
    return { documentId: String(value.documentId), label: String(label) };
  });
  return options.filter((option, index) => options.findIndex((candidate) => candidate.documentId === option.documentId) === index);
}

export function mergeSelectedRiskPickerOption(
  options: readonly RiskPickerOption[],
  selected?: RiskPickerOption,
): RiskPickerOption[] {
  if (!selected || options.some((option) => option.documentId === selected.documentId)) return [...options];
  return [selected, ...options];
}

export function riskRatingRank(rating: (typeof riskRegisterRatings)[number] | null): number {
  return rating === null ? riskRegisterRatings.length : riskRegisterRatings.indexOf(rating);
}
