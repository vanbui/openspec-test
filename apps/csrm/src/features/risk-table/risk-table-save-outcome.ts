/*
 * The risk table's save outcome (18-UI-SPEC §3.3, §3.4; D-13, D-15): the change set after a save answered, the save's
 * Undo and the save's toasts. Pure and zod-free, like risk-table-domain.ts, but only risk-table-save.tsx imports it, so it
 * loads on demand with the save path (18-18; E-1, E-6; 18-REVIEW WD-05, WD-06 and R14): the Risks route's first load
 * carries none of it.
 */

import {
  normaliseStored,
  RISK_CHANGE_FIELDS,
  type ChangeSet,
  type PendingEdit,
  type RiskChangesBody,
  type SaveOutcome,
  type StoredRow,
  type StoredValue,
} from './risk-table-domain';

const CHANGE_FIELDS: ReadonlySet<string> = new Set(RISK_CHANGE_FIELDS);
const sameValue = (left: string | null, right: string | null): boolean => normaliseStored(left) === normaliseStored(right);
const countFormat = new Intl.NumberFormat('en-AU');
const counted = (count: number, one: string, many: string): string => `${countFormat.format(count)} ${count === 1 ? one : many}`;

/**
 * After a save answered, the change set less what it saved: an edit made while the save was in flight stays, and an
 * edit the save carried is gone (§3.3: saving empties the change set). 18-REVIEW WD-05: what stays is rebased on what the
 * save stored. An edit or a control kept on a new row the save created moves to the created risk, and a kept edit of a
 * cell the save stored (or of a row it created) takes the stored value as its base, so the next save neither updates the
 * row's old key nor conflicts with the person's own save.
 */
export function withoutSavedEdits(current: ChangeSet, saved: ChangeSet, result: Pick<SaveOutcome, 'created' | 'risks'>): ChangeSet {
  const riskOf = new Map(result.created.map((entry) => [entry.key, entry.riskId]));
  const storedById = new Map(result.risks.map((row) => [row.documentId, row]));
  const sentNewFields = new Map(saved.newRows.map((row) => [row.key, row.fields]));
  const edits: Record<string, Record<string, PendingEdit>> = {};
  for (const [rowId, fields] of Object.entries(current.edits)) {
    const target = riskOf.get(rowId) ?? rowId;
    const stored = storedById.get(target);
    const kept: Record<string, PendingEdit> = { ...(edits[target] ?? {}) };
    for (const [field, edit] of Object.entries(fields)) {
      const sent = saved.edits[rowId]?.[field];
      if (sent && sameValue(sent.value, edit.value)) continue;
      if (!sent && !riskOf.has(rowId)) {
        kept[field] = edit;
        continue;
      }
      // The save stored this cell or created its row: the stored value is the base now, read as the save answered it.
      const servedValue = stored && Object.prototype.hasOwnProperty.call(stored, field) ? stored[field] : undefined;
      const base = (typeof servedValue === 'string' || servedValue === null
        ? normaliseStored(servedValue)
        : normaliseStored(sent ? sent.value : sentNewFields.get(rowId)?.[field] ?? null)) as string | null;
      if (!sameValue(edit.value, base)) kept[field] = { ...edit, base };
    }
    if (Object.keys(kept).length > 0) edits[target] = kept;
  }
  const sentControls = new Set((saved.controls ?? []).map((control) => `${control.rowId} ${control.controlId}`));
  const controls = (current.controls ?? [])
    .filter((control) => !sentControls.has(`${control.rowId} ${control.controlId}`))
    .map((control) => (riskOf.has(control.rowId) ? { ...control, rowId: riskOf.get(control.rowId)! } : control));
  return {
    schemaVersion: 1,
    assessmentId: current.assessmentId,
    edits,
    newRows: current.newRows.filter((row) => !sentNewFields.has(row.key)),
    ...(controls.length > 0 ? { controls } : {}),
  };
}

/**
 * The save's Undo (D-15; decision 6): the inverse of the batch's updates, each field back to the value it held before,
 * with the saved values as bases, so a newer save conflicts rather than being overwritten. Risks the batch created stay;
 * their detail sheet withdraws them. Null when the batch updated nothing.
 */
export function inverseOfSavedBatch(result: SaveOutcome, before: readonly StoredRow[]): RiskChangesBody | null {
  const beforeById = new Map(before.map((row) => [row.documentId, row]));
  const savedById = new Map(result.risks.map((row) => [row.documentId, row]));
  const updates: RiskChangesBody['updates'] = [];
  for (const entry of result.updated) {
    const previous = beforeById.get(entry.riskId);
    const saved = savedById.get(entry.riskId);
    if (!previous || !saved) continue;
    const fields: Record<string, StoredValue> = {};
    const bases: Record<string, StoredValue> = {};
    for (const field of entry.fields) {
      /*
       * 18-REVIEW WD-12: never the executive approver. The saved risk carries no approver, so there is no saved value to
       * send as its base, and naming one is the sheet's, with 17.1's eligibility: an Undo after a save that cleared the
       * approver (a residual rating below High) restores the rating only.
       */
      if (!CHANGE_FIELDS.has(field) || field === 'executiveApprover') continue;
      fields[field] = normaliseStored(previous[field]);
      bases[field] = normaliseStored(saved[field]);
    }
    if (Object.keys(fields).length > 0) updates.push({ riskId: entry.riskId, fields, bases });
  }
  return updates.length === 0 ? null : { updates, creates: [], controls: [] };
}

/** The cells and risks a save changed of those it sent (a cell that already held its value is not a change). */
function savedCounts(result: SaveOutcome, body: RiskChangesBody): { changes: number; risks: number } {
  const sent = new Map(body.updates.map((entry) => [entry.riskId, new Set(Object.keys(entry.fields))]));
  let changes = 0;
  const risks = new Set<string>();
  for (const entry of result.updated) {
    const fields = entry.fields.filter((field) => sent.get(entry.riskId)?.has(field));
    if (fields.length === 0) continue;
    changes += fields.length;
    risks.add(entry.riskId);
  }
  const createdRisks = new Set<string>();
  for (const entry of result.created) {
    changes += 1;
    risks.add(entry.riskId);
    createdRisks.add(entry.riskId);
  }
  // 18-REVIEW WD-11: a new row's controls are part of its one change, as the bar counts them (18-12 decision 22).
  for (const entry of result.controls) {
    if (createdRisks.has(entry.riskId)) continue;
    changes += 1;
    risks.add(entry.riskId);
  }
  return { changes, risks: risks.size };
}

/** The toast's line, the created risks' second line, and the created controls' line (pilot amendment 20). */
export type SaveToast = { text: string; detail: string | null; controlsDetail: string | null; changes: number };

/**
 * §3.4's success toast (X-14): `Saved {n} {change|changes} to {r} {risk|risks}.`, and when the batch created risks, the
 * line that they stay if the save is undone; when it created mitigation controls, amendment 20's line that Undo won't
 * remove them (18-REVIEW WD-06).
 */
export function saveToastText(result: SaveOutcome, body: RiskChangesBody): SaveToast {
  const { changes, risks } = savedCounts(result, body);
  const created = result.created.length;
  // 18-REVIEW WD-06 (R6; D-15): Undo reverses the updates only, so the mitigation controls the batch created stay.
  const controls = result.controls.filter((entry) => entry.created === true).length;
  return {
    text: `Saved ${counted(changes, 'change', 'changes')} to ${counted(risks, 'risk', 'risks')}.`,
    detail: created === 0 ? null : created === 1
      ? '1 new risk stays if you undo. Withdraw it from its detail sheet if needed.'
      : `${countFormat.format(created)} new risks stay if you undo. Withdraw them from their detail sheet if needed.`,
    controlsDetail: controls === 0 ? null : controls === 1
      ? 'Undo won’t remove the 1 new control. Remove it from its risk if needed.'
      : `Undo won’t remove the ${countFormat.format(controls)} new controls. Remove them from their risk if needed.`,
    changes,
  };
}

/**
 * The Undo's own toast: the Undo is a new recorded save (T-18-34), so it reads as one, in §3.4's words, with no second
 * Undo and no created-risks line (it creates nothing).
 */
export function undoToastText(result: SaveOutcome, body: RiskChangesBody): string {
  return saveToastText(result, body).text;
}

/**
 * 18-REVIEW WD-13: the stale cells of a refused save that already hold the value this save sent. After a save whose answer
 * was lost (Strapi committed, the answer never came), its retry meets the person's own earlier save as a "newer" value;
 * those cells are saved, not in conflict, and settle as the stored value.
 */
export function ownSavedConflicts<T extends { readonly riskId: string; readonly field: string; readonly current: StoredValue }>(sent: ChangeSet, conflicts: readonly T[]): T[] {
  return conflicts.filter((conflict) => {
    const edit = sent.edits[conflict.riskId]?.[conflict.field];
    return edit !== undefined && normaliseStored(edit.value) === normaliseStored(conflict.current);
  });
}
