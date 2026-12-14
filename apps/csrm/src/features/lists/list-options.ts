/*
 * Phase 22 (22-22; D-18; 22-UI-SPEC §4.2; X-77): how a retired reference value reads where a record holds it. A retired
 * entry is never offered for a new choice and stays on every record that holds it, read `{name} (retired)`. Zod-free, so
 * the editors that read it keep their first load (form 16 (22)); 22-30 adds the analysts' list filter options here.
 */

/** A Risk Type as an editor names it: its id and its served name. */
export type RiskTypeChoice = { readonly documentId: string; readonly name: string };

/** 10-UI-SPEC's fallback for a name no read serves. */
const NAME_NOT_AVAILABLE = 'Name not available';

/** X-77: a retired entry's name where a record holds it. */
export function retiredLabel(name: string): string {
  return `${name} (retired)`;
}

/**
 * A stored Risk Type as a choice reads it: its name when the active picker list offers it, otherwise retired. The picker
 * serves active types only (22-09), so a stored type it lacks is a retired one.
 */
export function riskTypeChoiceLabel(stored: RiskTypeChoice, activeIds: Iterable<string>): string {
  const active = activeIds instanceof Set ? activeIds as ReadonlySet<string> : new Set(activeIds);
  return active.has(stored.documentId) ? stored.name : retiredLabel(stored.name);
}

/**
 * The Risk Type a record holds that the active list does not offer, named by the held types the page read (each read
 * through the Administration detail), or null when the record holds none or holds an active one. A held type no read
 * names still stays selected, so a save never clears it unseen.
 */
export function heldRiskTypeChoice(
  stored: string | null | undefined,
  active: readonly RiskTypeChoice[],
  held: readonly RiskTypeChoice[] = [],
): RiskTypeChoice | null {
  if (!stored || active.some((type) => type.documentId === stored)) return null;
  return { documentId: stored, name: held.find((type) => type.documentId === stored)?.name ?? NAME_NOT_AVAILABLE };
}

/*
 * Phase 22 (22-30; D-19; 22-UI-SPEC §7.4; 22-PLAN-CHECK rulings 26 and 33): the analysts' Division and Business unit
 * filters offer the Admin's lists first, active entries in list order and then retired ones suffixed ` (retired)`, then
 * a `Not on the list` group of the recorded values the suggestions read finds that no entry names. Each filter keeps one
 * value, so the address and its parsers do not change.
 */

/** 22-UI-SPEC §7.4: the group of recorded values that no list entry names. */
export const NOT_ON_THE_LIST = 'Not on the list';

/** One list entry a filter offers, under its division's label when it is a business unit listed across divisions. */
export type ListFilterEntry = { readonly label: string; readonly isActive: boolean; readonly group?: string };

/** A division and its business units as the form metadata read serves them (22-10, 22-29). */
export type ListFilterDivision = ListFilterEntry & { readonly businessUnits: readonly { readonly label: string; readonly isActive: boolean }[] };

/** An option: the value the filter keeps (an entry's label, never suffixed) and the text it reads. */
export type ListFilterOption = { readonly value: string; readonly label: string };

/** A group of options: a division's units under its label, the list itself (no label), or `Not on the list`. */
export type ListFilterGroup = { readonly label: string | null; readonly offList: boolean; readonly options: readonly ListFilterOption[] };

/** How a value matches an entry: its label, trimmed and in lower case. */
function labelKey(value: string): string {
  return value.trim().toLocaleLowerCase('en-AU');
}

/** The Division filter's entries: every division, active ones first as served. */
export function divisionFilterEntries(divisions: readonly ListFilterDivision[]): ListFilterEntry[] {
  return divisions.map((division) => ({ label: division.label, isActive: division.isActive }));
}

/**
 * The Business unit filter's entries: the chosen division's units when the division filter names a list entry, else
 * every division's units under the division's label (a retired division's label suffixed).
 */
export function businessUnitFilterEntries(divisions: readonly ListFilterDivision[], division?: string): ListFilterEntry[] {
  const chosen = division ? divisions.find((entry) => labelKey(entry.label) === labelKey(division)) : undefined;
  if (chosen) return chosen.businessUnits.map((unit) => ({ label: unit.label, isActive: unit.isActive }));
  return divisions.flatMap((entry) => entry.businessUnits.map((unit) => ({
    label: unit.label,
    isActive: unit.isActive,
    group: entry.isActive ? entry.label : retiredLabel(entry.label),
  })));
}

/**
 * The filter's groups for the typed text: the entries whose label holds the text, grouped as given, each group's active
 * entries before its retired ones (input order otherwise kept); then `Not on the list` with the recorded values that
 * match no entry by label key, once each.
 */
export function listFilterOptions(entries: readonly ListFilterEntry[], recorded: readonly string[] = [], text = ''): ListFilterGroup[] {
  const needle = labelKey(text);
  const groups: { label: string | null; active: ListFilterOption[]; retired: ListFilterOption[] }[] = [];
  for (const entry of entries) {
    if (needle && !labelKey(entry.label).includes(needle)) continue;
    const label = entry.group ?? null;
    let group = groups.find((candidate) => candidate.label === label);
    if (!group) {
      group = { label, active: [], retired: [] };
      groups.push(group);
    }
    (entry.isActive ? group.active : group.retired).push({ value: entry.label, label: entry.isActive ? entry.label : retiredLabel(entry.label) });
  }
  const listed = new Set(entries.map((entry) => labelKey(entry.label)));
  const offList: ListFilterOption[] = [];
  for (const value of recorded) {
    const key = labelKey(value);
    if (!key || listed.has(key)) continue;
    listed.add(key);
    offList.push({ value, label: value });
  }
  const result: ListFilterGroup[] = groups.map((group) => ({ label: group.label, offList: false, options: [...group.active, ...group.retired] }));
  if (offList.length) result.push({ label: NOT_ON_THE_LIST, offList: true, options: offList });
  return result;
}
