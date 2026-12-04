import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  uploadEvidenceAction: vi.fn(),
  setEvidenceRemovalAction: vi.fn(),
  downloadEvidenceAction: vi.fn(),
  successToast: vi.fn(),
}));
vi.mock('./evidence-actions', () => mocks);
vi.mock('@/components/ui/success-toast', () => ({ successToast: mocks.successToast }));

import { TimeZoneProvider } from '@/components/csrm/local-time';

import { EvidenceSection } from './evidence-section';
import type { TreatmentEvidence } from './evidence-service';

/* Phase 20 (20-17; D-18; 20-UI-SPEC §3.5). */
const file: TreatmentEvidence = {
  id: 'ev-1', fileName: 'change-record.pdf', fileType: 'pdf', byteSize: 2048, uploadedBy: { documentId: 'jane', displayName: 'Jane Doe' },
  uploaderPart: 'treatment-owner', uploadedAt: '2026-11-29T01:00:00.000Z', scanStatus: 'clean', removedAt: null, removedBy: null,
  progressNoteId: null, canRemove: true, canRestore: false,
};
const section = (props: Partial<Parameters<typeof EvidenceSection>[0]> = {}) => render(
  <TimeZoneProvider zone="UTC"><EvidenceSection accepting evidence={[]} remaining={20} riskId="risk-1" {...props} /></TimeZoneProvider>,
);

afterEach(() => {
  cleanup();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe('evidence', () => {
  it('reads the description, the empty state and the field', () => {
    section();
    expect(screen.getByText('Files that show the treatment’s progress or completion. Each file is checked for malware before anyone can download it.')).toBeTruthy();
    expect(screen.getByText('No evidence yet')).toBeTruthy();
    expect(screen.getByText('Add files such as test results, change records or screenshots.')).toBeTruthy();
    expect(screen.getByText('Add evidence')).toBeTruthy();
  });

  it('lists name, size, added by with part, added and note, with no AI column (D-18)', () => {
    section({ evidence: [file] });
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Name', 'Size', 'Added by', 'Added', 'Note', 'Actions']);
    expect(screen.queryByRole('columnheader', { name: /AI/ })).toBeNull();
    expect(screen.getByText('Jane Doe · Treatment owner')).toBeTruthy();
    expect(screen.getByText('Added directly')).toBeTruthy();
  });

  it('removes a file at once and toasts with Undo, which restores it', async () => {
    mocks.setEvidenceRemovalAction.mockResolvedValueOnce({ ok: true, data: { ...file, removedAt: '2026-11-30T01:00:00.000Z', canRemove: false, canRestore: true } });
    section({ evidence: [file] });
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(mocks.successToast).toHaveBeenCalledTimes(1));
    const [message, options] = mocks.successToast.mock.calls[0] as [string, { action: { label: string; onClick: () => void } }];
    expect(message).toBe('Removed change-record.pdf from the evidence.');
    expect(options.action.label).toBe('Undo');
    mocks.setEvidenceRemovalAction.mockResolvedValueOnce({ ok: true, data: file });
    await act(async () => { options.action.onClick(); });
    await waitFor(() => expect(mocks.setEvidenceRemovalAction).toHaveBeenLastCalledWith({ riskId: 'risk-1', evidenceId: 'ev-1', removed: false }));
  });

  it('after closure is read-only, with the lock line and no field', () => {
    section({ accepting: false, evidence: [file] });
    expect(screen.getByText('Evidence closed when this risk was closed. It stays here as part of the record.')).toBeTruthy();
    expect(screen.queryByText('Add evidence')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('shows a refused upload’s sentence', async () => {
    mocks.uploadEvidenceAction.mockResolvedValue({ ok: false, message: 'Evidence closed when this risk was closed, so this file can’t change.' });
    section();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).toBeTruthy();
    fireEvent.change(input as HTMLInputElement, { target: { files: [new File(['x'], 'proof.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText('Evidence closed when this risk was closed, so this file can’t change.')).toBeTruthy();
  });

  it('shows each file’s state from Phase 14’s mapping, and Download only for a clean, active file (WT-10; D-18)', () => {
    section({ evidence: [
      file,
      { ...file, id: 'ev-2', fileName: 'scan-pending.pdf', scanStatus: 'pending' },
      { ...file, id: 'ev-3', fileName: 'infected.pdf', scanStatus: 'blocked' },
      { ...file, id: 'ev-4', fileName: 'removed.pdf', removedAt: '2026-11-30T01:00:00.000Z', canRemove: false, canRestore: true },
    ] });
    expect(screen.getByRole('button', { name: 'change-record.pdf' })).toBeTruthy();
    for (const name of ['scan-pending.pdf', 'infected.pdf', 'removed.pdf']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
      expect(screen.getByText(name)).toBeTruthy();
    }
    expect(screen.getByText('Waiting for malware check')).toBeTruthy();
    expect(screen.getByText('It can be downloaded once it passes. Refresh the page later to see.')).toBeTruthy();
    expect(screen.getByText('Blocked')).toBeTruthy();
    expect(screen.getByText('Removed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy();
  });

  it('links a file to the note it came with', () => {
    section({ evidence: [{ ...file, progressNoteId: 'note-7' }] });
    expect(screen.getByRole('link', { name: 'Progress note' }).getAttribute('href')).toBe('#note-note-7');
  });

  it('sends every chosen file, says which were refused and why, and counts the room left (WT-10)', async () => {
    mocks.uploadEvidenceAction
      .mockResolvedValueOnce({ ok: false, message: 'This file is larger than 25 MB.' })
      .mockResolvedValueOnce({ ok: true, data: { ...file, id: 'ev-9', fileName: 'second.txt' } })
      .mockResolvedValueOnce({ ok: false, message: 'This kind of file can’t be added.' });
    section({ remaining: 5 });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;
    const chosen = ['first.txt', 'second.txt', 'third.txt'].map((name) => new File(['x'], name, { type: 'text/plain' }));
    fireEvent.change(input, { target: { files: chosen } });
    await waitFor(() => expect(mocks.uploadEvidenceAction).toHaveBeenCalledTimes(3));
    const refusals = await screen.findByRole('alert');
    expect(refusals.textContent).toContain('first.txt');
    expect(refusals.textContent).toContain('This file is larger than 25 MB.');
    expect(refusals.textContent).toContain('third.txt');
    expect(refusals.textContent).toContain('This kind of file can’t be added.');
    expect(refusals.textContent).not.toContain('second.txt');
    expect(screen.getByRole('button', { name: 'second.txt' })).toBeTruthy();
    expect(screen.getByText(/4 more can be added/)).toBeTruthy();
  });

  it('says Y1’s retryable sentence when an upload fails on the way (WT-07)', async () => {
    mocks.uploadEvidenceAction.mockRejectedValue(new Error('network'));
    section();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'proof.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText(/We couldn’t save that\. Your input is kept\. Try again\./)).toBeTruthy();
  });

  it('rolls a removal back with Y1’s retryable sentence when it fails on the way (WT-07)', async () => {
    mocks.setEvidenceRemovalAction.mockRejectedValue(new Error('network'));
    section({ evidence: [file] });
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('We couldn’t save that. Your input is kept. Try again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy();
  });

  it('shows the files the server now lists, such as those added with a note or a completion, once the page reads them again (WT-11)', () => {
    const { rerender } = section({ evidence: [file], remaining: 5 });
    const added = { ...file, id: 'ev-2', fileName: 'with-note.txt', progressNoteId: 'note-2' };
    rerender(<TimeZoneProvider zone="UTC"><EvidenceSection accepting evidence={[file, added]} remaining={4} riskId="risk-1" /></TimeZoneProvider>);
    expect(screen.getByRole('button', { name: 'with-note.txt' })).toBeTruthy();
    expect(screen.getByText(/4 more can be added/)).toBeTruthy();
  });
});
