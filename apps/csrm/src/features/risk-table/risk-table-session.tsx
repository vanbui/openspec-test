'use client';

/*
 * The risk table's change set, kept for the browser tab (18-UI-SPEC §1.1, §3.1; D-12; T-18-36): written on every change
 * under the person's session-draft key and the assessment, and restored when the table mounts, with the entries for rows
 * no longer in the assessment dropped and announced once (pilot amendment 18). A store that is missing, full or refused
 * keeps nothing and never fails, so the change set stays in memory. Restored entries are only unsaved changes: Strapi
 * re-validates every one on save, against its base. The table loads this module on demand (E-9), so the Risks route's
 * first load carries none of it.
 */

import { useEffect, useRef } from 'react';

import { readSessionDraft, writeSessionDraft } from '@/lib/session-drafts/session-drafts';

import { changedCellCount, emptyChangeSet, type CellValue, type ChangeSet, type PendingControl, type PendingEdit } from './risk-table-domain';

const KIND = 'risk-table-changes';

/** Keeps the change set for this person and assessment; an empty one clears the key. Never throws. */
export function persistChangeSet(set: ChangeSet, ownerKey: string): void {
  let value = '';
  try {
    // Only the unsaved values travel: marks and rebased bases are read again on the next save.
    if (changedCellCount(set) > 0) value = JSON.stringify({ schemaVersion: 1, assessmentId: set.assessmentId, edits: set.edits, newRows: set.newRows, controls: set.controls ?? [] });
  } catch {
    return;
  }
  try {
    writeSessionDraft(KIND, ownerKey, set.assessmentId, value);
  } catch {
    // A store that refuses keeps nothing; the change set stays in memory.
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCell = (value: unknown): value is CellValue => value === null || typeof value === 'string';
const isEdit = (value: unknown): value is PendingEdit => isRecord(value) && isCell(value.value) && isCell(value.base) && isCell(value.label ?? null);

/** The kept value read back as a change set, or null when it is not one this table wrote for this assessment. */
function parseKept(raw: string, assessmentId: string): ChangeSet | null {
  const kept: unknown = JSON.parse(raw);
  if (!isRecord(kept) || kept.schemaVersion !== 1 || kept.assessmentId !== assessmentId) return null;
  const { edits, newRows, controls } = kept;
  if (!isRecord(edits) || !Array.isArray(newRows) || (controls !== undefined && !Array.isArray(controls))) return null;
  const parsedEdits: Record<string, Record<string, PendingEdit>> = {};
  for (const [rowId, fields] of Object.entries(edits)) {
    if (!isRecord(fields)) return null;
    for (const [field, edit] of Object.entries(fields)) {
      if (!isEdit(edit)) return null;
      parsedEdits[rowId] = { ...parsedEdits[rowId], [field]: { value: edit.value, base: edit.base, label: edit.label ?? null } };
    }
  }
  const parsedRows: ChangeSet['newRows'][number][] = [];
  for (const row of newRows) {
    if (!isRecord(row) || typeof row.key !== 'string' || !/^new-\d+$/.test(row.key) || !isRecord(row.fields)) return null;
    if (!Object.values(row.fields).every(isCell)) return null;
    parsedRows.push({ key: row.key, fields: row.fields as Record<string, CellValue> });
  }
  const parsedControls: PendingControl[] = [];
  for (const control of controls ?? []) {
    if (!isRecord(control) || typeof control.rowId !== 'string' || typeof control.controlId !== 'string' || typeof control.label !== 'string') return null;
    parsedControls.push({ rowId: control.rowId, controlId: control.controlId, label: control.label });
  }
  return { ...emptyChangeSet(assessmentId), edits: parsedEdits, newRows: parsedRows, ...(parsedControls.length > 0 ? { controls: parsedControls } : {}) };
}

/** Amendment 18: the one-time announcement of the entries a restore dropped. */
function droppedLine(dropped: number): string | null {
  if (dropped === 0) return null;
  return dropped === 1
    ? '1 unsaved change wasn’t restored, because its risk is no longer in this assessment.'
    : `${dropped.toLocaleString('en-AU')} unsaved changes weren’t restored, because their risks are no longer in this assessment.`;
}

export type RestoredChangeSet = { set: ChangeSet; dropped: number; message: string | null };

/**
 * The change set kept for this person and assessment, with the entries of rows no longer in it dropped and counted, or
 * null when nothing usable is kept (none, another assessment's, malformed, or a store that throws).
 */
export function restoreChangeSet(ownerKey: string, { assessmentId, rowIds }: { assessmentId: string; rowIds: readonly string[] }): RestoredChangeSet | null {
  let kept: ChangeSet | null;
  try {
    const raw = readSessionDraft(KIND, ownerKey, assessmentId);
    kept = raw ? parseKept(raw, assessmentId) : null;
  } catch {
    return null;
  }
  if (!kept) return null;
  const present = new Set([...rowIds, ...kept.newRows.map((row) => row.key)]);
  let dropped = 0;
  const edits: Record<string, Readonly<Record<string, PendingEdit>>> = {};
  for (const [rowId, fields] of Object.entries(kept.edits)) {
    if (present.has(rowId)) edits[rowId] = fields;
    else dropped += Object.keys(fields).length;
  }
  const controls = (kept.controls ?? []).filter((control) => present.has(control.rowId));
  dropped += (kept.controls?.length ?? 0) - controls.length;
  const set: ChangeSet = { ...kept, edits, ...(controls.length > 0 ? { controls } : {}) };
  if (controls.length === 0) delete set.controls;
  return { set, dropped, message: droppedLine(dropped) };
}

export type RiskTableSessionProps = {
  ownerKey: string;
  assessmentId: string;
  rowIds: readonly string[];
  changeSet: ChangeSet;
  /** Called once, on mount, with what the tab kept. */
  onRestore: (restored: RestoredChangeSet) => void;
};

/** Renders nothing: restores the kept change set once, then keeps every later change. */
export function RiskTableSession({ ownerKey, assessmentId, rowIds, changeSet, onRestore }: RiskTableSessionProps) {
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const kept = restoreChangeSet(ownerKey, { assessmentId, rowIds });
    if (kept) onRestore(kept);
    // Once, on mount: later rows and handlers do not restore again.
  }, []);
  useEffect(() => {
    if (restored.current && changeSet.assessmentId === assessmentId) persistChangeSet(changeSet, ownerKey);
  }, [assessmentId, changeSet, ownerKey]);
  return null;
}
