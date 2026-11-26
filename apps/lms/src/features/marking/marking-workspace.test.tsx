import { viewport } from './marking-layout-test-utils';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarkingWorkspace } from './marking-workspace';
import { readMarking, saveMarking, readMarkingControls, publishMarking, resetMarking, reauthorizeMarking, requestMarkingFeedback, readMarkingFeedbackStatus } from './marking-actions';
import type { TutorMarking } from './marking-schema';
import type { MarkingOutcome } from './marking-state';
vi.mock('./marking-actions', () => ({ saveMarking: vi.fn(), readMarking: vi.fn(), readMarkingControls: vi.fn(), publishMarking: vi.fn(), resetMarking: vi.fn(), reauthorizeMarking: vi.fn(), requestMarkingFeedback: vi.fn(), readMarkingFeedbackStatus: vi.fn() }));
vi.mock('@/features/media/private-image', () => ({ PrivateImage: () => <p>Private prompt image</p> }));
const criterionId = 'c'.repeat(24);
const row: TutorMarking = { documentId: 's'.repeat(24), submissionText: '<script>private essay</script>', submissionStatus: 'SUBMITTED', updatedAt: '2026-11-13T01:00:00.000Z', student: { documentId: 'p'.repeat(24), displayName: 'Synthetic Student' }, writingHomework: { documentId: 'h'.repeat(24), title: 'Story', promptText: 'Private prompt', criteria: [{ documentId: criterionId, name: 'Ideas', description: 'Develop an idea', tiers: [{ points: 0, description: 'Beginning' }, { points: 2, description: 'Clear ideas' }] }] } };
function open(canSave = true) { return render(<MarkingWorkspace initial={row} scope="scope" canSave={canSave} prompt={<p>Private prompt</p>} />); }
function feedback(value: string) { fireEvent.change(screen.getByRole('textbox', { name: 'Feedback for Student' }), { target: { value } }); }
const ack = (text: string): TutorMarking => ({ ...row, tutorFeedback: text, tutorCorrection: '', tutorRubric: [], updatedAt: '2026-11-13T01:00:01.000Z', markedAt: '2026-11-13T01:00:01.000Z' });
beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.resetAllMocks(); vi.mocked(readMarkingControls).mockResolvedValue({ status: 'available', data: { publish: true, reset: true, suggest: true } });
  vi.mocked(readMarkingFeedbackStatus).mockResolvedValue({ status: 'available', data: null }); });
describe('manual marking workspace', () => {
  it('has immutable escaped essay, prompt, labelled editors and RadioGroup tier rows with no default selection', () => {
    const { container } = open();
    expect(screen.getByText(row.submissionText)).toBeVisible(); expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('Private prompt')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Corrected writing for Student' })).toBeVisible();
    expect(screen.getByRole('group', { name: 'Ideas' })).toBeVisible();
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Ideas' })).toHaveAccessibleDescription('Develop an idea');
    expect(screen.getByText('Subtotal: 0 points · 0 of 1 criteria selected')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'AI suggestions' })).toBeVisible();
    expect(screen.getByText('Suggestions are advisory. Review and adopt them before saving. Only publishing releases your marking.')).toBeVisible();
    // Opening the workspace reads status at most; it never requests suggestions.
    expect(requestMarkingFeedback).not.toHaveBeenCalled();
  });
  it('serializes save, keeps mounted focused editor and later typing, then sends the acknowledged revision', async () => {
    let resolve!: (value: MarkingOutcome) => void;
    vi.mocked(saveMarking).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    open(); feedback('Sent');
    const editor = screen.getByRole('textbox', { name: 'Feedback for Student' }); editor.focus();
    fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    fireEvent.submit(screen.getByRole('form', { name: 'Reviewed marking' }));
    expect(saveMarking).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Saving marking…' })).toBeDisabled();
    feedback('Later typing');
    await act(async () => resolve({ status: 'available', data: ack('Sent') }));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toBe(editor);
    expect(editor).toHaveFocus(); expect(editor).toHaveValue('Later typing');
    expect(screen.getByText('Not published · Changes not saved')).toBeVisible();
    expect(screen.getByText('Unsaved changes. Save before closing or reloading.')).toBeVisible();
    vi.mocked(saveMarking).mockResolvedValue({ status: 'available', data: { ...ack('Later typing'), updatedAt: '2026-11-13T01:00:02.000Z' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    await waitFor(() => expect(screen.getByText('Not published · Marking saved')).toBeVisible());
    expect(screen.queryByText('Unsaved changes. Save before closing or reloading.')).not.toBeInTheDocument();
    expect(saveMarking).toHaveBeenLastCalledWith(expect.objectContaining({ expectedUpdatedAt: ack('Sent').updatedAt, tutorFeedback: 'Later typing' }));
  });
  it('derives an exact zero score and saves it without an arbitrary score input', async () => {
    vi.mocked(saveMarking).mockResolvedValue({ status: 'available', data: { ...ack(''), tutorRubric: [{ criterionId, points: 0 }], finalScore: 0 } });
    open(); fireEvent.click(screen.getByRole('radio', { name: /Beginning/ }));
    expect(screen.getByText('Final score: 0 points')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    await waitFor(() => expect(screen.getByText('Ready to review and publish')).toBeVisible());
    expect(saveMarking).toHaveBeenCalledWith(expect.objectContaining({ finalScore: 0 }));
  });
  it('retains over-limit pasted text and blocks saving without truncation', () => {
    open(); feedback('x'.repeat(100001));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('x'.repeat(100001));
    expect(screen.getByText('100,001 of 100,000 characters')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save marking' })).toBeDisabled();
    expect(saveMarking).not.toHaveBeenCalled();
  });
  it.each([{ status: 'unavailable', reason: 'malformed' }, { status: 'conflict' }] as const)('retains drafts on $status and compares without overwriting', async outcome => {
    vi.mocked(saveMarking).mockResolvedValue(outcome);
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: ack('Other tutor') });
    open(); feedback('My draft'); fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    await screen.findByRole('alert'); expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('My draft');
    fireEvent.click(screen.getByRole('button', { name: 'Compare latest marking' }));
    const comparison = await screen.findByRole('region', { name: 'Latest marking comparison' });
    expect(within(comparison).getByText('Other tutor')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('My draft');
    fireEvent.click(screen.getByRole('button', { name: 'Reapply my marking' }));
    expect(screen.getByText('Not published · Changes not saved')).toBeVisible();
    expect(saveMarking).toHaveBeenCalledTimes(1);
  });
  it.each(['refused', 'expired'] as const)('masks protected content on %s and retains only local recovery', async status => {
    vi.mocked(saveMarking).mockResolvedValue({ status }); open(); feedback('Retained locally');
    fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    const recovery = await screen.findByRole('region', { name: 'Unsaved marking recovery' });
    expect(within(recovery).getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Retained locally');
    expect(screen.queryByText(row.submissionText)).not.toBeInTheDocument(); expect(screen.queryByText('Private prompt')).not.toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    const bar = screen.getByRole('region', { name: 'Marking actions' });
    expect(within(bar).getByRole('button', { name: 'Save marking' })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: 'Reset marking' })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: 'Review and publish' })).toHaveAccessibleDescription('Sign in again or restore access before publishing.');
    expect(bar).not.toHaveTextContent('Synthetic Student');
    // Save cannot run after access loss, so the warning points at copying instead.
    expect(within(bar).getByText('Unsaved changes. Copy them before closing or reloading.')).toBeVisible();
    expect(within(bar).queryByText('Unsaved changes. Save before closing or reloading.')).not.toBeInTheDocument();
    expectBlockedPublish();
  });
  it('reads "checking" until publishing capability settles, then the settled reason; never opens review meanwhile', async () => {
    let settle!: (value: Awaited<ReturnType<typeof readMarkingControls>>) => void;
    vi.mocked(readMarkingControls).mockImplementationOnce(() => new Promise(r => { settle = r; }));
    open();
    const publish = screen.getByRole('button', { name: 'Review and publish' });
    expect(publish).toHaveAttribute('aria-disabled', 'true');
    expect(publish).toHaveAccessibleDescription('Checking publishing access…');
    fireEvent.click(publish);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await act(async () => settle({ status: 'available', data: { publish: false, reset: false, suggest: false } }));
    expect(publish).toHaveAccessibleDescription('Publishing is not available to you.');
  });
  it('settles to "not available" when the capability read fails', async () => {
    vi.mocked(readMarkingControls).mockRejectedValueOnce(new Error('offline'));
    open();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Review and publish' })).toHaveAccessibleDescription('Publishing is not available to you.'));
  });
  it('guards departure and keeps the draft when choosing Keep editing', async () => {
    const { container } = open(); feedback('Unsaved');
    const back = screen.getByRole('link', { name: 'Marking' });
    expect(container.querySelector('[data-slot="page-header"]')).toContainElement(back);
    expect(back).toHaveAttribute('href', '/marking');
    fireEvent.click(back);
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Unsaved');
    await waitFor(() => expect(back).toHaveFocus());
  });
  it('reconciles an uncertain acknowledgement to the sent snapshot while preserving later typing', async () => {
    vi.mocked(saveMarking).mockResolvedValue({ status: 'unavailable', reason: 'network' });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: ack('Sent') });
    open(); feedback('Sent'); fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    feedback('Later'); await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Compare latest marking' }));
    await waitFor(() => expect(screen.getByText('Not published · Changes not saved')).toBeVisible());
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Later');
    expect(screen.getByRole('button', { name: 'Save marking' })).toBeEnabled();
    expect(saveMarking).toHaveBeenCalledTimes(1);
  });
  it('prevents reapplying a draft onto changed context or published server state', async () => {
    vi.mocked(saveMarking).mockResolvedValue({ status: 'conflict' });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: { ...ack('Other'), published: true, releasedAt: ack('Other').markedAt! } });
    open(); feedback('My draft'); fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    await screen.findByRole('alert'); fireEvent.click(screen.getByRole('button', { name: 'Compare latest marking' }));
    expect(await screen.findByRole('button', { name: 'Reapply my marking' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('My draft');
  });
  it('enforces read-only save capability', () => {
    open(false); expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Save marking' })).toBeDisabled();
  });
});

const complete: TutorMarking = { ...ack('Saved feedback'), writingHomework: row.writingHomework, tutorRubric: [{ criterionId, points: 0 }], finalScore: 0 };
const published: TutorMarking = { ...complete, published: true, releasedAt: '2026-11-13T01:00:02.000Z', updatedAt: '2026-11-13T01:00:02.000Z' };
const reset: TutorMarking = { ...row, published: false, updatedAt: '2026-11-13T01:00:03.000Z' };
function openComplete(initial = complete) { return render(<MarkingWorkspace initial={initial} scope="scope" canSave prompt={<p>Private prompt</p>} />); }
function expectBlockedPublish() {
  const button = screen.getByRole('button', { name: 'Review and publish' });
  const calls = vi.mocked(publishMarking).mock.calls.length;
  expect(button).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(button);
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(publishMarking).toHaveBeenCalledTimes(calls);
}
async function reviewPublish() { await waitFor(() => expect(screen.getByRole('button', { name: 'Review and publish' })).toHaveAttribute('aria-disabled', 'false')); fireEvent.click(screen.getByRole('button', { name: 'Review and publish' })); }
async function confirmReset() {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Reset marking' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Reset marking' }));
  const dialog = screen.getByRole('alertdialog');
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Keep marking' })).toHaveFocus());
  fireEvent.click(within(dialog).getByRole('button', { name: 'Reset marking' }));
}
describe('confirmed manual lifecycle', () => {
  it.each(['pointer', 'Enter', 'Space', 'programmatic'] as const)('opens no review and makes no action call for blocked %s activation', async mode => {
    const user = userEvent.setup();
    openComplete();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Review and publish' })).toHaveAttribute('aria-disabled', 'false'));
    feedback('Unsaved');
    const publish = screen.getByRole('button', { name: 'Review and publish' });
    expect(publish).toHaveAccessibleDescription('Save marking before publishing.');
    publish.focus();
    expect(publish).toHaveFocus();
    if (mode === 'pointer') await user.click(publish);
    else if (mode === 'programmatic') fireEvent.click(publish);
    else await user.keyboard(mode === 'Enter' ? '{Enter}' : ' ');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(publishMarking).not.toHaveBeenCalled();
    expect(saveMarking).not.toHaveBeenCalled();
    expect(resetMarking).not.toHaveBeenCalled();
  });
  it('blocks an acknowledged incomplete rubric before opening review', async () => {
    openComplete(ack('Saved incomplete feedback'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Review and publish' })).toHaveAccessibleDescription('Choose one tier for each criterion, then save marking.'));
    expectBlockedPublish();
  });
  it('rechecks current readiness when the draft changes after opening review', async () => {
    openComplete();
    await reviewPublish();
    const dialog = screen.getByRole('alertdialog');
    // Simulate an already queued editor event arriving after the review opened.
    fireEvent.change(screen.getByLabelText('Feedback for Student'), { target: { value: 'Later queued edit' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish marking' }));
    expect(publishMarking).not.toHaveBeenCalled();
    expect(saveMarking).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Saved feedback')).toBeVisible();
  });
  it('requires a separate persisted review, accepts zero, serializes publish and makes released fields read-only', async () => {
    let resolve!: (value: MarkingOutcome) => void;
    vi.mocked(publishMarking).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    openComplete(); await reviewPublish();
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('Saved feedback')).toBeVisible();
    expect(within(dialog).getByText('Final score: 0 points')).toBeVisible();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Keep reviewing' })).toHaveFocus());
    expect(publishMarking).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish marking' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish marking' }));
    expect(publishMarking).toHaveBeenCalledTimes(1);
    expect(resetMarking).not.toHaveBeenCalled();
    await act(async () => resolve({ status: 'available', data: published }));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly');
    expectBlockedPublish();
    expect(screen.getByRole('button', { name: 'Reset marking' })).toBeEnabled();
    expect(publishMarking).toHaveBeenCalledWith({ submissionId: row.documentId, scope: 'scope', expectedUpdatedAt: complete.updatedAt });
  });
  it('blocks publishing dirty and incomplete drafts', async () => {
    openComplete(); await waitFor(() => expect(readMarkingControls).toHaveBeenCalled()); feedback('Unsaved');
    expectBlockedPublish();
    expect(screen.getByText('Save marking before publishing.')).toBeVisible();
    expect(publishMarking).not.toHaveBeenCalled();
  });
  it.each(['response', 'throw'] as const)('reconciles an ambiguous publish %s without a second mutation', async mode => {
    if (mode === 'throw') vi.mocked(publishMarking).mockRejectedValue(new Error('Lost response'));
    else vi.mocked(publishMarking).mockResolvedValue({ status: 'unavailable', reason: 'network' });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: published });
    openComplete(); await reviewPublish(); fireEvent.click(screen.getByRole('button', { name: 'Publish marking' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(readMarking).toHaveBeenCalledTimes(1); expect(publishMarking).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly');
  });
  it('keeps publication unconfirmed when reread fails and only allows another status check', async () => {
    vi.mocked(publishMarking).mockResolvedValue({ status: 'unavailable', reason: 'network' });
    vi.mocked(readMarking).mockResolvedValue({ status: 'unavailable', reason: 'network' });
    openComplete(); await reviewPublish(); fireEvent.click(screen.getByRole('button', { name: 'Publish marking' }));
    expect(await screen.findByRole('button', { name: 'Check publication status' })).toBeVisible();
    expect(within(screen.getByRole('alert')).getByText('Publish not confirmed. Check publication status before trying again.')).toBeVisible();
    expectBlockedPublish();
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: published });
    fireEvent.click(screen.getByRole('button', { name: 'Check publication status' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Check publication status' })).not.toBeInTheDocument());
    expect(publishMarking).toHaveBeenCalledTimes(1);
  });
  it('retains unsaved values until reset acknowledgement, then clears marking and keeps the submitted essay', async () => {
    let resolve!: (value: MarkingOutcome) => void;
    vi.mocked(resetMarking).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    openComplete(); feedback('Unsaved before reset');
    const save = screen.getByRole('button', { name: 'Save marking' });
    await confirmReset();
    expect(screen.getByLabelText('Feedback for Student')).toHaveValue('Unsaved before reset');
    expect(save).toBeDisabled();
    await act(async () => resolve({ status: 'available', data: reset }));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('');
    expect(screen.getByText(row.submissionText)).toBeVisible();
    expect(screen.getByText('Marking reset. The essay remains submitted.')).toBeVisible();
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument();
    expect(resetMarking).toHaveBeenCalledTimes(1);
  });
  it('preserves drafts on stale reset and permits confirmed latest after publish, with reapply disabled', async () => {
    vi.mocked(resetMarking).mockResolvedValue({ status: 'conflict' });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: published });
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    openComplete(); feedback('Keep me'); await confirmReset(); await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Compare latest marking' }));
    expect(await screen.findByRole('button', { name: 'Reapply my marking' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Use latest marking' }));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Keep me');
    vi.mocked(window.confirm).mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Use latest marking' }));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Saved feedback');
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly');
  });
  it('reconciles ambiguous reset once without replaying a write', async () => {
    vi.mocked(resetMarking).mockResolvedValue({ status: 'unavailable', reason: 'network' });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: reset });
    openComplete(published); await confirmReset();
    expect(await screen.findByText('Marking reset. The essay remains submitted.')).toBeVisible();
    expect(resetMarking).toHaveBeenCalledTimes(1); expect(readMarking).toHaveBeenCalledTimes(1);
  });
  it('ignores a late save acknowledgement after access loss and requires fresh comparison', async () => {
    let resolve!: (value: MarkingOutcome) => void;
    vi.mocked(saveMarking).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    open(); feedback('Memory only'); fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    fireEvent(window, new StorageEvent('storage', { key: 'auth' }));
    await act(async () => resolve({ status: 'available', data: ack('Memory only') }));
    expect(screen.getByRole('region', { name: 'Unsaved marking recovery' })).toBeVisible();
    expect(screen.queryByText(row.submissionText)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Memory only');
    vi.mocked(reauthorizeMarking).mockResolvedValue({ status: 'available', data: { row: ack('Server'), scope: 'new-scope', controls: { publish: true, reset: true, suggest: true } } });
    fireEvent.click(screen.getByRole('button', { name: 'Reauthorize and compare marking' }));
    expect(await screen.findByRole('region', { name: 'Latest marking comparison' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Reapply my marking' })).toBeDisabled();
    expect(saveMarking).toHaveBeenCalledTimes(1);
  });
  it('offers user initiated copy and selectable fallback on clipboard refusal', async () => {
    vi.mocked(saveMarking).mockResolvedValue({ status: 'expired' });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) } });
    open(); feedback('Copy this'); fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy unsaved marking' }));
    expect(await screen.findByText('Copy unavailable. Select the text in the read-only fields below and copy it.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly');
    expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('target', '_blank');
  });
});

describe('departure and repeated reconciliation', () => {
  it('keeps edits through repeated conflicts without a write on reapply', async () => {
    vi.mocked(saveMarking).mockResolvedValue({ status: 'conflict' });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: ack('Other Tutor') });
    open(); feedback('Keep local');
    for (let attempt = 0; attempt < 2; attempt++) {
      fireEvent.click(screen.getByRole('button', { name: /Save marking|Retry marking save/ }));
      await screen.findByRole('alert');
      fireEvent.click(screen.getByRole('button', { name: 'Compare latest marking' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Reapply my marking' }));
      expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Keep local');
      expect(saveMarking).toHaveBeenCalledTimes(attempt + 1);
    }
  });
  it('stops Save marking and leave on failure and preserves the memory draft', async () => {
    vi.mocked(saveMarking).mockResolvedValue({ status: 'unavailable', reason: 'network' });
    open(); feedback('Departure memory'); fireEvent.click(screen.getByRole('link', { name: 'Marking' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus());
    fireEvent.click(screen.getByRole('button', { name: 'Save marking and leave' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save marking and leave' })).toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Departure memory');
    expect(saveMarking).toHaveBeenCalledTimes(1);
  });
  it('warns before unload and guards interceptable browser history navigation', async () => {
    const navigation = new EventTarget();
    Object.defineProperty(window, 'navigation', { configurable: true, value: navigation });
    const view = open(); feedback('History memory');
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload); expect(unload.defaultPrevented).toBe(true);
    const back = Object.assign(new Event('navigate', { cancelable: true }), { canIntercept: true, destination: { url: window.location.origin + '/marking' } });
    act(() => { navigation.dispatchEvent(back); });
    expect(back.defaultPrevented).toBe(true);
    expect(await screen.findByRole('button', { name: 'Keep editing' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('History memory');
    view.unmount(); Reflect.deleteProperty(window, 'navigation');
  });
});

describe('AI suggestions in the workspace', () => {
  const jobId = 'j'.repeat(24);
  const pending = { documentId: jobId, status: 'pending' as const, createdAt: '2026-11-14T01:00:00.000Z', completedAt: null };
  const completed = { ...pending, status: 'completed' as const, completedAt: '2026-11-14T01:00:05.000Z' };
  const withDrafts: TutorMarking = { ...row, updatedAt: '2026-11-14T01:00:05.000Z', aiDraftFeedback: 'Suggested feedback.', aiDraftCorrection: 'Suggested correction.',
    aiDraftRubric: [{ criterionId, points: 2 }] };
  it('requests explicitly, polls the safe status, confirms completion and adopts locally without saving', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      vi.mocked(requestMarkingFeedback).mockResolvedValue({ status: 'available', data: { job: pending, created: true } });
      vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: withDrafts });
      open();
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(readMarkingFeedbackStatus).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Request AI suggestions' }));
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(requestMarkingFeedback).toHaveBeenCalledWith({ submissionId: row.documentId, scope: 'scope' });
      expect(screen.getByText('AI suggestions queued')).toBeVisible();
      vi.mocked(readMarkingFeedbackStatus).mockResolvedValue({ status: 'available', data: completed });
      await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(screen.getByText('AI suggestions ready — review before adopting.')).toBeVisible();
      // Completion never replaces the editor by itself.
      expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('');
      fireEvent.click(screen.getByRole('button', { name: 'Adopt feedback into editor' }));
      expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Suggested feedback.');
      expect(screen.getByText('Suggestion adopted — changes not saved.')).toBeVisible();
      expect(screen.getByText('Not published · Changes not saved')).toBeVisible();
      expect(saveMarking).not.toHaveBeenCalled();
      expect(publishMarking).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Undo adoption' }));
      expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('');
      // The completed job no longer polls.
      const reads = vi.mocked(readMarkingFeedbackStatus).mock.calls.length;
      await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
      expect(vi.mocked(readMarkingFeedbackStatus).mock.calls.length).toBe(reads);
      expect(requestMarkingFeedback).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
  it('a new request moves only the advisory revision, so the next save sends the newer revision without conflict', async () => {
    const requested: TutorMarking = { ...row, updatedAt: '2026-11-14T01:00:01.000Z', aiRequestedAt: '2026-11-14T01:00:01.000Z' };
    vi.mocked(requestMarkingFeedback).mockResolvedValue({ status: 'available', data: { job: pending, created: true } });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: requested });
    vi.mocked(saveMarking).mockResolvedValue({ status: 'available', data: { ...requested, tutorFeedback: 'Mine', tutorCorrection: '', tutorRubric: [],
      updatedAt: '2026-11-14T01:00:02.000Z', markedAt: '2026-11-14T01:00:02.000Z' } });
    open();
    const button = await screen.findByRole('button', { name: 'Request AI suggestions' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(readMarking).toHaveBeenCalled());
    feedback('Mine');
    fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    await waitFor(() => expect(saveMarking).toHaveBeenCalled());
    expect(vi.mocked(saveMarking).mock.calls[0]![0]).toMatchObject({ expectedUpdatedAt: requested.updatedAt });
  });
  it('without the suggestion capability, no status is read and marking stays available', async () => {
    vi.mocked(readMarkingControls).mockResolvedValue({ status: 'available', data: { publish: true, reset: true, suggest: false } });
    open();
    await waitFor(() => expect(readMarkingControls).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(readMarkingFeedbackStatus).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Request AI suggestions' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).not.toHaveAttribute('readonly');
  });
  it('a request refused as unavailable keeps manual marking usable', async () => {
    vi.mocked(requestMarkingFeedback).mockResolvedValue({ status: 'unavailable', reason: 'service' });
    open();
    const button = await screen.findByRole('button', { name: 'Request AI suggestions' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByText('AI suggestions are unavailable. You can continue marking manually.')).toBeVisible();
    feedback('Manual work');
    expect(screen.getByRole('button', { name: 'Save marking' })).toBeEnabled();
  });
});


describe('responsive marking ownership and focus', () => {
  afterEach(() => vi.unstubAllGlobals());
  const tab = (name: 'Essay' | 'Marking' | 'AI') => fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false });
  it('keeps one essay, form, suggestion owner and bar with no layout requests during a delayed save', async () => {
    const resize = viewport(375);
    let settle!: (value: MarkingOutcome) => void;
    vi.mocked(saveMarking).mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }));
    const { container } = open();
    await waitFor(() => expect(readMarkingFeedbackStatus).toHaveBeenCalledTimes(1));
    const editor = screen.getByRole('textbox', { name: 'Feedback for Student' });
    const form = container.querySelector('form');
    const essay = container.querySelector('.lms-marking-essay');
    const suggestions = container.querySelector('#ai-suggestions-heading');
    const bar = screen.getByRole('region', { name: 'Marking actions' });
    feedback('Sent');
    fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    feedback('Later typing');
    tab('Essay'); tab('AI'); resize(1280); resize(1279);
    await act(async () => settle({ status: 'available', data: ack('Sent') }));
    expect(screen.getByText('Unsaved changes. Save before closing or reloading.')).toBeVisible();
    tab('Marking');
    expect(screen.getByRole('textbox', { name: 'Feedback for Student' })).toBe(editor);
    expect(editor).toHaveValue('Later typing');
    expect(container.querySelectorAll('form')).toHaveLength(1);
    expect(container.querySelector('form')).toBe(form);
    expect(container.querySelector('.lms-marking-essay')).toBe(essay);
    expect(container.querySelector('#ai-suggestions-heading')).toBe(suggestions);
    expect(screen.getByRole('region', { name: 'Marking actions' })).toBe(bar);
    expect(readMarkingControls).toHaveBeenCalledTimes(1);
    expect(readMarkingFeedbackStatus).toHaveBeenCalledTimes(1);
    expect(readMarking).not.toHaveBeenCalled();
    expect(requestMarkingFeedback).not.toHaveBeenCalled();
    expect(saveMarking).toHaveBeenCalledTimes(1);
    expect(publishMarking).not.toHaveBeenCalled();
    expect(resetMarking).not.toHaveBeenCalled();
  });
  it('reveals suggestions without requesting and routes length errors to the retained editor', async () => {
    viewport(375); open();
    const editor = screen.getByRole('textbox', { name: 'Feedback for Student' });
    expect(editor).toHaveAttribute('rows', '3');
    expect(editor).not.toHaveClass('min-h-64');
    feedback('x'.repeat(100001));
    expect(editor).toHaveAccessibleDescription(/100,001 of 100,000 characters.*Keep feedback/);
    const link = screen.getByRole('link', { name: 'Keep feedback to 100,000 characters or fewer before saving.' });
    fireEvent.click(screen.getByRole('button', { name: 'Show AI suggestions' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'AI suggestions' })).toHaveFocus());
    expect(screen.queryByRole('textbox')).toBeNull();
    // A queued validation destination must reveal Marking before focusing it.
    fireEvent.click(link);
    await waitFor(() => expect(editor).toHaveFocus());
    expect(screen.getByRole('tab', { name: 'Marking' })).toHaveAttribute('aria-selected', 'true');
    expect(editor).toHaveValue('x'.repeat(100001));
    expect(requestMarkingFeedback).not.toHaveBeenCalled();
    expect(saveMarking).not.toHaveBeenCalled();
    expect(publishMarking).not.toHaveBeenCalled();
  });
  it.each(['feedback', 'correction', 'rubric'] as const)('adopts %s only locally, reveals Marking and focuses its target after confirmation', async target => {
    viewport(375);
    const job = { documentId: 'j'.repeat(24), status: 'completed' as const, createdAt: '2026-11-14T01:00:00.000Z', completedAt: '2026-11-14T01:00:05.000Z' };
    vi.mocked(readMarkingFeedbackStatus).mockResolvedValue({ status: 'available', data: job });
    vi.mocked(readMarking).mockResolvedValue({ status: 'available', data: { ...row, updatedAt: job.completedAt, aiDraftFeedback: 'Suggested feedback.', aiDraftCorrection: 'Suggested correction.', aiDraftRubric: [{ criterionId, points: 2 }] } });
    const user = userEvent.setup();
    open();
    feedback('Existing feedback');
    fireEvent.change(screen.getByRole('textbox', { name: 'Corrected writing for Student' }), { target: { value: 'Existing correction' } });
    fireEvent.click(screen.getByRole('radio', { name: /Beginning/ }));
    const focusTarget = target === 'rubric' ? screen.getByRole('radio', { name: /Beginning/ }) : screen.getByRole('textbox', { name: target === 'feedback' ? 'Feedback for Student' : 'Corrected writing for Student' });
    tab('AI');
    const opener = await screen.findByRole('button', { name: target === 'rubric' ? 'Adopt rubric selections' : `Adopt ${target} into editor` });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: target === 'rubric' ? 'Keep current rubric selections' : `Keep current ${target}` }));
    await waitFor(() => expect(opener).toHaveFocus());
    expect(screen.getByRole('tab', { name: 'AI' })).toHaveAttribute('aria-selected', 'true');
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Replace with suggestion' }));
    await waitFor(() => expect(focusTarget).toHaveFocus());
    expect(screen.getByRole('tab', { name: 'Marking' })).toHaveAttribute('aria-selected', 'true');
    if (target === 'rubric') expect(screen.getByText('Final score: 2 points')).toBeVisible();
    else expect(focusTarget).toHaveValue(`Suggested ${target}.`);
    tab('AI');
    await user.click(screen.getByRole('button', { name: 'Undo adoption' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'AI suggestions' })).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Undo adoption' })).toBeNull();
    tab('Marking');
    if (target === 'rubric') expect(screen.getByText('Final score: 0 points')).toBeVisible();
    else expect(focusTarget).toHaveValue(target === 'feedback' ? 'Existing feedback' : 'Existing correction');
    expect(requestMarkingFeedback).not.toHaveBeenCalled();
    expect(saveMarking).not.toHaveBeenCalled();
    expect(publishMarking).not.toHaveBeenCalled();
  });
  it.each([['Essay', 'expired'], ['AI', 'refused']] as const)('masks all panels after a delayed save on %s returns %s', async (selected, status) => {
    const resize = viewport(375);
    let settle!: (value: MarkingOutcome) => void;
    vi.mocked(saveMarking).mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }));
    const { container } = open(); feedback('Local recovery');
    fireEvent.click(screen.getByRole('button', { name: 'Save marking' }));
    await waitFor(() => expect(readMarkingFeedbackStatus).toHaveBeenCalledTimes(1));
    tab(selected); resize(1280); resize(375);
    await act(async () => settle({ status }));
    expect(screen.getByRole('region', { name: 'Unsaved marking recovery' })).toBeVisible();
    expect(container.querySelectorAll('[data-marking-panel]')).toHaveLength(0);
    expect(screen.queryByText(row.submissionText)).toBeNull();
    expect(screen.queryByText('Private prompt')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(readMarkingFeedbackStatus).toHaveBeenCalledTimes(1);
    expect(requestMarkingFeedback).not.toHaveBeenCalled();
    expect(saveMarking).toHaveBeenCalledTimes(1);
    expect(publishMarking).not.toHaveBeenCalled();
  });
});
