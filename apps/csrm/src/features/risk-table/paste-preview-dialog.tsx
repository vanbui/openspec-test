'use client';

/*
 * The paste preview (18-UI-SPEC §3.6, §12 X2, §13, orchestrator amendment 3; D-19, D-22; X-55): a paste never changes a
 * cell directly. At the complex size (800px) it says how the paste was placed, which read-only cells it skips and how many
 * risks it adds, then lists every change in X-24's comparison anatomy (`Cell`, `Current`, `New`, row headers), a
 * converted value captioned `Pasted as “{raw}”` and each invalid cell's family X reason in place of its new value. A
 * pasted rating that departs from its stage's derived rating takes a `Reason for the override` in its row. `Show` filters
 * to the cells that need attention; its labels carry counts, so its segments stack below md (F-W19).
 *
 * People are looked up one name at a time through the hardened people search, which Strapi logs (G-17); records and
 * controls through resolvePasteValuesAction. While names are being matched the preview says `Matching names…`, with a
 * skeleton row per pending name after 300ms (a timer, never an animation class). With no error the primary is `Apply
 * paste`; with any there is no primary, only `Apply the {k} valid changes` (outline) and `Cancel paste` under
 * `Nothing is applied until you choose.` Escape and `Cancel paste` apply nothing; applying is one undo step with focus on
 * the first changed cell. A paste past the save's bounds shows its refusal and no table.
 */

import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { englishList } from '@/lib/copy/english';
import {
  applyPastePreview,
  buildPastePreview,
  exactMatch,
  pasteLookupNeeds,
  pasteLookups,
  pasteRefusal,
  pasteRowCapRefusal,
  type PreviewCell,
  type PreviewColumn,
  type PreviewRow,
  type ResolvedLookups,
} from './paste-preview-model';
import type { BridgeRef } from './risk-table-clipboard-ui';
import { mapPaste, type PasteGridColumn, type PasteMapping } from './risk-table-clipboard';
import { controlsOf } from './risk-table-columns';
import { pendingControlsOf, pendingEditOf, storedValueOf, type CellValue, type StoredRow } from './risk-table-domain';
import { resolvePasteValuesAction, type PasteLookupAnswer } from './risk-table-actions';
import { pasteColumnNames, pasteColumnSpec, type LookupResult } from './risk-value-convert';

/** The pending names' skeleton waits 300ms (§13; form 15: a timer, never an animation class). */
const SKELETON_DELAY_MS = 300;
/** The people search needs two characters (17-04); a shorter name matches no one. */
const PEOPLE_SEARCH_MIN = 2;
const PEOPLE_SEARCH_MAX = 100;
/** The record lookup's most values per call. */
const RESOLVE_BATCH = 200;

const RECORD_ACTION_KINDS: Readonly<Record<string, 'riskType' | 'system' | 'asset'>> = Object.freeze({
  'risk-type': 'riskType',
  'information-system': 'system',
  'information-asset': 'asset',
});

const NONE: LookupResult = { kind: 'none' };
const keyOf = (text: string): string => text.trim().toLocaleLowerCase('en-AU');
const plural = (count: number, one: string, many: string) => `${new Intl.NumberFormat('en-AU').format(count)} ${count === 1 ? one : many}`;

export type PastePreviewDialogProps = {
  bridge: BridgeRef;
  table: string[][];
  activeCell: { rowId: string; columnId: string };
  selected: readonly { rowId: string; columnId: string }[];
  onClose: () => void;
};

/** The mapping line (§3.6): how the paste was placed, the skipped read-only cells and the risks it adds. */
function mappingLine(mapping: PasteMapping, from: string): string {
  const parts = [
    mapping.mode === 'headers' ? 'Matched by column headers.' : mapping.mode === 'riskNumber' ? 'Matched rows by risk number.' : `Placed from ${from}, by position.`,
  ];
  if (mapping.skippedCells > 0) {
    parts.push(`${new Intl.NumberFormat('en-AU').format(mapping.skippedCells)} read-only ${mapping.skippedCells === 1 ? 'cell is' : 'cells are'} skipped: ${englishList(mapping.skippedHeaders)}.`);
  }
  if (mapping.mode !== 'riskNumber' && mapping.newRows > 0) parts.push(`${plural(mapping.newRows, 'new risk', 'new risks')} will be added for the rows past the end.`);
  return parts.join(' ');
}

async function resolveLookups(bridge: BridgeRef, needs: ReturnType<typeof pasteLookupNeeds>, onProgress: (done: number) => void): Promise<ResolvedLookups> {
  let done = 0;
  const step = (count: number) => {
    done += count;
    onProgress(done);
  };
  const people = new Map<string, LookupResult>();
  for (const name of needs.people) {
    // One name at a time through the hardened search, each search logged by Strapi (G-17).
    const search = bridge.current.props.searchPeople;
    let found: LookupResult = NONE;
    if (search && name.trim().length >= PEOPLE_SEARCH_MIN && name.trim().length <= PEOPLE_SEARCH_MAX) {
      try {
        const answer = await search({ search: name.trim() });
        found = answer.ok ? exactMatch(name, answer.data.map((person) => ({ id: person.documentId, label: person.displayName }))) : NONE;
      } catch {
        found = NONE;
      }
    }
    people.set(keyOf(name), found);
    step(1);
  }
  const resolveKind = async (kind: 'riskType' | 'system' | 'asset' | 'control', names: readonly string[]): Promise<Map<string, LookupResult>> => {
    const found = new Map<string, LookupResult>();
    for (let start = 0; start < names.length; start += RESOLVE_BATCH) {
      const batch = names.slice(start, start + RESOLVE_BATCH).map((name) => name.trim()).filter((name) => name !== '' && name.length <= 255);
      let answer: Awaited<ReturnType<typeof resolvePasteValuesAction>> = { ok: false };
      try {
        if (batch.length > 0) answer = await resolvePasteValuesAction({ kind, values: batch });
      } catch {
        answer = { ok: false };
      }
      for (const name of names.slice(start, start + RESOLVE_BATCH)) {
        const result: PasteLookupAnswer | undefined = answer.ok ? answer.results[keyOf(name)] : undefined;
        found.set(keyOf(name), result ?? NONE);
      }
      step(Math.min(RESOLVE_BATCH, names.length - start));
    }
    return found;
  };
  const records = new Map<string, Map<string, LookupResult>>();
  for (const [recordKind, names] of Object.entries(needs.records)) {
    const kind = RECORD_ACTION_KINDS[recordKind];
    records.set(recordKind, kind ? await resolveKind(kind, names) : new Map());
  }
  const controls = needs.controls.length > 0 ? await resolveKind('control', needs.controls) : new Map<string, LookupResult>();
  return { people, records, controls };
}

function NewValue({ cell, reason, onReason }: { cell: PreviewCell; reason: string; onReason: (value: string) => void }) {
  const reasonId = useId();
  const errorId = useId();
  /* An override keeps its new value in view; its reason's error sits under the field it asks for (D-22). */
  const error = cell.error ? (
    <p className="flex items-start gap-1 text-destructive" id={errorId}>
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{cell.error}</span>
    </p>
  ) : null;
  return (
    <div className="space-y-1 whitespace-normal">
      {cell.error && !cell.override ? error : <p className="text-foreground">{cell.next}</p>}
      {cell.pastedAs !== null && (!cell.error || cell.override) ? <p className="text-xs text-foreground-secondary">Pasted as “{cell.pastedAs}”</p> : null}
      {cell.override ? (
        <div className="space-y-1 pt-1">
          <label className="text-sm font-medium text-foreground" htmlFor={reasonId}>Reason for the override</label>
          <Input aria-describedby={cell.error ? errorId : undefined} aria-invalid={cell.error ? true : undefined} id={reasonId} maxLength={600} onChange={(event) => onReason(event.target.value)} value={reason} />
          {error}
        </div>
      ) : null}
    </div>
  );
}

export function PastePreviewDialog({ bridge, table, activeCell, selected, onClose }: PastePreviewDialogProps) {
  const [setup] = useState(() => {
    const current = bridge.current;
    const byKey = new Map(current.columns.map((column) => [column.key, column]));
    const visible = current.visible.flatMap((key) => (byKey.has(key) ? [byKey.get(key)!] : []));
    const previewColumns = new Map<string, PreviewColumn>();
    const gridColumns: PasteGridColumn[] = visible.map((column) => {
      const field = column.field;
      const spec = field && column.kind !== 'computed' ? pasteColumnSpec(field, column.header) : null;
      if (spec) previewColumns.set(column.key, { key: column.key, header: column.header, spec });
      return {
        key: column.key,
        header: column.header,
        names: field ? [field, ...pasteColumnNames(field)] : [],
        identifier: column.kind === 'identifier',
        writable: (rowId: string | null) => spec !== null && field !== undefined && (rowId === null || current.writable({ rowId, field, current: null })),
      };
    });
    // 18-REVIEW WD-04: a paste by risk number may name an active risk the view hides; its cells read as any shown row's.
    const shownIds = new Set(current.rows.map((row) => row.documentId));
    const hidden = current.props.rows.filter((row) => row.withdrawal === null && !shownIds.has(row.documentId));
    const rows = new Map<string, PreviewRow>([...current.rows, ...hidden].map((row) => [row.documentId, {
      riskNumber: row.riskNumber,
      display: (columnKey: string) => {
        const column = byKey.get(columnKey);
        return column ? bridge.current.display(row, column) : null;
      },
      value: (field: string): CellValue => {
        const pending = pendingEditOf(bridge.current.set, row.documentId, field);
        if (pending) return pending.value;
        const stored = storedValueOf(bridge.current.set, row as unknown as StoredRow, field);
        return typeof stored === 'string' ? stored : stored === null || stored === undefined ? null : String(stored);
      },
      controlNumbers: controlsOf(row).flatMap((control) => (control.controlNumber ? [keyOf(control.controlNumber)] : [])),
      controlIds: pendingControlsOf(bridge.current.set, row.documentId).map((control) => control.controlId),
    }]));
    const mapping = mapPaste({
      table,
      activeCell: { rowId: activeCell.rowId, columnKey: activeCell.columnId },
      columns: gridColumns,
      rows: current.rows.map((row) => ({ id: row.documentId, riskNumber: row.riskNumber })),
      numbered: [...current.rows, ...hidden].filter((row) => row.withdrawal === null).map((row) => ({ id: row.documentId, riskNumber: row.riskNumber })),
      selected,
    });
    const activeRow = current.rows.find((row) => row.documentId === activeCell.rowId);
    const from = `${activeRow?.riskNumber ?? ''} · ${byKey.get(activeCell.columnId)?.header ?? ''}`;
    const needs = pasteLookupNeeds(mapping, previewColumns);
    const names = needs.people.length + Object.values(needs.records).reduce((sum, list) => sum + list.length, 0) + needs.controls.length;
    const riskCount = current.props.rows.length;
    return { mapping, previewColumns, rows, from, needs, names, riskCount, capRefusal: pasteRowCapRefusal(mapping, current.set, riskCount) };
  });
  const { mapping, previewColumns, rows, from, needs, names, riskCount, capRefusal } = setup;

  const [resolved, setResolved] = useState<ResolvedLookups | null>(null);
  const [matched, setMatched] = useState(0);
  const [skeletonShown, setSkeletonShown] = useState(false);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [show, setShow] = useState<'all' | 'attention'>('all');

  useEffect(() => {
    if (capRefusal) return undefined;
    let live = true;
    const timer = window.setTimeout(() => setSkeletonShown(true), SKELETON_DELAY_MS);
    void resolveLookups(bridge, needs, (done) => {
      if (live) setMatched(done);
    }).then((found) => {
      if (live) setResolved(found);
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [bridge, capRefusal, needs]);

  const lookups = useMemo(() => (resolved ? pasteLookups(resolved) : null), [resolved]);
  const preview = useMemo(() => (lookups ? buildPastePreview({
    mapping,
    columns: previewColumns,
    rows,
    scale: bridge.current.props.riskScale ?? null,
    lookups,
    reasons,
  }) : null), [bridge, lookups, mapping, previewColumns, reasons, rows]);
  /* The save's bounds, checked once the names are matched, on every change the paste makes (research Answer 3). */
  const boundRefusal = useMemo(() => {
    if (!lookups) return null;
    const everything = buildPastePreview({ mapping, columns: previewColumns, rows, scale: bridge.current.props.riskScale ?? null, lookups });
    return pasteRefusal({ set: bridge.current.set, preview: everything, rows, storedRows: bridge.current.stored, riskCount })?.refusal ?? null;
  }, [bridge, lookups, mapping, previewColumns, riskCount, rows]);
  const refusal = capRefusal?.refusal ?? boundRefusal;

  const changes = preview?.changes ?? 0;
  const errors = preview?.errors ?? 0;
  const valid = changes - errors;
  const shownCells = preview ? (show === 'attention' ? preview.cells.filter((cell) => cell.error !== null) : preview.cells) : [];
  const pending = Math.max(0, names - matched);
  const title = `Paste ${plural(mapping.rows, 'row', 'rows')} by ${plural(mapping.columns, 'column', 'columns')}`;

  const apply = () => {
    if (!preview || valid === 0) return;
    const current = bridge.current;
    const { set, first } = applyPastePreview(current.set, preview, rows);
    current.record(`the paste of ${plural(valid, 'cell', 'cells')}`, current.set, set);
    const column = first ? current.columns.find((candidate) => (candidate.field ?? candidate.key) === first.field) : undefined;
    current.show(null);
    if (first && column) current.focus({ rowId: first.rowId, columnId: column.key });
    else current.api?.focusActiveCell();
  };

  return (
    <Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 sm:max-w-[800px]"
        data-slot="paste-preview"
        onCloseAutoFocus={(event) => event.preventDefault()}
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-sm text-foreground">{mappingLine(mapping, from)}</DialogDescription>
        </DialogHeader>
        {refusal ? (
          <Alert role="alert" variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>{refusal}</AlertDescription>
          </Alert>
        ) : (
          <div className="flex min-h-0 flex-col gap-3">
            <p aria-live="polite" className="text-sm text-foreground tabular-nums" data-slot="paste-preview-summary">
              {preview ? (
                <>
                  {`${plural(changes, 'change', 'changes')} to ${plural(preview.risks, 'risk', 'risks')}`}
                  {errors > 0 ? ` · ${plural(errors, 'cell needs', 'cells need')} attention` : null}
                </>
              ) : pending > 0 ? 'Matching names…' : null}
            </p>
            {preview ? (
              <SegmentedControl
                label="Show"
                onValueChange={setShow}
                options={[{ value: 'all', label: `All (${changes})` }, { value: 'attention', label: `Needs attention (${errors})` }]}
                stackBelowMd
                value={show}
              />
            ) : null}
            {!preview && skeletonShown && pending > 0 ? (
              <div aria-hidden="true" className="space-y-2" data-slot="paste-preview-skeleton">
                {Array.from({ length: pending }, (_, index) => <Skeleton className="h-10 w-full" key={index} />)}
              </div>
            ) : null}
            {preview ? (
              <div className="min-h-0 overflow-auto rounded-lg border border-border">
                <table aria-label={title} className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-3 py-2 text-left font-medium text-foreground-secondary" scope="col">Cell</th>
                      <th className="px-3 py-2 text-left font-medium text-foreground-secondary" scope="col">Current</th>
                      <th className="px-3 py-2 text-left font-medium text-foreground-secondary" scope="col">New</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownCells.map((cell) => (
                      <tr className="border-b border-border align-top last:border-b-0" data-paste-cell={cell.id} key={cell.id}>
                        <th className="px-3 py-2 text-left font-medium text-foreground" scope="row">{cell.cell}</th>
                        <td className="px-3 py-2 whitespace-normal text-foreground">{cell.current}</td>
                        <td className="px-3 py-2">
                          <NewValue
                            cell={cell}
                            onReason={(value) => setReasons((current) => (cell.override ? { ...current, [cell.override.key]: value } : current))}
                            reason={cell.override ? reasons[cell.override.key] ?? '' : ''}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        )}
        <DialogFooter className="flex-col items-stretch gap-2 sm:flex-col sm:items-end">
          {!refusal && errors > 0 ? <p className="text-sm text-foreground">Nothing is applied until you choose.</p> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button onClick={onClose} type="button" variant="ghost">Cancel paste</Button>
            {refusal ? null : errors > 0 ? (
              <Button disabled={!preview || valid === 0} onClick={apply} type="button" variant="outline">
                {`Apply the ${plural(valid, 'valid change', 'valid changes')}`}
              </Button>
            ) : (
              <Button disabled={!preview || valid === 0} onClick={apply} type="button">Apply paste</Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
