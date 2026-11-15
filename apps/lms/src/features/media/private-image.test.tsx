import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrivateImage } from './private-image';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
vi.mock('./private-file-actions', () => ({ loadPrivateFile: vi.fn() }));
import { loadPrivateFile } from './private-file-actions';
import type { PrivateBytes } from './private-file-service';
import type { Result } from '@/features/shell/result';
const fileId = 'f'.repeat(24), scope = 'c'.repeat(64);
const bytes = (): Result<PrivateBytes> => ({ status: 'available', data: { bytes: new Uint8Array([1, 2, 3]), mime: 'image/png' } });
const create = vi.fn(() => 'blob:private-image'), revoke = vi.fn();
beforeEach(() => { vi.resetAllMocks(); create.mockReturnValue('blob:private-image'); Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create }); Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke }); vi.mocked(loadPrivateFile).mockResolvedValue(bytes()); });
afterEach(() => vi.useRealTimers());
describe('private image lifetime', () => {
  it('revokes bytes on unmount and replaces them on session scope change', async () => {
    const view = render(<PrivateImage fileId={fileId} scope={scope} />);
    await screen.findByRole('img');
    view.rerender(<PrivateImage fileId={fileId} scope={'d'.repeat(64)} />);
    await waitFor(() => expect(loadPrivateFile).toHaveBeenCalledTimes(2));
    expect(revoke).toHaveBeenCalledWith('blob:private-image');
    await screen.findByRole('img'); view.unmount(); expect(revoke).toHaveBeenCalledTimes(2);
  });
  it('cancels a pending handoff without creating a URL for a late response', async () => {
    let resolve!: (result: Result<PrivateBytes>) => void;
    vi.mocked(loadPrivateFile).mockReturnValue(new Promise(done => { resolve = done; }));
    render(<PrivateImage fileId={fileId} scope={scope} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel image loading' }));
    await act(async () => resolve(bytes())); expect(create).not.toHaveBeenCalled(); expect(screen.queryByRole('img')).toBeNull();
  });
  it.each(['refused', 'expired', 'not-found', 'malformed'] as const)('removes previously rendered sensitive content after %s', async status => {
    vi.mocked(loadPrivateFile).mockResolvedValue(status === 'malformed' ? { status: 'unavailable', reason: 'malformed' } : { status });
    render(<AnnouncementContent><h1>Private title</h1><p>Private body</p><PrivateImage fileId={fileId} scope={scope} /></AnnouncementContent>);
    await waitFor(() => expect(screen.queryByText('Private body')).toBeNull());
    expect(screen.queryByText('Private title')).toBeNull(); expect(screen.getByRole('alert')).toHaveTextContent('not available to you');
  });
  it('keeps safe text after a transport failure and lets the user retry', async () => {
    vi.mocked(loadPrivateFile).mockResolvedValueOnce({ status: 'unavailable', reason: 'network' });
    render(<AnnouncementContent><p>Safe body</p><PrivateImage fileId={fileId} scope={scope} /></AnnouncementContent>);
    await screen.findByText('This image could not be loaded.'); expect(screen.getByText('Safe body')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Retry image' })); await screen.findByRole('img');
  });
  it('revokes and removes title, body and image on session-change and page-hide signals', async () => {
    for (const signal of ['storage', 'pagehide']) {
      const view = render(<AnnouncementContent><p>Private body</p><PrivateImage fileId={fileId} scope={scope} /></AnnouncementContent>);
      await screen.findByRole('img');
      fireEvent(window, signal === 'storage' ? new StorageEvent('storage', { key: 'authjs.session' }) : new Event('pagehide'));
      expect(screen.queryByText('Private body')).toBeNull(); expect(screen.queryByRole('img')).toBeNull(); expect(revoke).toHaveBeenCalled(); view.unmount();
    }
  });
});

import { RequiredMedia, useRequiredMedia } from './required-media';
function ReadyControl() { const { ready } = useRequiredMedia(); return <button disabled={!ready}>Continue learning</button>; }
it('requires every image decode before enabling dependent work and clears content on malformed bytes', async () => {
  render(<RequiredMedia ids={[fileId, 'a'.repeat(24)]}><p>Private instructions</p><PrivateImage fileId={fileId} scope={scope} /><PrivateImage fileId={'a'.repeat(24)} scope={scope} /><ReadyControl /></RequiredMedia>);
  await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(2));
  const button = screen.getByRole('button', { name: 'Continue learning' }); expect(button).toBeDisabled();
  fireEvent.load(screen.getAllByRole('img')[0]); expect(button).toBeDisabled();
  fireEvent.load(screen.getAllByRole('img')[1]); expect(button).toBeEnabled();
  fireEvent.error(screen.getAllByRole('img')[1]); expect(screen.queryByText('Private instructions')).toBeNull();
});
