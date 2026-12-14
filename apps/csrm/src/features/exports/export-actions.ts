'use server';

import { z } from 'zod';

import { administrationKinds } from '@/features/administration/administration-config';
import { riskTypeShowValues } from '@/features/administration/administration-domain';
import { parseAdministrationQuery } from '@/features/administration/administration-schema';
import { exportReferenceList } from '@/features/administration/administration-service';
import { alertListQuerySchema } from '@/features/alerts/alert-schema';
import { exportAlerts } from '@/features/alerts/alert-service';
import { exportConfigurationChanges, exportRoleHolders } from '@/features/access-review/access-review-service';
import { changeLogExportQuerySchema, roleHoldersExportQuerySchema } from '@/features/access-review/access-review-schema';
import { documentIdSchema } from '@/features/assessments/assessment-schema';
import {
  exportMyRiskAssessments,
  exportReleasedAssessment,
  exportReviewRequests,
  exportRiskAssessments,
  parseAssessmentCollectionQuery,
  parseAssessmentRequestReviewQuery,
  type AssessmentRequestReviewQuery,
  parseMyRiskAssessmentQuery,
} from '@/features/assessments/assessment-service';
import type { ExportResult } from '@/features/exports/export-file-check';
import { exportReport as reportExportSpec, exportViewColumns, exportVocabulary } from '@/features/exports/export-vocabulary';
import { exportRefusal, type ExportRefusalCopy, type ExportViewKind } from '@/features/exports/export-refusal-copy';
import { exportMyQuestionnaires, exportQuestionnaires, parseQuestionnaireListQuery } from '@/features/questionnaires/questionnaire-service';
import { reportKeys } from '@/features/reports/report-copy';
import { REPORT_PARAMETERS, reportPeriods } from '@/features/reports/report-periods';
import { REPORT_SCOPE_TYPES } from '@/features/reports/report-presentation';
import { exportReport } from '@/features/reports/report-service';
import { buildMyRisksQuery } from '@/features/my-risks/my-risks-domain';
import { exportMyRisks } from '@/features/my-risks/my-risks-service';
import { requestListQuerySchema } from '@/features/requests/request-schema';
import { exportMyRequests } from '@/features/requests/request-service';
import { riskRegisterQuerySchema } from '@/features/risks/risk-schema';
import { exportRiskRegister } from '@/features/risks/risk-service';
import { readViewerTimeZone } from '@/lib/time/viewer-time-zone';

/*
 * One Server Action per export view (Phase 19 D-19, X-30). Each parses its input before the typed service is called:
 * the view's own query schema, a closed format and a unique subset of the view's export vocabulary. It reads the
 * viewer's zone for the file name's local date, and words a refusal with family S1. Strapi re-parses and authorises
 * every export (T-19-19); the action is not the boundary. No Route Handler and no raw `fetch`: the action is the
 * export's only path. It sets no cookie and revalidates nothing, because an export changes nothing (D-20).
 */

/** What an export returns to the dialog: the checked file with the server's name and count, or family S1's copy. */
export type ExportActionResult =
  | { ok: true; fileName: string; contentType: string; bytes: Uint8Array; rowCount: number }
  | { ok: false; refusal: ExportRefusalCopy };

const formatSchema = z.enum(['csv', 'xlsx']);

/** A unique subset of a view's export columns, 1 to 40 keys (the specification's `columns` bound). */
function columnsSchema(viewKey: string) {
  const keys = exportViewColumns(viewKey).map((column) => column.key);
  return z.array(z.string().refine((key) => keys.includes(key)))
    .min(1)
    .max(40)
    .refine((columns) => new Set(columns).size === columns.length);
}

/**
 * The register's query exactly as the page parses it, without its page and page size: the export is every page (D-13),
 * so a caller that names either is refused rather than having it silently dropped.
 */
const riskRegisterExportQuerySchema = z.record(z.string(), z.unknown())
  .refine((query) => !Object.hasOwn(query, 'page') && !Object.hasOwn(query, 'pageSize'))
  .pipe(riskRegisterQuerySchema)
  .transform(({ page: _page, pageSize: _pageSize, ...query }) => query);

const riskRegisterExportInputSchema = z.object({
  query: riskRegisterExportQuerySchema,
  format: formatSchema,
  columns: columnsSchema('risk-register').optional(),
}).strict();

const invalidExport: ExportActionResult = { ok: false, refusal: exportRefusal({ status: 400 }) };

/** The labels of a view's columns, by key: what EXPORT_CELL_TOO_LONG's closed key is named by in S1's copy. */
type ColumnLabels = readonly { readonly key: string; readonly label: string }[];

/**
 * The service's result for the dialog: the checked file, or family S1's words for the refusal, for the view exported.
 * A cell too long for Excel names its column by the view's own export vocabulary label.
 */
function toActionResult(result: ExportResult, view: ExportViewKind = 'list', columns: ColumnLabels = []): ExportActionResult {
  if (!result.error) return { ok: true, ...result.data };
  if (result.error.kind === 'file-check') return { ok: false, refusal: exportRefusal({}) };
  const { column, reason, rowCount, status } = result.error;
  const columnLabel = column === undefined ? undefined : columns.find((entry) => entry.key === column)?.label;
  return {
    ok: false,
    refusal: exportRefusal({
      ...(status === undefined ? {} : { status }),
      ...(reason ? { reason } : {}),
      ...(rowCount === undefined ? {} : { rowCount }),
      ...(columnLabel === undefined ? {} : { columnLabel }),
      view,
    }),
  };
}

/** The viewer's zone as a service option: present only when the shell has recorded a valid one. */
async function viewerZone(): Promise<{ timeZone?: string }> {
  const timeZone = await readViewerTimeZone();
  return timeZone ? { timeZone } : {};
}

/** Exports the Risk register's filtered view as the chosen format and columns, for the browser to save. */
export async function exportRiskRegisterAction(input: unknown): Promise<ExportActionResult> {
  const parsed = riskRegisterExportInputSchema.safeParse(input);
  if (!parsed.success) return invalidExport;
  const { columns, format, query } = parsed.data;
  return toActionResult(await exportRiskRegister({ query, format, ...(columns ? { columns } : {}), ...(await viewerZone()) }), 'list', exportViewColumns('risk-register'));
}

/*
 * A report is a fixed-table view (D-22, UI-D5): no columns; a workbook of its tables, or one of its tables (the export
 * vocabulary's keys) as CSV. Its query is the report's own, as the page's URL carries it: the period and (Phase 20 review
 * WA-04, WC-01; 20-20) the scope filters, each only where the report's REPORT_PARAMETERS entry takes it (Phase 21
 * F-B16), closed as the page reads them.
 */
const reportKeySchema = z.enum(reportKeys);
const reportScopeText = z.string().trim().min(1).max(200).optional();
const REPORT_SCOPE_KEYS = ['assessmentType', 'division', 'businessUnit'] as const;

const reportExportInputSchema = z.object({
  query: z.object({
    period: z.enum(reportPeriods.map(String) as [string, ...string[]]).optional(),
    assessmentType: z.enum(REPORT_SCOPE_TYPES).optional(),
    division: reportScopeText,
    businessUnit: reportScopeText,
  }).strict(),
  format: formatSchema,
  table: z.string().optional(),
}).strict();

/**
 * Exports one report, bound on the page to its key: `reportKey` is that key, `input` what the dialog sends. A CSV
 * names one of the report's tables, a workbook none, and the parameter table says which report takes a period or a scope.
 */
export async function exportReportAction(reportKey: unknown, input: unknown): Promise<ExportActionResult> {
  const key = reportKeySchema.safeParse(reportKey);
  const parsed = reportExportInputSchema.safeParse(input);
  if (!key.success || !parsed.success) return invalidExport;
  const { format, query, table } = parsed.data;
  const tables = reportExportSpec(key.data).tables.map((entry) => entry.key);
  if (format === 'csv' ? table === undefined || !tables.includes(table) : table !== undefined) return invalidExport;
  const parameters = REPORT_PARAMETERS[key.data];
  if (query.period !== undefined && !parameters.period) return invalidExport;
  const scope = Object.fromEntries(REPORT_SCOPE_KEYS.flatMap((scopeKey) => (query[scopeKey] === undefined ? [] : [[scopeKey, query[scopeKey]]])));
  if (Object.keys(scope).length > 0 && !parameters.scope) return invalidExport;
  return toActionResult(await exportReport(key.data, {
    format,
    ...(table ? { table } : {}),
    query: { ...(query.period === undefined ? {} : { period: query.period }), ...scope },
    ...(await viewerZone()),
  }), 'report', reportExportSpec(key.data).tables.flatMap((entry) => entry.columns));
}

/*
 * The other list views (19-11, D-04). Each list's URL is strings, read by the list's own parser; the export's query is
 * that parser's result without its page and page size. A key the list does not read, a page or a page size is refused
 * rather than silently dropped.
 */
function urlQuerySchema<T extends { page: number; pageSize: number }>(
  keys: readonly string[],
  parse: (value: Record<string, string | undefined>) => T,
  closedKeys: readonly (keyof T & string)[] = [],
) {
  return z.record(z.string(), z.string().max(200).optional())
    .refine((query) => Object.keys(query).every((key) => keys.includes(key)))
    // A closed filter's unknown value is refused, never dropped: the file must hold exactly the list's rows (17-18).
    .refine((query) => {
      const parsed = parse(query);
      return closedKeys.every((key) => query[key] === undefined || parsed[key] === query[key]);
    })
    .transform((query) => {
      const { page: _page, pageSize: _pageSize, ...rest } = parse(query);
      return rest;
    });
}

/** A list view's input: its query, a closed format and a unique subset of the view's columns. */
function listExportInputSchema<Q extends z.ZodType>(query: Q, viewKey: string) {
  return z.object({ query, format: formatSchema, columns: columnsSchema(viewKey).optional() }).strict();
}

/** Parses a list view's input, then calls its service with the viewer's zone; a refusal names the view's columns. */
async function exportListView<Q>(
  schema: z.ZodType<{ query: Q; format: 'csv' | 'xlsx'; columns?: string[] }>,
  input: unknown,
  service: (options: { query: Q; format: 'csv' | 'xlsx'; columns?: readonly string[]; timeZone?: string }) => Promise<ExportResult>,
  viewKey: string,
): Promise<ExportActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return invalidExport;
  const { columns, format, query } = parsed.data;
  return toActionResult(await service({ query, format, ...(columns ? { columns } : {}), ...(await viewerZone()) }), 'list', exportViewColumns(viewKey));
}

const reviewRequestsExportInputSchema = listExportInputSchema(
  // 20-21 (D-22, D-24): the queue's type, scope and inventory filters, the type closed so the file holds the list's rows.
  // 21-07 (ruling 12; D-12): the queue's Stage and Time in stage, closed so the file holds the list's rows.
  urlQuerySchema<AssessmentRequestReviewQuery>(['q', 'queue', 'status', 'assignee', 'notes', 'assessmentType', 'division', 'businessUnit', 'informationSystem', 'informationAsset', 'stage', 'ageBand', 'sort'], (query) => parseAssessmentRequestReviewQuery(query, 'requires-attention'), ['assessmentType', 'division', 'businessUnit', 'informationSystem', 'informationAsset', 'stage', 'ageBand']),
  'requests',
);

/** Exports Requests, or Assigned to me with its assignee scope and Phase 13's filters, as the queue chooses it. */
export async function exportReviewRequestsAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(reviewRequestsExportInputSchema, input, exportReviewRequests, 'requests');
}

const myRequestsExportInputSchema = listExportInputSchema(
  z.record(z.string(), z.unknown())
    .refine((query) => !Object.hasOwn(query, 'page') && !Object.hasOwn(query, 'pageSize'))
    .pipe(requestListQuerySchema)
    .transform(({ page: _page, pageSize: _pageSize, ...query }) => query),
  'my-requests',
);

/** Exports My requests, with its holder and notes filters, as the list chooses them. */
export async function exportMyRequestsAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(myRequestsExportInputSchema, input, exportMyRequests, 'my-requests');
}

const questionnaireQueryKeys = ['q', 'status', 'sort'] as const;

const questionnairesExportInputSchema = listExportInputSchema(urlQuerySchema(questionnaireQueryKeys, parseQuestionnaireListQuery), 'questionnaires');
const myQuestionnairesExportInputSchema = listExportInputSchema(urlQuerySchema(questionnaireQueryKeys, parseQuestionnaireListQuery), 'my-questionnaires');

/** Exports the analyst's Questionnaires list as its search and status choose it. */
export async function exportQuestionnairesAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(questionnairesExportInputSchema, input, exportQuestionnaires, 'questionnaires');
}

/** Exports My questionnaires as its search and status choose them. */
export async function exportMyQuestionnairesAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(myQuestionnairesExportInputSchema, input, exportMyQuestionnaires, 'my-questionnaires');
}

const assessmentQueryKeys = ['q', 'status', 'overallRating', 'approvedFrom', 'approvedTo', 'sort'] as const;

/*
 * Plan 17.1-16 (UI-D14): the analyst list's peer=me, closed, so the file holds exactly the list's rows; 17.2-14
 * (17.2-PLAN-CHECK ruling 21): its assigned=me and contestPoints=open too, each closed, so another value is refused.
 */
const riskAssessmentFilterKeys = ['peer', 'assigned', 'contestPoints', 'assessmentType', 'division', 'businessUnit'] as const;
const riskAssessmentsExportInputSchema = listExportInputSchema(
  urlQuerySchema([...assessmentQueryKeys, ...riskAssessmentFilterKeys], parseAssessmentCollectionQuery, riskAssessmentFilterKeys),
  'risk-assessments',
);
/* Plan 17-18 (D-28): My risk assessments' export takes the list's Part, Stage and Response filters too, each closed. */
const myRiskAssessmentFilterKeys = ['part', 'stage', 'awaiting'] as const;
const myRiskAssessmentsExportInputSchema = listExportInputSchema(
  urlQuerySchema([...assessmentQueryKeys, ...myRiskAssessmentFilterKeys], parseMyRiskAssessmentQuery, myRiskAssessmentFilterKeys),
  'my-risk-assessments',
);

/** Exports the analyst's Risk assessments list as its filters choose it. */
export async function exportRiskAssessmentsAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(riskAssessmentsExportInputSchema, input, exportRiskAssessments, 'risk-assessments');
}

/** Exports My risk assessments as its filters choose them. */
export async function exportMyRiskAssessmentsAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(myRiskAssessmentsExportInputSchema, input, exportMyRiskAssessments, 'my-risk-assessments');
}

/*
 * Phase 20 (20-18; D-20; CSV-01): My risks and treatments' export takes the list's query, Show and every select closed,
 * so the file holds exactly the list's rows; Strapi scopes them to the viewer's parts again.
 */
const myRisksFilterKeys = ['show', 'part', 'status', 'dueState', 'stage', 'sort'] as const;
const myRisksExportInputSchema = listExportInputSchema(
  urlQuerySchema(['q', ...myRisksFilterKeys], buildMyRisksQuery, myRisksFilterKeys),
  'my-risks',
);

/** Exports My risks and treatments as its Show choice, search and filters choose them. */
export async function exportMyRisksAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(myRisksExportInputSchema, input, exportMyRisks, 'my-risks');
}

const alertsExportInputSchema = listExportInputSchema(alertListQuerySchema.omit({ page: true, pageSize: true }).strict(), 'alerts');

/** Exports the analyst's alerts as the kind and urgency filters choose them. */
export async function exportAlertsAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(alertsExportInputSchema, input, exportAlerts, 'alerts');
}

/* Phase 22 (22-19; D-07, D-12; decision 12): the access review's two lists, each with its page's current filters. */
const roleHoldersExportInputSchema = listExportInputSchema(roleHoldersExportQuerySchema, 'role-holders');
const changeLogExportInputSchema = listExportInputSchema(changeLogExportQuerySchema, 'change-log');

/** Exports the people the role holders filters choose. */
export async function exportRoleHoldersAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(roleHoldersExportInputSchema, input, exportRoleHolders, 'role-holders');
}

/** Exports the changes the change log filters choose. */
export async function exportChangeLogAction(input: unknown): Promise<ExportActionResult> {
  return exportListView(changeLogExportInputSchema, input, exportConfigurationChanges, 'change-log');
}

/*
 * The released assessment (D-21, UI-D5): a fixed-table record export, bound on the page to the assessment's id, which
 * is validated as the assessment pages validate it. No query and no columns; a CSV names one of the two tables a CSV
 * can hold (the summary travels in the workbook only), a workbook none.
 */
const releasedAssessmentExportInputSchema = z.object({
  query: z.object({}).strict().optional(),
  format: formatSchema,
  table: z.enum(['risks', 'mitigation-controls']).optional(),
}).strict();

/** Exports one released assessment, bound on the page to its id: `assessmentId` is that id, `input` what the dialog sends. */
export async function exportReleasedAssessmentAction(assessmentId: unknown, input: unknown): Promise<ExportActionResult> {
  const id = documentIdSchema.safeParse(assessmentId);
  const parsed = releasedAssessmentExportInputSchema.safeParse(input);
  if (!id.success || !parsed.success) return invalidExport;
  const { format, table } = parsed.data;
  if (format === 'csv' ? table === undefined : table !== undefined) return invalidExport;
  const releasedColumns = Object.values(exportVocabulary.tables['released-assessment'] ?? {}).flatMap((entry) => entry.columns);
  return toActionResult(await exportReleasedAssessment(id.data, { format, ...(table ? { table } : {}), ...(await viewerZone()) }), 'released-assessment', releasedColumns);
}

/*
 * A reference list (D-04, D-33; 19-UI-SPEC §2.4): bound on the admin page to its collection, its query read by the admin
 * list's own parser (the URL's strings), without its page and page size, and the collection's export columns. The file
 * is the list in its import shape, so it can be edited and imported again.
 */
const administrationKindSchema = z.enum(administrationKinds);

/** The URL keys each admin list reads (administration-schema.ts), so a key it does not read is refused, not dropped. */
const administrationQueryKeys = {
  // 22 review R MD-01: the Risk Types list's Show filter, so the file holds what the list shows.
  'risk-types': ['q', 'sort', 'status'],
  controls: ['q', 'sort', 'framework', 'controlType'],
  'information-systems': ['q', 'sort', 'environment', 'deploymentModel', 'lifecycleState', 'internetFacing'],
  'information-assets': ['q', 'sort', 'dataClassification', 'containsPersonalData', 'containsLegalData', 'containsCreditCardData'],
} as const satisfies Record<(typeof administrationKinds)[number], readonly string[]>;

/** Exports one reference list, bound on the page to its collection: `kind` is that collection, `input` what the dialog sends. */
export async function exportReferenceListAction(kind: unknown, input: unknown): Promise<ExportActionResult> {
  const collection = administrationKindSchema.safeParse(kind);
  if (!collection.success) return invalidExport;
  const schema = listExportInputSchema(
    z.record(z.string(), z.string().max(255).optional())
      .refine((query) => Object.keys(query).every((key) => (administrationQueryKeys[collection.data] as readonly string[]).includes(key)))
      .transform((query, context) => {
        try {
          const { status, ...listed } = query;
          const { page: _page, pageSize: _pageSize, ...rest } = parseAdministrationQuery(collection.data, listed);
          if (status === undefined) return rest;
          return { ...rest, status: z.enum(riskTypeShowValues).parse(status) };
        } catch {
          context.addIssue({ code: 'custom', message: 'The reference list query is invalid.' });
          return z.NEVER;
        }
      }),
    collection.data,
  );
  return exportListView(schema, input, (options) => exportReferenceList(collection.data, options), collection.data);
}
