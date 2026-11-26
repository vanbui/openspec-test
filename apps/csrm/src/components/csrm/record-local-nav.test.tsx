import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({ segment: 'risks' as string | null, below: [] as string[] }));
vi.mock('next/navigation', () => ({
  useSelectedLayoutSegment: () => navigation.segment,
  useSelectedLayoutSegments: () => (navigation.segment === null ? [] : [navigation.segment, ...navigation.below]),
}));

import { RecordLocalNav } from './record-local-nav';

/* X-58 (18-UI-SPEC §1.1): the record's local navigation, named for the record, its current route marked. */

const items = [
  { href: '/app/review/assessments/asm-1', label: 'Overview', segment: null },
  { href: '/app/review/assessments/asm-1/risks', label: 'Risks (12)', segment: 'risks' },
];

describe('RecordLocalNav', () => {
  beforeEach(() => {
    navigation.segment = 'risks';
    navigation.below = [];
  });

  /* WR-22 (WCAG 1.3.1, 4.1.2): on a route below Risks (the import), Risks is the current location, not the current page. */
  it('marks Risks aria-current="true" on its sub-route, the import, and "page" on Risks itself (WR-22)', () => {
    navigation.below = ['import'];
    const { rerender } = render(<RecordLocalNav items={items} label="ASM-2026-0001" />);
    expect(screen.getByRole('link', { name: 'Risks (12)' }), 'Risks claims to be the import page').toHaveAttribute('aria-current', 'true');
    navigation.below = [];
    rerender(<RecordLocalNav items={items} label="ASM-2026-0001" />);
    expect(screen.getByRole('link', { name: 'Risks (12)' })).toHaveAttribute('aria-current', 'page');
  });

  /* 18-17 (F-W17): the layout's render stays across its routes, so the current item follows the selected segment. */
  it('takes its current item from the segment selected below the layout, so it follows the route', () => {
    navigation.segment = null;
    const { rerender } = render(<RecordLocalNav items={items} label="ASM-2026-0001" />);
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Risks (12)' })).not.toHaveAttribute('aria-current');

    navigation.segment = 'risks';
    rerender(<RecordLocalNav items={items} label="ASM-2026-0001" />);
    expect(screen.getByRole('link', { name: 'Risks (12)' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');

    navigation.segment = 'report';
    rerender(<RecordLocalNav items={items} label="ASM-2026-0001" />);
    expect(screen.queryByRole('link', { current: 'page' })).toBeNull();
  });

  it('is a navigation landmark named for the record, with one link per route in order', () => {
    render(<RecordLocalNav items={items} label="ASM-2026-0001" />);

    const nav = screen.getByRole('navigation', { name: 'ASM-2026-0001' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Overview', 'Risks (12)']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/app/review/assessments/asm-1', '/app/review/assessments/asm-1/risks']);
  });

  it('marks only the current route with aria-current="page" and the ink indicator', () => {
    render(<RecordLocalNav items={items} label="ASM-2026-0001" />);

    const current = screen.getByRole('link', { name: 'Risks (12)' });
    const other = screen.getByRole('link', { name: 'Overview' });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(other).not.toHaveAttribute('aria-current');
    expect(current.className).toContain('after:scale-x-100');
    expect(current.className).toContain('text-foreground');
    expect(other.className).not.toContain('after:scale-x-100');
    expect(other.className).toContain('text-foreground-secondary');
  });

  it('moves the indicator with a CSS transition that reduced motion turns off, and no animation class', () => {
    render(<RecordLocalNav items={items} label="ASM-2026-0001" />);

    for (const link of screen.getAllByRole('link')) {
      expect(link.className).toContain('after:transition-transform');
      expect(link.className).toContain('after:duration-(--duration-base)');
      expect(link.className).toContain('motion-reduce:after:transition-none');
      expect(link.className).not.toMatch(/\banimate-|fade-in|slide-in-/);
    }
  });

  it('fills the width in equal parts at the touch-target height below 768px', () => {
    render(<RecordLocalNav items={items} label="ASM-2026-0001" />);

    const list = screen.getByRole('list');
    expect(list.className).toContain('grid-flow-col');
    expect(list.className).toContain('auto-cols-fr');
    for (const link of screen.getAllByRole('link')) expect(link.className).toContain('min-h-11');
  });
});
