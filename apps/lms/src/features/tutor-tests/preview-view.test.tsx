import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PreviewView } from './preview-view';
import { previewResponseSchema, previewGroups } from './tutor-test-schema';
import { loadPrivateFile } from '@/features/media/private-file-actions';
vi.mock('@/features/media/private-file-actions', () => ({ loadPrivateFile: vi.fn() }));
const testId = 't'.repeat(24), scope = 'b'.repeat(64), passageId = 'p'.repeat(24);
const question = (id = 'q'.repeat(24)) => ({ documentId: id, body: 'Private prompt \\(x^2\\) <script>window.secret=1</script> [unsafe](javascript:alert(1))', answerMode: 'SINGLE', options: [{ text: 'One', isCorrect: true }, { text: 'Two', isCorrect: false }], explanation: 'Private explanation' });
const preview = (questions: unknown[] = [question()], passages: unknown[] = []) => previewResponseSchema.parse({ data: { documentId: testId, testType: 'MODULE', deliveryMode: 'ONLINE', title: 'Scoped module test', questions, passages } }).data;
const create = vi.fn(() => 'blob:preview-image'), revoke = vi.fn();
beforeEach(() => {
  vi.resetAllMocks(); create.mockReturnValue('blob:preview-image');
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
  vi.mocked(loadPrivateFile).mockResolvedValue({ status: 'available', data: { bytes: new Uint8Array([1]), mime: 'image/png' } });
});
describe.each(['edbright', 'bproton'])('Tutor preview in %s', theme => {
  beforeEach(() => document.documentElement.dataset.theme = theme);
  it('renders grouped passages, stable question links, safe math and labelled answers without player controls', () => {
    const data = preview([{ ...question(), passage: { documentId: passageId } }, { ...question('r'.repeat(24)), passage: { documentId: passageId }, explanation: undefined }], [{ documentId: passageId, body: 'Shared passage' }]);
    render(<PreviewView testId={testId} scope={scope} outcome={{ status: 'available', data }} />);
    expect(screen.getAllByText('Shared passage')).toHaveLength(1);
    expect(previewGroups(data)).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Question 1' })).toHaveAttribute('href', `#preview-question-${'q'.repeat(24)}`);
    expect(screen.getByRole('heading', { name: 'Question 1' })).toHaveAttribute('tabindex', '-1');
    expect(screen.getAllByText('Correct answer')).toHaveLength(2);
    expect(screen.getByText('No explanation is available for this question.')).toBeVisible();
    expect(document.querySelector('math')).not.toBeNull();
    expect(document.querySelector('script, a[href^="javascript:"]')).toBeNull();
    expect(screen.queryByRole('timer')).toBeNull(); expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: /start|submit|save/i })).toBeNull();
    expect(loadPrivateFile).not.toHaveBeenCalled();
  });
  it.each(['loading', 'empty', 'unavailable', 'refused', 'not-found', 'expired', 'conflict', 'rate-limited'] as const)('names the %s state without retaining answers', status => {
    const outcome = status === 'empty' ? { status: 'available' as const, data: preview([]) } : status === 'unavailable' ? { status, reason: 'network' as const } : { status };
    render(<PreviewView testId={testId} outcome={outcome} />);
    expect(screen.queryByText('Private explanation')).toBeNull();
    if (status === 'loading') expect(screen.getByRole('status')).toHaveTextContent('Loading test preview');
    else if (status === 'empty') expect(screen.getByText(/^No questions are available in this test preview\./).closest('[data-slot="empty-state"]')).not.toBeNull();
    else expect(screen.getByRole('alert')).toBeVisible();
    if (status === 'expired') expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', `/sign-in?returnTo=${encodeURIComponent(`/tests/${testId}/preview`)}`);
  });
  it('withholds dependent content for a missing or empty required passage and preserves independent questions', () => {
    render(<PreviewView testId={testId} outcome={{ status: 'available', data: preview([{ ...question(), passage: { documentId: passageId } }, { ...question('r'.repeat(24)), body: 'Independent prompt', explanation: undefined }], [{ documentId: passageId }]) }} />);
    expect(screen.getByRole('alert')).toHaveTextContent("This question's required content is unavailable.");
    expect(screen.queryByText('Private explanation')).toBeNull(); expect(screen.getByText('Independent prompt')).toBeVisible();
  });
  it('does not infer correctness from absent or inconsistent flags', () => {
    render(<PreviewView testId={testId} outcome={{ status: 'available', data: preview([{ ...question(), options: [{ text: 'One' }, { text: 'Two', isCorrect: true }] }]) }} />);
    expect(screen.getByText('Correct answer unavailable')).toBeVisible(); expect(screen.queryByText('Correct answer')).toBeNull();
  });
  it('retains successful questions during media transport failure and retries only private bytes', async () => {
    vi.mocked(loadPrivateFile).mockResolvedValueOnce({ status: 'unavailable', reason: 'network' });
    render(<PreviewView testId={testId} scope={scope} outcome={{ status: 'available', data: preview([{ ...question(), images: [{ documentId: 'f'.repeat(24) }] }]) }} />);
    await screen.findByText(/^This image could not be loaded\./);
    expect(screen.getByText('Private explanation')).toBeVisible();
    expect(screen.getByRole('note')).toHaveTextContent('An accessible alternative is required');
    fireEvent.click(screen.getByRole('button', { name: 'Retry image' })); await screen.findByRole('img');
    expect(loadPrivateFile).toHaveBeenLastCalledWith({ fileId: 'f'.repeat(24), scope });
  });
  it.each(['refused', 'expired'] as const)('clears every answer on private media %s', async status => {
    let resolve!: (value: Awaited<ReturnType<typeof loadPrivateFile>>) => void;
    vi.mocked(loadPrivateFile).mockReturnValue(new Promise(done => { resolve = done; }));
    render(<PreviewView testId={testId} scope={scope} outcome={{ status: 'available', data: preview([{ ...question(), images: [{ documentId: 'f'.repeat(24) }] }]) }} />);
    await waitFor(() => expect(loadPrivateFile).toHaveBeenCalled());
    expect(screen.getByText('Private explanation')).toBeVisible();
    await act(async () => resolve({ status }));
    expect(screen.queryByText('Private explanation')).toBeNull(); expect(screen.queryByText('Scoped module test')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('Return to your classes');
  });
  it('clears an admitted answer key on session loss and on an explicit refusal reread', async () => {
    const view = render(<PreviewView testId={testId} scope={scope} outcome={{ status: 'available', data: preview() }} />);
    fireEvent(window, new StorageEvent('storage', { key: 'authjs.session' }));
    expect(screen.queryByText('Private explanation')).toBeNull();
    view.rerender(<PreviewView testId={testId} outcome={{ status: 'refused' }} />);
    expect(within(screen.getByRole('region', { name: 'Test preview' })).queryByText('Correct answer')).toBeNull();
  });
});
