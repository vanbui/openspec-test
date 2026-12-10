import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PrintButton } from './print-button';

/*
 * Phase 21 (21-17; D-19; X-73; F-W23; 21-UI-SPEC §3.4): Print on the Reports index and every report page. An outline
 * pill with `Printer`, in the form of the history's and the print report's buttons, that opens the browser's print
 * dialog; a small zod-free client island.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PrintButton', () => {
  it('renders an outline Print with its Printer icon', () => {
    render(<PrintButton />);

    const button = screen.getByRole('button', { name: 'Print' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('data-variant', 'outline');
    expect(button.querySelector('svg.lucide-printer')).toHaveAttribute('aria-hidden', 'true');
  });

  it('opens the print dialog on click and on Enter', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    render(<PrintButton />);

    await user.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
    screen.getByRole('button', { name: 'Print' }).focus();
    await user.keyboard('{Enter}');
    expect(print).toHaveBeenCalledTimes(2);
  });

  it('is a zod-free client module', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/reports/print-button.tsx'), 'utf8');
    expect(source.split('\n')[0]).toBe("'use client';");
    expect(source).toContain('window.print');
    expect(source).not.toMatch(/from 'zod'|report-schema/);
  });
});
