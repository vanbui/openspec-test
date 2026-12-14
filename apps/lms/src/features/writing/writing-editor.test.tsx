import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
    expect(screen.getByRole('status')).toHaveTextContent('Unsaved changes');
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('Newer text.');
    save();
    expect(saveWritingDraft).toHaveBeenLastCalledWith(expect.objectContaining({ submissionId, text: 'Newer text.' }));
    await act(async () => resolve({ status: 'saved', writing: { ...writing, submissionText: 'Newer text.' } }));
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
  });
  it('retains failed text and gives an explicit retry', async () => {
    vi.mocked(saveWritingDraft).mockResolvedValue({ status: 'failed', message: 'Draft not saved. Your writing is still on this page. Try saving again before leaving.' });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('Retained.'); save();
    await screen.findByRole('button', { name: 'Retry save' });
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('Retained.');
    expect(screen.getByRole('status')).not.toHaveTextContent(/^Saved$/);
  });
  it('never repeats an uncertain create when the action response is lost', async () => {
    vi.mocked(saveWritingDraft).mockRejectedValueOnce(new Error('lost')).mockResolvedValueOnce({ status: 'recovery', candidates: [] });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" />);
    edit('Keep this.'); save();
    fireEvent.click(await screen.findByRole('button', { name: 'Retry save' }));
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

describe('autosave (STU-10)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
  it('saves one second after typing stops, and only the acknowledged current text reads Saved', async () => {
    let resolve!: (value: WritingOutcome) => void;
    vi.mocked(saveWritingDraft).mockImplementation(() => new Promise(done => { resolve = done; }));
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('First.');
    act(() => { vi.advanceTimersByTime(999); });
    expect(saveWritingDraft).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/^Unsaved changes$/);
    act(() => { vi.advanceTimersByTime(1); });
    expect(saveWritingDraft).toHaveBeenCalledWith(expect.objectContaining({ submissionId, text: 'First.' }));
    expect(screen.getByRole('status')).toHaveTextContent(/^Saving…$/);
    edit('First. Second.');
    await act(async () => resolve({ status: 'saved', writing: { ...writing, submissionText: 'First.' } }));
    expect(screen.getByRole('status')).not.toHaveTextContent(/^Saved$/);
    // The newer edit saves after the running request, without another keystroke.
    await settle();
    act(() => { vi.advanceTimersByTime(1000); });
    await settle();
    expect(saveWritingDraft).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'First. Second.' }));
    await act(async () => resolve({ status: 'saved', writing: { ...writing, submissionText: 'First. Second.' } }));
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
  });
  it('saves within five seconds while typing continues', () => {
    vi.mocked(saveWritingDraft).mockImplementation(() => new Promise(() => {}));
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    for (let i = 0; i < 10; i++) { edit(`Typing ${i}`); act(() => { vi.advanceTimersByTime(600); }); }
    expect(saveWritingDraft).toHaveBeenCalledTimes(1);
    expect(saveWritingDraft).toHaveBeenCalledWith(expect.objectContaining({ text: 'Typing 8' }));
  });
  it('never creates a submission for an opened empty editor, but saves an edit back to empty on a draft', () => {
    vi.mocked(saveWritingDraft).mockImplementation(() => new Promise(() => {}));
    const view = render(<WritingEditor homeworkId={homeworkId} scope="scope" />);
    act(() => { vi.advanceTimersByTime(6000); });
    edit('x'); edit('');
    act(() => { vi.advanceTimersByTime(6000); });
    expect(saveWritingDraft).not.toHaveBeenCalled();
    view.unmount();
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(saveWritingDraft).toHaveBeenCalledWith(expect.objectContaining({ submissionId, text: '' }));
  });
  it('stops automatic saving after a failure until the Student retries', async () => {
    vi.mocked(saveWritingDraft).mockResolvedValue({ status: 'failed', message: 'not saved' });
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('One.');
    act(() => { vi.advanceTimersByTime(1000); });
    await settle();
    expect(screen.getByRole('status')).toHaveTextContent("We couldn't save your writing. Try again.");
    edit('One. Two.');
    act(() => { vi.advanceTimersByTime(6000); });
    expect(saveWritingDraft).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('One. Two.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    expect(saveWritingDraft).toHaveBeenCalledTimes(2);
  });
  it('does not save after it unmounts', () => {
    const view = render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    edit('Pending.'); view.unmount();
    act(() => { vi.advanceTimersByTime(6000); });
    expect(saveWritingDraft).not.toHaveBeenCalled();
  });
});

describe('leaving with unsaved writing (STU-10)', () => {
  const outside = () => {
    const link = document.createElement('a'); link.href = '/homework'; link.textContent = 'Homework'; document.body.append(link);
    return link;
  };
  const click = (link: HTMLElement) => { const event = new MouseEvent('click', { bubbles: true, cancelable: true }); act(() => { link.dispatchEvent(event); }); return event; };
  it('asks before a link leaves, and Keep writing stays', () => {
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    const link = outside();
    expect(click(link).defaultPrevented).toBe(false);
    edit('Unsaved words.');
    expect(click(link).defaultPrevented).toBe(true);
    const dialog = screen.getByRole('alertdialog', { name: 'Leave your writing?' });
    expect(within(dialog).getByRole('button', { name: 'Keep writing' })).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep writing' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('Unsaved words.');
    link.remove();
  });
  it('Save and leave waits for the acknowledgement; a failed save keeps the Student here', async () => {
    const assign = vi.fn();
    const real = window.location;
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...real, assign, href: real.href, origin: real.origin, pathname: real.pathname, search: real.search } as Location);
    let resolve!: (value: WritingOutcome) => void;
    vi.mocked(saveWritingDraft).mockImplementation(() => new Promise(done => { resolve = done; }));
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    const link = outside();
    edit('Leave me saved.');
    click(link);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Save and leave' }));
    await waitFor(() => expect(saveWritingDraft).toHaveBeenCalledWith(expect.objectContaining({ text: 'Leave me saved.' })));
    expect(assign).not.toHaveBeenCalled();
    await act(async () => resolve({ status: 'failed', message: 'not saved' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Your writing', { exact: true })).toHaveValue('Leave me saved.');
    click(link);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Save and leave' }));
    await waitFor(() => expect(saveWritingDraft).toHaveBeenCalledTimes(2));
    await act(async () => resolve({ status: 'saved', writing: { ...writing, submissionText: 'Leave me saved.' } }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(new URL('/homework', real.href).href));
    link.remove();
  });
  it('holds a sign-out form until the Student chooses to leave', () => {
    render(<WritingEditor homeworkId={homeworkId} scope="scope" initial={writing} />);
    const form = document.createElement('form'); const button = document.createElement('button'); button.type = 'submit'; form.append(button); document.body.append(form);
    const requestSubmit = vi.spyOn(form, 'requestSubmit').mockImplementation(() => {});
    edit('Unsaved.');
    const event = new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: button }); act(() => { form.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Leave without saving' }));
    expect(requestSubmit).toHaveBeenCalledWith(button);
    form.remove();
  });
});
