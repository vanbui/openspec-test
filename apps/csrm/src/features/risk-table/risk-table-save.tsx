/*
 * The risk table's save path (18-UI-SPEC §3.4, §3.5; D-13 to D-15), loaded on demand (18-18; E-1, E-6). A read-only or
 * untouched grid never needs it: the table loads it on its first change, a refused paste or its first save, so the Risks
 * route's first load carries none of the save's outcome handling, its Undo, the save alert or family X's sentences. The
 * table keeps every piece of state; this module only reads and sets it through the context the table hands it.
 */

import { CircleAlert, GitMerge } from 'lucide-react';
import { toast } from 'sonner';
import { useEffect, type Dispatch, type ReactNode, type Ref, type SetStateAction } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { ALL_CONFLICTS_RESOLVED, conflictsAlert, invalidCellsAlert, UNDO_CONFLICT } from '@/lib/api/risk-table-refusal-copy';
import type { RiskTableColumn, RiskTableRow } from './risk-table-columns';
import { saveRiskChangesAction, type RiskTableActionFailure } from './risk-table-actions';
import {
  applyCellEdits,
  applyCellErrors,
  applyConflicts,
  EMPTY_UNDO_STACK,
  takeTheirs,
  type ChangeSet,
  type GridAnnouncement,
  type RiskChangesBody,
  type SaveOutcome,
  type StoredRow,
  type UndoStack,
} from './risk-table-domain';
import { inverseOfSavedBatch, ownSavedConflicts, saveToastText, undoToastText, withoutSavedEdits } from './risk-table-save-outcome';
import type { RiskChangesResult } from './risk-table-schema';

/* The cells' lines of family X (§2.4, §3.5) and the views' refusal, which the table reads once this module is in. */
export { conflictCellLine, overrideClearedLine, riskCellReasonCopy, savedViewRefusal } from '@/lib/api/risk-table-refusal-copy';

/** What the save alert shows: the conflicts, the cells that need attention, or none. */
export type SaveAlertKind = 'conflicts' | 'invalid' | null;

/** What the table hands the save: its assessment, its rows and columns as rendered, and the state it keeps. */
export type SaveContext = {
  readonly assessment: { readonly documentId: string; readonly assessmentNumber: string };
  readonly rowById: ReadonlyMap<string, RiskTableRow>;
  readonly columnOfField: (field: string) => RiskTableColumn | undefined;
  readonly startSave: (run: () => Promise<void>) => void;
  readonly setChangeSet: Dispatch<SetStateAction<ChangeSet>>;
  readonly setInFlight: (set: ChangeSet | null) => void;
  readonly setUndoStack: (stack: UndoStack) => void;
  readonly setSaveAlert: (alert: SaveAlertKind) => void;
  /** Moves focus to the alert's title once it shows (§3.4). */
  readonly focusAlert: () => void;
  /** The rows a save answered replace the touched rows until the page serves them itself. */
  readonly showStored: (result: SaveOutcome) => void;
  /** A save that wrote something withdrew the review that stood (17.1 D-07). */
  readonly withdrawReview: () => void;
  readonly announce: (event: GridAnnouncement) => void;
  readonly refresh: () => void;
  /** Save changes again, for X1's `Try again`. */
  readonly retry: () => void;
};

/** The risk a refusal can only mean when the save names exactly one (RISK_WITHDRAWN carries no risk). */
function soleRiskNumber(ctx: SaveContext, body: RiskChangesBody): string | null {
  const ids = new Set(body.updates.map((entry) => entry.riskId));
  if (ids.size !== 1 || body.creates.length > 0) return null;
  return ctx.rowById.get([...ids][0]!)?.riskNumber ?? null;
}

/** The inverse's fields as cell edits: back to the old value, from the saved value, labelled as their columns read. */
function inverseEdits(ctx: SaveContext, inverse: RiskChangesBody) {
  return inverse.updates.flatMap((entry) => Object.entries(entry.fields).map(([field, value]) => {
    const row = ctx.rowById.get(entry.riskId);
    const column = ctx.columnOfField(field);
    const text = value === null || typeof value === 'string' ? value : String(value);
    const label = row && column ? column.display({ ...row, [field]: value } as RiskTableRow) : text;
    const base = entry.bases[field];
    return { rowId: entry.riskId, field, value: text, current: base === null || typeof base === 'string' ? base ?? null : String(base), label };
  }));
}

/** One call of the action; a thrown call reads as X1's retryable refusal, and nothing is lost. */
async function sendSave(ctx: SaveContext, body: RiskChangesBody) {
  try {
    return await saveRiskChangesAction({
      assessmentId: ctx.assessment.documentId,
      body,
      context: {
        assessmentNumber: ctx.assessment.assessmentNumber,
        riskNumber: soleRiskNumber(ctx, body),
        excessRows: body.creates.length > 0 ? body.creates.length : null,
      },
    });
  } catch {
    return { ok: false as const, kind: 'retryable' as const, message: 'We couldn’t save your changes. They’re kept. Try again.', action: 'Try again' as const };
  }
}

/*
 * A refused save keeps every change (§12 X1). Conflicts and invalid cells come back to their cells with the alert above
 * the grid, focused (§3.4, §3.5); any other refusal is X1's danger toast, persisting until dismissed, with its action.
 */
function refused(ctx: SaveContext, failure: RiskTableActionFailure, sent: ChangeSet) {
  if (failure.reason === 'RISK_CHANGES_CONFLICT' && failure.conflicts && failure.conflicts.length > 0) {
    const conflicts = failure.conflicts;
    // 18-REVIEW WD-13: a cell already holding the value sent is the person's own earlier save (its answer lost): saved.
    const own = ownSavedConflicts(sent, conflicts);
    ctx.setChangeSet((current) => own.reduce((set, conflict) => takeTheirs(set, { rowId: conflict.riskId, field: conflict.field }), applyConflicts(current, conflicts)));
    if (own.length === conflicts.length) return;
    // The alert says it (`role="alert"`, focus on its title); the polite region does not say it again (18-REVIEW WG-07).
    ctx.setSaveAlert('conflicts');
    ctx.focusAlert();
    return;
  }
  if (failure.reason === 'RISK_CHANGES_INVALID' && failure.cells && failure.cells.length > 0) {
    const cells = failure.cells;
    ctx.setChangeSet((current) => applyCellErrors(current, cells));
    ctx.setSaveAlert('invalid');
    ctx.focusAlert();
    return;
  }
  const action = failure.action === 'Refresh page'
    ? toastAction('Refresh page', ctx.refresh)
    /*
     * 18-REVIEW WD-13: a retryable refusal may be a save whose answer was lost after Strapi committed, so `Try again` reads
     * the page again before it sends; a cell it finds already saved settles as saved (above).
     */
    : failure.action === 'Try again' ? toastAction('Try again', () => { ctx.refresh(); ctx.retry(); }) : undefined;
  toast.error(failure.message, { duration: Infinity, ...(action ? { action } : {}) });
}

/* The save's Undo (§3.4; D-15): the inverse with the saved values as bases, so a newer save conflicts. */
function undoSave(ctx: SaveContext, result: RiskChangesResult, before: readonly StoredRow[]) {
  const inverse = inverseOfSavedBatch(result, before);
  if (!inverse) return;
  ctx.startSave(async () => {
    const answer = await sendSave(ctx, inverse);
    if (!answer.ok && answer.reason === 'RISK_CHANGES_CONFLICT' && answer.conflicts && answer.conflicts.length > 0) {
      /*
       * Newer saves intervened (§3.4): nothing is overwritten. The inverse comes back as unsaved changes, its bases the
       * saved values, with each newer cell marked so the person keeps theirs or takes the newer value.
       */
      const conflicts = answer.conflicts;
      ctx.setChangeSet((current) => applyConflicts(applyCellEdits(current, inverseEdits(ctx, inverse)), conflicts));
      ctx.setSaveAlert('conflicts');
      ctx.focusAlert();
      toast.warning(UNDO_CONFLICT, { duration: Infinity });
      return;
    }
    if (!answer.ok) {
      toast.error('Couldn’t undo', { description: answer.message, duration: Infinity });
      return;
    }
    ctx.showStored(answer.result);
    if (answer.result.changed) {
      ctx.withdrawReview();
      successToast(undoToastText(answer.result, inverse));
    }
  });
}

/*
 * Save changes and Ctrl+S (§3.4; D-13), once the table has marked the change set in flight: one request for every
 * unsaved change. On success the rows read as stored, the change set and the undo stack empty, and a save that wrote
 * something toasts with Undo. One the server answered `changed: false` wrote nothing and withdrew no review, so it only
 * clears the markers. A refusal keeps every change.
 */
export async function runSave(ctx: SaveContext, { sent, body, before }: { sent: ChangeSet; body: RiskChangesBody; before: readonly StoredRow[] }): Promise<void> {
  const answer = await sendSave(ctx, body);
  ctx.setInFlight(null);
  if (!answer.ok) {
    refused(ctx, answer, sent);
    return;
  }
  const { result } = answer;
  ctx.showStored(result);
  ctx.setChangeSet((current) => withoutSavedEdits(current, sent, result));
  ctx.setUndoStack(EMPTY_UNDO_STACK);
  if (!result.changed) return;
  ctx.withdrawReview();
  const message = saveToastText(result, body);
  ctx.announce({ kind: 'saved', changes: message.changes });
  // The created risks' line and the created controls' line (amendment 20), each its own line under the toast's.
  const lines = [message.detail, message.controlsDetail].filter((line): line is string => line !== null);
  successToast(message.text, {
    action: toastAction('Undo', () => undoSave(ctx, result, before)),
    ...(lines.length === 1 ? { description: lines[0] } : {}),
    ...(lines.length === 2 ? { description: <>{lines.map((line) => <span className="block" key={line}>{line}</span>)}</> } : {}),
  });
}

/** The save alert above the grid (§3.4, §3.5): the conflicts with their choices, or the cells that need attention. */
export function SaveAlert({ kind, conflicts, errors, rowFilter, titleRef, onKeepAll, onTakeAll, onToggle, onGoToFirst }: {
  kind: SaveAlertKind;
  conflicts: number;
  errors: number;
  rowFilter: SaveAlertKind;
  titleRef: Ref<HTMLDivElement>;
  onKeepAll: () => void;
  onTakeAll: () => void;
  onToggle: (kind: Exclude<SaveAlertKind, null>) => void;
  onGoToFirst: () => void;
}): ReactNode {
  /*
   * 18-REVIEW WG-01: a filter whose marks are all settled is no filter (`Show conflicts`, then `Take all theirs`), so the
   * grid shows every row again rather than the first-use empty state, with nothing left to turn the filter off.
   */
  const settled = rowFilter !== null && (rowFilter === 'conflicts' ? conflicts : errors) === 0;
  useEffect(() => {
    if (settled) onToggle(rowFilter);
  });
  if (kind === 'conflicts') {
    const copy = conflictsAlert(conflicts);
    return (
      <Alert data-slot="risk-table-save-alert" role="alert" variant="warning">
        <GitMerge aria-hidden="true" />
        <AlertTitle className="outline-none focus-visible:ring-2 focus-visible:ring-ring" ref={titleRef} tabIndex={-1}>
          {conflicts > 0 ? copy.title : ALL_CONFLICTS_RESOLVED}
        </AlertTitle>
        {conflicts > 0 ? (
          <AlertDescription>
            <p>{copy.body}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={onKeepAll} size="sm" type="button" variant="outline">Keep all mine</Button>
              <Button onClick={onTakeAll} size="sm" type="button" variant="outline">Take all theirs</Button>
              <Button aria-pressed={rowFilter === 'conflicts'} onClick={() => onToggle('conflicts')} size="sm" type="button" variant="ghost">Show conflicts</Button>
            </div>
          </AlertDescription>
        ) : null}
      </Alert>
    );
  }
  if (kind === 'invalid' && errors > 0) {
    const copy = invalidCellsAlert(errors);
    return (
      <Alert data-slot="risk-table-save-alert" role="alert" variant="destructive">
        <CircleAlert aria-hidden="true" />
        <AlertTitle className="outline-none focus-visible:ring-2 focus-visible:ring-ring" ref={titleRef} tabIndex={-1}>{copy.title}</AlertTitle>
        <AlertDescription>
          <p>{copy.body}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button aria-pressed={rowFilter === 'invalid'} onClick={() => onToggle('invalid')} size="sm" type="button" variant="outline">Show cells that need attention</Button>
            <Button onClick={onGoToFirst} size="sm" type="button" variant="ghost">Go to first</Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}
