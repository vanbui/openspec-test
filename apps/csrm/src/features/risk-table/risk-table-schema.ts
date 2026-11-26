import { z } from 'zod';

import { assessmentRatingSchema, riskWithdrawalSchema } from '../assessments/assessment-schema';
import { RISK_CHANGE_FIELDS, type RiskChangeField } from './risk-table-domain';

/*
 * The risk table's save (18-UI-SPEC §3.4; D-13, D-14; 18-07's `POST /v1/risk_assessments/{assessmentId}/risk_changes`).
 * The request's closed body with the contract's bounds, and the closed parsers of what the save answers: the result and
 * the two refusals that carry cells. Their bounds are exactly the contract's, so the parity guard holds in every mode.
 * Imported by server code only (the service and the Server Action): the grid's client modules import the types, which
 * are erased at build, so the Risks route carries no schema code (08-13; form 15).
 */

export { RISK_CHANGE_FIELDS, type RiskChangeField };

const CONTROL_CHANGE_FIELDS = [
  'controlOwner', 'controlStatus', 'effectivenessRating', 'evidence', 'implementationDueDate', 'implementedDate', 'reviewDate',
] as const;

const SAVE_ROW_LIMIT = 1_000;
const CONTROLS_PER_ROW = 50;

const text = z.string().nullable();
const date = z.iso.date().nullable();
const dataClassification = z.enum(['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive']).nullable();
const controlEffectiveness = z.enum(['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed']).nullable();
const riskVelocity = z.enum(['Low', 'Moderate', 'High', 'Very High']).nullable();
const treatmentAction = z.enum(['Accept', 'Treat']).nullable();
const treatmentStatus = z.enum(['Not Started', 'In Progress', 'Overdue', 'Complete']).nullable();
const rating = assessmentRatingSchema.nullable();
const overrideReason = z.string().max(500).nullable();

/** The writable risk fields as the save takes them (RiskMutationRequest without bases). */
const riskValuesShape = {
  issueStatement: text, riskStatement: text, riskCategory: text, riskSubCategory: text, riskCause: text, potentialImpact: text,
  riskType: text, riskOwner: text, informationSystemImpacted: text, informationAssetImpacted: text, dataClassification,
  inherentLikelihood: text, highestInherentConsequence: text, inherentRating: rating, inherentRatingRationale: text,
  residualLikelihood: text, highestResidualConsequence: text, residualRating: rating, residualRatingRationale: text,
  controlEffectiveness, riskVelocity, identifiedDate: date, targetDate: date, closureDate: date,
  isExempted: z.boolean().nullable(), exemptionReviewDate: z.iso.datetime({ offset: true }).nullable(),
  escalationDetails: text, comments: text, riskCommunicationDate: date, treatmentAction, treatmentPlan: text,
  treatmentOwner: text, treatmentResolveDate: date, treatmentStatus,
  inherentRatingOverrideReason: overrideReason, residualRatingOverrideReason: overrideReason,
};

const requestFieldsSchema = z.object({
  ...Object.fromEntries(Object.entries(riskValuesShape).map(([key, schema]) => [key, schema.optional()])),
  executiveApprover: text.optional(),
}).strict();

const baseValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const riskBasesSchema = z.partialRecord(z.enum(RISK_CHANGE_FIELDS), baseValue);
const controlBasesSchema = z.partialRecord(z.enum(CONTROL_CHANGE_FIELDS), baseValue);
const idSchema = z.string().min(1).max(64);

const distinct = <T>(items: readonly T[], key: (item: T) => string): boolean => new Set(items.map(key)).size === items.length;

/** RiskChangesRequest: every unsaved change of the table in one save, within the contract's bounds (record 3's Bounds). */
export const riskChangesRequestSchema = z.object({
  updates: z.array(z.object({ riskId: idSchema, fields: requestFieldsSchema, bases: riskBasesSchema.optional() }).strict()).max(SAVE_ROW_LIMIT),
  creates: z.array(z.object({ key: idSchema, fields: requestFieldsSchema }).strict()).max(SAVE_ROW_LIMIT),
  controls: z.array(z.object({
    riskId: idSchema.optional(),
    newRowKey: idSchema.optional(),
    controlId: idSchema,
    fields: z.object({
      controlOwner: text.optional(),
      controlStatus: z.enum(['Existing', 'Planned', 'Implemented', 'Retired']).nullable().optional(),
      effectivenessRating: controlEffectiveness.optional(),
      evidence: text.optional(),
      implementationDueDate: date.optional(),
      implementedDate: date.optional(),
      reviewDate: date.optional(),
    }).strict().optional(),
    bases: controlBasesSchema.optional(),
  }).strict().refine((entry) => (entry.riskId === undefined) !== (entry.newRowKey === undefined))).max(SAVE_ROW_LIMIT),
}).strict()
  .refine((body) => body.updates.length + body.creates.length <= SAVE_ROW_LIMIT)
  .refine((body) => body.updates.length + body.creates.length + body.controls.length > 0)
  .refine((body) => distinct(body.updates, (entry) => entry.riskId) && distinct(body.creates, (entry) => entry.key))
  .refine((body) => {
    const perRow = new Map<string, number>();
    for (const entry of body.controls) {
      const row = entry.riskId ?? `new:${entry.newRowKey}`;
      perRow.set(row, (perRow.get(row) ?? 0) + 1);
    }
    return [...perRow.values()].every((count) => count <= CONTROLS_PER_ROW);
  });
export type RiskChangesRequest = z.infer<typeof riskChangesRequestSchema>;

/** RiskControlSummary: one control implementation as the table's mitigation column names it. */
const riskControlSummarySchema = z.object({
  documentId: z.string().min(1).max(255),
  controlNumber: z.string().max(255).nullable(),
  title: z.string().max(255).nullable(),
  status: z.enum(['Existing', 'Planned', 'Implemented', 'Retired']).nullable(),
}).strict();

/** One risk the save named or created, as stored after it (RiskChangesResult's risks item). */
const savedRiskSchema = z.object({
  documentId: z.string(),
  riskNumber: z.string(),
  ...riskValuesShape,
  inherentRatingOverrideReason: overrideReason,
  residualRatingOverrideReason: overrideReason,
  withdrawal: riskWithdrawalSchema.nullable(),
  controlImplementations: z.array(riskControlSummarySchema).max(1_000),
}).strict();
export type SavedRisk = z.infer<typeof savedRiskSchema>;

/**
 * RiskChangesResult (18-07): what one save did. `changed` false means every cell already held its value: nothing was
 * written and no review was withdrawn. `firstChangedRiskId` is the server's descriptor for the review log, null exactly
 * when nothing changed (ruling 11); it is parsed so the contract holds, and the web never decides anything from it.
 */
export const riskChangesResultSchema = z.object({
  batchId: z.string(),
  changed: z.boolean(),
  firstChangedRiskId: z.string().nullable(),
  updated: z.array(z.object({ riskId: z.string(), fields: z.array(z.string()).max(64) }).strict()).max(1_000),
  created: z.array(z.object({ key: z.string(), riskId: z.string(), riskNumber: z.string() }).strict()).max(1_000),
  controls: z.array(z.object({
    riskId: z.string(),
    controlImplementationId: z.string(),
    controlNumber: z.string().nullable(),
    created: z.boolean(),
  }).strict()).max(1_000),
  overridesCleared: z.array(z.object({
    riskId: z.string(),
    stage: z.enum(['inherent', 'residual']),
    reason: z.string().min(1).max(500),
  }).strict()).max(2_000),
  risks: z.array(savedRiskSchema).max(2_000),
}).strict();
export type RiskChangesResult = z.infer<typeof riskChangesResultSchema>;

export const riskChangesResponseSchema = z.object({ data: riskChangesResultSchema }).strict();

/** RiskCellReason: why one cell of a change set is invalid (closed list). */
export const RISK_CELL_REASONS = [
  'SCALE_VALUE_INVALID', 'RATING_SCALE_VALUES_REQUIRED', 'RATING_OVERRIDE_REASON_REQUIRED', 'DATE_INVALID', 'VALUE_REQUIRED',
  'VALUE_TOO_LONG', 'VALUE_NOT_ALLOWED', 'RECORD_NOT_FOUND', 'OWNER_NOT_ELIGIBLE', 'OWNER_IS_ASSIGNED_ANALYST',
  'EXECUTIVE_APPROVER_NOT_ELIGIBLE', 'EXECUTIVE_APPROVER_NOT_NEEDED', 'DECISION_FIELD_NOT_WRITABLE', 'CONTROL_ALREADY_ON_RISK',
] as const;
export type RiskCellReason = (typeof RISK_CELL_REASONS)[number];

/** RiskCellConflict: one stale cell, its base and the value stored now, with who last changed it and when. */
export const riskCellConflictSchema = z.object({
  riskId: z.string().min(1).max(64),
  field: z.string().min(1).max(64),
  base: baseValue,
  current: baseValue,
  changedBy: z.object({ documentId: z.string().min(1).max(64), displayName: z.string().max(255) }).strict().nullable(),
  changedAt: z.iso.datetime({ offset: true }).nullable(),
}).strict();
export type RiskCellConflict = z.infer<typeof riskCellConflictSchema>;

/** One invalid cell of RISK_CHANGES_INVALID: its existing risk or new row, its field and its closed reason. */
export const riskCellErrorSchema = z.object({
  riskId: z.string().min(1).max(64).optional(),
  newRowKey: z.string().min(1).max(64).optional(),
  field: z.string().min(1).max(64),
  reason: z.enum(RISK_CELL_REASONS),
}).strict();
export type RiskCellError = z.infer<typeof riskCellErrorSchema>;

/** The served cell lists beside the two refusals that carry them (at most 5,000 each). */
export const riskCellConflictListSchema = z.array(riskCellConflictSchema).min(1).max(5_000);
export const riskCellErrorListSchema = z.array(riskCellErrorSchema).min(1).max(5_000);

/* ---- The risk import (18-09's preview and commit; D-23) and the current view's export (D-24) ---- */

/** The two tables an import or a template holds: the risks, matched by risk number, or their mitigation controls. */
export const RISK_IMPORT_TABLES = ['risks', 'mitigation_controls'] as const;
export type RiskImportTable = (typeof RISK_IMPORT_TABLES)[number];

const IMPORT_ROWS_MAX = 5_000;
const importCount = z.number().int().min(0).max(IMPORT_ROWS_MAX);
/*
 * The preview's and the result's tokens, the batch id and an issue's code are parsed as strings, as the save's batch id is:
 * the web only sends a token back, and the actions check its published pattern before they do (riskImportTokenSchema).
 */
const importToken = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const servedToken = z.string().max(255);
const importValue = z.union([z.string().max(32_767), z.boolean(), z.null()]);

/** RiskImportPreviewResponse's data: every row of the file as the commit would apply it, within the contract's bounds. */
export const riskImportPreviewDataSchema = z.object({
  previewDigest: servedToken,
  fileName: z.string().max(255),
  table: z.enum(RISK_IMPORT_TABLES),
  summary: z.object({ create: importCount, update: importCount, unchanged: importCount, rejected: importCount }).strict(),
  rows: z.array(z.object({
    rowNumber: z.number().int().min(2),
    state: z.enum(['create', 'update', 'unchanged', 'rejected']),
    riskId: z.string().max(255).nullable(),
    riskNumber: z.string().max(255).nullable(),
    controlNumber: z.string().max(255).nullable(),
    // The Phase 18 code review amendment R3 (BI-02): a relation or date change also names each side for the reviewer.
    changes: z.array(z.object({
      field: z.string().max(64), label: z.string().max(255), old: importValue, new: importValue,
      oldText: z.string().max(255).nullable().optional(), newText: z.string().max(255).nullable().optional(),
    }).strict()).max(64),
    issues: z.array(z.object({
      column: z.string().max(255).nullable(),
      code: z.string().max(80),
      message: z.string().max(500),
    }).strict()).max(20),
  }).strict()).max(IMPORT_ROWS_MAX),
  warnings: z.array(z.string().max(255)).max(1_024),
  notes: z.array(z.string().max(64)).max(16),
  limits: z.object({ maxBytes: z.literal(5_242_880), maxRows: z.literal(IMPORT_ROWS_MAX) }).strict(),
}).strict();
export type RiskImportPreview = z.infer<typeof riskImportPreviewDataSchema>;
export type RiskImportPreviewRow = RiskImportPreview['rows'][number];
export const riskImportPreviewSchema = z.object({ data: riskImportPreviewDataSchema }).strict();

/** RiskImportCommitResponse's data: what the commit applied, all together, and the result record's token. */
export const riskImportCommitDataSchema = z.object({
  resultToken: servedToken,
  batchId: z.string(),
  counts: z.object({ created: importCount, updated: importCount, unchanged: importCount, rejected: importCount }).strict(),
}).strict();
export type RiskImportCommitResult = z.infer<typeof riskImportCommitDataSchema>;
export const riskImportCommitSchema = z.object({ data: riskImportCommitDataSchema }).strict();

/** The preview's and the result record's token, as the commit and the error report send it back. */
export const riskImportTokenSchema = importToken;

/*
 * RiskTableExportRequest (D-24): the table's current view in the saved view's terms, with the contract's bounds. A key is
 * a closed vocabulary key's shape; Strapi parses the body closed again and refuses an unknown key, kind or column (400).
 */
const exportKey = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,63}$/);
const exportFilterText = z.string().min(1).max(200);
export const riskTableExportRequestSchema = z.object({
  format: z.enum(['csv', 'xlsx']),
  timeZone: z.string().max(64).optional(),
  columns: z.array(exportKey).min(1).max(60).refine((keys) => new Set(keys).size === keys.length),
  sort: z.array(z.object({ key: exportKey, direction: z.enum(['asc', 'desc']) }).strict()).max(3),
  filters: z.array(z.union([
    z.object({ key: exportKey, kind: z.literal('contains'), value: exportFilterText }).strict(),
    z.object({ key: exportKey, kind: z.literal('oneOf'), value: z.array(exportFilterText).min(1).max(50) }).strict(),
    z.object({ key: exportKey, kind: z.literal('dateRange'), value: z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() }).strict() }).strict(),
    z.object({ key: exportKey, kind: z.enum(['isEmpty', 'present']) }).strict(),
  ])).max(30),
  show: z.enum(['active', 'withdrawn']),
  search: z.string().max(200).optional(),
  viewName: z.string().min(1).max(100).optional(),
}).strict();
export type RiskTableExportRequest = z.infer<typeof riskTableExportRequestSchema>;
