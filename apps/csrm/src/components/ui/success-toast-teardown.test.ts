import { describe, expect, it, vi } from 'vitest';

import { successToast } from './success-toast';

/*
 * 18-REVIEW WG-19: the web test setup leaves no success toast's timer armed after a test (18-17 finding 5's flake). The
 * first case raises a toast under fake timers and ends inside its 5s, as a component test does; the setup's afterEach
 * then pauses it, so the second case, still under those timers, finds none pending.
 */
describe('the test setup ends every success toast’s timer after a test (WG-19)', () => {
  it('raises a toast and ends inside its 5s', () => {
    vi.useFakeTimers();
    successToast('Saved 1 change to 1 risk.');
    expect(vi.getTimerCount()).toBeGreaterThan(0);
  });

  it('finds no toast timer still armed', () => {
    expect(vi.isFakeTimers()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
