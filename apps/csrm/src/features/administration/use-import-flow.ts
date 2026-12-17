import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { formatFileSize } from '@/lib/files/format-file-size';
import { saveFile } from '@/lib/files/save-file';

import { checkImportFileInBrowser } from './csv-client-parser';
import { reportToastBody } from './import-flow-copy';
import { importFileRefusal, type ImportFileRefusalCopy, type ImportStepRefusalCopy } from './import-refusal-copy';

/*
 * The state that Administration's import and the assessment's risk import share: the five steps and where focus goes,
 * the file chosen, the rows on screen, and the template and error report downloads. Each flow keeps its own actions,
 * its own refusals and review rules, and its markup.
 */

export const importSteps = ['Guidance', 'Select file', 'Review rows', 'Confirm import', 'Results'] as const;
export const IMPORT_ROWS_PER_PAGE = 100;

/** Direction §4 Toasts: an info or success toast closes after 5s. */
const SUCCESS_TOAST_DURATION_MS = 5_000;

export type TemplateFormat = 'xlsx' | 'csv';

/** What a template or error report download returns: the checked file, or S3's copy. */
export type ImportFileDownload =
  | { ok: true; fileName: string; contentType: string; bytes: Uint8Array; rowCount?: number }
  | { ok: false; refusal: ImportStepRefusalCopy };

const TEMPLATE_FAILED: ImportStepRefusalCopy = { message: 'We couldn’t download the template.', action: 'Try again' };
const REPORT_FAILED: ImportStepRefusalCopy = { message: 'We couldn’t prepare the error report.', action: 'Try again' };

/** Saves a served file, or answers the refusal to show. `null` is an answer that couldn't be read. */
async function saveDownload(load: () => Promise<ImportFileDownload | null>, failed: ImportStepRefusalCopy, description?: (rowCount: number) => string): Promise<ImportStepRefusalCopy | null> {
  try {
    const outcome = await load();
    if (!outcome) return failed;
    if (!outcome.ok) return outcome.refusal;
    saveFile({ fileName: outcome.fileName, contentType: outcome.contentType, bytes: outcome.bytes });
    toast.success(`Downloaded ${outcome.fileName}`, { ...(description ? { description: description(outcome.rowCount ?? 0) } : {}), duration: SUCCESS_TOAST_DURATION_MS });
    return null;
  } catch {
    return failed;
  }
}

export function useImportFlow<State extends string, Preview extends { previewDigest: string; rows: readonly { state: State }[] }, Result extends { resultToken: string }>() {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [browserRefusal, setBrowserRefusal] = useState<ImportFileRefusalCopy | null>(null);
  const [serverRefusal, setServerRefusal] = useState<ImportFileRefusalCopy | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [filter, setFilter] = useState<'all' | State>('all');
  const [rowPage, setRowPage] = useState(1);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ImportStepRefusalCopy | null>(null);
  const [unknownOutcome, setUnknownOutcome] = useState(false);
  const [templatePending, setTemplatePending] = useState<TemplateFormat | null>(null);
  const [templateRefusal, setTemplateRefusal] = useState<{ format: TemplateFormat; refusal: ImportStepRefusalCopy } | null>(null);
  const [reportPending, setReportPending] = useState(false);
  const [reportRefusal, setReportRefusal] = useState<ImportStepRefusalCopy | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const refusalTitleRef = useRef<HTMLDivElement>(null);

  // Focus follows a step change only. Focusing the heading on first render would
  // carry keyboard users past the page header and navigation they have not read.
  const focusedStepRef = useRef(step);
  useEffect(() => {
    if (focusedStepRef.current === step) return;
    focusedStepRef.current = step;
    headingRef.current?.focus();
  }, [step]);
  // §5.4: a refused file's alert takes focus at its title.
  useEffect(() => {
    if (serverRefusal) refusalTitleRef.current?.focus();
  }, [serverRefusal]);

  const rows = useMemo(() => (preview?.rows.filter((row) => filter === 'all' || row.state === filter) ?? []) as Preview['rows'][number][], [filter, preview]);

  return {
    step, file, browserRefusal, serverRefusal, preview, result, filter, rowPage, reviewed, busy, error, notice, unknownOutcome,
    templatePending, templateRefusal, reportPending, reportRefusal, rows, headingRef, inputRef, refusalTitleRef,
    setFile, setServerRefusal, setFilter, setRowPage, setReviewed, setBusy, setError, setNotice, setUnknownOutcome,

    move(next: number) {
      setError(null); setNotice(null); setStep(next);
    },
    /** Forgets the review and its result; the file stays chosen. */
    clearReview() {
      setPreview(null); setResult(null); setReviewed(false); setReportRefusal(null);
    },
    showPreview(next: Preview) {
      setPreview(next); setFilter('all'); setRowPage(1);
    },
    showResult(next: Result) {
      setResult(next); setRowPage(1); setReportRefusal(null);
    },
    chooseFile(next: File) {
      setFile(next); setError(null); setBrowserRefusal(null); setServerRefusal(null);
    },
    /** The chosen file once the browser's check passes it; otherwise null, with the reason on screen. */
    checkedFile(): File | null {
      if (!file) { setError('Choose one file to check.'); return null; }
      const checked = checkImportFileInBrowser(file);
      if (!checked.ok) {
        setBrowserRefusal(importFileRefusal({ reason: checked.reason, fileName: file.name, fileSize: formatFileSize(file.size) }));
        return null;
      }
      return file;
    },
    /** A commit that was sent but whose result can't be read: it may have written rows, so the person checks the list. */
    showUnknownOutcome() {
      setUnknownOutcome(true);
      setError('We couldn’t confirm whether the import completed. Check the collection before trying again.');
    },
    async downloadTemplate(format: TemplateFormat, load: () => Promise<ImportFileDownload | null>) {
      if (templatePending !== null) return;
      setTemplatePending(format); setTemplateRefusal(null);
      const refusal = await saveDownload(load, TEMPLATE_FAILED);
      if (refusal) setTemplateRefusal({ format, refusal });
      setTemplatePending(null);
    },
    /** Sends `form` with the file's own token: at Results the commit's result record, at Review the preview's (D-32). */
    async downloadErrorReport(form: FormData, load: (form: FormData) => Promise<ImportFileDownload | null>) {
      if (reportPending || !file || !(preview || result)) return;
      setReportPending(true); setReportRefusal(null);
      if (step === 5 && result) form.set('resultToken', result.resultToken);
      else if (preview) form.set('previewDigest', preview.previewDigest);
      const refusal = await saveDownload(() => load(form), REPORT_FAILED, reportToastBody);
      if (refusal) setReportRefusal(refusal);
      setReportPending(false);
    },
  };
}
