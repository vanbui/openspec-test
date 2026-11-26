'use client';

import { Download, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { toast } from 'sonner';

import { storedExportColumns } from '@/components/csrm/column-choice-storage';
import { Button } from '@/components/ui/button';
import { toastAction } from '@/components/ui/toast-action';
import type { ExportActionResult } from '@/features/exports/export-actions';
import { EXPORT_FAILED } from '@/features/exports/export-refusal-copy';
import type { ExportDialogProps } from './export-dialog';

/*
 * The page header's Export (Phase 19 X-30, 19-UI-SPEC §1): an outline pill with a 16px Download icon, named
 * `Export {page heading}`, never disabled, so the dialog can always explain an empty list or one over the limit. The
 * dialog's code loads in its own chunk on first activation, so the page's first load gains only this button; if the
 * code has not arrived within 300ms, the button shows the inline spinner until the dialog opens. If the code can't load,
 * S1's failed-file copy says so in a danger toast with `Try again`, and the page stays as it was (FE4-12).
 *
 * Rendering it is presentation, never authorisation: the page shows it only for a session granted the export, and the
 * server refuses every export the viewer may not make (D-16).
 */

type ExportDialogComponent = ComponentType<ExportDialogProps>;

/*
 * The dialog's code, loaded once. FE4-12: a failed load (a flaky network, or a deploy that replaced the chunks the page
 * knew) is not kept, so `Try again` loads the code afresh. next/dynamic's React.lazy kept the failure and threw it to the
 * route's error boundary, which replaced the whole page.
 */
let dialogCode: Promise<ExportDialogComponent> | null = null;
function loadExportDialog(): Promise<ExportDialogComponent> {
  dialogCode ??= import('./export-dialog').then((module) => module.default, (error: unknown) => {
    dialogCode = null;
    throw error;
  });
  return dialogCode;
}

/*
 * 18-03 (D-10; 18-UI-SPEC §5.4): a view's export keys, loaded with the dialog's code, never on the page's first load. A
 * list's stored column choice is bounded to them, so it can only narrow or order what the view exports (T-18-70).
 */
const viewExportKeys = new Map<string, ReadonlySet<string>>();
function loadViewExportKeys(view: string): Promise<ReadonlySet<string>> {
  const known = viewExportKeys.get(view);
  if (known) return Promise.resolve(known);
  return import('@/features/exports/export-vocabulary').then((module) => {
    const keys = new Set(module.exportViewColumns(view).map((column) => column.key));
    viewExportKeys.set(view, keys);
    return keys;
  });
}

/** The stored visible columns the view exports, in the stored order, or null to keep the page's own. */
function chosenExportColumns(stored: readonly string[] | null, keys: ReadonlySet<string> | null | undefined): readonly string[] | null {
  if (!stored || !keys) return null;
  const chosen = stored.filter((key) => keys.has(key));
  return chosen.length > 0 ? chosen : null;
}

/** How long the dialog's code may take before the button shows its spinner (§2.1). */
const SPINNER_DELAY_MS = 300;

/** An active filter as its chip names it: `{label}: {value}`. */
export type ExportFilterChip = { readonly label: string; readonly value: string };

/** One table of a fixed-table view (a report or a released assessment), named by its heading on the page. */
export type ExportFixedTable = { readonly key: string; readonly heading: string };

export type ExportButtonProps = {
  /** The page heading; the button reads `Export {heading}` and so does the dialog's title. */
  heading: string;
  /** The export vocabulary's view key (export-vocabulary.json). */
  view: string;
  /** The view's Server Action. */
  action: (input: unknown) => Promise<ExportActionResult>;
  /** The page's parsed query without its page and page size; the action parses it again. */
  query: Readonly<Record<string, unknown>>;
  /** The list's total from the page's own read. */
  total: number;
  searchActive: boolean;
  search?: string;
  chips: readonly ExportFilterChip[];
  multiplePages: boolean;
  /** The column keys the page shows; the view's visible columns when absent. */
  visibleColumns?: readonly string[];
  /** A line under the Columns legend: a reference list's import rule (§2.4, D-33). */
  columnsHint?: string;
  /** A fixed-table view's tables: no column choice, and a Table choice for CSV. */
  fixedTables?: readonly ExportFixedTable[];
  /** A fixed-table view's scope sentence (§2.2), worded by the page from its own read, in place of the list's. */
  scope?: string;
  /**
   * 18-03: the list whose stored column choice the dialog opens with (column-choice-storage.ts), its visible columns
   * checked; without a stored choice the dialog opens with `visibleColumns` or the view's defaults.
   */
  columnChoiceKey?: string;
  /*
   * 18-19 (18-UI-SPEC §9.2): a view whose columns are the page's own rather than the export vocabulary's (the risk table):
   * every column the page offers, in the view's order, `visibleColumns` checked; `records` names its rows, and `scope`
   * words its scope sentence in place of the list's.
   */
  pageColumns?: readonly { readonly key: string; readonly label: string }[];
  records?: string;
  /** A line under the scope sentence (`Info`, `--text-caption`): the risk table's unsaved changes, which the file never holds. */
  note?: string;
  /** Opens the dialog as the button mounts, for a page that loads the button's code on the press of its own placeholder. */
  openOnMount?: boolean;
};

export function ExportButton(props: ExportButtonProps) {
  const button = useRef<HTMLButtonElement>(null);
  const [Dialog, setDialog] = useState<ExportDialogComponent | null>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [choiceColumns, setChoiceColumns] = useState<readonly string[] | null>(null);
  const markReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    if (!open || ready) return undefined;
    const timer = window.setTimeout(() => setSlow(true), SPINNER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [open, ready]);

  function failToOpen() {
    setOpen(false);
    button.current?.focus();
    toast.error(EXPORT_FAILED.message, { duration: Infinity, action: toastAction('Try again', openExport) });
  }

  function openExport() {
    // The choice is read on each opening, and set before the form mounts, since the form starts from it.
    const stored = props.columnChoiceKey ? storedExportColumns(props.columnChoiceKey) : null;
    if (Dialog) {
      const known = viewExportKeys.get(props.view);
      if (!stored || known) {
        setChoiceColumns(chosenExportColumns(stored, known));
        setOpen(true);
        return;
      }
      loadViewExportKeys(props.view).then((keys) => setChoiceColumns(chosenExportColumns(stored, keys)), () => setChoiceColumns(null)).finally(() => setOpen(true));
      return;
    }
    setOpen(true);
    Promise.all([loadExportDialog(), stored ? loadViewExportKeys(props.view) : null]).then(([component, keys]) => {
      setChoiceColumns(chosenExportColumns(stored, keys));
      setDialog(() => component);
    }, failToOpen);
  }

  // 18-19: a page that loaded this code on the press of its placeholder opens the dialog at once, from this button.
  const opened = useRef(false);
  useEffect(() => {
    if (!props.openOnMount || opened.current) return;
    opened.current = true;
    button.current?.focus();
    openExport();
  });

  const loading = open && !ready && slow;
  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={`Export ${props.heading}`}
        onClick={openExport}
        ref={button}
        type="button"
        variant="outline"
      >
        {loading ? <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : <Download aria-hidden="true" className="size-4" />}
        Export
      </Button>
      {Dialog ? (
        <Dialog
          {...props}
          {...(choiceColumns ? { visibleColumns: choiceColumns } : {})}
          onOpenChange={setOpen}
          onReady={markReady}
          open={open}
          returnFocusTo={button}
        />
      ) : null}
    </>
  );
}
