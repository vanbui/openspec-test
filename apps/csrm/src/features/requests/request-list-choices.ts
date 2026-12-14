/*
 * Phase 22 (22-29; D-19, D-04; 22-UI-SPEC §7.3; UI-D11): the choices the request form's Division and Business unit
 * selects offer, from the Admin's lists as the form metadata read serves them. New values come only from the active
 * entries; a recorded value that is retired or off the list stays offered, so saving it unchanged sends the stored
 * value, which Strapi's list rule accepts. Zod-free, because the form island imports it.
 */

/** One entry of the Admin's lists, as the form metadata read serves it. */
export type RequestFormListEntry = { readonly id: string; readonly label: string; readonly isActive: boolean };

/** A division with its business units: active entries in list order, then retired ones by label. */
export type RequestFormDivision = RequestFormListEntry & { readonly businessUnits: readonly RequestFormListEntry[] };

/** Why a recorded value is offered although new requests may not choose it. */
export type RecordedListValue = 'retired' | 'not-on-list';

/** A choice: its value, and why it is offered when it is a recorded value no longer offered (null for an active entry). */
export type ListChoice = { readonly value: string; readonly recorded: RecordedListValue | null };

export type ListChoices = {
  readonly options: readonly ListChoice[];
  /** Set while the field holds a recorded value no longer offered, for §7.3's hint. */
  readonly held: RecordedListValue | null;
};

/**
 * The active entries' choices, with a recorded value that is not among them placed first, marked retired when a retired
 * entry holds it and off the list otherwise.
 */
function choicesFor(entries: readonly RequestFormListEntry[], current: string, recorded: string): ListChoices {
  const active = entries.filter((entry) => entry.isActive).map((entry): ListChoice => ({ value: entry.label, recorded: null }));
  if (!recorded || active.some((choice) => choice.value === recorded)) return { options: active, held: null };
  const kind: RecordedListValue = entries.some((entry) => !entry.isActive && entry.label === recorded) ? 'retired' : 'not-on-list';
  return {
    options: [{ value: recorded, recorded: kind }, ...active],
    held: current === recorded ? kind : null,
  };
}

/** Division: the active divisions in list order, and the recorded division when it is no longer offered. */
export function divisionChoices(divisions: readonly RequestFormDivision[], current: string, recorded: string): ListChoices {
  return choicesFor(divisions, current, recorded);
}

/**
 * Business unit: the chosen division's active units. A retired or unlisted division offers none. The recorded unit is
 * offered while the recorded division is chosen, because a unit belongs to its division.
 */
export function businessUnitChoices(
  divisions: readonly RequestFormDivision[],
  current: { division: string; businessUnit: string },
  recorded: { division: string; businessUnit: string },
): ListChoices {
  const division = divisions.find((entry) => entry.label === current.division);
  const units = division?.isActive ? division.businessUnits : (division?.businessUnits ?? []).filter((unit) => !unit.isActive);
  const keepsRecorded = current.division === recorded.division ? recorded.businessUnit : '';
  return choicesFor(units, current.businessUnit, keepsRecorded);
}

/** Business unit waits for a division, unless the request already records a unit without one. */
export function businessUnitWaits(current: { division: string; businessUnit: string }): boolean {
  return current.division === '' && current.businessUnit === '';
}

/** True when the Admin has listed no active division, so Division can only be left as Not set. */
export function noDivisionsListed(divisions: readonly RequestFormDivision[]): boolean {
  return !divisions.some((division) => division.isActive);
}
