import '@testing-library/jest-dom/vitest';

import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UnsavedChangesBar, type UnsavedChanges } from './unsaved-changes-bar';

/* The bar's tooltips (Radix) measure their trigger; jsdom has no ResizeObserver. */
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const changes = (count: number): UnsavedChanges => ({ count, risks: count > 0 ? 1 : 0, saving: false, canUndo: count > 0, canRedo: false });

function renderBar(count: number) {
  const noop = () => {};
  return render(<UnsavedChangesBar changes={changes(count)} onDiscard={noop} onRedo={noop} onSave={noop} onUndo={noop} review={null} />);
}

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.style.scrollPaddingBottom = '';
});

/*
 * 18-REVIEW WG-05 (Accessibility contract 2.4.11): the bar is sticky at the page's bottom, so while it is open the page's
 * scroll padding takes its height and a focused cell or control scrolls clear of it; closed, the padding goes.
 */
describe('the open bar keeps focused content clear of itself (WG-05)', () => {
  it('sets the page’s bottom scroll padding to its height while open, and clears it when it closes or unmounts', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(72);
    const { rerender, unmount } = renderBar(2);
    expect(document.documentElement.style.scrollPaddingBottom).toBe('72px');
    const noop = () => {};
    rerender(<UnsavedChangesBar changes={changes(0)} onDiscard={noop} onRedo={noop} onSave={noop} onUndo={noop} review={null} />);
    expect(document.documentElement.style.scrollPaddingBottom).toBe('');
    rerender(<UnsavedChangesBar changes={changes(1)} onDiscard={noop} onRedo={noop} onSave={noop} onUndo={noop} review={null} />);
    expect(document.documentElement.style.scrollPaddingBottom).toBe('72px');
    unmount();
    expect(document.documentElement.style.scrollPaddingBottom).toBe('');
  });
});

/*
 * 18-REVIEW WR-13 (the bar's half): `text-caption` is no utility in this theme (no `--text-caption` in `@theme`), so the
 * review line rendered at the body size. The caption size is `text-xs`, as the project writes it.
 */
describe('the review line reads at the caption size (WR-13)', () => {
  it('uses text-xs, never the undefined text-caption', () => {
    const noop = () => {};
    render(<UnsavedChangesBar changes={changes(1)} onDiscard={noop} onRedo={noop} onSave={noop} onUndo={noop} review={{ reviewerName: 'Bob Doe', assessmentNumber: 'RA-0001' }} />);
    const line = document.querySelector('[data-slot="unsaved-changes-review-line"]')!;
    expect(line).toHaveTextContent('Saving withdraws Bob Doe’s review of RA-0001.');
    expect(line).toHaveClass('text-xs');
    expect(line).not.toHaveClass('text-caption');
  });
});
