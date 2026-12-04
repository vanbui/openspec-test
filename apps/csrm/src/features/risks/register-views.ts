import type { RiskTableViewDefinition } from '../risk-table/risk-table-view';

/*
 * Phase 20 (20-21; D-23; X-59, X-61; 20-UI-SPEC §6): the Risk register's saved views. A register view keeps Phase 18's
 * envelope as Strapi's parser for the view key "risk-register" reads it (20-10): its columns are the register vocabulary's, its one sort
 * a register sort field, and each filter `{ key, kind: 'contains', value }` naming one register query parameter. The
 * register's filters live in the address, so choosing a view writes them there and figure links stay exact sets.
 */
export const REGISTER_VIEW_KEY = 'risk-register';

type ColumnKey = string;
const column = (key: ColumnKey) => ({ key });

/*
 * The register's Standard columns: Phase 11's eight. The request's type is offered in Columns and shown by the type views
 * (P20-E6, 2026-12-02): Standard stays at eight so the register prints as lms's frozen visual contract expects.
 */
export const REGISTER_STANDARD_COLUMNS: readonly ColumnKey[] = ['riskNumber', 'riskStatement', 'inherentRating', 'residualRating', 'treatmentStatus', 'treatmentOwner', 'targetDate', 'assessment'];

/** The type views' columns: Standard's, then the request's type, division and business unit (20-21). */
const TYPE_VIEW_COLUMNS: readonly ColumnKey[] = [...REGISTER_STANDARD_COLUMNS, 'assessmentType', 'division', 'businessUnit'];

/**
 * The register's query parameters a view may hold, in the address's order (Strapi's FILTER_AND_SORT_KEYS without sort);
 * Phase 21 (21-12; ruling 12) appends the position and exception filters in Strapi's order. The display is an address
 * value, never a filter, so a view never holds it.
 */
export const REGISTER_VIEW_FILTER_KEYS = [
  'q', 'treatmentStatus', 'inherentRating', 'residualRating', 'riskOwner', 'treatmentOwner', 'assessment', 'system', 'asset', 'stage',
  'treatmentAction', 'dueState', 'assessmentType', 'division', 'businessUnit', 'control', 'riskType', 'progress', 'decisionReview',
  'mitigationEffectiveness', 'impactedSystem', 'mitigationStatus', 'state', 'targetDateFrom', 'targetDateTo',
  'inherentLikelihood', 'inherentConsequence', 'residualLikelihood', 'residualConsequence', 'exception',
] as const;

type Filter = { readonly key: string; readonly kind: 'contains'; readonly value: string };
type Sort = { readonly key: string; readonly direction: 'asc' | 'desc' };

function definition(columns: readonly ColumnKey[], filters: readonly Filter[], sort: Sort | null): RiskTableViewDefinition {
  return { schemaVersion: 1, columns: columns.map(column), sort: sort ? [sort] : [], filters };
}

const contains = (key: string, value: string): Filter => ({ key, kind: 'contains', value });

export type RegisterBuiltInView = { readonly id: string; readonly name: string; readonly definition: RiskTableViewDefinition };

/** §6.1's built-in views: Standard, Project, BAU and Accepted risks. */
export const REGISTER_BUILT_IN_VIEWS: readonly RegisterBuiltInView[] = Object.freeze([
  { id: 'builtin:standard', name: 'Standard', definition: definition(REGISTER_STANDARD_COLUMNS, [], { key: 'targetDate', direction: 'asc' }) },
  { id: 'builtin:project', name: 'Project', definition: definition(TYPE_VIEW_COLUMNS, [contains('assessmentType', 'Project')], { key: 'residualRating', direction: 'desc' }) },
  { id: 'builtin:bau', name: 'BAU', definition: definition(TYPE_VIEW_COLUMNS, [contains('assessmentType', 'BAU')], { key: 'residualRating', direction: 'desc' }) },
  {
    id: 'builtin:accepted-risks',
    name: 'Accepted risks',
    definition: definition(
      ['riskNumber', 'riskStatement', 'residualRating', 'decidedBy', 'authority', 'reviewBy', 'decisionReview', 'assessmentType'],
      // Phase 21 (21-12; ruling 17): the acceptances that stand, never one a review did not confirm.
      [contains('stage', 'released'), contains('state', 'open'), contains('treatmentAction', 'Accept'), contains('decisionReview', 'confirmed')],
      { key: 'reviewBy', direction: 'asc' },
    ),
  },
]);

/** A view's filters and sort as the register's address parameters; the page and page size are the address's own. */
export function registerQueryOfView(view: RiskTableViewDefinition): Record<string, string> {
  const query: Record<string, string> = {};
  for (const filter of view.filters as readonly Filter[]) {
    if (filter.kind === 'contains' && (REGISTER_VIEW_FILTER_KEYS as readonly string[]).includes(filter.key)) query[filter.key] = filter.value;
  }
  const sort = (view.sort as readonly Sort[])[0];
  if (sort) query.sort = `${sort.key}:${sort.direction}`;
  return query;
}

/**
 * Every column the register offers, by its vocabulary key (the export vocabulary's `risk-register` view, which Strapi's
 * parser reads), in the chooser's order: Standard's first, then 20-UI-SPEC §6.1's and the Accepted risks view's.
 */
export const REGISTER_COLUMN_KEYS: readonly ColumnKey[] = [
  ...REGISTER_STANDARD_COLUMNS, 'assessmentType', 'division', 'businessUnit', 'treatmentProgress', 'resolveDate', 'decisionReview', 'closedOn', 'decidedBy', 'authority', 'reviewBy',
];

/** The keys a register view may name: its columns, then its filter parameters (the web's parser keeps only offered keys). */
export const REGISTER_OFFERED_KEYS: readonly string[] = [...REGISTER_COLUMN_KEYS, ...REGISTER_VIEW_FILTER_KEYS];

/** The register's column choice list key (`csrm:data-table-columns:risk-register`). */
export const REGISTER_COLUMN_LIST_KEY = 'risk-register';

const REMEMBERED_VIEW_KEY = 'csrm:risk-register:view';

/** The id of the last view this browser used, or null when none is remembered or the storage throws (UI-D11). */
export function rememberedRegisterView(): string | null {
  try {
    const id = window.localStorage.getItem(REMEMBERED_VIEW_KEY);
    return id && id.length <= 100 ? id : null;
  } catch {
    return null;
  }
}

/** Remembers the view used; a storage that throws leaves it for this visit only. */
export function rememberRegisterView(id: string): void {
  try {
    window.localStorage.setItem(REMEMBERED_VIEW_KEY, id);
  } catch {
    // The view still applies for this visit.
  }
}

/** The column choice a view sets: its columns shown in its order, every other offered column after them, hidden. */
export function columnChoiceOfView(view: RiskTableViewDefinition): { visible: string[]; order: string[] } {
  const visible = view.columns.map((entry) => entry.key).filter((key) => REGISTER_COLUMN_KEYS.includes(key));
  return { visible, order: [...visible, ...REGISTER_COLUMN_KEYS.filter((key) => !visible.includes(key))] };
}

const sameQuery = (left: Record<string, string>, right: Record<string, string>) => {
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => right[key] === left[key]);
};

/** True while the address's filters and sort, or the shown columns, differ from the view's (the menu's `Modified`). */
export function registerViewModified(view: RiskTableViewDefinition, working: RiskTableViewDefinition): boolean {
  const columns = (definition: RiskTableViewDefinition) => definition.columns.map((entry) => entry.key).join();
  return !sameQuery(registerQueryOfView(view), registerQueryOfView(working)) || columns(view) !== columns(working);
}

/** The address's filters and sort as a view definition over the shown columns, for Save view. */
export function registerViewOfQuery(query: Readonly<Record<string, unknown>>, columns: readonly ColumnKey[]): RiskTableViewDefinition {
  const filters = REGISTER_VIEW_FILTER_KEYS.flatMap((key) => {
    const value = query[key];
    return typeof value === 'string' && value.length > 0 ? [contains(key, value)] : [];
  });
  const sortValue = typeof query.sort === 'string' ? query.sort : '';
  const [key, direction] = sortValue.split(':');
  const sort = key && (direction === 'asc' || direction === 'desc') ? { key, direction } as Sort : null;
  return definition(columns, filters, sort);
}
