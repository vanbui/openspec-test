import '@testing-library/jest-dom/vitest';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RiskRegisterHeatMap, RiskRegisterHeatMapSkeleton } from './risk-heat-map';
import { readRiskRegisterQuery } from './risk-domain';
import type { RiskHeatMap } from './risk-schema';

/*
 * Phase 21 (21-13; D-15, D-16, D-26; UI-SPEC §2.2, §6; SC2): the register's heat map of its current filters. The scale's
 * labels are the served scale's; this test names them, the display spells none. Each count opens the equal register list.
 */
const likelihoods = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'];
const consequences = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'];
const description = 'Described on the served scale.';
const scale: RiskHeatMap['scale'] = {
  schemaVersion: 1,
  likelihoods: likelihoods.map((label, index) => ({ label, score: index + 1, description })),
  consequences: consequences.map((label, index) => ({
    label,
    score: index + 1,
    descriptions: { financial: description, operational: description, regulatoryLegal: description, reputational: description, privacy: description, safety: description },
  })),
  bands: [
    { rating: 'Low', minScore: 1, maxScore: 4 },
    { rating: 'Moderate', minScore: 5, maxScore: 9 },
    { rating: 'High', minScore: 10, maxScore: 16 },
    { rating: 'Critical', minScore: 17, maxScore: 25 },
  ],
};

const bandOf = (score: number) => (score >= 17 ? 'Critical' : score >= 10 ? 'High' : score >= 5 ? 'Moderate' : 'Low');
function side(counts: Record<string, number>, offScale: { likelihood: number; consequence: number; total: number }) {
  return {
    cells: likelihoods.flatMap((likelihood, l) => consequences.map((consequence, c) => ({
      likelihood,
      consequence,
      band: bandOf((l + 1) * (c + 1)),
      count: counts[`${likelihood}|${consequence}`] ?? 0,
    }))),
    offScale,
  } as NonNullable<RiskHeatMap['inherent']>;
}

const heatMap: RiskHeatMap = {
  available: true,
  total: 12,
  scale,
  inherent: side({ 'Almost certain|Severe': 5, 'Likely|Major': 4 }, { likelihood: 0, consequence: 0, total: 0 }),
  residual: side({ 'Likely|Major': 3, 'Possible|Minor': 6 }, { likelihood: 2, consequence: 1, total: 3 }),
};
const query = readRiskRegisterQuery({ stage: 'released', state: 'open' });
const chips = [{ id: 'state', label: 'Risk state', value: 'Open' }, { id: 'stage', label: 'Stage', value: 'Released' }];

describe('RiskRegisterHeatMap (21-13)', () => {
  it('states the scope and the matched total, then the inherent and residual matrices for that set', () => {
    render(<RiskRegisterHeatMap chips={chips} heatMap={heatMap} query={query} />);

    expect(screen.getByText('Risks matching: Open · Released.')).toBeInTheDocument();
    expect(screen.getByText('12 Risks')).toHaveClass('tabular-nums');
    const tables = screen.getAllByRole('table').map((table) => table.querySelector('caption')?.textContent);
    expect(tables).toEqual(['Inherent risk matrix: Risks matching: Open · Released.', 'Residual risk matrix: Risks matching: Open · Released.']);
  });

  it('opens a cell’s Risks as the table with the same filters plus the side’s position, named by its count, position and band', () => {
    render(<RiskRegisterHeatMap chips={chips} heatMap={heatMap} query={query} />);

    const residual = screen.getByRole('table', { name: /^Residual risk matrix: / });
    expect(within(residual).getByRole('link', { name: '3 Risks: likelihood Likely, consequence Major, High' })).toHaveAttribute(
      'href',
      '/app/risks?stage=released&state=open&display=table&residualLikelihood=Likely&residualConsequence=Major',
    );
    const inherent = screen.getByRole('table', { name: /^Inherent risk matrix: / });
    expect(within(inherent).getByRole('link', { name: '5 Risks: likelihood Almost certain, consequence Severe, Critical' })).toHaveAttribute(
      'href',
      '/app/risks?stage=released&state=open&display=table&inherentLikelihood=Almost+certain&inherentConsequence=Severe',
    );
    // Zeros are plain text, never a link (D-16): two linked cells per side.
    expect(within(residual).getAllByRole('link')).toHaveLength(2);
    expect(within(inherent).getAllByRole('link')).toHaveLength(2);
  });

  it('counts a blank and an off-scale position alike below the matrix, each axis linking Not on the scale', () => {
    render(<RiskRegisterHeatMap chips={chips} heatMap={heatMap} query={query} />);

    expect(screen.getByText('3 Risks not on the scale')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2 Risks with the residual likelihood not on the scale' })).toHaveAttribute(
      'href',
      '/app/risks?stage=released&state=open&display=table&residualLikelihood=not-on-scale',
    );
    expect(screen.getByRole('link', { name: '1 Risk with the residual consequence not on the scale' })).toHaveAttribute(
      'href',
      '/app/risks?stage=released&state=open&display=table&residualConsequence=not-on-scale',
    );
    // The inherent side has nothing off the scale, so its line is absent (UI-D8).
    expect(screen.getAllByText(/not on the scale$/)).toHaveLength(1);
  });

  it('reads All Risks in the register when no filter is set, and a single Risk in the singular', () => {
    render(<RiskRegisterHeatMap chips={[]} heatMap={{ ...heatMap, total: 1 }} query={readRiskRegisterQuery({})} />);

    expect(screen.getByText('All Risks in the register.')).toBeInTheDocument();
    expect(screen.getByText('1 Risk')).toBeInTheDocument();
  });

  it('says Not available, with the scope line, when the scale can’t place the set', () => {
    render(<RiskRegisterHeatMap chips={chips} heatMap={{ available: false, total: 4, scale }} query={query} />);

    expect(screen.getByText('Risks matching: Open · Released.')).toBeInTheDocument();
    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('says why the heat map is not available: the served total over the 25,000 it counts (22-23; pilot amendment 6)', () => {
    render(<RiskRegisterHeatMap chips={chips} heatMap={{ available: false, total: 31_204, scale }} query={query} />);

    expect(screen.getByText('Not available')).toBeInTheDocument();
    expect(screen.getByText('31,204 Risks match, and the heat map counts at most 25,000. Narrow the search or filters.')).toBeInTheDocument();
  });

  it('gives an available heat map no such line (22-23)', () => {
    render(<RiskRegisterHeatMap chips={chips} heatMap={heatMap} query={query} />);
    expect(screen.queryByText(/the heat map counts at most 25,000/)).not.toBeInTheDocument();
  });

  it('shows the locked filtered empty state with Clear filters in place of the matrices when nothing matches', () => {
    const empty = { ...heatMap, total: 0, inherent: side({}, { likelihood: 0, consequence: 0, total: 0 }), residual: side({}, { likelihood: 0, consequence: 0, total: 0 }) };
    render(<RiskRegisterHeatMap chips={chips} heatMap={empty} query={query} />);

    expect(screen.getByRole('heading', { name: 'No Risks match these filters' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/app/risks?display=heat-map');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('keeps zero matrices as data when the register itself holds nothing', () => {
    const empty = { ...heatMap, total: 0, inherent: side({}, { likelihood: 0, consequence: 0, total: 0 }), residual: side({}, { likelihood: 0, consequence: 0, total: 0 }) };
    render(<RiskRegisterHeatMap chips={[]} heatMap={empty} query={readRiskRegisterQuery({})} />);

    expect(screen.getAllByRole('table')).toHaveLength(2);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('RiskRegisterHeatMapSkeleton (21-13; UI-SPEC §12)', () => {
  it('draws two 5 × 5 blocks of matrix cells while the heat map loads', () => {
    render(<RiskRegisterHeatMapSkeleton />);

    const status = screen.getByRole('status', { name: 'Loading Risk Register' });
    const matrices = status.querySelectorAll('[data-slot="risk-matrix-skeleton"]');
    expect(matrices).toHaveLength(2);
    for (const matrix of matrices) expect(matrix.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(25);
  });
});

describe('the heat map stays on the server (21-13; F-B23; form 15)', () => {
  it('carries no client directive and draws the matrices with RiskMatrixPair', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/risks/risk-heat-map.tsx'), 'utf8');
    expect(source).not.toMatch(/^'use client'/m);
    expect(source).toContain('RiskMatrixPair');
  });
});
