import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { deriveFromServedScale, firstScaleCell, resolveRatingEdit, type RatingStage, type ServedScale } from './risk-scale-domain';

/*
 * 18-12 (D-20, D-21, D-22; F-W6): the web's derivation on the served scale equals Strapi's. Every `derivations` case of
 * the shared fixture (18-02's `apps/backend/tests/fixtures/risk-table-parity.json`, which Strapi's
 * `risk-scale-derivation.unit` test reads too) gives the same write, override and refusal through resolveRatingEdit, and
 * its 25 matrix cells the same rating through deriveFromServedScale. The scale is the one Strapi serves by default
 * (`publishedRiskScale()`): the web holds no scale of its own, so the test passes it in as the read would.
 */

type DerivationCase = {
  name: string;
  stage: RatingStage;
  current: Record<string, unknown>;
  incoming: Record<string, unknown>;
  expected: { ok: true; write: Record<string, string | null>; overrideCleared: string | null } | { ok: false; field: string; reason: string };
};
type FixtureRow = { id: string; riskNumber: string; values: Record<string, { text: string | null } | undefined> };

const fixture = JSON.parse(readFileSync(resolve(process.cwd(), '../backend/tests/fixtures/risk-table-parity.json'), 'utf8')) as {
  derivations: DerivationCase[];
};
const { rows } = JSON.parse(readFileSync(resolve(process.cwd(), '../../packages/risk-table-view/cases.json'), 'utf8')) as { rows: FixtureRow[] };

/** The scale Strapi serves on the analyst detail by default (risk-scale.ts's publishedRiskScale, without descriptions). */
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

const STAGE_INPUTS = {
  inherent: ['inherentLikelihood', 'highestInherentConsequence', 'inherentRating'],
  residual: ['residualLikelihood', 'highestResidualConsequence', 'residualRating'],
} as const;

describe('the served-scale derivation equals Strapi’s on the shared fixture (D-20, D-22)', () => {
  it('reads every case of the fixture, at least 35, with the 25 matrix cells', () => {
    expect(fixture.derivations.length).toBeGreaterThanOrEqual(35);
    expect(fixture.derivations.filter((entry) => entry.name.startsWith('cell '))).toHaveLength(25);
  });

  it.each(fixture.derivations.map((entry) => [entry.name, entry] as const))('%s', (_name, entry) => {
    expect(resolveRatingEdit(SERVED_SCALE, entry.stage, entry.current, entry.incoming)).toEqual(entry.expected);
  });

  it.each(fixture.derivations.filter((entry) => entry.name.startsWith('cell ')).map((entry) => [entry.name, entry] as const))('derives %s', (_name, entry) => {
    const [likelihood, consequence, rating] = STAGE_INPUTS[entry.stage];
    const expected = entry.expected as { write: Record<string, string | null> };
    expect(deriveFromServedScale(SERVED_SCALE, entry.incoming[likelihood], entry.incoming[consequence])?.rating).toBe(expected.write[rating]);
  });

  it('derives nothing when an input is empty or off the scale', () => {
    expect(deriveFromServedScale(SERVED_SCALE, null, 'Major')).toBeNull();
    expect(deriveFromServedScale(SERVED_SCALE, 'Medium', 'Major')).toBeNull();
    expect(deriveFromServedScale(null, 'Likely', 'Major')).toBeNull();
    expect(deriveFromServedScale(SERVED_SCALE, 'Likely', 'Major')).toEqual({ likelihood: 'Likely', consequence: 'Major', score: 16, rating: 'High' });
  });
});

/* A fixture row's stored values, by field, as the risk read serves them. */
function storedRisk(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const row = rows.find((entry) => entry.id === id);
  if (!row) throw new Error(`no fixture row ${id}`);
  const values = Object.fromEntries(Object.entries(row.values).map(([field, value]) => [field, value?.text ?? null]));
  return { ...values, ...extra };
}

describe('firstScaleCell names the cell a ratingsFollowScale risk needs (F-W6; 18-17’s readiness link)', () => {
  const inherentFollows = { inherentLikelihood: 'Possible', highestInherentConsequence: 'Major', inherentRating: 'High' };

  it('names the residual consequence when it is off the scale and the inherent stage follows it', () => {
    expect(firstScaleCell(SERVED_SCALE, storedRisk('r01', { ...inherentFollows, highestResidualConsequence: 'Big' }))).toBe('highestResidualConsequence');
  });

  it('names the inherent stage’s override reason for a rating departing from the matrix without a reason', () => {
    expect(firstScaleCell(SERVED_SCALE, storedRisk('r01', { ...inherentFollows, inherentRating: 'Critical', inherentRatingOverrideReason: null, highestResidualConsequence: 'Major' })))
      .toBe('inherentRatingOverrideReason');
  });

  it('names the first off-scale field of the first stage, in likelihood, consequence, rating order', () => {
    expect(firstScaleCell(SERVED_SCALE, storedRisk('r04', inherentFollows))).toBe('residualLikelihood');
    expect(firstScaleCell(SERVED_SCALE, storedRisk('r04', { ...inherentFollows, inherentRating: 'Extreme' }))).toBe('inherentRating');
  });

  it('is null for a row that follows the scale, and for an override that carries its reason', () => {
    expect(firstScaleCell(SERVED_SCALE, storedRisk('r01', { ...inherentFollows, highestResidualConsequence: 'Major' }))).toBeNull();
    expect(firstScaleCell(SERVED_SCALE, storedRisk('r11', { ...inherentFollows, highestResidualConsequence: 'Major', residualRatingOverrideReason: 'Board advice' }))).toBeNull();
    expect(firstScaleCell(SERVED_SCALE, storedRisk('r05', inherentFollows))).toBeNull();
  });
});
