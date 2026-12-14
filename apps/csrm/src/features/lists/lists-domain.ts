/*
 * Phase 22 (22-21; D-19; X-76, X-77): the division and business unit lists as the Admin's editor holds them. Zod-free, so
 * the editor island imports it without the schema library (D-24, R-08-34). Strapi decides every act (22-10); these
 * functions only keep the page's order in step with what it asked for, so a move shows at once and rolls back whole.
 *
 * The order is Strapi's: active divisions in list order, then retired ones by label; within a division, active units in
 * list order, then retired ones by label.
 */

export type ListBusinessUnit = {
  id: string;
  label: string;
  position: number;
  isActive: boolean;
  retiredWithDivision: boolean;
  usedOn: number;
};

export type ListDivision = {
  id: string;
  label: string;
  position: number;
  isActive: boolean;
  usedOn: number;
  businessUnits: ListBusinessUnit[];
};

/** Which entries the page shows, kept in its address as `?show=retired` (X-77). */
export type ListShow = 'active' | 'retired';

export type MoveDirection = 'up' | 'down';

/** A label's bound once trimmed with inner whitespace collapsed, as Strapi's normaliseListLabel reads it (22-10). */
export const LIST_LABEL_MAX_LENGTH = 100;

export function parseListShow(value: string | string[] | undefined): ListShow {
  return value === 'retired' ? 'retired' : 'active';
}

/** Trimmed, with inner whitespace collapsed to one space: the label Strapi stores. */
export function normaliseListLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export type LabelProblem = 'required' | 'too-long';

export function listLabelProblem(value: string): LabelProblem | null {
  const label = normaliseListLabel(value);
  if (label.length === 0) return 'required';
  return label.length > LIST_LABEL_MAX_LENGTH ? 'too-long' : null;
}

const byLabel = (left: { label: string }, right: { label: string }) => left.label.localeCompare(right.label, 'en', { sensitivity: 'base' });

/** Active entries keep their order and are renumbered from 0; retired ones follow by label. */
function ordered<T extends { isActive: boolean; position: number; label: string }>(entries: readonly T[]): T[] {
  const active = entries.filter((entry) => entry.isActive).map((entry, index) => ({ ...entry, position: index }));
  const retired = entries.filter((entry) => !entry.isActive).sort(byLabel);
  return [...active, ...retired];
}

export function activeDivisions(divisions: readonly ListDivision[]): ListDivision[] {
  return divisions.filter((division) => division.isActive);
}

export function activeUnits(division: ListDivision): ListBusinessUnit[] {
  return division.businessUnits.filter((unit) => unit.isActive);
}

/** How many entries each view lists: active divisions and their active units; retired divisions and retired units. */
export function listCounts(divisions: readonly ListDivision[]): { active: number; retired: number } {
  let active = 0;
  let retired = 0;
  for (const division of divisions) {
    if (division.isActive) active += 1 + activeUnits(division).length;
    else retired += 1;
    retired += division.businessUnits.filter((unit) => !unit.isActive).length;
  }
  return { active, retired };
}

export type RetiredGroup = { division: ListDivision; units: ListBusinessUnit[] };

/** The retired view: retired divisions and retired units, grouped under their division's name, in the list's order. */
export function retiredGroups(divisions: readonly ListDivision[]): RetiredGroup[] {
  return divisions
    .map((division) => ({ division, units: division.businessUnits.filter((unit) => !unit.isActive) }))
    .filter((group) => !group.division.isActive || group.units.length > 0);
}

/**
 * Places a division as Strapi answered it: a division that stays active or retired keeps its place, one reinstated
 * joins the end of the active divisions, and a new one is added there.
 */
export function placeDivision(divisions: readonly ListDivision[], next: ListDivision): ListDivision[] {
  const index = divisions.findIndex((division) => division.id === next.id);
  const current = index >= 0 ? divisions[index] : undefined;
  const units = ordered(next.businessUnits);
  const placed = { ...next, businessUnits: units };
  if (current && current.isActive === next.isActive) return ordered(divisions.map((division) => (division.id === next.id ? placed : division)));
  const others = divisions.filter((division) => division.id !== next.id);
  const active = others.filter((division) => division.isActive);
  const retired = others.filter((division) => !division.isActive);
  return ordered(next.isActive ? [...active, placed, ...retired] : [...active, ...retired, placed]);
}

export type MoveResult<T> = { entries: T[]; position: number; total: number };

/** Swaps an active entry with its neighbour; null at the ends, where no move is offered. */
function swap<T extends { id: string; isActive: boolean; position: number; label: string }>(entries: readonly T[], id: string, direction: MoveDirection): MoveResult<T> | null {
  const active = entries.filter((entry) => entry.isActive);
  const from = active.findIndex((entry) => entry.id === id);
  const to = direction === 'up' ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= active.length) return null;
  const moved = [...active];
  [moved[from], moved[to]] = [moved[to]!, moved[from]!];
  return { entries: ordered([...moved, ...entries.filter((entry) => !entry.isActive)]), position: to, total: active.length };
}

export function moveDivision(divisions: readonly ListDivision[], id: string, direction: MoveDirection): MoveResult<ListDivision> | null {
  return swap(divisions, id, direction);
}

export function moveUnit(divisions: readonly ListDivision[], divisionId: string, unitId: string, direction: MoveDirection): MoveResult<ListDivision> | null {
  const division = divisions.find((entry) => entry.id === divisionId);
  if (!division) return null;
  const moved = swap(division.businessUnits, unitId, direction);
  if (!moved) return null;
  return { entries: divisions.map((entry) => (entry.id === divisionId ? { ...entry, businessUnits: moved.entries } : entry)), position: moved.position, total: moved.total };
}

/** A rename shown at once: the entry takes the new label where it stands. */
export function renameEntry(divisions: readonly ListDivision[], target: EntryRef, label: string): ListDivision[] {
  return divisions.map((division) => {
    if (target.kind === 'division') return division.id === target.id ? { ...division, label } : division;
    if (division.id !== target.divisionId) return division;
    return { ...division, businessUnits: division.businessUnits.map((unit) => (unit.id === target.id ? { ...unit, label } : unit)) };
  });
}

/**
 * Retiring or reinstating shown at once, as Strapi will apply it (orchestrator amendment 1): a division's retirement
 * takes its active units with it, marked retired with it; its reinstatement brings back only those units.
 */
export function setEntryActive(divisions: readonly ListDivision[], target: EntryRef, isActive: boolean): ListDivision[] {
  if (target.kind === 'unit') {
    return divisions.map((division) => {
      if (division.id !== target.divisionId) return division;
      const units = division.businessUnits.filter((unit) => unit.id !== target.id);
      const unit = division.businessUnits.find((entry) => entry.id === target.id);
      if (!unit) return division;
      const next = { ...unit, isActive, retiredWithDivision: false };
      const active = units.filter((entry) => entry.isActive);
      return { ...division, businessUnits: ordered([...active, next, ...units.filter((entry) => !entry.isActive)]) };
    });
  }
  const division = divisions.find((entry) => entry.id === target.id);
  if (!division) return [...divisions];
  const businessUnits = division.businessUnits.map((unit) => {
    if (!isActive && unit.isActive) return { ...unit, isActive: false, retiredWithDivision: true };
    if (isActive && unit.retiredWithDivision) return { ...unit, isActive: true, retiredWithDivision: false };
    return unit;
  });
  const back = businessUnits.filter((unit) => unit.isActive && division.businessUnits.find((entry) => entry.id === unit.id)?.retiredWithDivision);
  const kept = businessUnits.filter((unit) => unit.isActive && !back.includes(unit));
  return placeDivision(divisions, { ...division, isActive, businessUnits: [...kept, ...back, ...businessUnits.filter((unit) => !unit.isActive)] });
}

/** An entry on the list: a division, or a business unit within its division. */
export type EntryRef = { kind: 'division'; id: string } | { kind: 'unit'; id: string; divisionId: string };

export function entryLabel(divisions: readonly ListDivision[], target: EntryRef): string {
  const division = divisions.find((entry) => entry.id === (target.kind === 'division' ? target.id : target.divisionId));
  if (!division) return '';
  if (target.kind === 'division') return division.label;
  return division.businessUnits.find((unit) => unit.id === target.id)?.label ?? '';
}

export function usedOnLine(count: number): string {
  return `Used on ${count.toLocaleString('en-AU')} ${count === 1 ? 'request' : 'requests'}`;
}
