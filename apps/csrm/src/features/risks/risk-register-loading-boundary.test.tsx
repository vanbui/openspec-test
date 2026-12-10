import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/app/risks',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import RisksLoading from '../../../app/(app)/app/risks/(register)/loading';

const boundaryPath = resolve(process.cwd(), 'app/(app)/app/risks/(register)/loading.tsx');

/*
 * Phase 21 (21-13; 21-PLAN-CHECK P21-E6; 21-UI-SPEC §12): the register's loading boundary is a light, register-shaped
 * skeleton under the real header, and reaches neither the register table nor risk-domain.ts.
 */
describe('the Risk Register’s loading boundary (P21-E6)', () => {
  it('shows a busy status under the real header', () => {
    render(<RisksLoading />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Risk register');
    const status = screen.getByRole('status', { name: 'Loading Risk Register' });
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(within(status).getByText('Loading Risk Register')).toHaveClass('sr-only');
  });

  it('draws the register’s shape: its toolbar, its filter row, cards and the table’s rows', () => {
    const { container } = render(<RisksLoading />);
    for (const part of ['toolbar', 'filters', 'cards', 'table']) {
      const region = container.querySelector(`[data-skeleton-part="${part}"]`);
      expect(region, part).not.toBeNull();
      expect(region).toHaveAttribute('aria-hidden', 'true');
      expect(region!.querySelector('[data-slot="skeleton"]'), part).not.toBeNull();
    }
    expect(screen.getAllByTestId('risk-register-skeleton-row')).toHaveLength(25);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('imports neither the register table nor risk-domain.ts', () => {
    const source = readFileSync(boundaryPath, 'utf8');
    const specifiers = [...source.matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)].map((match) => match[1]);
    expect(specifiers).toEqual(['@/components/shell/app-shell', '@/components/ui/skeleton', '@/config/navigation/page-headings']);
    for (const specifier of specifiers) {
      expect(specifier).not.toMatch(/risk-register|risk-domain/);
    }
    expect(source).not.toMatch(/^'use client'/m);
  });
});
