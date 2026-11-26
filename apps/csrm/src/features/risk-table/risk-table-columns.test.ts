import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { ResponseRoundsView } from '@/features/responses/response-domain';
import type { ServedScale } from './risk-scale-domain';
import { DEFAULT_COLUMN_KEYS, riskTableColumns, type RiskTableColumn, type RiskTableFacts, type RiskTableRow } from './risk-table-columns';

vi.mock('server-only', () => ({}));

/*
 * 18-12 (18-UI-SPEC §2.3, §1.2, pilot amendment 17; D-07, D-21; G-16): the risk table's computed, read-only columns, which
 * the column chooser offers and the default view hides: `Decision`, `Contest points`, `Responses awaiting a decision`,
 * `AI proposed` (`aiValuesToConfirm`) and `Not on the scale`. Each says whether a row holds what it counts (`present`),
 * so 18-17's Overview figures open exact sets under `filter={key}:present:`; `Decision` tags each row with its state,
 * so `?risks=awaiting` forwards to `decision:oneOf:awaiting-owner|awaiting-executive`. Their keys and headers are the
 * risk table export's (18-09's vocabulary), so a view's columns, chips and export agree.
 */

const SCALE: ServedScale = {
  likelihoods: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].map((label, index) => ({ label, score: index + 1 })),
  consequences: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((label, index) => ({ label, score: index + 1 })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 },
    { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 },
    { rating: 'Critical', minScore: 20, maxScore: 25 },
  ],
};

const COMPUTED_KEYS = ['decision', 'contestPoints', 'responsesAwaitingDecision', 'aiValuesToConfirm', 'notOnScale'];

function row(documentId: string, fields: Record<string, unknown> = {}): RiskTableRow {
  return {
    documentId,
    riskNumber: `RSK-${documentId}`,
    inherentLikelihood: 'Likely',
    highestInherentConsequence: 'Major',
    inherentRating: 'High',
    residualLikelihood: 'Unlikely',
    highestResidualConsequence: 'Minor',
    residualRating: 'Low',
    aiProvenance: null,
    withdrawal: null,
    acceptanceState: null,
    decisionOutlook: null,
    ...fields,
  } as unknown as RiskTableRow;
}

const FACTS: RiskTableFacts = {
  contestByRisk: { 'risk-1': { open: 2, answered: 1 }, 'risk-2': { open: 0, answered: 0 } },
  responsesAwaitingByRisk: { 'risk-1': 3 },
};

function columnsFor(facts: RiskTableFacts = FACTS, options: { actor?: 'analyst' | 'participant'; released?: boolean; scale?: ServedScale | null } = {}): Map<string, RiskTableColumn> {
  const columns = riskTableColumns({ actor: options.actor ?? 'analyst', released: options.released ?? false, facts, scale: options.scale === undefined ? SCALE : options.scale });
  return new Map(columns.map((column) => [column.key, column]));
}

function column(key: string, facts?: RiskTableFacts): RiskTableColumn {
  const found = columnsFor(facts).get(key);
  if (!found) throw new Error(`${key} is not offered`);
  return found;
}

describe('the computed columns (§2.3)', () => {
  it('offers the five after every field, read-only and hidden by default, with the export vocabulary’s keys and headers', () => {
    const columns = riskTableColumns({ actor: 'analyst', released: false, facts: FACTS, scale: SCALE });
    const keys = columns.map((entry) => entry.key);
    // 18-14: the analyst's Status column (the Withdrawn filter's) comes after the five.
    expect(keys.slice(-COMPUTED_KEYS.length - 1, -1)).toEqual(COMPUTED_KEYS);
    expect(keys.at(-1)).toBe('status');
    for (const key of COMPUTED_KEYS) expect(DEFAULT_COLUMN_KEYS).not.toContain(key);
    const vocabulary = JSON.parse(readFileSync(resolve(process.cwd(), '../backend/src/csrm/exports/export-vocabulary.json'), 'utf8')) as unknown;
    const exportColumns = new Map<string, string>();
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') {
        const entry = value as Record<string, unknown>;
        if (typeof entry.key === 'string' && typeof entry.label === 'string' && COMPUTED_KEYS.includes(entry.key)) exportColumns.set(entry.key, entry.label);
        Object.values(entry).forEach(walk);
      }
    };
    walk(vocabulary);
    for (const key of COMPUTED_KEYS) {
      const computed = columns.find((entry) => entry.key === key)!;
      expect(computed.kind).toBe('computed');
      expect(computed.field).toBeUndefined();
      expect(computed.editable(row('risk-1'))).toBe(false);
      expect(computed.present).toBeTypeOf('function');
      expect(computed.header).toBe(exportColumns.get(key));
    }
    expect(columns.filter((entry) => COMPUTED_KEYS.includes(entry.key)).map((entry) => entry.header))
      .toEqual(['Decision', 'Contest points', 'Responses awaiting a decision', 'AI proposed', 'Not on the scale']);
  });

  it('reads Decision as 17.1’s decision state, X-47’s `Will be decided again` between rounds, and tags the state', () => {
    const decision = column('decision');
    const cases: Array<[Record<string, unknown>, string | null, readonly string[]]> = [
      [{ acceptanceState: 'awaiting-owner' }, 'Awaiting risk owner', ['awaiting-owner']],
      [{ acceptanceState: 'awaiting-executive' }, 'Awaiting executive approver', ['awaiting-executive']],
      [{ acceptanceState: 'decided' }, 'Decided', ['decided']],
      [{ acceptanceState: 'decided', decisionOutlook: { stands: true, decidedBy: { documentId: 'p', displayName: 'Jane' }, roundNumber: 1 } }, 'Decided', ['decided']],
      [{ acceptanceState: 'decided', decisionOutlook: { stands: false, decidedBy: { documentId: 'p', displayName: 'Jane' }, roundNumber: 1 } }, 'Will be decided again', ['decided']],
      [{ acceptanceState: null }, null, []],
    ];
    for (const [fields, text, tags] of cases) {
      expect(decision.display(row('risk-1', fields))).toBe(text);
      expect(decision.tags?.(row('risk-1', fields))).toEqual(tags);
      expect(decision.present?.(row('risk-1', fields))).toBe(text !== null);
    }
  });

  it('reads Contest points as 17.2’s marker counts from contestPoints.byRisk, matched by riskId, present while any is open or answered', () => {
    const contest = column('contestPoints');
    expect(contest.display(row('risk-1'))).toBe('2 open · 1 answered');
    expect(contest.present?.(row('risk-1'))).toBe(true);
    for (const id of ['risk-2', 'risk-3']) {
      expect(contest.display(row(id))).toBeNull();
      expect(contest.present?.(row(id))).toBe(false);
    }
    const answered = column('contestPoints', { ...FACTS, contestByRisk: { 'risk-4': { open: 0, answered: 1 } } });
    expect(answered.display(row('risk-4'))).toBe('1 answered');
    expect(answered.present?.(row('risk-4'))).toBe(true);
  });

  it('reads Responses awaiting a decision as the risk’s undecided response items, and is not offered when they were not read', () => {
    const responses = column('responsesAwaitingDecision');
    expect(responses.display(row('risk-1'))).toBe('3');
    expect(responses.present?.(row('risk-1'))).toBe(true);
    expect(responses.display(row('risk-2'))).toBeNull();
    expect(responses.present?.(row('risk-2'))).toBe(false);
    expect(columnsFor({ ...FACTS, responsesAwaitingByRisk: null }).has('responsesAwaitingDecision')).toBe(false);
    expect(columnsFor({ contestByRisk: {} }).has('responsesAwaitingDecision')).toBe(false);
  });

  it('reads AI proposed as the row’s AI-proposed values awaiting confirmation, for analysts only', () => {
    const ai = column('aiValuesToConfirm');
    const proposed = row('risk-1', { aiProvenance: { outstanding: 2 } });
    expect(ai.display(proposed)).toBe('2');
    expect(ai.present?.(proposed)).toBe(true);
    for (const none of [row('risk-1'), row('risk-1', { aiProvenance: { outstanding: 0 } })]) {
      expect(ai.display(none)).toBeNull();
      expect(ai.present?.(none)).toBe(false);
    }
    expect(columnsFor(FACTS, { actor: 'participant' }).has('aiValuesToConfirm')).toBe(false);
  });

  it('reads Not on the scale as the headers of the row’s stored values off the served scale (D-21), and needs the scale', () => {
    const offScale = column('notOnScale');
    const headers = columnsFor();
    const off = row('risk-1', { inherentLikelihood: 'Often', residualRating: 'Very low' });
    expect(offScale.display(off)).toBe(`${headers.get('inherentLikelihood')!.header} and ${headers.get('residualRating')!.header}`);
    expect(offScale.present?.(off)).toBe(true);
    // A rating overridden without a reason is on the scale: the readiness row's cell names it (firstScaleCell), not this column.
    for (const on of [row('risk-1'), row('risk-1', { inherentRating: 'Low' }), row('risk-1', { residualLikelihood: null, residualRating: '' })]) {
      expect(offScale.display(on)).toBeNull();
      expect(offScale.present?.(on)).toBe(false);
    }
    expect(columnsFor(FACTS, { scale: null }).has('notOnScale')).toBe(false);
  });

  it('shows no due marker from any date (G-16) and leaves the field columns without a computed filter', () => {
    const columns = riskTableColumns({ actor: 'analyst', released: true, facts: FACTS, scale: SCALE });
    for (const entry of columns) if (!COMPUTED_KEYS.includes(entry.key)) expect(entry.present).toBeUndefined();
    const texts = columns.filter((entry) => COMPUTED_KEYS.includes(entry.key)).map((entry) => entry.display(row('risk-1', { acceptanceState: 'decided', aiProvenance: { outstanding: 1 } })));
    for (const text of texts) expect(text ?? '').not.toMatch(/due|overdue/i);
  });
});

describe('the Risks route’s computed facts (assessment-record.ts)', () => {
  it('counts each risk’s undecided response items, as Strapi’s loadUndecidedResponseCountsByRisk does: no comment, no decided item', async () => {
    const { undecidedResponsesByRisk } = await import('./assessment-record');
    const item = (riskId: string, kind: string, decided: boolean) => ({ documentId: `${riskId}-${kind}-${String(decided)}`, riskId, kind, decision: decided ? { decision: 'accepted' } : null });
    const view = {
      rounds: [
        { round: { number: 2 }, responses: [{ items: [item('risk-1', 'proposed-control', false), item('risk-1', 'comment', false), item('risk-2', 'proposed-owner', true)] }] },
        { round: { number: 1 }, responses: [{ items: [item('risk-1', 'proposed-owner', false), item('risk-3', 'proposed-control', false)] }, { items: [] }] },
      ],
    } as unknown as ResponseRoundsView;
    expect(undecidedResponsesByRisk(view)).toEqual({ 'risk-1': 2, 'risk-3': 1 });
    expect(undecidedResponsesByRisk({ rounds: [] })).toEqual({});
  });

  it('keys the contest counts by riskId, open and answered', async () => {
    const { contestCountsByRisk } = await import('./assessment-record');
    expect(contestCountsByRisk({ counts: { open: 2, answered: 1, closed: 4 }, byTarget: [], byRisk: [{ riskId: 'risk-1', open: 2, answered: 1, closed: 4 }] }))
      .toEqual({ 'risk-1': { open: 2, answered: 1 } });
  });
});

/*
 * 18-REVIEW WD-02 (E-10; §5.2's `Owners and dates` and `Acceptance`): the analyst read serves each risk's executive
 * approver as a person, so the analyst's grid offers a read-only `Executive approver` column, keyed and headed as the
 * export's vocabulary is, after the fields and before the computed columns. The approver is the sheet's to change, with
 * its eligibility (17.1), so the grid writes no field for it.
 */
describe('the Executive approver column (WD-02; E-10)', () => {
  it('is offered to the analyst, read-only, in the export vocabulary’s place, and reads the served approver’s name', () => {
    const columns = riskTableColumns({ actor: 'analyst', released: false, facts: FACTS, scale: SCALE });
    const keys = columns.map((entry) => entry.key);
    expect(keys.indexOf('executiveApprover')).toBe(keys.indexOf('riskCommunicationDate') + 1);
    expect(keys.indexOf('executiveApprover')).toBe(keys.indexOf('decision') - 1);
    const approver = columns.find((entry) => entry.key === 'executiveApprover')!;
    expect(approver).toMatchObject({ header: 'Executive approver', kind: 'person' });
    expect(approver.field).toBeUndefined();
    const named = row('risk-1', { executiveApprover: { documentId: 'user-eve', displayName: 'Eve Approver' } });
    expect(approver.editable(named)).toBe(false);
    expect(approver.display(named)).toBe('Eve Approver');
    expect(approver.display(row('risk-2', { executiveApprover: null }))).toBeNull();
    expect(DEFAULT_COLUMN_KEYS).not.toContain('executiveApprover');
  });

  it('is not offered to a participant, whose table has no views (§5.2’s views are the analyst’s; E-10 names those two)', () => {
    expect(columnsFor(FACTS, { actor: 'participant' }).has('executiveApprover')).toBe(false);
  });
});
