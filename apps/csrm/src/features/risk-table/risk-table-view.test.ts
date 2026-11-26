import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  applyRiskTableView,
  BUILT_IN_VIEWS,
  parseViewDefinition,
  searchParamsFromView,
  serialiseViewDefinition,
  sortBy,
  stateFromAddress,
  toggleSort,
  viewFromSearchParams,
  viewModified,
  withColumns,
  withFilter,
  withWidth,
  type RiskTableFilter,
  type RiskTableViewDefinition,
  type RiskTableViewRow,
  type RiskTableViewState,
} from './risk-table-view';

/*
 * The web's filter-and-sort module equals Strapi's (D-08; 19 D-29): every `views` case of the shared fixture
 * (apps/backend/tests/fixtures/risk-table-parity.json, which Strapi's risk-table-view.unit test reads too) orders the
 * same risk numbers here. The address grammar round-trips every filter kind and reads fail safe (T-18-41).
 */

type ViewCase = {
  name: string;
  definition: RiskTableViewDefinition | null;
  search: string;
  show: 'active' | 'withdrawn';
  expectedOrder: string[];
};
const fixture = JSON.parse(readFileSync(resolve(process.cwd(), '../backend/tests/fixtures/risk-table-parity.json'), 'utf8')) as {
  rows: RiskTableViewRow[];
  views: ViewCase[];
};

describe('parity with Strapi (risk-table-parity.json)', () => {
  it('holds at least twelve views cases', () => {
    expect(fixture.views.length).toBeGreaterThanOrEqual(12);
  });

  for (const viewCase of fixture.views) {
    it(viewCase.name, () => {
      const before = JSON.stringify(fixture.rows);
      const shown = applyRiskTableView(fixture.rows, { definition: viewCase.definition, search: viewCase.search, show: viewCase.show });
      expect(shown.map((row) => row.id)).toEqual(viewCase.expectedOrder);
      expect(JSON.stringify(fixture.rows), 'the rows are never changed').toBe(before);
    });
  }
});

const OFFERED = ['riskNumber', 'riskStatement', 'riskCause', 'residualRating', 'residualLikelihood', 'targetDate', 'riskOwner', 'decision', 'mitigationControls'];
const STANDARD: RiskTableViewDefinition = { schemaVersion: 1, columns: [{ key: 'riskNumber' }, { key: 'riskStatement' }], sort: [{ key: 'riskNumber', direction: 'asc' }], filters: [] };

function stateWith(filters: readonly RiskTableFilter[], extra: Partial<RiskTableViewState> = {}): RiskTableViewState {
  return { view: 'builtin:standard', definition: { ...STANDARD, filters }, search: '', show: 'active', ...extra };
}

describe('the address (§5.1; X-10)', () => {
  const kinds: RiskTableFilter[] = [
    { key: 'riskCause', kind: 'contains', value: 'shared: admin | 50% & more' },
    { key: 'residualRating', kind: 'oneOf', value: ['High', 'Not | piped', '__off_scale__'] },
    { key: 'targetDate', kind: 'dateRange', value: { from: '2026-11-01', to: '2026-11-30' } },
    { key: 'riskOwner', kind: 'isEmpty' },
    { key: 'mitigationControls', kind: 'present' },
  ];

  for (const filter of kinds) {
    it(`round-trips a ${filter.kind} filter`, () => {
      const state = stateWith([filter]);
      const address = viewFromSearchParams(searchParamsFromView(state, STANDARD), OFFERED);
      expect(address.filters).toEqual([filter]);
    });
  }

  it('round-trips the search, show, view and a two-key sort with every filter at once', () => {
    const state = stateWith(kinds, { search: 'payroll access', show: 'withdrawn', view: 'view-42' });
    const sorted = { ...state, definition: { ...state.definition, sort: [{ key: 'residualRating', direction: 'desc' as const }, { key: 'targetDate', direction: 'asc' as const }] } };
    const address = viewFromSearchParams(searchParamsFromView(sorted, STANDARD, [['risk', 'RSK-1'], ['cell', 'a:b']]), OFFERED);
    expect(address).toMatchObject({ view: 'view-42', search: 'payroll access', show: 'withdrawn', sort: sorted.definition.sort, filters: kinds });
    expect(address.keep).toEqual([['cell', 'a:b'], ['risk', 'RSK-1']]);
  });

  /*
   * 18-REVIEW WD-10: a `oneOf` value from the address that the export's schema and the saved-view write would refuse (empty,
   * or over 200 characters) is dropped there, so the view never holds a filter that can't be exported or saved.
   */
  it('drops an empty or over-long oneOf value from the address, and the filter when none is left (WD-10)', () => {
    const long = 'x'.repeat(201);
    expect(viewFromSearchParams(`filter=residualRating:oneOf:High||${long}`, OFFERED).filters).toEqual([{ key: 'residualRating', kind: 'oneOf', value: ['High'] }]);
    expect(viewFromSearchParams('filter=residualRating:oneOf:', OFFERED).filters).toEqual([]);
    expect(viewFromSearchParams(`filter=residualRating:oneOf:${long}`, OFFERED).filters).toEqual([]);
    expect(viewFromSearchParams(`filter=residualRating:oneOf:${'y'.repeat(200)}`, OFFERED).filters).toEqual([{ key: 'residualRating', kind: 'oneOf', value: ['y'.repeat(200)] }]);
  });

  it('a dateRange with only a from bound round-trips', () => {
    const filter: RiskTableFilter = { key: 'targetDate', kind: 'dateRange', value: { from: '2026-12-01' } };
    expect(viewFromSearchParams(searchParamsFromView(stateWith([filter]), STANDARD), OFFERED).filters).toEqual([filter]);
  });

  it('drops an unknown key, an unknown kind, a bad date and a bad direction, and keeps the rest', () => {
    const address = viewFromSearchParams(
      'filter=secretField:contains:x&filter=riskCause:matches:x&filter=targetDate:dateRange:2026-02-30..&filter=riskCause:contains:ok&sort=riskStatement:sideways,targetDate:desc,unknown:asc&show=everything&view=../etc',
      OFFERED,
    );
    expect(address.filters).toEqual([{ key: 'riskCause', kind: 'contains', value: 'ok' }]);
    expect(address.sort).toEqual([{ key: 'targetDate', direction: 'desc' }]);
    expect(address.show).toBe('active');
    expect(address.view).toBeNull();
  });

  it('writes only what differs from the view, and an empty filter names none', () => {
    expect(searchParamsFromView(stateWith([]), STANDARD)).toBe('');
    const withOwn: RiskTableViewDefinition = { ...STANDARD, filters: [{ key: 'riskOwner', kind: 'isEmpty' }] };
    const cleared = { ...stateWith([]), view: 'view-1' };
    const query = searchParamsFromView(cleared, withOwn);
    expect(query).toBe('view=view-1&filter=');
    expect(stateFromAddress(viewFromSearchParams(query, OFFERED), [{
      id: 'view-1', name: 'Mine', visibility: 'personal', owner: { documentId: 'bob', displayName: 'Bob Doe' }, mine: true, definition: withOwn,
    }], OFFERED).state.definition.filters).toEqual([]);
  });

  it('an address naming a view no longer offered opens Standard and says so', () => {
    const opened = stateFromAddress(viewFromSearchParams('view=gone-view', OFFERED), [], OFFERED);
    expect(opened.missing).toBe(true);
    expect(opened.state.view).toBe('builtin:standard');
  });
});

describe('the built-in views and the working definition (§5.2, §5.3)', () => {
  const offered = [...new Set([...Object.values(BUILT_IN_VIEWS).flatMap((view) => view.definition.columns.map((column) => column.key))])].filter((key) => key !== 'executiveApprover');

  it('offers Standard, Treatment plan, Ratings review, Owners and dates and Acceptance, Risk number first', () => {
    expect(Object.values(BUILT_IN_VIEWS).map((view) => view.name)).toEqual(['Standard', 'Treatment plan', 'Ratings review', 'Owners and dates', 'Acceptance']);
    for (const view of Object.values(BUILT_IN_VIEWS)) expect(view.definition.columns[0]?.key).toBe('riskNumber');
    expect(BUILT_IN_VIEWS['treatment-plan'].definition.sort).toEqual([{ key: 'residualRating', direction: 'desc' }]);
    expect(BUILT_IN_VIEWS['owners-and-dates'].definition.sort).toEqual([{ key: 'targetDate', direction: 'asc' }]);
  });

  it('drops a column the grid does not offer and keeps the rest (§5.2)', () => {
    const parsed = parseViewDefinition(BUILT_IN_VIEWS['owners-and-dates'].definition, offered);
    expect(parsed?.columns.map((column) => column.key)).not.toContain('executiveApprover');
    expect(parsed?.columns.map((column) => column.key)).toContain('treatmentOwner');
  });

  it('sorts, adds a numbered secondary sort, filters one column at a time and marks the view Modified', () => {
    let definition = toggleSort(STANDARD, 'targetDate', false);
    expect(definition.sort).toEqual([{ key: 'targetDate', direction: 'asc' }]);
    definition = toggleSort(definition, 'targetDate', false);
    expect(definition.sort).toEqual([{ key: 'targetDate', direction: 'desc' }]);
    definition = sortBy(definition, 'residualRating', 'asc', true);
    expect(definition.sort.map((entry) => entry.key)).toEqual(['targetDate', 'residualRating']);
    definition = withFilter(definition, 'riskCause', { key: 'riskCause', kind: 'contains', value: 'a' });
    definition = withFilter(definition, 'riskCause', { key: 'riskCause', kind: 'isEmpty' });
    expect(definition.filters).toEqual([{ key: 'riskCause', kind: 'isEmpty' }]);
    expect(viewModified(definition, STANDARD)).toBe(true);
    expect(viewModified(STANDARD, STANDARD)).toBe(false);
  });

  it('keeps Risk number first and widths within 6rem to 28rem', () => {
    const moved = withColumns(STANDARD, ['riskStatement', 'riskNumber', 'targetDate'], ['riskStatement', 'targetDate']);
    expect(moved.columns.map((column) => column.key)).toEqual(['riskNumber', 'riskStatement', 'targetDate']);
    expect(withWidth(moved, 'riskStatement', 900).columns[1]).toEqual({ key: 'riskStatement', width: 448 });
    expect(withWidth(moved, 'riskStatement', 10).columns[1]).toEqual({ key: 'riskStatement', width: 96 });
  });

  it('serialises a definition as Strapi stores it', () => {
    expect(serialiseViewDefinition({ ...STANDARD, columns: [{ key: 'riskNumber', width: 120 }] }))
      .toBe('{"schemaVersion":1,"columns":[{"key":"riskNumber","width":120}],"sort":[{"key":"riskNumber","direction":"asc"}],"filters":[]}');
  });
});

/*
 * 18-REVIEW WD-02 (E-10's `Executive approver`): the analyst read serves each risk's approver as a person, so the grid's
 * people lookups name an approver who owns nothing, as Strapi's export names them (risk-table-export-workflow.ts's
 * namesOf). The grid's search and the export then agree on who the view holds.
 */
describe('the people lookups name each risk’s executive approver (WD-02)', () => {
  it('a search for an approver who owns nothing finds the risk, and the cell reads the approver’s name', async () => {
    const { vi } = await import('vitest');
    vi.doMock('server-only', () => ({}));
    const { riskTableLookups } = await import('./assessment-record');
    const { riskTableRowFromRisk } = await import('./risk-table-view');
    const risk = {
      documentId: 'risk-eve',
      riskNumber: 'RSK-9',
      riskStatement: 'Payroll access is shared',
      riskOwner: 'user-owen',
      treatmentOwner: null,
      executiveApprover: { documentId: 'user-eve', displayName: 'Eve Approver' },
      withdrawal: null,
    };
    const lookups = riskTableLookups({
      assessment: {
        ownerLabels: [{ documentId: 'user-owen', displayName: 'Owen Owner' }],
        participants: [],
        risks: [risk],
      } as never,
      riskTypes: [],
      riskList: [],
    });
    const row = riskTableRowFromRisk(risk as never, { scale: null, lookups });
    expect(row.values.executiveApprover?.text).toBe('Eve Approver');
    expect(row.people).toContain('Eve Approver');
    expect(applyRiskTableView([row], { definition: null, search: 'eve', show: 'active' }).map((shown) => shown.id)).toEqual(['risk-eve']);
  });
});

/*
 * 18-REVIEW WD-08: the web's row projection equals Strapi's on one input. Each `projections` case of the shared fixture
 * (Strapi's risk-table-export unit test reads it too) is an analyst-read risk; here it is named through riskTableLookups
 * over the served read and read on the scale Strapi serves by default, and gives exactly the cells the case pins.
 */
type ProjectionCase = {
  name: string;
  risk: Record<string, unknown> & { documentId: string };
  expected: { id: string; riskNumber: string; withdrawn: boolean; values: Record<string, unknown>; people: string[] };
};
const projections = (JSON.parse(readFileSync(resolve(process.cwd(), '../backend/tests/fixtures/risk-table-parity.json'), 'utf8')) as {
  projections: {
    served: { ownerLabels: { documentId: string; displayName: string }[]; participants: { documentId: string; displayName: string }[]; riskTypes: { documentId: string; name: string }[] };
    facts: { contestByRisk: Record<string, { open: number; answered: number }>; responsesAwaitingByRisk: Record<string, number> };
    cases: ProjectionCase[];
  };
}).projections;

/** The scale Strapi serves on the analyst detail by default (risk-scale.ts's publishedRiskScale, without descriptions). */
const PUBLISHED_SCALE = {
  likelihoods: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].map((label, index) => ({ label, score: index + 1 })),
  consequences: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((label, index) => ({ label, score: index + 1 })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 },
    { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 },
    { rating: 'Critical', minScore: 20, maxScore: 25 },
  ],
};

describe('the row projection equals Strapi’s on the shared fixture (WD-08)', () => {
  it('holds an approver who owns nothing, an unexplained override, an off-scale value and a withdrawn risk', () => {
    expect(projections.cases.length).toBeGreaterThanOrEqual(4);
  });

  for (const projectionCase of projections.cases) {
    it(projectionCase.name, async () => {
      const { vi } = await import('vitest');
      vi.doMock('server-only', () => ({}));
      const { riskTableLookups } = await import('./assessment-record');
      const { riskTableRowFromRisk } = await import('./risk-table-view');
      const lookups = riskTableLookups({
        assessment: { ...projections.served, risks: projections.cases.map((entry) => entry.risk) } as never,
        riskTypes: projections.served.riskTypes,
        riskList: [],
      });
      const row = riskTableRowFromRisk(projectionCase.risk as never, { scale: PUBLISHED_SCALE, lookups, facts: projections.facts });
      const { values, ...identity } = projectionCase.expected;
      expect({ id: row.id, riskNumber: row.riskNumber, withdrawn: row.withdrawn, people: row.people }).toEqual(identity);
      for (const [key, cell] of Object.entries(values)) expect(row.values[key], key).toEqual(cell);
    });
  }
});
