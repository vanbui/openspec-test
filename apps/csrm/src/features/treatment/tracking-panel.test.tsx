import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  changeTreatmentAction: vi.fn(),
  setTreatmentProgressAction: vi.fn(),
  completeTreatmentAction: vi.fn(),
  reopenTreatmentAction: vi.fn(),
  successToast: vi.fn(),
}));

vi.mock('./treatment-actions', () => mocks);
const evidence = vi.hoisted(() => ({ uploadEvidenceAction: vi.fn(), setEvidenceRemovalAction: vi.fn(), downloadEvidenceAction: vi.fn() }));
vi.mock('./evidence-actions', () => evidence);
// The file chip's module holds 14's download action, which only a Server Component imports outside a build.
vi.mock('@/features/attachments/attachments-actions', () => ({ downloadAttachmentAction: vi.fn(), uploadAttachmentAction: vi.fn() }));
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});

import { TimeZoneProvider } from '@/components/csrm/local-time';

import { CompletionForm, ReopenForm } from './completion-form';
import { TrackingPanel, type TrackingPanelProps } from './tracking-panel';
import type { TrackingFacts } from './treatment-domain';

/* Phase 20 (20-16; X-62; D-08, D-10, D-13, D-21; 20-UI-SPEC §3.2, §4.1 to §4.3, §4.5, §15 Y1). */
const TODAY = '2026-11-30';
const tracking: TrackingFacts = {
  riskId: 'risk-1', applicable: true, tracked: true, closed: false, progress: 'Not Started', progressRecordedInCsrm: true,
  status: 'Not Started', dueState: 'due-soon', resolveDate: '2026-12-05', plan: 'Deliver the agreed control.',
  treatmentOwner: { documentId: 'jane', displayName: 'Jane Doe' }, completion: null, lastProgressUpdate: null,
};

function panel(overrides: Partial<TrackingPanelProps> = {}) {
  return render(
    <TimeZoneProvider zone="UTC">
      <TrackingPanel allowedActs={['set-progress', 'add-note', 'complete']} riskId="risk-1" riskNumber="RSK-2026-001" today={TODAY} tracking={tracking} viewerIsTreatmentOwner {...overrides} />
    </TimeZoneProvider>,
  );
}

afterEach(() => {
  cleanup();
  for (const mock of Object.values(mocks)) mock.mockReset();
  evidence.uploadEvidenceAction.mockReset();
});

describe('the tracking panel', () => {
  it('draws Progress and Mark complete for a treatment owner, and no change action or disabled control (D-13; UI-D5)', () => {
    panel();
    expect(screen.getByRole('radiogroup', { name: 'Progress' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark complete' })).toBeTruthy();
    for (const name of ['Change resolve date', 'Change plan', 'Change treatment owner']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(document.querySelectorAll('button[disabled], [aria-disabled="true"]').length).toBe(0);
    expect(screen.getByText('Jane Doe (you)')).toBeTruthy();
  });

  it('draws no control for a control owner, and shows the older-release caption when progress was never set in CSRM (D-07)', () => {
    panel({ allowedActs: [], tracking: { ...tracking, progressRecordedInCsrm: false }, viewerIsTreatmentOwner: false });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(screen.getByText('Progress hasn’t been updated in CSRM since release.')).toBeTruthy();
    expect(screen.getByText('Jane Doe')).toBeTruthy();
  });

  it('shows the status badge, the urgency badge when due soon and the caption in a polite live region', () => {
    panel();
    const line = document.querySelector('[data-slot="treatment-status-line"]');
    expect(line?.getAttribute('aria-live')).toBe('polite');
    expect(line?.textContent).toContain('Not started');
    expect(line?.textContent).toContain('Due soon');
    expect(line?.textContent).toContain('Not started · Due in 5 days');
  });

  it('applies In progress at once, announces it, and toasts with Undo (D-08; §4.1)', async () => {
    mocks.setTreatmentProgressAction.mockResolvedValue({ ok: true, data: { ...tracking, progress: 'In Progress', status: 'In Progress' } });
    panel();
    await userEvent.click(screen.getByRole('radio', { name: 'In progress' }));
    expect(document.querySelector('[data-slot="treatment-status-line"]')?.textContent).toContain('In progress · Due in 5 days');
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledTimes(1));
    expect(mocks.setTreatmentProgressAction).toHaveBeenCalledWith({ riskId: 'risk-1', progress: 'In Progress', base: { progress: 'Not Started' } });
    const [message, options] = mocks.successToast.mock.calls[0] as [string, { action: { label: string; onClick: () => void } }];
    expect(message).toBe('RSK-2026-001 set to In progress.');
    expect(options.action.label).toBe('Undo');
    mocks.setTreatmentProgressAction.mockResolvedValue({ ok: true, data: tracking });
    await act(async () => { options.action.onClick(); });
    await waitFor(() => expect(mocks.setTreatmentProgressAction).toHaveBeenLastCalledWith({ riskId: 'risk-1', progress: 'Not Started', base: { progress: 'In Progress' } }));
  });

  it('rolls a refused change back with Y1’s sentence (§15)', async () => {
    mocks.setTreatmentProgressAction.mockResolvedValue({ ok: false, status: 409, reason: 'RISK_CLOSED' });
    panel();
    await userEvent.click(screen.getByRole('radio', { name: 'In progress' }));
    expect(await screen.findByText('RSK-2026-001 was closed, so it can’t change. A Security Analyst can reopen it.')).toBeTruthy();
    expect((screen.getByRole('radio', { name: 'Not started' }) as HTMLButtonElement).getAttribute('aria-checked')).toBe('true');
    expect(mocks.successToast).not.toHaveBeenCalled();
  });

  it('shows the stale alert with the current values on TREATMENT_CHANGED (§4.5)', async () => {
    mocks.setTreatmentProgressAction.mockResolvedValue({ ok: false, status: 409, reason: 'TREATMENT_CHANGED', current: { ...tracking, plan: 'A newer plan.' } });
    panel();
    await userEvent.click(screen.getByRole('radio', { name: 'In progress' }));
    expect(await screen.findByText('RSK-2026-001 changed since you opened this')).toBeTruthy();
    expect(screen.getByText('Someone else updated it. The current values are shown and your input is kept. Check it, then try again.')).toBeTruthy();
    expect(screen.getByText('A newer plan.')).toBeTruthy();
  });

  it('reads the completion record, and Reopen treatment for those allowed (D-10)', () => {
    panel({
      allowedActs: ['reopen-treatment'],
      tracking: { ...tracking, progress: 'Complete', status: 'Complete', completion: { at: '2026-11-29T01:00:00.000Z', by: { documentId: 'jane', displayName: 'Jane Doe' }, part: 'treatment-owner', statement: 'Change record CHG-12 closed.' } },
    });
    expect(screen.getByText(/Completed by Jane Doe · Treatment owner ·/)).toBeTruthy();
    expect(screen.getByText('Change record CHG-12 closed.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reopen treatment' })).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});

describe('the completion form', () => {
  const props = { base: tracking, onCancel: vi.fn(), onCompleted: vi.fn(), onUndone: vi.fn(), riskId: 'risk-1', riskNumber: 'RSK-2026-001' };

  it('sets the risk number in tabular figures in the completion and reopen titles (U20-02; §Typography)', () => {
    render(<CompletionForm {...props} />);
    expect(screen.getByRole('heading', { name: 'Mark RSK-2026-001 complete' })).toHaveClass('tabular-nums');
    cleanup();
    render(<ReopenForm completedAt="2026-11-29T01:00:00.000Z" onCancel={vi.fn()} onReopened={vi.fn()} riskId="risk-1" riskNumber="RSK-2026-001" />);
    expect(screen.getByRole('heading', { name: 'Reopen the treatment on RSK-2026-001' })).toHaveClass('tabular-nums');
  });

  it('opens with the evidence statement focused, and refuses an empty or over-long statement with the input kept (§4.2)', async () => {
    render(<CompletionForm {...props} />);
    expect(screen.getByRole('form', { name: 'Mark RSK-2026-001 complete' })).toBeTruthy();
    const field = screen.getByLabelText('Evidence statement');
    expect(document.activeElement).toBe(field);
    expect(screen.getByText('Your name and the time are recorded. A Security Analyst then reviews the risk.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(screen.getByText('Write what shows the treatment is done.')).toBeTruthy();
    fireEvent.change(field, { target: { value: 'x'.repeat(2001) } });
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(screen.getByText('Keep this to 2,000 characters or fewer.')).toBeTruthy();
    expect((field as HTMLTextAreaElement).value.length).toBe(2001);
    expect(mocks.completeTreatmentAction).not.toHaveBeenCalled();
  });

  /*
   * 20-23 (the journey's PD20-03): an error shown after an empty submit clears as soon as a valid statement is typed. Left
   * to the field's blur, it vanished as the pointer pressed Mark complete, the button moved up under the pointer, and the
   * press never reached it.
   */
  it('clears the empty-statement error while a valid statement is typed, before the field loses focus', async () => {
    render(<CompletionForm {...props} />);
    const field = screen.getByLabelText('Evidence statement');
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(screen.getByText('Write what shows the treatment is done.')).toBeTruthy();
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'First signed run attached' } });
    expect(document.activeElement).toBe(field);
    expect(screen.queryByText('Write what shows the treatment is done.')).toBeNull();
    expect(field.getAttribute('aria-invalid')).toBeNull();
  });

  it('shows a server TREATMENT_EVIDENCE_REQUIRED as the field error with the input kept', async () => {
    mocks.completeTreatmentAction.mockResolvedValue({ ok: false, status: 400, reason: 'TREATMENT_EVIDENCE_REQUIRED' });
    render(<CompletionForm {...props} />);
    fireEvent.change(screen.getByLabelText('Evidence statement'), { target: { value: 'Tested.' } });
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByText('Write what shows the treatment is done.')).toBeTruthy();
    expect((screen.getByLabelText('Evidence statement') as HTMLTextAreaElement).value).toBe('Tested.');
  });

  it('on success closes, toasts `marked complete` with Undo, and Undo reopens through the undo act (D-10)', async () => {
    const completed = { ...tracking, progress: 'Complete' as const, status: 'Complete' as const, completion: { at: '2026-11-30T01:00:00.000Z', by: { documentId: 'jane', displayName: 'Jane Doe' }, part: 'treatment-owner' as const, statement: 'Tested.' } };
    mocks.completeTreatmentAction.mockResolvedValue({ ok: true, data: completed });
    mocks.reopenTreatmentAction.mockResolvedValue({ ok: true, data: tracking });
    const onCompleted = vi.fn();
    const onUndone = vi.fn();
    render(<CompletionForm {...props} onCompleted={onCompleted} onUndone={onUndone} />);
    fireEvent.change(screen.getByLabelText('Evidence statement'), { target: { value: 'Tested.' } });
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    await waitFor(() => expect(onCompleted).toHaveBeenCalledWith(completed));
    const [message, options] = mocks.successToast.mock.calls[0] as [string, { action: { label: string; onClick: () => void } }];
    expect(message).toBe('RSK-2026-001 marked complete.');
    expect(options.action.label).toBe('Undo');
    await act(async () => { options.action.onClick(); });
    expect(mocks.reopenTreatmentAction).toHaveBeenCalledWith({ riskId: 'risk-1', undo: true, base: { completedAt: '2026-11-30T01:00:00.000Z' } });
    await waitFor(() => expect(onUndone).toHaveBeenCalledWith(tracking));
  });
});

/* 20-REVIEW WT-06, WT-07, WT-08 and WT-23: stale values reach the panel, a failed send keeps its input, and focus returns. */
describe('the panel after a stale base, a failed send or a closed sheet', () => {
  const RETRYABLE = 'We couldn’t save that. Your input is kept. Try again.';
  const completion = { at: '2026-11-29T01:00:00.000Z', by: { documentId: 'jane', displayName: 'Jane Doe' }, part: 'treatment-owner' as const, statement: 'Change record CHG-12 closed.' };
  const completed: TrackingFacts = { ...tracking, progress: 'Complete', status: 'Complete', completion };

  it('takes the current facts from a stale reopen, so a retry sends the current base and the panel shows them (WT-06)', async () => {
    const newer = { ...completed, plan: 'A newer plan.', completion: { ...completion, at: '2026-11-30T02:00:00.000Z' } };
    mocks.reopenTreatmentAction
      .mockResolvedValueOnce({ ok: false, status: 409, reason: 'TREATMENT_CHANGED', current: newer })
      .mockResolvedValueOnce({ ok: true, data: { ...tracking, plan: 'A newer plan.' } });
    panel({ allowedActs: ['reopen-treatment'], tracking: completed });
    await userEvent.click(screen.getByRole('button', { name: 'Reopen treatment' }));
    fireEvent.change(await screen.findByLabelText('Reason for reopening'), { target: { value: 'The fix regressed.' } });
    await userEvent.click(within(screen.getByRole('form', { name: 'Reopen the treatment on RSK-2026-001' })).getByRole('button', { name: 'Reopen treatment' }));
    expect(await screen.findByText('RSK-2026-001 changed since you opened this')).toBeTruthy();
    expect(screen.getByText('A newer plan.')).toBeTruthy();
    expect((screen.getByLabelText('Reason for reopening') as HTMLTextAreaElement).value).toBe('The fix regressed.');
    await userEvent.click(within(screen.getByRole('form', { name: 'Reopen the treatment on RSK-2026-001' })).getByRole('button', { name: 'Reopen treatment' }));
    await waitFor(() => expect(mocks.reopenTreatmentAction).toHaveBeenCalledTimes(2));
    expect(mocks.reopenTreatmentAction.mock.calls[1]![0]).toMatchObject({ base: { completedAt: '2026-11-30T02:00:00.000Z' } });
  });

  it('reopens an earlier release stored Complete, which holds no completion record, when the server allows it (BT-03; D-07, D-10)', async () => {
    mocks.reopenTreatmentAction.mockResolvedValueOnce({ ok: true, data: { ...tracking, progress: 'In Progress', status: 'In Progress' } });
    panel({ allowedActs: ['reopen-treatment'], tracking: { ...tracking, progress: 'Complete', status: 'Complete', progressRecordedInCsrm: false, completion: null } });
    await userEvent.click(screen.getByRole('button', { name: 'Reopen treatment' }));
    fireEvent.change(await screen.findByLabelText('Reason for reopening'), { target: { value: 'Recorded complete before CSRM tracked it.' } });
    await userEvent.click(within(screen.getByRole('form', { name: 'Reopen the treatment on RSK-2026-001' })).getByRole('button', { name: 'Reopen treatment' }));
    await waitFor(() => expect(mocks.reopenTreatmentAction).toHaveBeenCalledTimes(1));
    expect(mocks.reopenTreatmentAction.mock.calls[0]![0]).toEqual({ riskId: 'risk-1', reason: 'Recorded complete before CSRM tracked it.', base: { completedAt: '1970-01-01T00:00:00.000Z' } });
  });

  it('takes the current facts from a stale completion into the panel (WT-06)', async () => {
    mocks.completeTreatmentAction.mockResolvedValue({ ok: false, status: 409, reason: 'TREATMENT_CHANGED', current: { ...tracking, plan: 'A newer plan.' } });
    panel();
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    fireEvent.change(await screen.findByLabelText('Evidence statement'), { target: { value: 'Tested.' } });
    await userEvent.click(within(screen.getByRole('form', { name: 'Mark RSK-2026-001 complete' })).getByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByText('RSK-2026-001 changed since you opened this')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel completion' }));
    expect(screen.getByText('A newer plan.')).toBeTruthy();
  });

  it('rolls progress back with Y1’s sentence when the send fails on the way (WT-07)', async () => {
    mocks.setTreatmentProgressAction.mockRejectedValue(new Error('network'));
    panel();
    await userEvent.click(screen.getByRole('radio', { name: 'In progress' }));
    expect(await screen.findByText(RETRYABLE)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Not started' }).getAttribute('aria-checked')).toBe('true');
  });

  it('keeps the evidence statement with Y1’s sentence when the completion fails on the way (WT-07)', async () => {
    mocks.completeTreatmentAction.mockRejectedValue(new Error('network'));
    panel();
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    fireEvent.change(await screen.findByLabelText('Evidence statement'), { target: { value: 'Tested.' } });
    await userEvent.click(within(screen.getByRole('form', { name: 'Mark RSK-2026-001 complete' })).getByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByText(RETRYABLE)).toBeTruthy();
    expect((screen.getByLabelText('Evidence statement') as HTMLTextAreaElement).value).toBe('Tested.');
  });

  it('says why an Undo of a completion failed, refused or lost on the way (WT-07)', async () => {
    mocks.completeTreatmentAction.mockResolvedValue({ ok: true, data: completed });
    mocks.reopenTreatmentAction.mockResolvedValueOnce({ ok: false, status: 409, reason: 'RISK_CLOSED' }).mockRejectedValueOnce(new Error('network'));
    panel();
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    fireEvent.change(await screen.findByLabelText('Evidence statement'), { target: { value: 'Tested.' } });
    await userEvent.click(within(screen.getByRole('form', { name: 'Mark RSK-2026-001 complete' })).getByRole('button', { name: 'Mark complete' }));
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalled());
    const [, options] = mocks.successToast.mock.calls[0] as [string, { action: { onClick: () => void } }];
    await act(async () => { options.action.onClick(); });
    expect(await screen.findByText('RSK-2026-001 was closed, so it can’t change. A Security Analyst can reopen it.')).toBeTruthy();
    await act(async () => { options.action.onClick(); });
    expect(await screen.findByText(RETRYABLE)).toBeTruthy();
  });

  it('keeps the reason with Y1’s sentence when a reopen fails on the way (WT-07)', async () => {
    mocks.reopenTreatmentAction.mockRejectedValue(new Error('network'));
    panel({ allowedActs: ['reopen-treatment'], tracking: completed });
    await userEvent.click(screen.getByRole('button', { name: 'Reopen treatment' }));
    fireEvent.change(await screen.findByLabelText('Reason for reopening'), { target: { value: 'The fix regressed.' } });
    await userEvent.click(within(screen.getByRole('form', { name: 'Reopen the treatment on RSK-2026-001' })).getByRole('button', { name: 'Reopen treatment' }));
    expect(await screen.findByText(RETRYABLE)).toBeTruthy();
    expect((screen.getByLabelText('Reason for reopening') as HTMLTextAreaElement).value).toBe('The fix regressed.');
  });

  it('opens a plan or date change without a person search, and returns focus to its action when the sheet closes (WT-23, WT-08)', async () => {
    panel({ allowedActs: ['change-plan'] });
    const action = screen.getByRole('button', { name: 'Change plan' });
    await userEvent.click(action);
    const dialog = await screen.findByRole('dialog', { name: 'Change the treatment plan for RSK-2026-001' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep current plan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change plan' })));
  });

  it('takes the current facts from a stale change into the panel, and keeps the input with Y1’s sentence when it fails on the way (WT-06, WT-07)', async () => {
    mocks.changeTreatmentAction.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ ok: false, status: 409, reason: 'TREATMENT_CHANGED', current: { ...tracking, plan: 'A plan someone else wrote.' } });
    panel({ allowedActs: ['change-plan'] });
    await userEvent.click(screen.getByRole('button', { name: 'Change plan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change the treatment plan for RSK-2026-001' });
    fireEvent.change(within(dialog).getByLabelText('New treatment plan'), { target: { value: 'My new plan.' } });
    fireEvent.change(within(dialog).getByLabelText('Reason for the change'), { target: { value: 'Scope changed.' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Change plan' }));
    expect(await within(dialog).findByText(RETRYABLE)).toBeTruthy();
    expect((within(dialog).getByLabelText('New treatment plan') as HTMLTextAreaElement).value).toBe('My new plan.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Change plan' }));
    expect(await within(dialog).findByText('RSK-2026-001 changed since you opened this')).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep current plan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('A plan someone else wrote.')).toBeTruthy();
  });
});

/*
 * 20-review WT-11 (20-UI-SPEC §4.2: `Evidence files (optional)`, X-19 inline; files upload on submit after the
 * completion, queued in X-20): where the viewer may add evidence, the completion takes files, sent once Strapi has
 * recorded the completion, each named with why when it isn't added. A completion that is refused sends none.
 */
describe('the completion’s evidence files (WT-11)', () => {
  const completed: TrackingFacts = { ...tracking, progress: 'Complete', status: 'Complete', completion: { at: '2026-11-30T01:00:00.000Z', by: { documentId: 'jane', displayName: 'Jane Doe' }, part: 'treatment-owner', statement: 'Tested.' } };
  const choose = (names: string[]) => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: names.map((name) => new File(['x'], name, { type: 'text/plain' })) } });
  };
  const openForm = async (overrides: Partial<TrackingPanelProps> = {}) => {
    panel(overrides);
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    await screen.findByRole('form', { name: 'Mark RSK-2026-001 complete' });
  };

  it('offers Evidence files (optional) only where the viewer may add evidence', async () => {
    await openForm({ evidenceRoom: 5 });
    expect(screen.getByText('Evidence files (optional)')).toBeTruthy();
    cleanup();
    await openForm();
    expect(screen.queryByText('Evidence files (optional)')).toBeNull();
  });

  it('marks the treatment complete, then sends each chosen file, and names one that wasn’t added and why', async () => {
    mocks.completeTreatmentAction.mockResolvedValue({ ok: true, data: completed });
    evidence.uploadEvidenceAction
      .mockResolvedValueOnce({ ok: true, data: { id: 'ev-1' } })
      .mockResolvedValueOnce({ ok: false, message: 'This file is larger than 25 MB.' });
    await openForm({ evidenceRoom: 5 });
    choose(['signed-run.txt', 'big.txt']);
    const queue = screen.getByRole('list', { name: 'Files being added' });
    expect(queue.textContent).toContain('signed-run.txt');
    expect(queue.textContent).toContain('big.txt');
    fireEvent.change(screen.getByLabelText('Evidence statement'), { target: { value: 'Tested.' } });
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    await waitFor(() => expect(evidence.uploadEvidenceAction).toHaveBeenCalledTimes(2));
    expect(mocks.completeTreatmentAction.mock.invocationCallOrder[0]).toBeLessThan(evidence.uploadEvidenceAction.mock.invocationCallOrder[0]!);
    const sent = evidence.uploadEvidenceAction.mock.calls.map(([form]) => [(form as FormData).get('riskId'), ((form as FormData).get('file') as File).name, (form as FormData).get('noteId')]);
    expect(sent).toEqual([['risk-1', 'signed-run.txt', null], ['risk-1', 'big.txt', null]]);
    expect(await screen.findByText(/Completed by Jane Doe/)).toBeTruthy();
    const refused = await screen.findByRole('alert');
    expect(refused.textContent).toContain('big.txt');
    expect(refused.textContent).toContain('This file is larger than 25 MB.');
    expect(refused.textContent).not.toContain('signed-run.txt');
  });

  it('sends no file when the completion is refused, and keeps the files chosen', async () => {
    mocks.completeTreatmentAction.mockResolvedValue({ ok: false, status: 409, reason: 'RISK_CLOSED' });
    await openForm({ evidenceRoom: 5 });
    choose(['signed-run.txt']);
    fireEvent.change(screen.getByLabelText('Evidence statement'), { target: { value: 'Tested.' } });
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(await screen.findByText('RSK-2026-001 was closed, so it can’t change. A Security Analyst can reopen it.')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Files being added' }).textContent).toContain('signed-run.txt');
    expect(evidence.uploadEvidenceAction).not.toHaveBeenCalled();
  });
});
