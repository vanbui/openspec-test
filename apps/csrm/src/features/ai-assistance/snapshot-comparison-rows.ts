import type { z } from 'zod';

import type { snapshotComparisonSchema } from '@/features/acceptance/decision-schema';
import type { contestSnapshotSchema } from '@/features/contest-points/contest-schema';
import { CONTROL_IMPLEMENTATION_FIELD_LABELS, RISK_FIELD_LABELS } from '@/features/risk-curation/risk-curation-domain';

import { AI_FIELD_LABELS } from './ai-assistance-domain';
import type { NotedRow } from './field-comparison';

/*
 * Phase 17.2 (17.2-11; D-14; X-50; 17.2-UI-SPEC §5.2, §5.6): the server's SnapshotComparison as FieldComparison rows. The
 * server decides each field's state (unchanged, changed or not recorded) and each control implementation's (added,
 * removed, changed or unchanged); this module only formats values and never compares them. Zod-free at run time (its
 * zod imports are types only) and outside field-comparison-domain.ts, which the editor reaches statically, so none of it
 * joins the editor's first load (the editor budget rule).
 */

type SnapshotComparison = z.infer<typeof snapshotComparisonSchema>;
type ContestSnapshot = z.infer<typeof contestSnapshotSchema>;
type ComparedValue = SnapshotComparison['fields'][number]['before'];

const NOT_RECORDED = 'Not recorded';

/* The field labels the assessment and risk forms already use; a key with none shows as served. */
function fieldLabel(key: string, control = false): string {
  const labels: Readonly<Record<string, string>> = AI_FIELD_LABELS;
  return (control ? CONTROL_IMPLEMENTATION_FIELD_LABELS[key] : undefined) ?? RISK_FIELD_LABELS[key] ?? labels[key] ?? CONTROL_IMPLEMENTATION_FIELD_LABELS[key] ?? key;
}

/** A value as the reader saw it: text as typed, `Yes` or `No`, a person or record by its label; nothing reads `Not recorded`. */
function shown(value: ComparedValue): string {
  if (value === null) return NOT_RECORDED;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value.toLocaleString('en-AU');
  if (typeof value === 'string') return value.length > 0 ? value : NOT_RECORDED;
  return value.label ?? NOT_RECORDED;
}

function controlName(control: { controlNumber: string | null; controlName: string | null }): string {
  return [control.controlNumber, control.controlName].filter(Boolean).join(' ') || NOT_RECORDED;
}

/** The comparison's rows in the server's order: the fields, then each control implementation (§5.2). */
export function rowsFromSnapshotComparison(comparison: SnapshotComparison): NotedRow[] {
  const rows: NotedRow[] = comparison.fields.map((field) => ({
    label: fieldLabel(field.key),
    current: field.state === 'not-recorded' ? NOT_RECORDED : shown(field.before),
    proposed: shown(field.after),
    changed: field.state !== 'unchanged',
  }));
  for (const control of comparison.controlImplementations) {
    const name = controlName(control);
    if (control.state === 'added') rows.push({ label: name, current: '', proposed: name, changed: true, note: 'Added' });
    else if (control.state === 'removed') rows.push({ label: name, current: name, proposed: '', changed: true, note: 'Removed' });
    else {
      for (const field of control.fields) {
        rows.push({
          label: `${name} · ${fieldLabel(field.key, true)}`,
          current: field.state === 'not-recorded' ? NOT_RECORDED : shown(field.before),
          proposed: shown(field.after),
          changed: field.state !== 'unchanged',
        });
      }
    }
  }
  return rows;
}

/** §5.6: the snapshot alone, for a target that left the assessment; each value as the raiser read it. */
export function rowsFromSnapshot(snapshot: ContestSnapshot): NotedRow[] {
  const rows: NotedRow[] = snapshot.fields.map((field) => ({ label: fieldLabel(field.key, true), current: shown(field.value), proposed: '', changed: false }));
  for (const control of snapshot.controlImplementations) {
    const name = controlName(control);
    for (const field of control.fields) rows.push({ label: `${name} · ${fieldLabel(field.key, true)}`, current: shown(field.value), proposed: '', changed: false });
  }
  return rows;
}
