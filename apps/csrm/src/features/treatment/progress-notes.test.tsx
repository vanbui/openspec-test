import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ addProgressNoteAction: vi.fn() }));
vi.mock('./treatment-actions', () => mocks);
const evidence = vi.hoisted(() => ({ uploadEvidenceAction: vi.fn(), setEvidenceRemovalAction: vi.fn(), downloadEvidenceAction: vi.fn() }));
vi.mock('./evidence-actions', () => evidence);
// The file chip's module holds 14's download action, which only a Server Component imports outside a build.
vi.mock('@/features/attachments/attachments-actions', () => ({ downloadAttachmentAction: vi.fn(), uploadAttachmentAction: vi.fn() }));
vi.mock('next/dynamic', async () => {
  const appDynamic = await import('next/dist/shared/lib/app-dynamic') as unknown as { default: { default?: unknown } | unknown };
  const loadable = appDynamic.default as { default?: unknown };
  return { default: loadable.default ?? loadable };
});

import { TimeZoneProvider } from '@/components/csrm/local-time';

import { ProgressNotes } from './progress-notes';
import type { ProgressNote } from './treatment-schema';

/* Phase 20 (20-17; D-11; X-16; 20-UI-SPEC §3.4, §15 Y1). */
const viewer = { documentId: '', displayName: null, part: 'treatment-owner' as const };
const note: ProgressNote = { id: 'note-1', text: 'Vendor booked for the change window.', author: { documentId: 'jane', displayName: 'Jane Doe' }, authorPart: 'treatment-owner', notedAt: '2026-11-29T01:00:00.000Z' };
const notes = (props: Partial<Parameters<typeof ProgressNotes>[0]> = {}) => render(
  <TimeZoneProvider zone="UTC"><ProgressNotes accepting notes={[]} riskId="risk-1" riskNumber="RSK-2026-001" viewer={viewer} {...props} /></TimeZoneProvider>,
);

afterEach(() => {
  cleanup();
  mocks.addProgressNoteAction.mockReset();
  evidence.uploadEvidenceAction.mockReset();
});

describe('progress notes', () => {
  it('reads the empty state and the composer’s copy', () => {
    notes();
    expect(screen.getByText('No progress notes yet')).toBeTruthy();
    expect(screen.getByText('Add a note when work on the treatment moves on.')).toBeTruthy();
    expect(screen.getByLabelText('Add a progress note')).toBeTruthy();
    expect(screen.getByText('Everyone who works on this risk can read progress notes. A note can’t be changed once added.')).toBeTruthy();
  });

  it('names each note’s author and part, and never offers to edit it', () => {
    notes({ notes: [note] });
    expect(screen.getByText(/Jane Doe · Treatment owner ·/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull();
  });

  it('adds a note at once with Ctrl+Enter, as the treatment owner', async () => {
    mocks.addProgressNoteAction.mockResolvedValue({ ok: true, data: { ...note, id: 'note-2', text: 'Tested in staging.' } });
    notes();
    const field = screen.getByLabelText('Add a progress note');
    fireEvent.change(field, { target: { value: 'Tested in staging.' } });
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    expect(screen.getByText('Tested in staging.')).toBeTruthy();
    expect(screen.getAllByText(/Treatment owner/).length).toBeGreaterThan(0);
    await waitFor(() => expect(mocks.addProgressNoteAction).toHaveBeenCalledWith({ riskId: 'risk-1', text: 'Tested in staging.' }));
  });

  it('rolls a refused note back with Y1’s copy, and keeps its text', async () => {
    mocks.addProgressNoteAction.mockResolvedValue({ ok: false, status: 409, reason: 'RISK_CLOSED' });
    notes();
    fireEvent.change(screen.getByLabelText('Add a progress note'), { target: { value: 'Too late.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(await screen.findByText('RSK-2026-001 was closed, so it can’t change. A Security Analyst can reopen it.')).toBeTruthy();
    expect((screen.getByLabelText('Add a progress note') as HTMLTextAreaElement).value).toBe('Too late.');
    expect(screen.getByText('No progress notes yet')).toBeTruthy();
  });

  it('after closure shows the lock line and no composer, and keeps the notes', () => {
    notes({ accepting: false, notes: [note] });
    expect(screen.getByText('Notes closed when this risk was closed.')).toBeTruthy();
    expect(screen.queryByLabelText('Add a progress note')).toBeNull();
    expect(screen.getByText('Vendor booked for the change window.')).toBeTruthy();
  });

  it('gives each note the anchor the evidence list links to (WT-10)', () => {
    notes({ notes: [note] });
    expect(document.getElementById('note-note-1')?.textContent).toContain('Vendor booked for the change window.');
  });

  it('rolls a note back with Y1’s retryable sentence, and keeps its text, when it fails on the way (WT-07)', async () => {
    mocks.addProgressNoteAction.mockRejectedValue(new Error('network'));
    notes();
    fireEvent.change(screen.getByLabelText('Add a progress note'), { target: { value: 'Tested in staging.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(await screen.findByText('We couldn’t save that. Your input is kept. Try again.')).toBeTruthy();
    expect((screen.getByLabelText('Add a progress note') as HTMLTextAreaElement).value).toBe('Tested in staging.');
    expect(screen.queryByText('Tested in staging.', { selector: 'p' })).toBeNull();
  });
});

/*
 * 20-review WT-11 (20-UI-SPEC §3.4: files through 14 §4.1's `Attach files`; 20-17's recorded decision): where the viewer
 * may add evidence, the composer attaches files to the note. Posting adds the note first, then sends each file with the
 * note's id, so the evidence list links each file to its note; a note that fails gives its files back.
 */
describe('progress notes with files (WT-11)', () => {
  const choose = async (names: string[]) => {
    const button = await screen.findByRole('button', { name: 'Attach files' });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;
    expect(button).toBeTruthy();
    fireEvent.change(input, { target: { files: names.map((name) => new File(['x'], name, { type: 'text/plain' })) } });
  };

  it('offers Attach files only where the viewer may add evidence', async () => {
    notes();
    expect(screen.queryByRole('button', { name: 'Attach files' })).toBeNull();
    cleanup();
    notes({ attach: { remaining: 5 } });
    expect(await screen.findByRole('button', { name: 'Attach files' })).toBeTruthy();
  });

  it('adds the note, then each file with the note’s id, and names a file that wasn’t added and why', async () => {
    mocks.addProgressNoteAction.mockResolvedValue({ ok: true, data: { ...note, id: 'note-2', text: 'Test results attached.' } });
    evidence.uploadEvidenceAction
      .mockResolvedValueOnce({ ok: true, data: { id: 'ev-1' } })
      .mockResolvedValueOnce({ ok: false, message: 'This file is larger than 25 MB.' });
    notes({ attach: { remaining: 5 } });
    await choose(['results.txt', 'big.txt']);
    const chips = screen.getByRole('list', { name: 'Files to add with this note' });
    expect(chips.textContent).toContain('results.txt');
    expect(chips.textContent).toContain('big.txt');
    expect(screen.getByText('Files are checked for malware, then added with your note.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Add a progress note'), { target: { value: 'Test results attached.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    await waitFor(() => expect(evidence.uploadEvidenceAction).toHaveBeenCalledTimes(2));
    expect(mocks.addProgressNoteAction).toHaveBeenCalledWith({ riskId: 'risk-1', text: 'Test results attached.' });
    const sent = evidence.uploadEvidenceAction.mock.calls.map(([form]) => [(form as FormData).get('riskId'), ((form as FormData).get('file') as File).name, (form as FormData).get('noteId')]);
    expect(sent).toEqual([['risk-1', 'results.txt', 'note-2'], ['risk-1', 'big.txt', 'note-2']]);
    const refused = await screen.findByRole('alert');
    expect(refused.textContent).toContain('big.txt');
    expect(refused.textContent).toContain('This file is larger than 25 MB.');
    expect(refused.textContent).not.toContain('results.txt');
    expect(screen.queryByRole('list', { name: 'Files to add with this note' })).toBeNull();
  });

  it('asks what the files are before adding a note with no text, and sends nothing', async () => {
    notes({ attach: { remaining: 5 } });
    await choose(['results.txt']);
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(await screen.findByText('Write a note to say what these files are.')).toBeTruthy();
    expect(mocks.addProgressNoteAction).not.toHaveBeenCalled();
    expect(evidence.uploadEvidenceAction).not.toHaveBeenCalled();
  });

  it('gives a refused note its files back with its text, and sends none', async () => {
    mocks.addProgressNoteAction.mockResolvedValue({ ok: false, status: 409, reason: 'RISK_CLOSED' });
    notes({ attach: { remaining: 5 } });
    await choose(['results.txt']);
    fireEvent.change(screen.getByLabelText('Add a progress note'), { target: { value: 'Too late.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(await screen.findByText('RSK-2026-001 was closed, so it can’t change. A Security Analyst can reopen it.')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Files to add with this note' }).textContent).toContain('results.txt');
    expect(evidence.uploadEvidenceAction).not.toHaveBeenCalled();
  });

  it('removes a chosen file from the list before the note is added', async () => {
    notes({ attach: { remaining: 5 } });
    await choose(['results.txt']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove results.txt from the list' }));
    expect(screen.queryByRole('list', { name: 'Files to add with this note' })).toBeNull();
  });
});
