import 'server-only';

import { z } from 'zod';

import {
  createStrapiClient,
  normalizeResponseParserError,
  normalizeTransportError,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import { checkExportResponse, EXPORT_FILE_CONTENT_TYPES, type ExportResult } from '../exports/export-file-check';
import { exportFileRule, validateFileResponse, type ExportFileFormat } from '../../lib/files/file-response';
import {
  riskChangesResponseSchema,
  riskImportCommitSchema,
  riskImportPreviewSchema,
  type RiskChangesRequest,
  type RiskChangesResult,
  type RiskImportCommitResult,
  type RiskImportPreview,
  type RiskImportTable,
  type RiskTableExportRequest,
} from './risk-table-schema';

/*
 * The typed API layer for the risk table's save (18-07; D-13; AGENTS.md: no raw fetch, no facade). One function names the
 * generated client's literal contract path and parses the 200 with its closed parser; a refusal crosses only as the
 * transport's closed reason and the served cells it carries. Strapi re-authorises every cell; nothing here is
 * authorisation.
 */
const documentIdSchema = z.string().trim().min(1).max(255);

/** Saves every unsaved change of one assessment's risk table in one request, all or nothing (D-13). */
export async function saveRiskChanges(assessmentId: string, body: RiskChangesRequest): Promise<TransportResult<RiskChangesResult>> {
  const id = documentIdSchema.safeParse(assessmentId);
  if (!id.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.POST('/v1/risk_assessments/{assessmentId}/risk_changes', {
      params: { path: { assessmentId: id.data } },
      body,
    });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: riskChangesResponseSchema.parse(data).data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('saveRiskChanges');
    return normalizeTransportError(error);
  }
}

/*
 * The risk import and the current view's export (18-19; D-23, D-24; 18-09's five operations). The preview and the commit
 * send the file as multipart and parse their 200s closed; the template, the error report and the export are Strapi's
 * files, checked by the shared validator's export rule (Phase 19 D-19) before a byte reaches the browser. Strapi reads and
 * re-checks every file and decides every refusal; the browser only checks a file's extension and size.
 */
const multipartBodySerializer = (body: unknown) => body as FormData;
const importTableSchema = z.enum(['risks', 'mitigation_controls']);

type ImportTarget = { assessmentId: string; table: RiskImportTable };
/** The path's assessment and table, or null when either is not one the contract takes. */
function importTarget(assessmentId: string, table: string): ImportTarget | null {
  const id = documentIdSchema.safeParse(assessmentId);
  const parsedTable = importTableSchema.safeParse(table);
  return id.success && parsedTable.success ? { assessmentId: id.data, table: parsedTable.data } : null;
}

/** The upload, and for the commit its preview and the analyst's confirmation (RiskImportCommitRequest). */
function importForm(file: File, fields?: { previewDigest: string }): FormData {
  const form = new FormData();
  form.set('file', file, file.name);
  if (fields) {
    form.set('previewDigest', fields.previewDigest);
    form.set('confirmed', 'true');
  }
  return form;
}

/** Previews one CSV or .xlsx file of the table's rows (D-23): every row as the commit would apply it; nothing is written. */
export async function previewRiskImport(assessmentId: string, table: string, file: File): Promise<TransportResult<RiskImportPreview>> {
  const target = importTarget(assessmentId, table);
  if (!target) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.POST('/v1/risk_assessments/{assessmentId}/risk_imports/{table}/preview', {
      params: { path: target },
      body: importForm(file) as never,
      bodySerializer: multipartBodySerializer,
    });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: riskImportPreviewSchema.parse(data).data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('previewRiskImport');
    return normalizeTransportError(error);
  }
}

/** Applies the reviewed file's valid rows all together (D-23): the same file, its preview's token and the confirmation. */
export async function commitRiskImport(assessmentId: string, table: string, file: File, previewDigest: string): Promise<TransportResult<RiskImportCommitResult>> {
  const target = importTarget(assessmentId, table);
  if (!target) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.POST('/v1/risk_assessments/{assessmentId}/risk_imports/{table}/commit', {
      params: { path: target },
      body: importForm(file, { previewDigest }) as never,
      bodySerializer: multipartBodySerializer,
    });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: riskImportCommitSchema.parse(data).data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('commitRiskImport');
    return normalizeTransportError(error);
  }
}

/** A template Strapi built (no row count), as the export rule accepted it. */
export type RiskImportTemplateFile = { fileName: string; contentType: string; bytes: Uint8Array };
export type RiskImportTemplateResult =
  | { data: RiskImportTemplateFile; error: null }
  | { data: null; error: NonNullable<ExportResult['error']> };

/** The table's import template (D-23; 19 D-31): its headers, one example row and, in a workbook, the Notes sheet. */
export async function downloadRiskImportTemplate(assessmentId: string, table: string, format: ExportFileFormat): Promise<RiskImportTemplateResult> {
  const target = importTarget(assessmentId, table);
  if (!target) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.GET('/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template', {
      params: { path: target, query: { format } },
      parseAs: 'arrayBuffer',
    });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    const checked = validateFileResponse({
      contentType: response.headers.get('content-type'),
      contentDisposition: response.headers.get('content-disposition'),
      bytes: new Uint8Array(data),
    }, exportFileRule(format));
    if (!checked.ok) return { data: null, error: { kind: 'file-check', failure: checked.failure } };
    return { data: { fileName: checked.fileName, contentType: checked.contentType, bytes: checked.bytes }, error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

/** The error report's request (19 D-32): the upload and exactly one of the preview's or the result's token. */
export type RiskImportErrorReportInput = { file: File; previewDigest?: string; resultToken?: string };

/** Strapi's error report for the upload: the rows not imported, rebuilt from its own record, in the upload's format. */
export async function downloadRiskImportErrorReport(assessmentId: string, table: string, input: RiskImportErrorReportInput): Promise<ExportResult> {
  const target = importTarget(assessmentId, table);
  if (!target) return normalizeTransportError(undefined, 400);
  const body = new FormData();
  body.set('file', input.file, input.file.name);
  if (input.previewDigest) body.set('previewDigest', input.previewDigest);
  if (input.resultToken) body.set('resultToken', input.resultToken);
  const format: ExportFileFormat = input.file.name.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'csv';
  try {
    const client = await createStrapiClient();
    const served = await client.POST('/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report', {
      params: { path: target },
      body: body as never,
      bodySerializer: multipartBodySerializer,
      parseAs: 'arrayBuffer',
    });
    return checkExportResponse(served, format);
  } catch (error) {
    return normalizeTransportError(error);
  }
}

/** Exports the table's current view (D-24): its columns in order, sort, filters, show and search; saved records only. */
export async function exportRiskTable(assessmentId: string, body: RiskTableExportRequest): Promise<ExportResult> {
  const id = documentIdSchema.safeParse(assessmentId);
  if (!id.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const served = await client.POST('/v1/risk_assessments/{assessmentId}/risks/export', {
      params: { path: { assessmentId: id.data } },
      // The action parsed the view with the contract's bounds; Strapi parses it closed again and refuses an unknown key.
      body: body as never,
      parseAs: 'arrayBuffer',
    });
    return checkExportResponse(served, body.format);
  } catch (error) {
    return normalizeTransportError(error);
  }
}

export const contractResponseParsers: readonly ContractResponseParser[] = [
  { label: 'saveRiskChanges', component: 'RiskChangesResponse', parser: riskChangesResponseSchema },
  { label: 'previewRiskImport', component: 'RiskImportPreviewResponse', parser: riskImportPreviewSchema },
  { label: 'commitRiskImport', component: 'RiskImportCommitResponse', parser: riskImportCommitSchema },
];

export const responseParserModule = {
  modulePath: 'features/risk-table/risk-table-service.ts',
  mode: 'parsers' as const,
  parsers: contractResponseParsers,
  /* 18-19: the risk import's files and the view's export, each checked by the shared validator's export rule (19 D-19). */
  fileResponses: [
    { label: 'riskTable.downloadRiskImportTemplate', path: '/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template', method: 'get' as const, contentTypes: EXPORT_FILE_CONTENT_TYPES },
    { label: 'riskTable.downloadRiskImportErrorReport', path: '/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report', method: 'post' as const, contentTypes: EXPORT_FILE_CONTENT_TYPES },
    { label: 'riskTable.exportRiskTable', path: '/v1/risk_assessments/{assessmentId}/risks/export', method: 'post' as const, contentTypes: EXPORT_FILE_CONTENT_TYPES },
  ],
};
