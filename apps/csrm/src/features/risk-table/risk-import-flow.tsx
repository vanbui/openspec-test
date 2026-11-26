'use client';

import { AlertCircle, Check, CircleAlert, Download, FileCheck2, FileWarning, Info, Loader2, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { HorizontalScrollRegion } from '@/components/csrm/horizontal-scroll-region';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { checkImportFileInBrowser } from '@/features/administration/csv-client-parser';
import { ImportFileField, RefusalLines } from '@/features/administration/import-file-field';
import { ERROR_REPORT_LINE, reportToastBody, VALUE_RULES } from '@/features/administration/import-flow-copy';
import { importFileRefusal, type ImportFileRefusalCopy, type ImportStepRefusalCopy } from '@/features/administration/import-refusal-copy';
import { ImportRowBadge, importRowLabel } from '@/features/administration/import-row-status';
import { formatFileSize } from '@/lib/files/format-file-size';
import { saveFile } from '@/lib/files/save-file';
import {
  commitRiskImportAction,
  downloadRiskImportErrorReportAction,
  downloadRiskImportTemplateAction,
  previewRiskImportAction,
  type RiskImportActionResult,
  type RiskImportFileActionResult,
  type RiskImportRefusal,
} from './risk-table-actions';
import { ignoredColumnsLine, importConfirmSentence, importRowDetails, importTableOptions, IMPORT_RESULT_TILES, type ImportGuidanceColumn, type RiskImportTableKey } from './risk-import-model';
import type { RiskImportCommitResult, RiskImportPreview, RiskImportPreviewRow } from './risk-table-schema';

/*
 * The assessment's risk import (18-UI-SPEC §9.1; D-23; 19-UI-SPEC §5): Phase 19's five steps on the record's Import route,
 * for the risks or their mitigation controls. The browser checks only a file's extension and size; Strapi reads the file,
 * previews every row and writes nothing until the Security Analyst confirms, then applies the valid rows all together.
 * The flow reuses 19-15's presentational pieces (the X-19 file field, the row badges, the guidance table and the
 * downloads) and none of the Administration import's rules: a risk import has no similar-name rows. Its rules and
 * sentences live in risk-import-model.ts, its refusals in the actions (families S2, S3 and X3), never in this JSX.
 */

const steps = ['Guidance', 'Select file', 'Review rows', 'Confirm import', 'Results'] as const;
const rowStates = ['create', 'update', 'unchanged', 'rejected'] as const;
const ROWS_PER_PAGE = 100;
/** Direction §4 Toasts: an info or success toast closes after 5s. */
const SUCCESS_TOAST_DURATION_MS = 5_000;
type TemplateFormat = 'xlsx' | 'csv';
type RowFilter = 'all' | (typeof rowStates)[number];

export type RiskImportFlowProps = {
  assessment: { readonly documentId: string; readonly assessmentNumber: string };
  /** The Risks route, for `Open risks`, `Return to risks` and `Cancel import`. */
  risksHref: string;
  /** Whether a review stands (17.1 D-07): an import that changes something withdraws it. */
  reviewStands: boolean;
  /** Each table's import columns, as the page read them from the export vocabulary (18-08). */
  guidance: Readonly<Record<RiskImportTableKey, readonly ImportGuidanceColumn[]>>;
};

/** A row's details at Review: each change as `{field}: {old} → {new}`, else its issues, else its plain line. */
function RowDetails({ row, assessmentNumber, place }: { row: RiskImportPreviewRow; assessmentNumber: string; place: 'table' | 'card' }) {
  const lines = importRowDetails(row, assessmentNumber);
  if (place === 'card' && row.changes.length > 1) return <>{`${row.changes.length} changes`}</>;
  return <>{lines.map((line, index) => <span className="block" key={`${index}-${line}`}>{line}</span>)}</>;
}

export function RiskImportFlow({ assessment, guidance, reviewStands, risksHref }: RiskImportFlowProps) {
  const router = useRouter();
  const rulesHeadingId = useId();
  const tableLabelId = useId();
  const [table, setTable] = useState<RiskImportTableKey>('risks');
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [browserRefusal, setBrowserRefusal] = useState<ImportFileRefusalCopy | null>(null);
  const [serverRefusal, setServerRefusal] = useState<ImportFileRefusalCopy | null>(null);
  const [preview, setPreview] = useState<RiskImportPreview | null>(null);
  const [result, setResult] = useState<RiskImportCommitResult | null>(null);
  const [filter, setFilter] = useState<RowFilter>('all');
  const [rowPage, setRowPage] = useState(1);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<Extract<RiskImportRefusal, { family: 'risk' }> | null>(null);
  const [notice, setNotice] = useState<ImportStepRefusalCopy | null>(null);
  const [unknownOutcome, setUnknownOutcome] = useState(false);
  const [templatePending, setTemplatePending] = useState<TemplateFormat | null>(null);
  const [templateRefusal, setTemplateRefusal] = useState<{ format: TemplateFormat; refusal: ImportStepRefusalCopy } | null>(null);
  const [reportPending, setReportPending] = useState(false);
  const [reportRefusal, setReportRefusal] = useState<ImportStepRefusalCopy | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const refusalTitleRef = useRef<HTMLDivElement>(null);
  const blockedRef = useRef<HTMLDivElement>(null);

  // Focus follows a step change only, so a first visit starts at the page header and its navigation.
  const focusedStepRef = useRef(step);
  useEffect(() => {
    if (focusedStepRef.current === step) return;
    focusedStepRef.current = step;
    headingRef.current?.focus();
  }, [step]);
  // §5.4: a refused file's alert takes focus at its title; so does a blocked step's.
  useEffect(() => {
    if (serverRefusal) refusalTitleRef.current?.focus();
  }, [serverRefusal]);
  useEffect(() => {
    if (blocked) blockedRef.current?.focus();
  }, [blocked]);

  const option = importTableOptions.find((entry) => entry.value === table)!;
  const rows = useMemo(() => preview?.rows.filter((row) => filter === 'all' || row.state === filter) ?? [], [filter, preview]);
  const displayedRows = rows.slice((rowPage - 1) * ROWS_PER_PAGE, rowPage * ROWS_PER_PAGE);
  const rowPageCount = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
  const writes = preview ? preview.summary.create + preview.summary.update : 0;
  const nothingToImport = Boolean(preview) && writes === 0;

  function move(next: number) {
    setError(null); setNotice(null); setBlocked(null); setStep(next);
  }

  function startOver() {
    setPreview(null); setResult(null); setReviewed(false); setReportRefusal(null);
  }

  /*
   * A refusal the actions worded: a file at Select file, a step's notice, a drifted commit back at Review rows (§9.1; X3),
   * or a blocked import in place, the file kept. A fresh copy each time, so a repeated refusal still takes focus.
   */
  function showRefusal(refusal: RiskImportRefusal) {
    if (refusal.family === 'file') { startOver(); move(2); setServerRefusal(refusal); return; }
    if (refusal.family === 'step') { setNotice(refusal); return; }
    if (refusal.reason === 'RISK_IMPORT_DRIFTED') { setReviewed(false); move(3); setBlocked({ ...refusal }); return; }
    setBlocked({ ...refusal });
  }

  function chooseFile(next: File) {
    setFile(next); setError(null); setBrowserRefusal(null); setServerRefusal(null);
  }

  /** S3's `Choose file again`: a new review of the file, from the Select file step. */
  function chooseFileAgain() {
    startOver(); move(2);
  }

  function importForm(): FormData {
    const form = new FormData();
    form.set('assessmentId', assessment.documentId);
    form.set('assessmentNumber', assessment.assessmentNumber);
    form.set('table', table);
    if (file) form.set('file', file);
    return form;
  }

  async function downloadTemplate(format: TemplateFormat) {
    if (templatePending !== null) return;
    setTemplatePending(format); setTemplateRefusal(null);
    const failed = { message: 'We couldn’t download the template.', action: 'Try again' };
    try {
      const outcome = await downloadRiskImportTemplateAction({ assessmentId: assessment.documentId, table, format }) as RiskImportFileActionResult;
      if (!outcome.ok) { setTemplateRefusal({ format, refusal: outcome.refusal }); return; }
      saveFile({ fileName: outcome.fileName, contentType: outcome.contentType, bytes: outcome.bytes });
      toast.success(`Downloaded ${outcome.fileName}`, { duration: SUCCESS_TOAST_DURATION_MS });
    } catch {
      setTemplateRefusal({ format, refusal: failed });
    } finally { setTemplatePending(null); }
  }

  async function downloadErrorReport() {
    if (reportPending || !file || !(preview || result)) return;
    setReportPending(true); setReportRefusal(null);
    const failed = { message: 'We couldn’t prepare the error report.', action: 'Try again' };
    try {
      const form = importForm();
      // At Results the commit's result record; at Review the preview's (19 D-32).
      if (step === 5 && result) form.set('resultToken', result.resultToken);
      else if (preview) form.set('previewDigest', preview.previewDigest);
      const outcome = await downloadRiskImportErrorReportAction(form);
      if (!outcome.ok) { setReportRefusal(outcome.refusal); return; }
      saveFile({ fileName: outcome.fileName, contentType: outcome.contentType, bytes: outcome.bytes });
      toast.success(`Downloaded ${outcome.fileName}`, { description: reportToastBody(outcome.rowCount ?? 0), duration: SUCCESS_TOAST_DURATION_MS });
    } catch {
      setReportRefusal(failed);
    } finally { setReportPending(false); }
  }

  async function validateAndPreview() {
    if (!file) { setError('Choose one file to check.'); return; }
    const checked = checkImportFileInBrowser(file);
    if (!checked.ok) {
      setBrowserRefusal(importFileRefusal({ reason: checked.reason, fileName: file.name, fileSize: formatFileSize(file.size) }));
      return;
    }
    setBusy(true); setError(null); setBrowserRefusal(null); setServerRefusal(null); setBlocked(null);
    try {
      const response: RiskImportActionResult<RiskImportPreview> = await previewRiskImportAction(importForm());
      if (!response.ok) { showRefusal(response.refusal); return; }
      // A new file starts a new review.
      startOver(); setPreview(response.data); setFilter('all'); setRowPage(1); move(3);
    } catch {
      setError('We couldn’t check this file. Choose it again to retry.');
    } finally { setBusy(false); }
  }

  /** A commit that was sent but whose result can't be read: it may have written rows, so the analyst checks the risks. */
  function showUnknownOutcome() {
    setUnknownOutcome(true);
    setError('We couldn’t confirm whether the import completed. Check the collection before trying again.');
  }

  async function confirmImport() {
    // The reviewed file is kept from Select file to Results, so without it there is nothing to send (FE4-11).
    if (!file || !preview || !reviewed || nothingToImport) return;
    setBusy(true); setError(null); setNotice(null); setBlocked(null); setUnknownOutcome(false);
    try {
      const form = importForm();
      form.set('previewDigest', preview.previewDigest);
      form.set('confirmed', 'true');
      const response = await commitRiskImportAction(form);
      if (!response.ok) {
        if (response.unknownOutcome) { showUnknownOutcome(); return; }
        showRefusal(response.refusal);
        return;
      }
      setResult(response.data); setRowPage(1); setReportRefusal(null); move(5);
      // WR-09: the record layout's `Risks ({n})` and header come from its own read, which a refresh serves again.
      router.refresh();
      const { counts } = response.data;
      toast.success(`Import complete: ${counts.created} created, ${counts.updated} updated, ${counts.rejected} rejected`);
    } catch {
      showUnknownOutcome();
    } finally { setBusy(false); }
  }

  const currentLabel = steps[step - 1];
  const panelTitle = step === 5 && result ? (result.counts.rejected > 0 ? 'Import completed with rejected rows' : 'Import complete') : currentLabel;
  const templateButton = (format: TemplateFormat, label: string) => (
    // UI-01 (§2.6, WCAG 2.4.3): a pending download keeps its focus, read-only by aria-disabled; the handler ignores a press.
    <Button aria-disabled={templatePending !== null || undefined} onClick={() => void downloadTemplate(format)} type="button" variant="outline">
      {templatePending === format ? <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : <Download aria-hidden="true" className="size-4" />}
      {templatePending === format ? 'Downloading…' : label}
    </Button>
  );
  const errorReport = (
    <div className="grid gap-2">
      <div>
        <Button aria-disabled={reportPending || undefined} onClick={() => void downloadErrorReport()} type="button" variant="outline">
          {reportPending ? <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : <Download aria-hidden="true" className="size-4" />}
          {reportPending ? 'Preparing error report…' : 'Download error report'}
        </Button>
      </div>
      <p className="text-xs text-foreground-secondary">{ERROR_REPORT_LINE}</p>
      {reportRefusal ? <div className="flex flex-wrap items-center gap-3 text-sm text-destructive" role="alert"><span className="flex items-center gap-2"><CircleAlert aria-hidden="true" className="size-4" />{reportRefusal.message}</span>{reportRefusal.action ? <Button onClick={() => (reportRefusal.action === 'Choose file again' ? chooseFileAgain() : void downloadErrorReport())} size="sm" type="button" variant="outline">{reportRefusal.action}</Button> : null}</div> : null}
    </div>
  );
  // A controls row is matched by its risk number and control number, shown together.
  const keyOf = (row: RiskImportPreviewRow) => [row.riskNumber, row.controlNumber].filter(Boolean).join(' · ') || 'Not provided';
  const previewLabel = `${option.singular} import preview`;

  return <div className="grid min-w-0 gap-6">
    <p className="sr-only" role="status" aria-live="polite">Step {step} of 5: {currentLabel}</p>
    <ol aria-label="Import progress" className="grid grid-cols-1 gap-2 sm:grid-cols-5">
      {steps.map((label, index) => {
        const number = index + 1; const complete = number < step; const current = number === step;
        return <li key={label} aria-current={current ? 'step' : undefined} className={`rounded-lg border p-3 text-sm ${current ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground'}`}>
          <span className="flex items-center gap-2">{complete ? <Check aria-hidden="true" className="size-4" /> : <span aria-hidden="true">{number}</span>}<span>{label}</span></span>
          <span className="sr-only">{current ? 'Current step' : complete ? 'Complete' : 'Not started'}</span>
        </li>;
      })}
    </ol>
    {error && step !== 2 ? <Alert variant="destructive"><AlertCircle aria-hidden="true" /><AlertTitle>{unknownOutcome ? 'Import outcome unknown' : 'Import needs attention'}</AlertTitle><AlertDescription>{error}</AlertDescription>{unknownOutcome ? <Button asChild className="mt-3" variant="outline"><Link href={risksHref}>Open risks</Link></Button> : null}</Alert> : null}
    {notice ? <Alert variant="warning"><TriangleAlert aria-hidden="true" /><AlertDescription>{notice.message}</AlertDescription>{notice.action ? <Button className="mt-3 w-fit" onClick={chooseFileAgain} size="sm" type="button" variant="outline">{notice.action}</Button> : null}</Alert> : null}
    {/* Accessibility contract 4.1.3: focus moves to a blocked step's title, so the alert is no live region too. */}
    {blocked ? (
      <Alert data-import-blocked="" role={undefined} variant="warning">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle className="line-clamp-none outline-none" ref={blockedRef} tabIndex={-1}>{blocked.title ?? blocked.body}</AlertTitle>
        {blocked.title ? <AlertDescription><p>{blocked.body}</p></AlertDescription> : null}
        {/* X3: `Preview again` previews the same file afresh, against the risks as they are now. */}
        {blocked.action === 'Preview again' ? <AlertDescription><Button className="mt-2" disabled={busy} onClick={() => void validateAndPreview()} size="sm" type="button" variant="outline">Preview again</Button></AlertDescription> : null}
      </Alert>
    ) : null}
    <Card>
      <CardHeader>
        <h3 className="text-heading-lg font-display outline-none" ref={headingRef} tabIndex={-1}>{panelTitle}</h3>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-6">
        {step === 1 ? <>
          <div className="grid gap-2">
            <span className="text-sm font-medium text-foreground" id={tableLabelId}>Table</span>
            <RadioGroup aria-labelledby={tableLabelId} className="grid gap-3" onValueChange={(next) => setTable(next as RiskImportTableKey)} value={table}>
              {importTableOptions.map((entry) => (
                <div className="flex items-start gap-2" key={entry.value}>
                  <RadioGroupItem aria-describedby={`${tableLabelId}-${entry.value}-hint`} className="mt-0.5" id={`${tableLabelId}-${entry.value}`} value={entry.value} />
                  <div className="grid min-w-0 gap-0.5">
                    <label className="text-sm text-foreground max-md:flex max-md:min-h-11 max-md:items-center" htmlFor={`${tableLabelId}-${entry.value}`}>{entry.label}</label>
                    <p className="text-xs text-foreground-secondary" id={`${tableLabelId}-${entry.value}-hint`}>{entry.hint}</p>
                  </div>
                </div>
              ))}
            </RadioGroup>
          </div>
          <HorizontalScrollRegion className="overflow-x-auto rounded-lg border" label={`${option.singular} columns in the file`}><Table aria-label={`${option.singular} columns in the file`}><TableHeader><TableRow><TableHead>Column</TableHead><TableHead>Also accepted as</TableHead><TableHead>Required</TableHead><TableHead>Format and allowed values</TableHead></TableRow></TableHeader><TableBody>{guidance[table].map((column) => <TableRow key={column.field}><TableCell>{column.label}</TableCell><TableCell className="whitespace-normal">{column.also}</TableCell><TableCell>{column.required}</TableCell><TableCell className="whitespace-normal">{column.format}</TableCell></TableRow>)}</TableBody></Table></HorizontalScrollRegion>
          <div className="grid gap-2">
            <h4 className="text-sm font-medium text-foreground" id={rulesHeadingId}>How values are read</h4>
            <ul aria-labelledby={rulesHeadingId} className="grid list-disc gap-1 pl-5 text-sm text-foreground">{VALUE_RULES.map((rule) => <li key={rule}>{rule}</li>)}</ul>
          </div>
          {templateRefusal ? <Alert variant="destructive"><AlertCircle aria-hidden="true" /><AlertDescription>{templateRefusal.refusal.message}</AlertDescription>{templateRefusal.refusal.action ? <Button className="mt-3 w-fit" onClick={() => void downloadTemplate(templateRefusal.format)} size="sm" type="button" variant="outline">{templateRefusal.refusal.action}</Button> : null}</Alert> : null}
          <div className="flex flex-wrap gap-3"><Button onClick={() => move(2)}>Choose file</Button>{templateButton('xlsx', 'Download Excel template')}{templateButton('csv', 'Download CSV template')}{/* 19 §5.3's `Return to {plural}`: the import returns to the record's risks, whichever table it holds. */}<Button asChild variant="outline"><Link href={risksHref}>{`Return to ${importTableOptions[0].plural}`}</Link></Button></div>
        </> : null}
        {step === 2 ? <>
          {serverRefusal ? <Alert role={undefined} variant="warning"><FileWarning aria-hidden="true" /><AlertTitle className="outline-none" ref={refusalTitleRef} tabIndex={-1}>{serverRefusal.title}</AlertTitle><AlertDescription><RefusalLines refusal={serverRefusal} /></AlertDescription><Button className="mt-3 w-fit" onClick={() => inputRef.current?.click()} size="sm" type="button" variant="outline">Choose another file</Button></Alert> : null}
          <ImportFileField describedBy={browserRefusal ? 'import-file-refusal' : error ? 'csv-file-error' : undefined} disabled={busy} inputRef={inputRef} onFile={chooseFile} />
          {browserRefusal ? <div className="grid gap-1 text-sm text-destructive" id="import-file-refusal" role="alert"><p className="flex items-center gap-2 font-medium"><AlertCircle aria-hidden="true" className="size-4" />{browserRefusal.title}</p><RefusalLines refusal={browserRefusal} /></div> : null}
          {error ? <p className="flex items-center gap-2 text-sm text-destructive" id="csv-file-error" role="alert"><AlertCircle aria-hidden="true" className="size-4 shrink-0" />{error}</p> : null}
          {file ? <p className="text-sm tabular-nums [overflow-wrap:anywhere]">{file.name} · {formatFileSize(file.size)}</p> : null}
          {busy ? <div className="grid gap-2"><Progress aria-label="Checking file" /><p className="text-sm" role="status">Checking file…</p></div> : null}
          <div className="flex flex-wrap gap-3"><Button disabled={busy} onClick={validateAndPreview}>{busy ? 'Checking file…' : 'Validate and preview'}</Button><Button variant="outline" onClick={() => move(1)}>Back to guidance</Button></div>
        </> : null}
        {step === 3 && preview ? <>
          {preview.warnings.length > 0 ? <Alert variant="warning"><TriangleAlert aria-hidden="true" /><AlertTitle>Some columns will be ignored</AlertTitle><AlertDescription className="[overflow-wrap:anywhere]">{ignoredColumnsLine(table, preview.warnings)}</AlertDescription></Alert> : null}
          {preview.notes.includes('example-row') ? <p className="flex items-start gap-2 text-sm text-foreground-secondary"><Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span>Row 2 is the template’s example row, so it’s skipped.</span></p> : null}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{rowStates.map((state) => <Card key={state}><CardContent className="pt-4"><p className="text-sm text-muted-foreground">{importRowLabel(state)}</p><p className="text-heading-md tabular-nums">{preview.summary[state]}</p></CardContent></Card>)}</div>
          <div className="flex flex-wrap gap-2">{(['all', ...rowStates] as const).map((state) => { const label = state === 'all' ? 'All rows' : importRowLabel(state); const count = state === 'all' ? preview.rows.length : preview.summary[state]; const active = filter === state; return <Button aria-pressed={active} key={state} size="sm" variant={active ? 'default' : 'outline'} onClick={() => { setFilter(state); setRowPage(1); }}>{active ? <Check aria-hidden="true" /> : null}{label} ({count})</Button>; })}</div>
          <HorizontalScrollRegion className="hidden overflow-x-auto rounded-lg border md:grid" label={previewLabel}><Table aria-label={previewLabel}><TableHeader><TableRow><TableHead>File row</TableHead><TableHead>State</TableHead><TableHead>Risk number</TableHead><TableHead>Details</TableHead></TableRow></TableHeader><TableBody>{displayedRows.map((row) => <TableRow key={row.rowNumber} aria-label={`Row ${row.rowNumber} ${importRowLabel(row.state)} ${keyOf(row)}`}><TableCell className="align-top">{row.rowNumber}</TableCell><TableCell className="align-top"><ImportRowBadge state={row.state} /></TableCell><TableCell className="align-top">{keyOf(row)}</TableCell><TableCell className="whitespace-normal align-top [overflow-wrap:anywhere]"><RowDetails assessmentNumber={assessment.assessmentNumber} place="table" row={row} /></TableCell></TableRow>)}</TableBody></Table></HorizontalScrollRegion>
          <div className="grid gap-3 md:hidden" data-slot="risk-import-mobile">{displayedRows.map((row) => <article className="min-w-0 space-y-2 rounded-lg border border-border p-4" key={row.rowNumber} aria-label={`Row ${row.rowNumber} ${importRowLabel(row.state)} ${keyOf(row)}`}><div className="flex items-start justify-between gap-2"><span className="font-medium">File row {row.rowNumber}</span><ImportRowBadge state={row.state} /></div><p className="break-words">{keyOf(row)}</p><div className="text-sm text-muted-foreground [overflow-wrap:anywhere]"><RowDetails assessmentNumber={assessment.assessmentNumber} place="card" row={row} /></div></article>)}</div>
          <div className="flex flex-wrap items-center gap-3"><Button disabled={rowPage <= 1} variant="outline" onClick={() => setRowPage((page) => page - 1)}>Previous rows</Button><output>Page {rowPage} of {rowPageCount}</output><Button disabled={rowPage >= rowPageCount} variant="outline" onClick={() => setRowPage((page) => page + 1)}>Next rows</Button></div>
          {preview.summary.rejected > 0 ? errorReport : null}
          {nothingToImport ? <Alert><AlertTitle>No rows are ready to import.</AlertTitle><AlertDescription>Correct the listed issues in your file, then choose the updated file.</AlertDescription></Alert> : null}
          <div className="flex flex-wrap gap-3"><Button disabled={nothingToImport} onClick={() => move(4)}>Continue to confirmation</Button><Button variant="outline" onClick={() => move(2)}>Back to file selection</Button></div>
        </> : null}
        {step === 4 && preview ? <>
          <p>{importConfirmSentence(table, preview.summary, reviewStands)}</p>
          <p className="text-sm text-muted-foreground">Imports never delete records. We check the file again before anything is written.</p>
          <label className="flex items-center gap-3"><Checkbox checked={reviewed} onCheckedChange={(checked) => setReviewed(checked === true)} />I have reviewed the rows to create and update.</label>
          {busy ? <div className="grid gap-2"><Progress aria-label="Importing file" /><p className="text-sm" role="status">Import in progress. Keep this page open.</p></div> : null}
          <div className="flex flex-wrap gap-3"><Button disabled={!reviewed || nothingToImport || busy} onClick={confirmImport}>{busy ? 'Importing…' : 'Confirm import'}</Button><Button disabled={busy} variant="outline" onClick={() => move(3)}>Back to review rows</Button>{busy ? <Button disabled variant="outline">Cancel import</Button> : <Button asChild variant="outline"><Link href={risksHref}>Cancel import</Link></Button>}</div>
        </> : null}
        {step === 5 && result ? <>
          <div><FileCheck2 aria-hidden="true" className="mb-2 size-8 text-primary" /><h4 className="sr-only">Result status</h4></div>
          <p className="sr-only" aria-live="polite">Import results are ready.</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{IMPORT_RESULT_TILES.map(([key, label]) => <p key={key} className="rounded-lg border p-3 font-medium tabular-nums">{label} {result.counts[key]}</p>)}</div>
          {result.counts.rejected > 0 ? errorReport : null}
          <div className="flex flex-wrap gap-3"><Button asChild><Link href={risksHref}>Open risks</Link></Button><Button variant="outline" onClick={() => { setFile(null); startOver(); move(1); }}>Import another file</Button></div>
        </> : null}
      </CardContent>
    </Card>
  </div>;
}
