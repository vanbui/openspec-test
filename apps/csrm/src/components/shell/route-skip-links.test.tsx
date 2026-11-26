import '@testing-library/jest-dom/vitest';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * 18-18 (UAT-063; WCAG 2.4.1; 18-UI-SPEC §1.3, §8; form 15): from 768px, `Skip to risks` is the first skip link on the
 * Risks route, to the grid's caption, and on the participant page, to `Identified risks`; elsewhere there is none. It is
 * rendered by the shell's existing client navigation module, so the shell gains no client module.
 */

let pathname = '/app';
vi.mock('next/navigation', () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import { RouteSkipLinks } from './capability-navigation';

describe('RouteSkipLinks', () => {
  beforeEach(() => {
    pathname = '/app';
  });

  it('skips to the grid’s caption on the Risks route, from 768px', () => {
    for (const path of ['/app/review/assessments/a1/risks', '/app/review/assessments/a1/risks/']) {
      pathname = path;
      const { unmount } = render(<RouteSkipLinks />);
      expect(screen.getByRole('link', { name: 'Skip to risks' })).toHaveAttribute('href', '#risks-grid');
      expect(screen.getByRole('link', { name: 'Skip to risks' })).toHaveClass('max-md:hidden');
      unmount();
    }
  });

  it('skips to Identified risks on the participant page, from 768px', () => {
    pathname = '/app/assessments/a1';
    render(<RouteSkipLinks />);
    const link = screen.getByRole('link', { name: 'Skip to risks' });
    expect(link).toHaveAttribute('href', '#released-risks');
    expect(link).toHaveClass('max-md:hidden');
  });

  it('renders nothing elsewhere', () => {
    // 18-19: the import route under Risks holds no grid, so a link to its caption would lead nowhere.
    for (const path of ['/app', '/app/review/assessments/a1', '/app/review/assessments/a1/risks/import', '/app/assessments/a1/history', '/app/assessments']) {
      pathname = path;
      const { container, unmount } = render(<RouteSkipLinks />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });

  it('comes first in the shell’s skip links, from the shell’s existing client module (form 15)', () => {
    const shell = readFileSync(resolve(process.cwd(), 'src/components/shell/app-shell.tsx'), 'utf8');
    expect(shell).toMatch(/import \{ CapabilityNavigation, MobileNavigation, RouteSkipLinks \} from '\.\/capability-navigation';/);
    expect(shell.indexOf('<RouteSkipLinks />')).toBeGreaterThan(-1);
    expect(shell.indexOf('<RouteSkipLinks />')).toBeLessThan(shell.indexOf('Skip to main content'));
  });
});
