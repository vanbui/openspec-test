import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  changeTreatmentAction: vi.fn(),
  setTreatmentProgressAction: vi.fn(),
  completeTreatmentAction: vi.fn(),
  reopenTreatmentAction: vi.fn(),
  successToast: vi.fn(),
}));

vi.mock('./treatment-actions', () => mocks);
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});

import { TimeZoneProvider } from '@/components/csrm/local-time';

import { TrackingPanel } from './tracking-panel';
import { TreatmentChangeSheet } from './treatment-change-sheet';
import type { TrackingFacts } from './treatment-domain';

/* Phase 20 (20-17; D-12; UI-D7; 20-UI-SPEC §4.4, §4.5, §15 Y1). */
const TODAY = '2026-11-30';
const overdue: TrackingFacts = {
  riskId: 'risk-1', applicable: true, tracked: true, closed: false, progress: 'In Progress', progressRecordedInCsrm: true,
  status: 'Overdue', dueState: 'overdue', resolveDate: '2026-11-27', plan: 'Deliver the agreed control.',
  treatmentOwner: { documentId: 'jane', displayName: 'Jane Doe' }, completion: null, lastProgressUpdate: null,
};
const sheet = (kind: 'resolve-date' | 'plan' | 'owner', searchOwners = vi.fn()) => ({
  kind, riskId: 'risk-1', riskNumber: 'RSK-2026-001', today: TODAY, tracking: overdue, searchOwners, onChanged: vi.fn(), onClose: vi.fn(),
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('the change sheets', () => {
  it('moves an overdue resolve date with a reason, and the line says Overdue clears (§4.4)', async () => {
    const changed: TrackingFacts = { ...overdue, status: 'In Progress', dueState: 'later', resolveDate: '2027-01-15' };
    mocks.changeTreatmentAction.mockResolvedValue({ ok: true, data: changed });
    const props = sheet('resolve-date');
    render(<TreatmentChangeSheet {...props} />);
    expect(screen.getByRole('dialog', { name: 'Change the resolve date for RSK-2026-001' })).toBeTruthy();
    expect(screen.getByText('27 Nov 2026')).toBeTruthy();
    expect(screen.getByText('Moving the date clears Overdue, and the treatment shows In progress again.')).toBeTruthy();
    expect(screen.getByText('Plain text, up to 500 characters. Everyone who works on this risk can read it.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('New resolve date'), { target: { value: TODAY } });
    fireEvent.click(screen.getByRole('button', { name: 'Change resolve date' }));
    expect(screen.getByText('Choose a resolve date after today.')).toBeTruthy();
    expect(screen.getByText('Write why you’re making this change.')).toBeTruthy();
    expect(mocks.changeTreatmentAction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('New resolve date'), { target: { value: '2027-01-15' } });
    fireEvent.change(screen.getByLabelText('Reason for the change'), { target: { value: 'The supplier moved the change window.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change resolve date' }));
    await waitFor(() => expect(props.onChanged).toHaveBeenCalledWith(changed));
    expect(mocks.changeTreatmentAction).toHaveBeenCalledWith({
      riskId: 'risk-1', field: 'treatmentResolveDate', value: '2027-01-15', reason: 'The supplier moved the change window.', base: { value: '2026-11-27' },
    });
    expect(mocks.successToast).toHaveBeenCalledWith('Resolve date for RSK-2026-001 moved to 15 Jan 2027.');
  });

  it('finds a new owner by two letters, says they are told, and keeps the input on OWNER_NOT_ELIGIBLE', async () => {
    vi.useFakeTimers();
    const morgan = { documentId: 'morgan', displayName: 'Morgan Lee' };
    const searchOwners = vi.fn().mockResolvedValue({ ok: true, data: [morgan] });
    mocks.changeTreatmentAction.mockResolvedValue({ ok: false, status: 409, reason: 'OWNER_NOT_ELIGIBLE' });
    render(<TreatmentChangeSheet {...sheet('owner', searchOwners)} />);
    const input = screen.getByRole('combobox', { name: 'New treatment owner' });
    fireEvent.change(input, { target: { value: 'Mo' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    await act(async () => {});
    expect(searchOwners).toHaveBeenCalledWith({ search: 'Mo' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('Morgan Lee is told in CSRM.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Reason for the change'), { target: { value: 'Morgan now runs the change.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change treatment owner' }));
    await act(async () => { await vi.runAllTimersAsync(); });
    expect(screen.getByText('Morgan Lee can’t be the treatment owner. Choose someone else.')).toBeTruthy();
    expect((screen.getByLabelText('Reason for the change') as HTMLTextAreaElement).value).toBe('Morgan now runs the change.');
  });

  it('shows the stale alert with the current values on TREATMENT_CHANGED (§4.5)', async () => {
    mocks.changeTreatmentAction.mockResolvedValue({ ok: false, status: 409, reason: 'TREATMENT_CHANGED', current: { ...overdue, plan: 'A plan someone else wrote.' } });
    render(<TreatmentChangeSheet {...sheet('plan')} />);
    fireEvent.change(screen.getByLabelText('New treatment plan'), { target: { value: 'My new plan.' } });
    fireEvent.change(screen.getByLabelText('Reason for the change'), { target: { value: 'Scope changed.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change plan' }));
    expect(await screen.findByText('RSK-2026-001 changed since you opened this')).toBeTruthy();
    expect(screen.getByText('A plan someone else wrote.')).toBeTruthy();
    expect((screen.getByLabelText('New treatment plan') as HTMLTextAreaElement).value).toBe('My new plan.');
  });

  it('sets the risk number in tabular figures in each sheet’s title (U20-02; §Typography)', () => {
    for (const [kind, title] of [['resolve-date', 'Change the resolve date for RSK-2026-001'], ['plan', 'Change the treatment plan for RSK-2026-001'], ['owner', 'Change the treatment owner for RSK-2026-001']] as const) {
      render(<TreatmentChangeSheet {...sheet(kind)} />);
      expect(screen.getByRole('heading', { name: title })).toHaveClass('tabular-nums');
      cleanup();
    }
  });

  it('pads each sheet 16px and spaces its fields 16px (U20-04; §Spacing md)', () => {
    for (const kind of ['resolve-date', 'plan', 'owner'] as const) {
      render(<TreatmentChangeSheet {...sheet(kind)} />);
      const form = screen.getByRole('dialog').querySelector('form');
      expect(form).toHaveClass('p-4', 'gap-4');
      expect(form).not.toHaveClass('p-6', 'gap-6');
      cleanup();
    }
  });
});

describe('the panel’s change actions', () => {
  const render_ = (allowedActs: string[]) => render(
    <TimeZoneProvider zone="UTC">
      <TrackingPanel allowedActs={allowedActs} riskId="risk-1" riskNumber="RSK-2026-001" searchOwners={vi.fn()} today={TODAY} tracking={overdue} viewerIsTreatmentOwner={false} />
    </TimeZoneProvider>,
  );

  it('offers the people on this request first, under On this request, in the owner change (WT-11; §4.4; X-40)', async () => {
    const searchOwners = vi.fn();
    render(
      <TimeZoneProvider zone="UTC">
        <TrackingPanel
          allowedActs={['change-treatment-owner']}
          ownerSuggestions={{ label: 'On this request', people: [{ documentId: 'riley', displayName: 'Riley Chen', part: 'Risk owner' }] }}
          riskId="risk-1"
          riskNumber="RSK-2026-001"
          searchOwners={searchOwners}
          today={TODAY}
          tracking={overdue}
          viewerIsTreatmentOwner={false}
        />
      </TimeZoneProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Change treatment owner' }));
    const input = await screen.findByRole('combobox', { name: 'New treatment owner' });
    fireEvent.click(input);
    const group = await screen.findByRole('group', { name: 'On this request' });
    expect(group.querySelector('[role="option"]')?.textContent).toBe('Riley Chen · Risk owner');
    expect(searchOwners).not.toHaveBeenCalled();
  });

  it('draws the three changes for the risk owner, and none for a treatment owner (D-13; UI-D5)', () => {
    render_(['set-progress', 'complete', 'change-resolve-date', 'change-plan', 'change-treatment-owner']);
    for (const name of ['Change resolve date', 'Change plan', 'Change treatment owner']) expect(screen.getByRole('button', { name })).toBeTruthy();
    cleanup();
    render_(['set-progress', 'complete']);
    for (const name of ['Change resolve date', 'Change plan', 'Change treatment owner']) expect(screen.queryByRole('button', { name })).toBeNull();
  });
});
