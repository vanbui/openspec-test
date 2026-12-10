import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestResizeObserver, stubHorizontalGeometry, TestResizeObserver } from '@/test/layout-stubs';

vi.mock('next/link', () => ({
  default: ({ children, prefetch: _prefetch, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => <a {...props}>{children}</a>,
}));

import { RiskMatrix, RiskMatrixPair, type RiskMatrixProps } from './risk-matrix';

type Band = RiskMatrixProps['cells'][number]['band'];

/* A served scale with labels no test hard-codes into the component; listed lowest first, as a scale may arrive. */
const likelihoods = [
  { label: 'Rare', score: 1 },
  { label: 'Unlikely', score: 2 },
  { label: 'Possible', score: 3 },
  { label: 'Likely', score: 4 },
  { label: 'Almost certain', score: 5 },
];
const consequences = [
  { label: 'Insignificant', score: 1 },
  { label: 'Minor', score: 2 },
  { label: 'Moderate', score: 3 },
  { label: 'Major', score: 4 },
  { label: 'Severe', score: 5 },
];

function bandOf(product: number): Band {
  if (product >= 15) return 'Critical';
  if (product >= 8) return 'High';
  if (product >= 4) return 'Moderate';
  return 'Low';
}

function cells(counts: Readonly<Record<string, number>> = {}): RiskMatrixProps['cells'] {
  return likelihoods.flatMap((l) => consequences.map((c) => {
    const count = counts[`${l.label}|${c.label}`] ?? 0;
    return {
      likelihood: l.label,
      consequence: c.label,
      band: bandOf(l.score * c.score),
      count,
      href: count > 0 ? `/app/risks?state=open&stage=released&residualLikelihood=${l.score}&residualConsequence=${c.score}` : null,
    };
  }));
}

const noneOff: RiskMatrixProps['offScale'] = { likelihood: { count: 0, href: null }, consequence: { count: 0, href: null }, total: 0 };

const residual: RiskMatrixProps = {
  side: 'residual',
  scopeCaption: 'Released open Risks',
  likelihoods,
  consequences,
  cells: cells({ 'Possible|Major': 3, 'Rare|Minor': 1 }),
  offScale: {
    likelihood: { count: 1, href: '/app/risks?state=open&stage=released&residualLikelihood=not-on-scale' },
    consequence: { count: 1, href: '/app/risks?state=open&stage=released&residualConsequence=not-on-scale' },
    total: 2,
  },
};

beforeEach(() => {
  installTestResizeObserver();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function matrix(name = 'Residual risk matrix: Released open Risks') {
  return screen.getByRole('table', { name });
}

describe('RiskMatrix (X-69; 21-UI-SPEC §2.2)', () => {
  it('is a native table with its caption, a Likelihood header, a Consequence colgroup header and the served scale’s headers', () => {
    render(<RiskMatrix {...residual} />);

    const table = matrix();
    expect(table.tagName).toBe('TABLE');
    expect(table.querySelector('caption')).toHaveTextContent(/^Residual risk matrix: Released open Risks$/);
    const [first, second] = within(table).getAllByRole('row');
    const likelihood = within(first!).getByRole('columnheader', { name: 'Likelihood' });
    expect(likelihood).toHaveAttribute('scope', 'col');
    const consequence = within(first!).getByRole('columnheader', { name: 'Consequence' });
    expect(consequence).toHaveAttribute('scope', 'colgroup');
    expect(consequence).toHaveAttribute('colspan', '5');
    expect(table.querySelectorAll('colgroup')).toHaveLength(2);

    const consequenceHeaders = within(second!).getAllByRole('columnheader');
    expect(consequenceHeaders.map((header) => header.querySelector('[data-slot="risk-matrix-axis-label"]')?.textContent)).toEqual([
      'Insignificant (1)', 'Minor (2)', 'Moderate (3)', 'Major (4)', 'Severe (5)',
    ]);
    for (const header of consequenceHeaders) expect(header).toHaveAttribute('scope', 'col');

    const rowHeaders = within(table).getAllByRole('rowheader');
    expect(rowHeaders.map((header) => header.textContent)).toEqual(['Almost certain (5)', 'Likely (4)', 'Possible (3)', 'Unlikely (2)', 'Rare (1)']);
    for (const header of rowHeaders) expect(header).toHaveAttribute('scope', 'row');
  });

  it('makes a non-zero cell one link over the cell, named by its count, position and band, with the band’s icon and label as text', () => {
    render(<RiskMatrix {...residual} />);

    const link = within(matrix()).getByRole('link', { name: '3 Risks: likelihood Possible, consequence Major, High' });
    expect(link).toHaveAttribute('href', '/app/risks?state=open&stage=released&residualLikelihood=3&residualConsequence=4');
    expect(link).toHaveTextContent(/^3$/);
    expect(link).toHaveClass('after:absolute', 'after:inset-0');
    const cell = link.closest('td') as HTMLElement;
    expect(cell).toHaveClass('relative', 'bg-risk-high-subtle', 'focus-within:ring-2');
    expect(cell).toHaveTextContent('3High');
    expect(cell.querySelector('svg.lucide-triangle-alert')).toHaveAttribute('aria-hidden', 'true');
    expect(cell.querySelector('[data-slot="risk-matrix-band"]')).toHaveClass('text-risk-high');

    expect(within(matrix()).getByRole('link', { name: '1 Risk: likelihood Rare, consequence Minor, Low' })).toBeInTheDocument();
    expect(within(matrix()).getAllByRole('link')).toHaveLength(2);
  });

  /* 21-UI-REVIEW UI-1 (direction §4 Print): the band tints print as exact colour, without a new rule in globals.css. */
  it('keeps every cell’s band tint in print', () => {
    render(<RiskMatrix {...residual} />);

    const cells = within(matrix()).getAllByRole('cell');
    expect(cells).toHaveLength(25);
    for (const cell of cells) expect(cell).toHaveClass('print:[-webkit-print-color-adjust:exact]', 'print:[print-color-adjust:exact]');
  });

  it('writes zero as plain text with no tab stop, so tabbing visits only the non-zero cells', async () => {
    render(<RiskMatrix {...residual} offScale={noneOff} />);

    const zero = within(matrix()).getAllByRole('cell').find((cell) => cell.textContent?.startsWith('0'));
    expect(zero?.querySelector('a, [tabindex]')).toBeNull();
    expect(within(matrix()).getAllByRole('cell')).toHaveLength(25);

    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toHaveAccessibleName('3 Risks: likelihood Possible, consequence Major, High');
    await user.tab();
    expect(document.activeElement).toHaveAccessibleName('1 Risk: likelihood Rare, consequence Minor, Low');
  });

  it('shows the compact form’s score headers, Consequence key and Bands key below the @md container size', () => {
    render(<RiskMatrix {...residual} />);

    const [, second] = within(matrix()).getAllByRole('row');
    const scores = within(second!).getAllByRole('columnheader').map((header) => header.querySelector('[data-slot="risk-matrix-score"]'));
    expect(scores.map((score) => score?.textContent)).toEqual(['1', '2', '3', '4', '5']);
    for (const score of scores) expect(score).toHaveClass('@md:hidden');

    const consequenceKey = screen.getByText('Consequence: 1 Insignificant · 2 Minor · 3 Moderate · 4 Major · 5 Severe');
    expect(consequenceKey).toHaveClass('@md:hidden');
    const bands = document.querySelector('[data-slot="risk-matrix-bands"]') as HTMLElement;
    expect(bands).toHaveClass('@md:hidden');
    expect(bands).toHaveTextContent(/^Bands/);
    expect(Array.from(bands.querySelectorAll('[data-slot="badge"]')).map((badge) => badge.textContent)).toEqual(['Low', 'Moderate', 'High', 'Critical']);

    // The band's word is still in every cell for assistive technology; only its visible form is compact.
    const label = within(matrix()).getByRole('link', { name: /^3 Risks/ }).closest('td')?.querySelector('[data-slot="risk-matrix-band-label"]');
    expect(label).toHaveClass('sr-only', '@md:not-sr-only');
  });

  it('scrolls inside a region named after its caption while the compact matrix cannot fit', () => {
    render(<RiskMatrix {...residual} />);

    const scroller = matrix().parentElement as HTMLElement;
    expect(screen.queryByRole('region')).toBeNull();
    stubHorizontalGeometry(scroller, { scrollWidth: 340, clientWidth: 288 });
    act(() => TestResizeObserver.notifyAll());
    expect(screen.getByRole('region', { name: 'Residual risk matrix: Released open Risks, scrolls horizontally' })).toBe(scroller);
  });

  it('counts the Risks not on the scale as a plain sum, then a link per axis', () => {
    render(<RiskMatrix {...residual} />);

    const off = document.querySelector('[data-slot="risk-matrix-off-scale"]') as HTMLElement;
    expect(within(off).getByText('2 Risks not on the scale').closest('a')).toBeNull();
    expect(off).toHaveTextContent('Likelihood: 1');
    expect(off).toHaveTextContent('Consequence: 1');
    expect(within(off).getByRole('link', { name: '1 Risk with the residual likelihood not on the scale' })).toHaveAttribute(
      'href',
      '/app/risks?state=open&stage=released&residualLikelihood=not-on-scale',
    );
    expect(within(off).getByRole('link', { name: '1 Risk with the residual consequence not on the scale' })).toHaveTextContent(/^1$/);
    expect(within(off).getAllByRole('link')).toHaveLength(2);
  });

  it('leaves an axis with none plain, and drops the line at zero', () => {
    const { unmount } = render(
      <RiskMatrix {...residual} offScale={{ likelihood: { count: 2, href: '/app/risks?residualLikelihood=not-on-scale' }, consequence: { count: 0, href: null }, total: 2 }} />,
    );
    const off = document.querySelector('[data-slot="risk-matrix-off-scale"]') as HTMLElement;
    expect(within(off).getAllByRole('link')).toHaveLength(1);
    expect(within(off).getByRole('link', { name: '2 Risks with the residual likelihood not on the scale' })).toBeInTheDocument();
    unmount();

    render(<RiskMatrix {...residual} offScale={noneOff} />);
    expect(document.querySelector('[data-slot="risk-matrix-off-scale"]')).toBeNull();
    expect(screen.queryByText(/not on the scale/)).toBeNull();
  });

  it('renders an all-zero matrix as 25 zero cells, never an empty state', () => {
    render(<RiskMatrix {...residual} cells={cells()} offScale={noneOff} />);

    const all = within(matrix()).getAllByRole('cell');
    expect(all).toHaveLength(25);
    for (const cell of all) expect(cell.querySelector('[data-slot="risk-matrix-count"]')).toHaveTextContent(/^0$/);
    expect(within(matrix()).queryAllByRole('link')).toHaveLength(0);
  });
});

describe('RiskMatrixPair', () => {
  it('renders inherent before residual, side by side from the @5xl container size', () => {
    const { side: _side, ...shared } = residual;
    const { container } = render(<RiskMatrixPair inherent={{ ...shared, offScale: noneOff }} residual={shared} />);

    const tables = screen.getAllByRole('table');
    expect(tables.map((table) => table.querySelector('caption')?.textContent)).toEqual([
      'Inherent risk matrix: Released open Risks',
      'Residual risk matrix: Released open Risks',
    ]);
    expect(container.querySelector('[data-slot="risk-matrix-pair"]')).toHaveClass('@5xl:grid-cols-2');
    expect(screen.getByRole('link', { name: '1 Risk with the residual likelihood not on the scale' })).toBeInTheDocument();
  });
});
