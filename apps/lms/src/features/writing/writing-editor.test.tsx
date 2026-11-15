import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('./writing-actions', () => ({ saveWritingDraft: vi.fn(), submitWriting: vi.fn() }));
import { saveWritingDraft, submitWriting } from './writing-actions';
import { WritingEditor } from './writing-editor';
import type { WritingOutcome } from './editor-state';
const homeworkId = 'h'.repeat(24), submissionId = 's'.repeat(24);
const writing = { homeworkId, documentId: submissionId, submissionText: 'Stored draft.', submissionStatus: 'DRAFT' as const };
const edit = (text: string) => fireEvent.change(screen.getByLabelText('Your writing', { exact: true }), { target: { value: text } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
beforeEach(() => vi.resetAllMocks());
describe('rendered draft lifecycle', () => {
  it('creates nothing on mount and prevents duplicate saves while retaining later edits', async () => {
    let resolve!: (value: WritingOutcome) => void;
    vi.mocked(saveWritingDraft).mockImplementation(() => new Promise(done => { resolve = done; }));
    render(<WritingEditor homeworkId={homeworkId} scope="scope" />);
    expect(saveWritingDraft).not.toHaveBeenCalled();
    edit('Sent text.'); save(); save();
    expect(saveWritingDraft).toHaveBeenCalledTimes(1);
    edit('Newer text.');
    await act(async () => resolve({ status: 'saved', writing: { ...writing, submissionText: 'Sent text.' } }));
    expect(screen.getByRole('status')).toHaveTextContent('Editing — changes not saved');
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('Newer text.');
    save();
    expect(saveWritingDraft).toHaveBeenLastCalledWith(expect.objectContaining({ submissionId, text: 'Newer text.' }));
    await act(async () => resolve({ status: 'saved', writing: { ...writing, submissionText: 'Newer text.' } }));
    expect(screen.getByRole('status')).toHaveTextContent('Draft saved');
  });
  it('retains failed text and gives an explicit retry', async () => {
    vi.mocked(saveWritingDraft).mockResolvedValue({ status: 'failed', message: 'Draft not saved. Your writing is still on this page. Try saving again before leaving.' });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('Retained.'); save();
    await screen.findByRole('button', { name: 'Retry draft save' });
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('Retained.');
    expect(screen.getByRole('status')).not.toHaveTextContent('Draft saved');
  });
  it('never repeats an uncertain create when the action response is lost', async () => {
    vi.mocked(saveWritingDraft).mockRejectedValueOnce(new Error('lost')).mockResolvedValueOnce({ status: 'recovery', candidates: [] });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" />);
    edit('Keep this.'); save();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry draft save' }));
    await waitFor(() => expect(saveWritingDraft).toHaveBeenCalledTimes(2));
    expect(saveWritingDraft).toHaveBeenLastCalledWith(expect.objectContaining({ recover: true }));
    expect(await screen.findByRole('link', { name: 'Reload homework to check drafts' })).toBeVisible();
  });
  it('requires an explicit choice when several drafts could be recovered', async () => {
    vi.mocked(saveWritingDraft).mockResolvedValue({ status: 'recovery', candidates: [submissionId, 't'.repeat(24)].map(documentId => ({ documentId, submissionStatus: 'DRAFT' })) });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" />);
    edit('Retained selection text.'); save();
    fireEvent.click(await screen.findByRole('button', { name: 'Use draft 2' }));
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('Retained selection text.');
    save();
    expect(saveWritingDraft).toHaveBeenLastCalledWith(expect.objectContaining({ submissionId: 't'.repeat(24), text: 'Retained selection text.' }));
  });
  it('requires confirmation, freezes text through flush and prevents duplicate submission', async () => {
    let resolve!: (value: WritingOutcome) => void;
    vi.mocked(saveWritingDraft).mockImplementation(() => new Promise(done => { resolve = done; }));
    vi.mocked(submitWriting).mockResolvedValue({ status: 'submitted', writing: { ...writing, submissionText: 'Latest.', submissionStatus: 'SUBMITTED' } });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('Latest.'); fireEvent.click(screen.getByRole('button', { name: 'Submit writing' }));
    expect(saveWritingDraft).not.toHaveBeenCalled();
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit writing' }));
    expect(screen.getByLabelText('Your writing', { exact: true })).toBeDisabled();
    expect(submitWriting).not.toHaveBeenCalled();
    await act(async () => resolve({ status: 'saved', writing: { ...writing, submissionText: 'Latest.' } }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Submitted$/));
    expect(submitWriting).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
  it('clears another session’s local writing and blocks writes after replacement', async () => {
    vi.mocked(saveWritingDraft).mockResolvedValue({ status: 'replaced', message: 'Your session changed. Reload before continuing.' });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('Private local writing.'); save();
    await waitFor(() => expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue(''));
    expect(screen.getByLabelText('Your writing', { exact: true })).toBeDisabled();
  });
  it('shows submitted server text read-only without creating or saving', () => {
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={{ ...writing, submissionStatus: 'SUBMITTED' }} />);
    expect(screen.getByRole('region', { name: 'Your submitted writing' })).toHaveTextContent(writing.submissionText);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument(); expect(saveWritingDraft).not.toHaveBeenCalled();
  });
  it('warns on unload only while edits are unacknowledged', () => {
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    const clean = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(clean); expect(clean.defaultPrevented).toBe(false);
    edit('Unsaved.'); const dirty = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(dirty); expect(dirty.defaultPrevented).toBe(true);
  });
});
