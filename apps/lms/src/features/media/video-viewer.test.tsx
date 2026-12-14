import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./playback-actions', () => ({ refreshPlayback: vi.fn() }));
import { refreshPlayback } from './playback-actions';
import { VideoViewer } from './video-viewer';
const initial = { scope: 'b'.repeat(64), media: { documentId: 'a'.repeat(24), title: 'Private recording', description: 'Private description', uploadStatus: 'READY' as const, playbackUrl: 'https://vimeocdn.com/video.mp4' } };
beforeEach(() => { vi.resetAllMocks(); vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {}); vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {}); vi.mocked(refreshPlayback).mockResolvedValue({ status: 'available', data: initial }); });
it('uses native controls, no autoplay/loop, safe text and honest accessibility guidance', () => {
  const view = render(<VideoViewer initial={initial} resource="recording" classId={'c'.repeat(24)} />);
  const video = view.container.querySelector('video')!;
  expect(video.controls).toBe(true); expect(video.autoplay).toBe(false); expect(video.loop).toBe(false); expect(video.preload).toBe('none');
  expect(screen.getByRole('note')).toHaveTextContent('Ask your tutor for an accessible version.');
  expect(view.container.querySelector('iframe')).toBeNull();
  fireEvent(document, new Event('visibilitychange')); expect(screen.getByText('Private description')).toBeVisible();
});
it.each(['refused', 'expired', 'not-found', 'malformed'] as const)('stops and clears private content on %s refresh', async status => {
  vi.mocked(refreshPlayback).mockResolvedValue(status === 'malformed' ? { status: 'unavailable', reason: 'malformed' } : { status });
  const view = render(<VideoViewer initial={initial} resource="homework-video" classId={'c'.repeat(24)} />);
  const node = view.container.querySelector('video')!;
  fireEvent.click(screen.getByRole('button', { name: 'Refresh playback access' }));
  await screen.findByText(/This page isn't available./);
  expect(node.getAttribute('src')).toBeNull(); expect(node.pause).toHaveBeenCalled(); expect(screen.queryByText('Private recording')).toBeNull(); expect(screen.queryByText('Private description')).toBeNull();
  expect(refreshPlayback).toHaveBeenCalledWith({ id: initial.media.documentId, scope: initial.scope, resource: 'homework-video' });
});
it('restores position only in memory and stays paused after refresh', async () => {
  const view = render(<VideoViewer initial={initial} resource="recording" classId={'c'.repeat(24)} />);
  view.container.querySelector('video')!.currentTime = 5;
  fireEvent.click(screen.getByRole('button', { name: 'Refresh playback access' }));
  await waitFor(() => expect(view.container.querySelector('video')).not.toBeNull());
  const video = view.container.querySelector('video')!; Object.defineProperty(video, 'duration', { value: 20 }); fireEvent.loadedMetadata(video);
  expect(video.currentTime).toBe(5); expect(video.autoplay).toBe(false);
});
it('ignores late refresh after a session-change signal', async () => {
  let resolve!: (value: Awaited<ReturnType<typeof refreshPlayback>>) => void;
  vi.mocked(refreshPlayback).mockReturnValue(new Promise(done => { resolve = done; }));
  const view = render(<VideoViewer initial={initial} resource="recording" classId={'c'.repeat(24)} />);
  fireEvent.click(screen.getByRole('button', { name: 'Refresh playback access' }));
  fireEvent(window, new StorageEvent('storage', { key: 'authjs.session' }));
  await act(async () => resolve({ status: 'available', data: initial }));
  expect(view.container.querySelector('video')).toBeNull(); expect(screen.queryByText('Private description')).toBeNull();
});

it('uses only a supplied verified trail, hides blank descriptions, and discards class context on refusal', async () => {
  vi.mocked(refreshPlayback).mockResolvedValue({ status: 'refused' });
  const view = render(<VideoViewer initial={{ ...initial, media: { ...initial.media, description: '   ' } }} resource="recording" trail={[{ href: '/classes', label: 'My classes' }, { href: '/classes/verified', label: 'Verified class' }]} />);
  expect(screen.getByRole('link', { name: 'Verified class' })).toBeVisible();
  expect(view.container.querySelector('.whitespace-pre-wrap')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh playback access' }));
  await screen.findByText(/This page isn't available./);
  expect(screen.queryByRole('link', { name: 'Verified class' })).toBeNull();
});
it('does not construct a class link from a legacy URL ID', () => {
  render(<VideoViewer initial={initial} resource="recording" classId={'c'.repeat(24)} />);
  expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).querySelectorAll('a')).toHaveLength(1);
});
