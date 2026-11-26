import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./private-file-actions', () => ({ loadPrivatePdf: vi.fn() }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const pdf = vi.hoisted(() => {
  const cancel = vi.fn(), destroy = vi.fn(async () => {}), getPage = vi.fn();
  const options = { workerSrc: '' };
  return { cancel, destroy, getPage, options, getDocument: vi.fn() };
});
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: pdf.options, getDocument: pdf.getDocument, TextLayer: class {
  constructor({ container }: { container: HTMLElement }) { container.textContent = 'Positioned text'; }
  async render() {} cancel() { pdf.cancel(); }
} }));
import { loadPrivatePdf } from './private-file-actions';
import { PdfViewer } from './pdf-viewer';
import { AnnouncementContent } from '@/features/announcements/announcement-content';
const props = { fileId: 'f'.repeat(24), scope: 'c'.repeat(64) };
const bytes = new Uint8Array([37, 80, 68, 70]);
const revoke = vi.fn(), create = vi.fn(() => 'blob:document');
beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.mocked(loadPrivatePdf).mockResolvedValue({ status: 'available', data: { bytes, mime: 'application/pdf' } });
  pdf.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 2, getPage: pdf.getPage }), destroy: pdf.destroy });
  pdf.getPage.mockImplementation(async (page: number) => ({
    getTextContent: async () => ({ items: [{ str: `Page ${page} instructions` }] }),
    getStructTree: async () => null,
    getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
    render: () => ({ promise: Promise.resolve(), cancel: pdf.cancel }),
  }));
});
it('disables server controls until interactive', () => {
  const html = renderToString(<PdfViewer {...props} />);
  expect(html).toMatch(/<button[^>]*disabled=""/); expect(html).toMatch(/<input[^>]*disabled=""/);
  expect(loadPrivatePdf).not.toHaveBeenCalled();
});
it('passes bytes directly, uses local resources and renders accessible page controls', async () => {
  render(<PdfViewer {...props} />);
  await screen.findByText('Page 1 instructions');
  expect(pdf.getDocument).toHaveBeenCalledWith(expect.objectContaining({ data: bytes, cMapUrl: '/pdfjs/cmaps/', standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/' }));
  expect(pdf.options.workerSrc).toBe('/pdfjs/pdf.worker.min.mjs');
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' })); await screen.findByText('Page 2 instructions');
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Page', { exact: true }), { target: { value: '1.5' } }); fireEvent.click(screen.getByRole('button', { name: 'Go to page' }));
  expect(screen.getByRole('alert')).toHaveTextContent('whole page number');
  for (let index = 0; index < 4; index++) fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
  expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
});
it('blocks a scan instead of accepting an empty text state or offering its download as an equivalent', async () => {
  pdf.getPage.mockResolvedValue({ getTextContent: async () => ({ items: [] }), getStructTree: async () => null });
  render(<PdfViewer {...props} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('An accessible version of this document');
  expect(screen.queryByRole('link', { name: 'Download PDF' })).toBeNull();
  expect(screen.queryByRole('region', { name: 'PDF page text' })).toBeNull();
});
it('cancels late delivery without retaining bytes, then reauthorizes on retry', async () => {
  let resolve!: (value: Awaited<ReturnType<typeof loadPrivatePdf>>) => void;
  vi.mocked(loadPrivatePdf).mockReturnValueOnce(new Promise(done => { resolve = done; }));
  render(<PdfViewer {...props} />); fireEvent.click(screen.getByRole('button', { name: 'Cancel PDF loading' }));
  await act(async () => resolve({ status: 'available', data: { bytes, mime: 'application/pdf' } }));
  expect(create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry PDF' })); await screen.findByText('Page 1 instructions');
  expect(loadPrivatePdf).toHaveBeenCalledTimes(2);
});
it('destroys worker tasks, cancels rendering and revokes on replacement and unmount', async () => {
  const view = render(<PdfViewer {...props} />); await screen.findByText('Page 1 instructions');
  view.rerender(<PdfViewer {...props} scope={'d'.repeat(64)} />); await screen.findByText('Page 1 instructions');
  expect(revoke).toHaveBeenCalled(); expect(pdf.destroy).toHaveBeenCalled(); expect(pdf.cancel).toHaveBeenCalled();
  view.unmount(); expect(revoke).toHaveBeenCalledTimes(2);
});
it('removes all sensitive content after a reload refusal and retains it on visibility change', async () => {
  render(<AnnouncementContent title="Material unavailable"><p>Sensitive metadata</p><PdfViewer {...props} /></AnnouncementContent>);
  await screen.findByText('Page 1 instructions'); fireEvent(document, new Event('visibilitychange'));
  expect(screen.getByText('Sensitive metadata')).toBeVisible();
  vi.mocked(loadPrivatePdf).mockResolvedValue({ status: 'refused' }); fireEvent.click(screen.getByRole('button', { name: 'Reload material' }));
  await waitFor(() => expect(screen.queryByText('Sensitive metadata')).toBeNull());
  expect(revoke).toHaveBeenCalled(); expect(screen.queryByRole('link', { name: 'Download PDF' })).toBeNull();
});
it('offers retry after corruption and discards earlier fallback URLs on retry', async () => {
  pdf.getDocument.mockReturnValueOnce({ promise: Promise.reject(new Error('Corrupt document')), destroy: pdf.destroy });
  render(<PdfViewer {...props} />); await screen.findByRole('button', { name: 'Retry PDF' });
  expect(screen.getByRole('link', { name: /^Open PDF/ })).toHaveAttribute('href', 'blob:document');
  fireEvent.click(screen.getByRole('button', { name: 'Retry PDF' })); await screen.findByText('Page 1 instructions'); expect(revoke).toHaveBeenCalled();
});
it('keeps a compact toolbar: page indicator, zoom menu, page text in a closed disclosure, one reload that re-reads both', async () => {
  render(<PdfViewer {...props} />);
  await screen.findByText('Page 1 instructions');
  expect(screen.getByRole('toolbar', { name: 'PDF controls' })).toHaveTextContent('1 / 2');
  expect(screen.getByText('Page 1 of 2', { selector: '.sr-only' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'More PDF options' })).toBeEnabled();
  const disclosure = screen.getByText('Page text', { selector: 'summary' }).closest('details');
  expect(disclosure).not.toHaveAttribute('open');
  expect(screen.getAllByRole('button', { name: /reload|refresh/i })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Reload material' }));
  expect(router.refresh).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(loadPrivatePdf).toHaveBeenCalledTimes(2));
});
