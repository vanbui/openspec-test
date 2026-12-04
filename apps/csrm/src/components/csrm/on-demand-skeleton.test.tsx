import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * 20-UI-REVIEW U20-09 (20-UI-SPEC §16, G-4 "Skeletons": forms and sheets load on demand with a skeleton after 300ms).
 * Every side sheet and confirmation that Phase 20 loads on demand, once asked for, shows nothing for its first 300ms, so
 * a quick load never flashes, and then a skeleton in the surface's own shape that says it is loading.
 */
type Loader = () => Promise<unknown>;
type Options = { loading?: (props: { error: null; isLoading: boolean; pastDelay: boolean }) => ReactElement | null; ssr?: boolean };
const captured = vi.hoisted(() => [] as Array<{ loader: Loader; options: Options }>);

vi.mock('next/dynamic', () => ({
  default: (loader: Loader, options: Options = {}) => {
    captured.push({ loader, options });
    return () => null;
  },
}));
vi.mock('server-only', () => ({}));
vi.mock('@/features/risks/risk-actions', () => ({}));
vi.mock('@/features/treatment/treatment-actions', () => ({}));
vi.mock('@/features/treatment/evidence-actions', () => ({}));
vi.mock('@/features/attachments/attachments-actions', () => ({}));
vi.mock('@/features/assessments/assessment-actions', () => ({}));
vi.mock('@/components/ui/success-toast', () => ({ successToast: vi.fn() }));

await import('@/features/treatment/tracking-panel');
await import('@/features/risks/risk-details');
await import('@/features/risks/post-release/post-release-panel');

const SURFACES = [
  ['treatment-change-sheet', 'TreatmentChangeSheet', 'sheet'],
  ['control-delivery-sheet', 'ControlDeliverySheet', 'sheet'],
  ['residual-review-sheet', 'ResidualReviewSheet', 'sheet'],
  ['close-risk-dialog', 'CloseRiskDialog', 'dialog'],
  ['close-risk-dialog', 'ReopenRiskDialog', 'dialog'],
] as const;

function loaderOf(module: string, name: string): Options {
  const found = captured.filter(({ loader }) => loader.toString().includes(module) && loader.toString().includes(`.${name}`));
  expect(found, `${name}'s on-demand loader`).toHaveLength(1);
  return found[0]!.options;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the on-demand sheets and confirmations (U20-09; §16)', () => {
  it.each(SURFACES)('%s’s %s shows nothing for 300ms, then a %s-shaped skeleton that says it is loading', (module, name, surface) => {
    vi.useFakeTimers();
    const { loading } = loaderOf(module, name);
    expect(loading, `${name} has a loading fallback`).toBeTypeOf('function');
    render(loading!({ error: null, isLoading: true, pastDelay: false }) ?? <></>);
    expect(screen.queryByRole('status')).toBeNull();
    act(() => vi.advanceTimersByTime(299));
    expect(screen.queryByRole('status')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading…');
    expect(status).toHaveAttribute('data-surface', surface);
    expect(status.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
  });
});
