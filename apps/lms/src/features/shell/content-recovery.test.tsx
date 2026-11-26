import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { render, screen } from '@testing-library/react';
import { ContentRecovery } from './content-recovery';
import { canRetryFailure, type Failure } from './result';

const retry = async () => null;
const view = (outcome: Parameters<typeof ContentRecovery>[0]['outcome']) =>
  render(<ContentRecovery noun="material" outcome={outcome} retry={retry} retryLabel="Retry material" signInHref="/sign-in?returnTo=%2Fmaterials%2Fx" />);

describe('canRetryFailure (P10-07)', () => {
  it('retries only outages and rate limits', () => {
    const cases: [Failure, boolean][] = [
      [{ status: 'unavailable', reason: 'network' }, true], [{ status: 'unavailable', reason: 'service' }, true],
      [{ status: 'rate-limited', retryAt: 1 }, true], [{ status: 'unavailable', reason: 'malformed' }, false],
      [{ status: 'refused' }, false], [{ status: 'not-found' }, false], [{ status: 'expired' }, false],
    ];
    for (const [failure, expected] of cases) expect(canRetryFailure(failure)).toBe(expected);
  });
});

describe('ContentRecovery (P10-05/06/08)', () => {
  it('sends a context-free URL back to classes with no Retry', () => {
    view({ kind: 'missing-context' });
    expect(screen.getByRole('heading', { level: 1, name: 'Open this from your class' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View my classes' }).getAttribute('href')).toBe('/classes');
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('gives a deterministic refusal one neutral way back and no Retry', () => {
    for (const failure of [{ status: 'refused' }, { status: 'not-found' }, { status: 'unavailable', reason: 'malformed' }] as Failure[]) {
      const { unmount } = view({ kind: 'failure', failure });
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(screen.getByText(/isn't available/)).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.getAllByRole('link')).toHaveLength(1);
      unmount();
    }
  });
  it('offers Retry for a transient failure, with the way back', () => {
    view({ kind: 'failure', failure: { status: 'unavailable', reason: 'network' } });
    expect(screen.getByRole('button', { name: 'Retry material' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View my classes' })).toBeTruthy();
  });
  it('sends an ended session to sign in with the validated return path', () => {
    view({ kind: 'failure', failure: { status: 'expired' } });
    expect(screen.getByRole('link', { name: 'Sign in again' }).getAttribute('href')).toBe('/sign-in?returnTo=%2Fmaterials%2Fx');
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('points a Tutor back to their class, never to enrolment', () => {
    const { container } = view({ kind: 'for-students', action: { label: 'Return to class', href: '/classes/abc' } });
    expect(screen.getByRole('link', { name: 'Return to class' }).getAttribute('href')).toBe('/classes/abc');
    expect(container.textContent).not.toMatch(/enrol/i);
  });
});
