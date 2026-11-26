import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { riskImportColumns } from '@/features/exports/export-vocabulary';
import { riskTableColumns } from './risk-table-columns';
import type { ServedScale } from './risk-scale-domain';
import { convertPastedCell, pasteColumnNames, pasteColumnSpec, type LookupResult, type PasteColumnSpec } from './risk-value-convert';

/*
 * 18-13 (D-19, D-22; 19 D-29; G-17): the web's paste converters equal Strapi's. Every `conversions` case of the shared
 * fixture (`apps/backend/tests/fixtures/risk-table-parity.json`, which Strapi's `risk-value-convert.unit` test reads too)
 * converts identically, with the fixture's own lookup tables and the scale Strapi serves by default; and each grid
 * column's pasted kind is the risk import's (`riskImportColumns`, 18-08), never Phase 19's `importColumns`.
 */

type FixtureLookups = {
  people: Record<string, LookupResult>;
  records: Record<string, LookupResult>;
  controls: Record<string, LookupResult>;
};
type ConversionCase = {
  name: string;
  column: PasteColumnSpec;
  raw: string | number | boolean | null;
  mode: 'create' | 'update';
  source?: 'paste' | 'import';
  lookups: FixtureLookups;
  expected: unknown;
};

const fixture = JSON.parse(readFileSync(resolve(process.cwd(), '../backend/tests/fixtures/risk-table-parity.json'), 'utf8')) as { conversions: ConversionCase[] };

/** The scale Strapi serves on the analyst detail by default (risk-scale.ts's publishedRiskScale). */
const SERVED_SCALE: ServedScale = {
  likelihoods: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'].map((label, index) => ({ label, score: index + 1 })),
  consequences: ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'].map((label, index) => ({ label, score: index + 1 })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 },
    { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 },
    { rating: 'Critical', minScore: 20, maxScore: 25 },
  ],
};

const NONE: LookupResult = { kind: 'none' };
const own = (record: Record<string, LookupResult>, key: string) => (Object.prototype.hasOwnProperty.call(record, key) ? record[key]! : NONE);

describe('the paste converters equal Strapi’s over the shared fixture (D-19; 19 D-29)', () => {
  it('reads at least 30 conversion cases', () => {
    expect(fixture.conversions.length).toBeGreaterThanOrEqual(30);
  });

  it.each(fixture.conversions.map((entry) => [entry.name, entry] as const))('%s', (_name, entry) => {
    const lookups = {
      person: (name: string) => own(entry.lookups.people, name),
      record: (kind: string, name: string) => own(entry.lookups.records, `${kind}|${name}`),
      control: (number: string) => own(entry.lookups.controls, number),
    };
    const converted = convertPastedCell(entry.raw, entry.column, { mode: entry.mode, lookups, scale: SERVED_SCALE, ...(entry.source ? { source: entry.source } : {}) });
    expect(converted).toEqual(entry.expected);
  });

  it('never guesses a lookup it was not given', () => {
    expect(() => convertPastedCell('Jane', { field: 'riskOwner', label: 'Risk owner', kind: 'person', required: false, maxLength: 255 }, { mode: 'update' })).toThrow();
  });
});

describe('each pasted column’s kind is the risk import’s (riskImportColumns, 18-08; T-18-75)', () => {
  const columns = riskTableColumns({ actor: 'analyst', released: false });
  const KINDS: Record<string, readonly string[]> = {
    text: ['text'], longText: ['text'], pickList: ['enum'], person: ['person'], record: ['record'], date: ['date'],
    likelihood: ['likelihood'], consequence: ['consequence'], rating: ['rating'], controls: ['controls'],
  };

  it('gives every writable grid column the import spec’s kind, values and record kind', () => {
    const spec = riskImportColumns('assessment-risks').columns;
    for (const column of columns.filter((candidate) => candidate.field !== undefined && candidate.kind !== 'computed' && candidate.kind !== 'identifier')) {
      const pasted = pasteColumnSpec(column.field!, column.header);
      expect(pasted, column.key).not.toBeNull();
      expect(KINDS[column.kind], column.key).toContain(pasted!.kind);
      const imported = spec.find((entry) => entry.field === column.field);
      if (column.kind === 'controls') continue;
      expect(imported, column.key).toBeDefined();
      expect(pasted!.recordKind, column.key).toBe(imported!.recordKind);
      expect(pasted!.values, column.key).toEqual(imported!.values);
    }
  });

  it('reads the controls column as control numbers and gives the risk number no value kind', () => {
    expect(pasteColumnSpec('mitigationControls', 'Mitigation controls')?.kind).toBe('controls');
    expect(pasteColumnSpec('riskNumber', 'Risk number')).toBeNull();
    expect(pasteColumnSpec('riskType', 'Risk type')).toMatchObject({ kind: 'record', recordKind: 'risk-type' });
    expect(pasteColumnSpec('treatmentStatus', 'Treatment status')).toMatchObject({ kind: 'enum', values: ['Not Started', 'In Progress', 'Overdue', 'Complete'] });
  });

  it('answers to the import’s label and aliases in a header row', () => {
    expect(pasteColumnNames('treatmentOwner')).toEqual(['Treatment owner', 'Suggested treatment owner']);
    expect(pasteColumnNames('riskStatement')).toEqual(['Risk statement', 'Statement']);
  });

  it('bounds text as the save does, and an override reason at 500', () => {
    expect(pasteColumnSpec('riskStatement', 'Risk statement')?.maxLength).toBe(65_535);
    expect(pasteColumnSpec('inherentRatingOverrideReason', 'Reason for overriding the inherent rating')?.maxLength).toBe(500);
  });

  it('bounds the two category fields at their stored 255 characters, as the bulk save does (18-REVIEW BB-02, R2)', () => {
    for (const field of ['riskCategory', 'riskSubCategory']) {
      const spec = pasteColumnSpec(field, field)!;
      expect(spec.maxLength, field).toBe(255);
      expect(convertPastedCell('c'.repeat(255), spec, { mode: 'update', lookups: {}, scale: null })).toEqual({ kind: 'value', value: 'c'.repeat(255) });
      expect(convertPastedCell('c'.repeat(256), spec, { mode: 'update', lookups: {}, scale: null })).toMatchObject({ kind: 'issue', code: 'VALUE_TOO_LONG' });
    }
  });
});
