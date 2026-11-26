'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { riskImportRefusal, riskTableSaveRefusal, type RiskTableRefusalAction, type RiskTableRefusalKind } from '../../lib/api/risk-table-refusal-copy';
import type { ImportRefusalFound, ServedCellConflict, ServedCellError, TransportError } from '../../lib/api/transport/server-client';
import { formatFileSize } from '../../lib/files/format-file-size';
import { readViewerTimeZone } from '../../lib/time/viewer-time-zone';
import { checkImportFileInBrowser } from '../administration/csv-client-parser';
import {
  importFileRefusal,
  importStepRefusal,
  isImportFileRefusalReason,
  type ImportFileRefusalCopy,
  type ImportFileRefusalReason,
  type ImportStepRefusalCopy,
} from '../administration/import-refusal-copy';
import type { ExportActionResult } from '../exports/export-actions';
import type { ExportResult } from '../exports/export-file-check';
import { exportRefusal } from '../exports/export-refusal-copy';
import { listAdministrationControls, listInformationAssets, listInformationSystems } from '../administration/administration-service';
import { parseAdministrationQuery } from '../administration/administration-schema';
import type { ControlImplementation } from '../assessments/assessment-schema';
import { listControlImplementations, listRiskTypes } from '../assessments/assessment-service';
import { controlPickerItem } from '../assessments/control-label';
import type { MyResponse, ResponseRoundsView } from '../responses/response-domain';
import { getMyResponse, listResponseRounds } from '../responses/responses-service';
import type { RiskAiProposals } from '../risk-curation/risk-curation-domain';
import { listRiskAiProposals } from '../risk-curation/risk-curation-service';
import {
  riskChangesRequestSchema,
  riskImportTokenSchema,
  riskTableExportRequestSchema,
  RISK_IMPORT_TABLES,
  type RiskChangesResult,
  type RiskImportCommitResult,
  type RiskImportPreview,
  type RiskImportTable,
} from './risk-table-schema';
import {
  commitRiskImport,
  downloadRiskImportErrorReport,
  downloadRiskImportTemplate,
  exportRiskTable,
  previewRiskImport,
  saveRiskChanges,
} from './risk-table-service';

/*
 * The risk table's Server Action (18-UI-SPEC §3.4; D-13, D-15): one per save. It validates its input with the closed
 * request schema, calls the one typed service function, and returns the result or the refusal's status, closed reason,
 * kind and family X sentence (§12 X1), with the cells a conflict or an invalid save names, never the served message. The
 * context (the assessment and risk numbers, the rows over the cap) only fills the sentence; it decides nothing. A save
 * that changed something revalidates the record's routes; one that changed nothing (`changed: false`) wrote nothing,
 * so it revalidates nothing. Strapi enforces who may save and
 * re-validates every cell; nothing here is authorisation.
 */
export type RiskTableFailureKind = RiskTableRefusalKind;

export type RiskTableActionFailure = {
  ok: false;
  status?: number;
  reason?: TransportError['reason'];
  kind: RiskTableFailureKind;
  title?: string;
  message: string;
  action?: RiskTableRefusalAction;
  conflicts?: readonly ServedCellConflict[];
  cells?: readonly ServedCellError[];
};

export type RiskTableActionResult<T> = { ok: true; result: T } | RiskTableActionFailure;

const documentIdSchema = z.string().trim().min(1).max(255);
const contextSchema = z.object({
  assessmentNumber: z.string().trim().min(1).max(255),
  riskNumber: z.string().trim().min(1).max(255).nullable().optional(),
  excessRows: z.number().int().min(1).max(1_000).nullable().optional(),
}).strict();
type SaveContext = z.infer<typeof contextSchema>;
const saveInputSchema = z.object({ assessmentId: documentIdSchema, body: riskChangesRequestSchema, context: contextSchema.optional() }).strict();

function failure(error: Pick<TransportError, 'status' | 'reason' | 'conflicts' | 'cells'>, context: SaveContext | null): RiskTableActionFailure {
  const { status, reason, conflicts, cells } = error;
  const copy = riskTableSaveRefusal({ status, reason }, {
    assessmentNumber: context?.assessmentNumber ?? null,
    riskNumber: context?.riskNumber ?? null,
    excessRows: context?.excessRows ?? null,
    cells: conflicts?.length ?? cells?.length ?? 1,
  });
  return {
    ok: false,
    ...(status === undefined ? {} : { status }),
    ...(reason === undefined ? {} : { reason }),
    kind: copy.kind,
    ...(copy.title === undefined ? {} : { title: copy.title }),
    message: copy.body,
    ...(copy.action === undefined ? {} : { action: copy.action }),
    ...(conflicts ? { conflicts } : {}),
    ...(cells ? { cells } : {}),
  };
}

const assessmentPath = (assessmentId: string): string => `/app/review/assessments/${encodeURIComponent(assessmentId)}`;

/*
 * A save changes the record's Overview, its Risks and its history, the review list's figures, the Risk Register and
 * each changed risk's detail (D-13).
 */
function revalidateSave(assessmentId: string, result: RiskChangesResult): void {
  const record = assessmentPath(assessmentId);
  revalidatePath(record);
  revalidatePath(`${record}/risks`);
  revalidatePath(`${record}/history`);
  revalidatePath('/app/review/assessments');
  revalidatePath('/app/risks');
  const riskIds = new Set([...result.updated.map((entry) => entry.riskId), ...result.created.map((entry) => entry.riskId)]);
  for (const riskId of riskIds) revalidatePath(`/app/risks/${encodeURIComponent(riskId)}`);
}

/** Saves the table's unsaved changes in one request (D-13). */
export async function saveRiskChangesAction(input: unknown): Promise<RiskTableActionResult<RiskChangesResult>> {
  const parsed = saveInputSchema.safeParse(input);
  if (!parsed.success) return failure({ status: 400 }, null);
  const { assessmentId, body } = parsed.data;
  const context = parsed.data.context ?? null;
  const saved = await saveRiskChanges(assessmentId, body);
  if (saved.error) return failure(saved.error, context);
  if (saved.data.changed) revalidateSave(assessmentId, saved.data);
  return { ok: true, result: saved.data };
}

/*
 * The paste preview's lookups for linked records and controls (18-UI-SPEC §3.6; D-19; T-18-39): each pasted name or
 * number, read through the existing typed reads (the served Risk Types, the information system and asset searches, the
 * control library's search, under the analyst's existing grants), and matched exactly, case ignored, as the risk import
 * matches them. One match is a match; several are never guessed between; none is none. A refused or failed read answers
 * `ok: false`, and the preview reads every name as unmatched rather than guess. Strapi decides what the save may write.
 */
const pasteKindSchema = z.enum(['riskType', 'system', 'asset', 'control']);
const resolvePasteInputSchema = z.object({
  kind: pasteKindSchema,
  values: z.array(z.string().trim().min(1).max(255)).min(1).max(200),
}).strict();

export type PasteLookupAnswer = { kind: 'match'; id: string; label: string } | { kind: 'none' } | { kind: 'many' };
export type ResolvePasteValuesResult = { ok: true; results: Record<string, PasteLookupAnswer> } | { ok: false };

const pasteKey = (value: string): string => value.trim().toLocaleLowerCase('en-AU');

function exactly(value: string, found: readonly { id: string; key: string; label: string }[]): PasteLookupAnswer {
  const matches = found.filter((entry) => pasteKey(entry.key) === pasteKey(value));
  if (matches.length === 0) return { kind: 'none' };
  return matches.length === 1 ? { kind: 'match', id: matches[0]!.id, label: matches[0]!.label } : { kind: 'many' };
}

/* 18-REVIEW WD-03: the most pages of 100 one pasted value reads; a name contained in more records is answered as read. */
const PASTE_LOOKUP_PAGES = 10;

/*
 * One pasted value's exact candidates (WD-03; R15: 18-13 decision 3 reversed): Strapi's search is a `containsi` over
 * names sorted by name, so an exact name can sort past the first page. Each page of 100 is read in turn until the
 * pages end, two exact candidates are found (`many`, whatever follows) or PASTE_LOOKUP_PAGES pages are read.
 */
async function candidatesFor(kind: z.infer<typeof pasteKindSchema>, value: string): Promise<readonly { id: string; key: string; label: string }[] | null> {
  const found: { id: string; key: string; label: string }[] = [];
  for (let page = 1; page <= PASTE_LOOKUP_PAGES; page += 1) {
    const result = kind === 'control'
      ? await listAdministrationControls(parseAdministrationQuery('controls', { q: value, page, pageSize: 100 }))
      : await (kind === 'system' ? listInformationSystems : listInformationAssets)(parseAdministrationQuery(kind === 'system' ? 'information-systems' : 'information-assets', { q: value, page, pageSize: 100 }));
    if (result.error || !result.data) return null;
    for (const record of result.data.data) {
      const entry = 'controlNumber' in record
        ? { id: record.documentId, key: String(record.controlNumber), label: controlPickerItem(record).name }
        : 'name' in record && kind !== 'control' ? { id: record.documentId, key: String(record.name), label: String(record.name) } : null;
      if (entry && pasteKey(entry.key) === pasteKey(value)) found.push(entry);
    }
    if (found.length > 1 || page >= result.data.meta.pagination.pageCount) break;
  }
  return found;
}

/** Resolves pasted names or numbers of one kind (D-19): each distinct value once, matched exactly. */
export async function resolvePasteValuesAction(input: unknown): Promise<ResolvePasteValuesResult> {
  const parsed = resolvePasteInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { kind } = parsed.data;
  // Each distinct value once, as first typed (case and surrounding spaces ignored).
  const values: string[] = [];
  for (const value of parsed.data.values) if (!values.some((kept) => pasteKey(kept) === pasteKey(value))) values.push(value);
  const results: Record<string, PasteLookupAnswer> = {};
  if (kind === 'riskType') {
    const types = await listRiskTypes();
    if (types.error || !types.data) return { ok: false };
    const found = types.data.map((type) => ({ id: type.documentId, key: type.name, label: type.name }));
    for (const value of values) results[pasteKey(value)] = exactly(value, found);
    return { ok: true, results };
  }
  // One value at a time, its pages in turn: each read is a bounded page, and Strapi logs each (G-17).
  for (const value of values) {
    const found = await candidatesFor(kind, value);
    if (found === null) return { ok: false };
    results[pasteKey(value)] = exactly(value, found);
  }
  return { ok: true, results };
}

/*
 * The risk detail sheet's on-open read (18-UI-SPEC §6; D-06, D-27; F-W17; T-18-76): one risk's data, read when its sheet
 * opens through the existing typed reads, each under Strapi's own authorisation, and each per-assessment read narrowed to
 * the risk before it returns, so the sheet receives no other risk's proposal, job, run or response entry and never the
 * control library. Its control implementations are read per risk already. The rounds and the viewer's own response are
 * read only when the page says a round has opened and the viewer takes part; a failed one leaves its surface out, as the
 * Overview does. The viewer's own response is returned whole: it is the viewer's own record, which the response form
 * saves whole, so a narrowed copy saved back would erase their other risks' input (executor decision, pending the pilot's
 * confirmation). Nothing here is authorisation: Strapi decides every read.
 */
const sheetInputSchema = z.object({
  assessmentId: documentIdSchema,
  riskId: documentIdSchema,
  rounds: z.boolean().optional(),
  ownResponse: z.boolean().optional(),
}).strict();

export type RiskSheetData = {
  readonly implementations: readonly ControlImplementation[];
  /** The AI proposals view narrowed to the risk, or null when it is not served (a refusal or a failed read). */
  readonly proposals: RiskAiProposals | null;
  /** The viewer raised the originating request, so is served no proposal (OWN_REQUEST). */
  readonly viewerRaisedRequest: boolean;
  /** The response rounds with only this risk's submitted items, or null when none was read. */
  readonly rounds: ResponseRoundsView | null;
  readonly myResponse: MyResponse | null;
};
export type RiskSheetResult = { ok: true; data: RiskSheetData } | { ok: false; status?: number };

function proposalsForRisk(view: RiskAiProposals, riskId: string): RiskAiProposals {
  const items = view.items.filter((item) => item.riskId === riskId);
  const itemRuns = new Set(items.map((item) => item.runId));
  const openByRisk = view.openByRisk.filter((entry) => entry.riskId === riskId);
  return {
    ...view,
    openCount: openByRisk.reduce((sum, entry) => sum + entry.count, 0),
    openByRisk,
    /*
     * 18-REVIEW WD-09 (T-18-76): an assessment-wide run kept for its items on this risk carries what the sheet holds, its
     * items here and how many are open, and none of its left-out adjustments, which count across every risk of the run.
     */
    runs: view.runs.filter((run) => run.riskId === riskId || itemRuns.has(run.runId)).map((run) => {
      if (run.riskId === riskId) return run;
      const kept = items.filter((item) => item.runId === run.runId);
      return { ...run, counts: { items: kept.length, open: kept.filter((item) => item.state === 'open').length }, adjustments: [] };
    }),
    items,
    jobs: view.jobs.filter((job) => job.riskId === riskId),
  };
}

function roundsForRisk(view: ResponseRoundsView, riskId: string): ResponseRoundsView {
  return {
    rounds: view.rounds.map(({ round, responses }) => ({
      round,
      responses: responses.flatMap((response) => {
        const items = response.items.filter((item) => item.riskId === riskId);
        return items.length > 0 ? [{ ...response, items }] : [];
      }),
    })),
  };
}

/** Reads one risk's sheet data on open (D-27), narrowed to the risk. */
export async function loadRiskSheetAction(input: unknown): Promise<RiskSheetResult> {
  const parsed = sheetInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 400 };
  const { assessmentId, riskId } = parsed.data;
  const [implementations, proposals, rounds, mine] = await Promise.all([
    listControlImplementations(riskId),
    listRiskAiProposals(assessmentId),
    parsed.data.rounds ? listResponseRounds(assessmentId) : undefined,
    parsed.data.ownResponse ? getMyResponse(assessmentId) : undefined,
  ]);
  if (implementations.error || !implementations.data) return { ok: false, ...(implementations.error?.status === undefined ? {} : { status: implementations.error.status }) };
  return {
    ok: true,
    data: {
      implementations: implementations.data,
      proposals: proposals.data ? proposalsForRisk(proposals.data, riskId) : null,
      viewerRaisedRequest: proposals.error?.status === 403 && proposals.error.reason === 'OWN_REQUEST',
      rounds: rounds?.data ? roundsForRisk(rounds.data, riskId) : null,
      myResponse: mine?.data ?? null,
    },
  };
}

/*
 * The risk import (18-UI-SPEC §9.1; D-23; 19 §5) and the current view's export (§9.2; D-24): one Server Action per step,
 * each parsing its input before the typed service is called. A refused file is worded by family S2, an expired review
 * and a failed download by S3, a paused or released assessment and a drifted commit by family X3 (risk-table-refusal-copy.ts),
 * and everything else by X1's save copy with `imported`. The assessment number only fills a sentence; it decides nothing.
 * Strapi reads every file, authorises every step and decides every refusal; nothing here is authorisation.
 */
export type RiskImportRefusal =
  | ({ family: 'file'; reason: ImportFileRefusalReason } & ImportFileRefusalCopy)
  | ({ family: 'step' } & ImportStepRefusalCopy)
  | { family: 'risk'; kind: RiskTableRefusalKind; title?: string; body: string; action?: RiskTableRefusalAction; reason?: TransportError['reason'] };

export type RiskImportActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; refusal: RiskImportRefusal; unknownOutcome?: true };

const importContextSchema = z.object({
  assessmentId: documentIdSchema,
  assessmentNumber: z.string().trim().min(1).max(255),
  table: z.enum(RISK_IMPORT_TABLES),
}).strict();
type ImportContext = z.infer<typeof importContextSchema>;

/** The form's assessment, its number and the table, as the flow sends them. */
function importContext(formData: FormData): ImportContext | null {
  const parsed = importContextSchema.safeParse({
    assessmentId: formData.get('assessmentId'),
    assessmentNumber: formData.get('assessmentNumber'),
    table: formData.get('table'),
  });
  return parsed.success ? parsed.data : null;
}

/** One .csv or .xlsx upload within the 5 MB limit: the browser's own check, made again because an action is callable directly. */
function importUpload(value: FormDataEntryValue | null): File | null {
  return value instanceof File ? value : null;
}

function fileRefusal(reason: ImportFileRefusalReason, file: File, found?: ImportRefusalFound): RiskImportActionResult<never> {
  const copy = importFileRefusal({ reason, ...(found ? { found } : {}), fileName: file.name, fileSize: formatFileSize(file.size) });
  return { ok: false, refusal: { family: 'file', reason, ...copy } };
}

const PAUSED_OR_RELEASED = new Set(['ASSESSMENT_NOT_MUTABLE', 'RESPONSE_ROUND_OPEN', 'ACCEPTANCE_ROUND_OPEN']);

/** X3 and X1 for a refusal that is not the file's own: the round, the release, drift, the cap, a refusal or a lost answer. */
function riskRefusal(error: Pick<TransportError, 'status' | 'reason'>, context: ImportContext, fallback: string): RiskImportActionResult<never> {
  const { status, reason } = error;
  if (reason && PAUSED_OR_RELEASED.has(reason)) {
    const copy = riskImportRefusal({ case: 'paused-or-released', reason: reason as 'ASSESSMENT_NOT_MUTABLE', assessmentNumber: context.assessmentNumber });
    return { ok: false, refusal: { family: 'risk', ...copy, reason } };
  }
  // X1's cap names the rows to remove from a table; an import can't count them, so it keeps the cap's own sentence.
  if (reason === 'ASSESSMENT_RISK_LIMIT') return { ok: false, refusal: { family: 'risk', kind: 'blocked', body: 'An assessment holds at most 1,000 risks.', reason } };
  if (reason === 'ACTOR_IS_RISK_OWNER' || reason === 'ACTOR_IS_EXECUTIVE_APPROVER' || status === 403 || status === 404) {
    const copy = riskTableSaveRefusal({ ...(status === undefined ? {} : { status }), ...(reason ? { reason } : {}) }, { assessmentNumber: context.assessmentNumber, verb: 'imported' });
    return { ok: false, refusal: { family: 'risk', ...copy, ...(reason ? { reason } : {}) } };
  }
  return { ok: false, refusal: { family: 'risk', kind: 'retryable', body: fallback } };
}

/** Previews the file (D-23): every row as the commit would apply it. Nothing is written. */
export async function previewRiskImportAction(formData: FormData): Promise<RiskImportActionResult<RiskImportPreview>> {
  const context = importContext(formData);
  const upload = importUpload(formData.get('file'));
  if (!context || !upload) return { ok: false, refusal: { family: 'risk', kind: 'blocked', body: 'Choose one CSV or Excel file, up to 5 MB.' } };
  const checked = checkImportFileInBrowser(upload);
  if (!checked.ok) return fileRefusal(checked.reason, upload);
  // An empty file has no header row to read; Strapi's reader refuses it the same way.
  if (upload.size === 0) return fileRefusal('IMPORT_NO_HEADER', upload);
  const result = await previewRiskImport(context.assessmentId, context.table, upload);
  if (result.error) {
    if (isImportFileRefusalReason(result.error.reason)) return fileRefusal(result.error.reason, upload, result.error.found);
    return riskRefusal(result.error, context, 'We couldn’t check this file. Choose it again to retry.');
  }
  return { ok: true, data: result.data };
}

/*
 * An import that changed something changes the record's Overview, its Risks and history, the review list's figures and
 * the Risk Register, as a table save does (D-13).
 */
function revalidateImport(assessmentId: string): void {
  const record = assessmentPath(assessmentId);
  revalidatePath(record);
  revalidatePath(`${record}/risks`);
  revalidatePath(`${record}/history`);
  revalidatePath('/app/review/assessments');
  revalidatePath('/app/risks');
}

/** Applies the reviewed file's valid rows all together (D-23), once the analyst confirmed them. */
export async function commitRiskImportAction(formData: FormData): Promise<RiskImportActionResult<RiskImportCommitResult>> {
  const context = importContext(formData);
  const upload = importUpload(formData.get('file'));
  const digest = riskImportTokenSchema.safeParse(formData.get('previewDigest'));
  if (!context || !upload || formData.get('confirmed') !== 'true' || !digest.success || !checkImportFileInBrowser(upload).ok) {
    // Only a direct call reaches this: the flow always sends the reviewed file, its token and the confirmation.
    return { ok: false, refusal: { family: 'step', ...importStepRefusal('review-expired') } };
  }
  const result = await commitRiskImport(context.assessmentId, context.table, upload, digest.data);
  if (result.error) {
    // IMPORT_PREVIEW_CHANGED (a different file) is no closed reason the web lists: its 409 reads the file-changed line below.
    if (result.error.reason === 'IMPORT_REVIEW_EXPIRED') return { ok: false, refusal: { family: 'step', ...importStepRefusal('review-expired') } };
    if (isImportFileRefusalReason(result.error.reason)) return fileRefusal(result.error.reason, upload, result.error.found);
    // X3: a risk or control saved by someone else after the preview refuses the commit whole; the analyst previews again.
    if (result.error.reason === 'RISK_IMPORT_DRIFTED') {
      const copy = riskImportRefusal({ case: 'drifted', risks: Math.max(1, result.error.driftedRiskNumbers?.length ?? 1) });
      return { ok: false, refusal: { family: 'risk', ...copy, reason: 'RISK_IMPORT_DRIFTED' } };
    }
    const { status } = result.error;
    // A commit sent whose answer can't be read may have written its rows, so the analyst checks the risks first.
    if (status === undefined || status >= 500) {
      return { ok: false, unknownOutcome: true, refusal: { family: 'risk', kind: 'retryable', body: 'We couldn’t confirm whether the import completed. Check the collection before trying again.' } };
    }
    return riskRefusal(result.error, context, 'The selected file no longer matches the reviewed preview.');
  }
  revalidateImport(context.assessmentId);
  return { ok: true, data: result.data };
}

/** A file Strapi built for the import, checked by the export rule; or S3's copy for its refusal. */
export type RiskImportFileActionResult =
  | { ok: true; fileName: string; contentType: string; bytes: Uint8Array; rowCount?: number }
  | { ok: false; refusal: ImportStepRefusalCopy };

const templateInputSchema = z.object({
  assessmentId: documentIdSchema,
  table: z.enum(RISK_IMPORT_TABLES),
  format: z.enum(['csv', 'xlsx']),
}).strict();

/** Downloads the table's import template in the chosen format (19 D-31), for the browser to save. */
export async function downloadRiskImportTemplateAction(input: unknown): Promise<RiskImportFileActionResult> {
  const parsed = templateInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, refusal: importStepRefusal('template') };
  const result = await downloadRiskImportTemplate(parsed.data.assessmentId, parsed.data.table, parsed.data.format);
  if (result.error) return { ok: false, refusal: importStepRefusal('template') };
  return { ok: true, ...result.data };
}

/** Downloads Strapi's error report for the upload (19 D-32): the file and exactly one of the preview's or the result's token. */
export async function downloadRiskImportErrorReportAction(formData: FormData): Promise<RiskImportFileActionResult> {
  const assessmentId = documentIdSchema.safeParse(formData.get('assessmentId'));
  const table = z.enum(RISK_IMPORT_TABLES).safeParse(formData.get('table'));
  const upload = importUpload(formData.get('file'));
  const previewDigest = formData.get('previewDigest');
  const resultToken = formData.get('resultToken');
  const token = riskImportTokenSchema.safeParse(previewDigest ?? resultToken);
  if (!assessmentId.success || !table.success || !upload || !checkImportFileInBrowser(upload).ok || !token.success || (previewDigest === null) === (resultToken === null)) {
    return { ok: false, refusal: importStepRefusal('error-report') };
  }
  const result = await downloadRiskImportErrorReport(assessmentId.data, table.data as RiskImportTable, {
    file: upload,
    ...(previewDigest === null ? { resultToken: token.data } : { previewDigest: token.data }),
  });
  if (result.error) {
    return { ok: false, refusal: importStepRefusal(result.error.kind !== 'file-check' && result.error.reason === 'IMPORT_REVIEW_EXPIRED' ? 'review-expired' : 'error-report') };
  }
  return { ok: true, ...result.data };
}

/*
 * The current view's export (D-24): the Risks route's own view (its columns in order, sort, filters, show, search and
 * name) as the dialog sends it, with the columns the analyst kept checked. Unsaved changes are never sent: the file holds
 * saved records only. A refusal reads family S1, as every export does.
 */
const exportInputSchema = z.object({
  query: z.object({
    assessmentId: documentIdSchema,
    view: riskTableExportRequestSchema.omit({ format: true, timeZone: true, columns: true }),
  }).strict(),
  format: z.enum(['csv', 'xlsx']),
  columns: riskTableExportRequestSchema.shape.columns,
}).strict();

function exportActionResult(result: ExportResult): ExportActionResult {
  if (!result.error) return { ok: true, ...result.data };
  if (result.error.kind === 'file-check') return { ok: false, refusal: exportRefusal({}) };
  const { reason, rowCount, status } = result.error;
  return {
    ok: false,
    refusal: exportRefusal({ ...(status === undefined ? {} : { status }), ...(reason ? { reason } : {}), ...(rowCount === undefined ? {} : { rowCount }), view: 'list' }),
  };
}

/** Exports the table's current view in the chosen format and columns, for the browser to save. */
export async function exportRiskTableAction(input: unknown): Promise<ExportActionResult> {
  const parsed = exportInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, refusal: exportRefusal({ status: 400 }) };
  const { columns, format, query } = parsed.data;
  const timeZone = await readViewerTimeZone();
  return exportActionResult(await exportRiskTable(query.assessmentId, { ...query.view, format, columns, ...(timeZone ? { timeZone } : {}) }));
}
