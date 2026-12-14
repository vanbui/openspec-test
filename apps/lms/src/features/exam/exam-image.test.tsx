import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ExamImage, examImageError } from './exam-image';
const load = vi.fn(), report = vi.fn(), revoke = vi.fn();
const fileId = 'f'.repeat(24), expiresAt = '2027-01-01T00:00:00Z';
const bytes = { status: 'available', data: { bytes: new Uint8Array([1, 2]), mime: 'image/png' } };
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-10T00:00:00Z')); vi.clearAllMocks(); load.mockResolvedValue(bytes); URL.createObjectURL = vi.fn(() => 'blob:private'); URL.revokeObjectURL = revoke; });
afterEach(() => vi.useRealTimers());
async function mount(expiry = expiresAt) {
  const view = render(<ExamImage fileId={fileId} alt="Question diagram" load={load} expiresAt={expiry} onReady={report} />);
  await act(async () => {}); return view;
}
it('uses Blob bytes with accessible alt and releases on unmount', async () => {
  const view = await mount(); const image = screen.getByAltText('Question diagram');
  expect(image).toHaveAttribute('src', 'blob:private'); fireEvent.load(image); expect(report).toHaveBeenLastCalledWith(fileId, true);
  view.unmount(); expect(revoke).toHaveBeenCalledWith('blob:private');
});
it('clears at expiry and ignores late bytes', async () => {
  let resolve!: (value: unknown) => void; load.mockImplementation(() => new Promise(done => { resolve = done; }));
  await mount('2026-12-10T00:00:01Z');
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); resolve(bytes); });
  expect(screen.queryByRole('img')).toBeNull(); expect(screen.getByText(examImageError)).toBeVisible(); expect(URL.createObjectURL).not.toHaveBeenCalled();
});
it('revalidates revocation and removes the old image', async () => {
  await mount(); load.mockResolvedValue({ status: 'not-found' });
  await act(async () => vi.advanceTimersByTimeAsync(30_000));
  expect(screen.queryByRole('img')).toBeNull(); expect(revoke).toHaveBeenCalledWith('blob:private'); expect(report).toHaveBeenLastCalledWith(fileId, false);
});
it('releases on decode error', async () => {
  await mount(); fireEvent.error(screen.getByRole('img')); expect(revoke).toHaveBeenCalledWith('blob:private'); expect(screen.queryByRole('img')).toBeNull();
});
it.each(['image/svg+xml', 'text/html'])('refuses invalid action MIME %s', async mime => {
  load.mockResolvedValue({ ...bytes, data: { ...bytes.data, mime } }); await mount();
  expect(screen.queryByRole('img')).toBeNull(); expect(URL.createObjectURL).not.toHaveBeenCalled();
});
it('discards an action result after unmount', async () => {
  let resolve!: (value: unknown) => void; load.mockImplementation(() => new Promise(done => { resolve = done; }));
  const view = await mount(); view.unmount(); await act(async () => resolve(bytes)); expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it('revokes already displayed bytes at expiry and on page departure', async () => {
  const view = await mount('2026-12-10T00:00:01Z');
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(screen.queryByRole('img')).toBeNull(); expect(revoke).toHaveBeenCalledWith('blob:private');
  view.unmount(); await mount(); fireEvent(window, new Event('pagehide'));
  expect(screen.queryByRole('img')).toBeNull(); expect(report).toHaveBeenLastCalledWith(fileId, false);
});
it.each([0, 26_214_401])('refuses an invalid action byte size %i', async size => {
  load.mockResolvedValue({ ...bytes, data: { ...bytes.data, bytes: new Uint8Array(size) } });
  await mount(); expect(screen.queryByRole('img')).toBeNull(); expect(URL.createObjectURL).not.toHaveBeenCalled();
});
