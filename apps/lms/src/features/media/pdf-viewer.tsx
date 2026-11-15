'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PDFDocumentProxy, RenderTask, TextLayer } from 'pdfjs-dist';
import './pdf-text-layer.css';
import { Button } from '@/components/ui/button';
import { useAnnouncementRefusal } from '@/features/announcements/announcement-content';
import { loadPrivatePdf } from './private-file-actions';
import { pdfHasText, pdfPage, pdfZoom, pdfReadingText } from './pdf-model';
const subscribe = () => () => {};
export function PdfViewer(props: { fileId: string; scope: string }) {
  return <Reader key={`${props.scope}:${props.fileId}`} {...props} />;
}
function Reader({ fileId, scope }: { fileId: string; scope: string }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const refuse = useAnnouncementRefusal();
  const [attempt, setAttempt] = useState(0), [page, setPage] = useState(1), [input, setInput] = useState('1');
  const [zoom, setZoom] = useState(100), [fit, setFit] = useState(true), [width, setWidth] = useState(0);
  const [document, setDocument] = useState<PDFDocumentProxy>(), [url, setUrl] = useState<string>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'cancelled'>('loading');
  const [pageStatus, setPageStatus] = useState<'loading' | 'ready' | 'failed' | 'inaccessible'>('loading');
  const [readingText, setReadingText] = useState<string[]>([]);
  const [pageAttempt, setPageAttempt] = useState(0), [invalidPage, setInvalidPage] = useState(false);
  const [retryAt, setRetryAt] = useState(0), [clock, setClock] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null), text = useRef<HTMLDivElement>(null), viewport = useRef<HTMLDivElement>(null);
  const generation = useRef(0), dispose = useRef<() => void>(() => {});
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  useEffect(() => {
    if (!viewport.current) return;
    const node = viewport.current;
    setWidth(node.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth)); observer.observe(node);
    return () => observer.disconnect();
  }, [status]);
  useEffect(() => {
    const version = ++generation.current;
    let localUrl: string | undefined, task: ReturnType<typeof import('pdfjs-dist')['getDocument']> | undefined;
    const clear = () => {
      if (version === generation.current) generation.current++;
      if (localUrl) URL.revokeObjectURL(localUrl);
      localUrl = undefined;
      void task?.destroy().catch(() => {});
    };
    dispose.current = clear;
    setStatus('loading'); setPageStatus('loading'); setReadingText([]); setDocument(undefined); setUrl(undefined); setPage(1); setInput('1'); setRetryAt(0);
    void (async () => {
      const result = await loadPrivatePdf({ fileId, scope });
      if (version !== generation.current) return;
      if (result.status !== 'available') {
        setStatus('failed');
        if (result.status === 'rate-limited') { setRetryAt(result.retryAt ?? 0); setClock(Date.now()); }
        if (['refused', 'expired', 'not-found'].includes(result.status) || (result.status === 'unavailable' && result.reason === 'malformed')) refuse();
        return;
      }
      // The download owns its own bytes; PDF.js may transfer its input buffer to the worker.
      localUrl = URL.createObjectURL(new Blob([result.data.bytes], { type: 'application/pdf' })); setUrl(localUrl);
      const pdfjs = await import('pdfjs-dist');
      if (version !== generation.current) return;
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      task = pdfjs.getDocument({ data: result.data.bytes, cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/', useWasm: false, enableXfa: false });
      const loaded = await task.promise;
      if (version !== generation.current) { void task?.destroy(); return; }
      setDocument(loaded); setStatus('ready');
    })().catch(() => { if (version === generation.current) setStatus('failed'); });
    return clear;
  }, [fileId, scope, attempt, refuse]);
  useEffect(() => {
    if (!document || status !== 'ready') return;
    let cancelled = false, render: RenderTask | undefined, layer: TextLayer | undefined;
    const node = text.current, surface = canvas.current;
    setPageStatus('loading'); setReadingText([]); node?.replaceChildren();
    if (surface) { surface.width = 0; surface.height = 0; }
    void (async () => {
      const current = await document.getPage(page);
      const content = await current.getTextContent({ includeMarkedContent: true });
      const structure = await current.getStructTree();
      if (cancelled) return;
      if (!pdfHasText(content.items)) { setPageStatus('inaccessible'); return; }
      if (!node || !surface) throw new Error('Document surface unavailable');
      const base = current.getViewport({ scale: 1 });
      const scale = fit ? Math.max(0.1, (width || base.width) / base.width) : zoom / 100;
      const view = current.getViewport({ scale });
      surface.width = Math.ceil(view.width); surface.height = Math.ceil(view.height);
      node.style.setProperty('--total-scale-factor', String(scale));
      const context = surface.getContext('2d'); if (!context) throw new Error('Document surface unavailable');
      const pdfjs = await import('pdfjs-dist');
      if (cancelled) return;
      render = current.render({ canvas: surface, canvasContext: context, viewport: view });
      layer = new pdfjs.TextLayer({ textContentSource: content, container: node, viewport: view });
      await Promise.all([render.promise, layer.render()]);
      if (!cancelled) { setReadingText(pdfReadingText(content.items, structure)); setPageStatus('ready'); }
    })().catch(() => { if (!cancelled) { node?.replaceChildren(); setPageStatus('failed'); } });
    return () => { cancelled = true; render?.cancel(); layer?.cancel(); node?.replaceChildren(); if (surface) { surface.width = 0; surface.height = 0; } };
  }, [document, status, page, fit, zoom, width, pageAttempt]);
  function changePage(value: number) { setPage(value); setInput(String(value)); setInvalidPage(false); }
  useEffect(() => { const hide = () => { dispose.current(); setUrl(undefined); setDocument(undefined); setStatus('cancelled'); refuse(); }; window.addEventListener('pagehide', hide); return () => window.removeEventListener('pagehide', hide); }, [refuse]);
  function cancel() { dispose.current(); setUrl(undefined); setDocument(undefined); setStatus('cancelled'); }
  const controlsDisabled = !ready || status !== 'ready';
  return <section aria-label="PDF material" className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-end gap-3" aria-label="PDF controls" role="group">
      <Button variant="outline" disabled={controlsDisabled || page <= 1} onClick={() => changePage(page - 1)}>Previous page</Button>
      <Button variant="outline" disabled={controlsDisabled || !document || page >= document.numPages} onClick={() => changePage(page + 1)}>Next page</Button>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); const next = pdfPage(input, document?.numPages ?? 0); if (next) changePage(next); else setInvalidPage(true); }}>
        <div><label htmlFor="pdf-page">Page</label><input id="pdf-page" className="block w-24 rounded border border-border bg-background p-2 text-foreground" inputMode="numeric" value={input} disabled={controlsDisabled} aria-invalid={invalidPage} aria-describedby={invalidPage ? 'pdf-page-error' : undefined} onChange={event => setInput(event.target.value)} /></div>
        <Button type="submit" disabled={controlsDisabled}>Go to page</Button>
      </form>
      <Button variant="outline" disabled={controlsDisabled || zoom <= 50} onClick={() => { setFit(false); setZoom(pdfZoom(zoom, -1)); }}>Zoom out</Button>
      <Button variant="outline" disabled={controlsDisabled || zoom >= 200} onClick={() => { setFit(false); setZoom(pdfZoom(zoom, 1)); }}>Zoom in</Button>
      <Button variant="outline" disabled={controlsDisabled} onClick={() => setFit(true)}>Fit page width</Button>
    </div>
    {invalidPage && <p role="alert" id="pdf-page-error">Enter a whole page number from 1 to {document?.numPages}.</p>}
    <p role="status" aria-live="polite">{status === 'loading' ? 'Loading material…' : document ? `Page ${page} of ${document.numPages}. ${fit ? 'Fit page width' : `${zoom}% zoom`}.` : 'PDF unavailable.'}</p>
    {status === 'loading' && <Button variant="outline" disabled={!ready} onClick={cancel}>Cancel PDF loading</Button>}
    {(status === 'failed' || status === 'cancelled') && <div role="alert"><p>This PDF could not be loaded.</p><Button disabled={!ready || clock < retryAt} onClick={() => setAttempt(value => value + 1)}>Retry PDF</Button></div>}
    {status === 'ready' && pageStatus === 'inaccessible' && <p role="alert">An accessible version is not available for this document yet. Ask your tutor for an accessible version. Return to class to continue.</p>}
    {status === 'ready' && pageStatus === 'failed' && <div role="alert"><p>This PDF page could not be displayed.</p><Button disabled={!ready} onClick={() => setPageAttempt(value => value + 1)}>Retry page</Button></div>}
    <div ref={viewport} role="region" aria-label="Document viewport" tabIndex={0} className="min-w-0 max-w-full overflow-auto">
      <div className="relative w-fit border border-border" hidden={status !== 'ready' || pageStatus !== 'ready'}>
        <canvas ref={canvas} aria-hidden="true" />
        <div ref={text} className="lms-pdf-text-layer" aria-hidden="true" />
      </div>
    </div>
    {status === 'ready' && pageStatus === 'ready' && <section aria-label="PDF page text" className="space-y-2"><h2 className="lms-section-title">Page text</h2><p>{readingText.join(' ')}</p></section>}
    {url && pageStatus !== 'inaccessible' && <div className="flex flex-wrap gap-4"><a className="lms-inline-link" href={url} target="_blank" rel="noopener noreferrer">Open PDF (opens in a new tab)</a><a className="lms-inline-link" href={url} download="material.pdf">Download PDF</a></div>}
    <Button variant="outline" disabled={!ready || status === 'loading' || clock < retryAt} onClick={() => setAttempt(value => value + 1)}>Reload PDF</Button>
  </section>;
}
export { PdfViewer as PDFViewer };
