/*
 * A list's column choice, remembered per browser per list as its density is (18-UI-SPEC §5.4; D-10; X-61). The DataTable
 * reads and writes it; the list's Export reads it, so its dialog opens with the visible columns checked. No 'use client'
 * and no validation library: a server page may import the list keys, and the client modules that read it stay small.
 *
 * A stored choice is untrusted input (T-18-70). It is read inside try and catch, bounded, and filtered to the columns the
 * list offers and the view exports, so an edited entry can only hide or order columns; Strapi re-authorises every export.
 */

/** The review lists that remember a column choice, by their storage key. */
export const COLUMN_CHOICE_LISTS = {
  requests: 'review-requests',
  assigned: 'review-assigned',
  questionnaires: 'review-questionnaires',
  assessments: 'review-assessments',
} as const;

/*
 * The columns a list offers in its chooser but leaves hidden until chosen (20-21; D-22; 20-UI-SPEC §10): Risk assessments'
 * request division and business unit. Every other offered column is shown by default.
 */
export const COLUMN_CHOICE_HIDDEN_BY_DEFAULT: Readonly<Record<string, readonly string[]>> = {
  [COLUMN_CHOICE_LISTS.assessments]: ['division', 'businessUnit'],
};

export type StoredColumnChoice = { visible: string[]; order: string[] };

/** A column the list offers in its chooser. */
export type OfferedColumn = { id: string; header: string; defaultVisible: boolean };

const MAX_STORED_COLUMNS = 100;
const MAX_COLUMN_ID_LENGTH = 100;

const storageKey = (listKey: string) => `csrm:data-table-columns:${listKey}`;

function columnIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_STORED_COLUMNS) return null;
  const ids = value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= MAX_COLUMN_ID_LENGTH);
  return ids.length === value.length ? [...new Set(ids)] : null;
}

/** The stored choice for a list, or null when it is absent, malformed or the storage throws. */
export function readStoredColumnChoice(listKey: string): StoredColumnChoice | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(storageKey(listKey));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const visible = columnIds((parsed as { visible?: unknown }).visible);
    const order = columnIds((parsed as { order?: unknown }).order);
    return visible && order ? { visible, order } : null;
  } catch {
    return null;
  }
}

/** Stores a list's choice, or clears it with null. A storage that throws leaves the choice in memory only. */
export function writeStoredColumnChoice(listKey: string, choice: StoredColumnChoice | null): void {
  try {
    if (choice) window.localStorage.setItem(storageKey(listKey), JSON.stringify(choice));
    else window.localStorage.removeItem(storageKey(listKey));
  } catch {
    // The choice still applies for this visit.
  }
}

/**
 * The choice a list shows: the stored one bounded to the offered columns, else the defaults. The first offered column is
 * the list's identifier, always first and always shown; offered columns the stored order lacks follow it in their order,
 * shown when they are shown by default (a column added after the choice was stored).
 */
export function resolveColumnChoice(offered: readonly OfferedColumn[], stored: StoredColumnChoice | null): StoredColumnChoice {
  const ids = offered.map((column) => column.id);
  const fixed = ids[0];
  if (!stored) return { visible: offered.filter((column) => column.defaultVisible).map((column) => column.id), order: ids };
  const known = new Set(ids);
  const ordered = stored.order.filter((id) => known.has(id) && id !== fixed);
  const order = [...(fixed ? [fixed] : []), ...ordered, ...ids.filter((id) => id !== fixed && !ordered.includes(id))];
  const shown = new Set(stored.visible.filter((id) => known.has(id)));
  /*
   * 21-07 (D-27; 21-UI-SPEC §7): a column the list began offering after the choice was stored (its order does not name it)
   * shows when the list shows it by default, as the queue's In stage; a column the viewer hid stays hidden.
   */
  for (const column of offered) if (column.defaultVisible && !stored.order.includes(column.id)) shown.add(column.id);
  if (fixed) shown.add(fixed);
  return { visible: order.filter((id) => shown.has(id)), order };
}

/** A list's columns in the choice's order, without the hidden ones; a column the list does not offer keeps its place at the end. */
export function applyColumnChoice<T>(columns: readonly T[], idOf: (column: T) => string, choice: StoredColumnChoice): T[] {
  const byId = new Map(columns.map((column) => [idOf(column), column]));
  const offered = new Set(choice.order);
  const shown = choice.order.filter((id) => choice.visible.includes(id)).flatMap((id) => byId.get(id) ?? []);
  return [...shown, ...columns.filter((column) => !offered.has(idOf(column)))];
}

/*
 * The Export's keys where a list's column id differs from its view's export key (export-vocabulary.json): the lists name
 * their columns by the read's fields, the views by the file's. Every other id is its own export key. Plain constants with
 * no call at the module's top level, so a route whose DataTable never exports a choice tree-shakes them away (the
 * requests route's budget).
 */
const QUEUE_EXPORT_KEYS: Readonly<Record<string, string>> = {
  requestorName: 'requestor',
  requestStatus: 'status',
  daysSinceSubmission: 'ageDays',
  submittedDate: 'submittedAt',
};
const EXPORT_KEYS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'review-requests': QUEUE_EXPORT_KEYS,
  'review-assigned': QUEUE_EXPORT_KEYS,
  'review-questionnaires': { state: 'status' },
  'review-assessments': { assessmentStatus: 'status', generatedBy: 'draftInitiatedBy', approvalDate: 'releasedAt' },
};

/** A list's stored visible columns as its view's export keys, in the stored order, or null when it stores no choice. */
export function storedExportColumns(listKey: string): string[] | null {
  const stored = readStoredColumnChoice(listKey);
  if (!stored) return null;
  const keys = EXPORT_KEYS[listKey] ?? {};
  return stored.order.filter((id) => stored.visible.includes(id)).map((id) => keys[id] ?? id);
}
