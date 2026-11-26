'use client';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type ComponentProps, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, CornerDownLeft, Download, Ellipsis, ExternalLink, Maximize2, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy, RenderTask, TextLayer } from 'pdfjs-dist';
import './pdf-text-layer.css';
import { Button, buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAnnouncementRefusal } from '@/features/announcements/announcement-content';
import { loadPrivatePdf } from './private-file-actions';
import { pdfHasText, pdfPage, pdfZoom, pdfReadingText } from './pdf-model';
import { LiveMessage, UnavailableSection } from '@/features/shell/states';
const subscribe = () => () => {};
export function PdfViewer(props: { fileId: string; scope: string }) {
  return <Reader key={`${props.scope}:${props.fileId}`} {...props} />;
}
function Reader({ fileId, scope }: { fileId: string; scope: string }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const refuse = useAnnouncementRefusal();
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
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
  const total = document?.numPages;
  const zoomOut = () => { setFit(false); setZoom(pdfZoom(zoom, -1)); };
  const zoomIn = () => { setFit(false); setZoom(pdfZoom(zoom, 1)); };
  // One refresh action (P14-03): re-read the material on the server and re-request the file, so both are re-authorized.
  const reload = () => { startRefresh(() => router.refresh()); setAttempt(value => value + 1); };
  return <section aria-label="PDF material" className="min-w-0 space-y-4">
    <div className="lms-pdf-toolbar" aria-label="PDF controls" role="toolbar">
      <div className="lms-pdf-group">
        <IconButton label="Previous page" disabled={controlsDisabled || page <= 1} onClick={() => changePage(page - 1)}><ChevronLeft className="lms-icon" aria-hidden="true" /></IconButton>
        <p className="lms-pdf-indicator lms-metadata"><span aria-hidden="true">{total ? `${page} / ${total}` : '– / –'}</span><span className="sr-only">{total ? `Page ${page} of ${total}` : 'Page count not available yet'}</span></p>
        <IconButton label="Next page" disabled={controlsDisabled || !document || page >= document.numPages} onClick={() => changePage(page + 1)}><ChevronRight className="lms-icon" aria-hidden="true" /></IconButton>
      </div>
      <form className="lms-pdf-group" onSubmit={event => { event.preventDefault(); const next = pdfPage(input, document?.numPages ?? 0); if (next) changePage(next); else setInvalidPage(true); }}>
        <Label htmlFor="pdf-page" className="sr-only">Page</Label><Input id="pdf-page" className="w-18 lms-pdf-page-input" inputMode="numeric" value={input} disabled={controlsDisabled} aria-invalid={invalidPage} aria-describedby={invalidPage ? 'pdf-page-error' : undefined} onChange={event => setInput(event.target.value)} />
        <IconButton type="submit" label="Go to page" disabled={controlsDisabled}><CornerDownLeft className="lms-icon" aria-hidden="true" /></IconButton>
      </form>
      <div className="lms-pdf-group lms-pdf-zoom-inline">
        <IconButton label="Zoom out" disabled={controlsDisabled || zoom <= 50} onClick={zoomOut}><ZoomOut className="lms-icon" aria-hidden="true" /></IconButton>
        <IconButton label="Zoom in" disabled={controlsDisabled || zoom >= 200} onClick={zoomIn}><ZoomIn className="lms-icon" aria-hidden="true" /></IconButton>
        <IconButton label="Fit page width" disabled={controlsDisabled} onClick={() => setFit(true)}><Maximize2 className="lms-icon" aria-hidden="true" /></IconButton>
      </div>
      <div className="lms-pdf-zoom-menu">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild><Button variant="outline" className="lms-icon-button" aria-label="More PDF options" title="More PDF options" disabled={controlsDisabled}><Ellipsis className="lms-icon" aria-hidden="true" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent aria-label="More PDF options">
            <DropdownMenuItem disabled={zoom <= 50} onSelect={zoomOut}><ZoomOut className="lms-icon" aria-hidden="true" />Zoom out</DropdownMenuItem>
            <DropdownMenuItem disabled={zoom >= 200} onSelect={zoomIn}><ZoomIn className="lms-icon" aria-hidden="true" />Zoom in</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setFit(true)}><Maximize2 className="lms-icon" aria-hidden="true" />Fit page width</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="lms-pdf-group lms-pdf-secondary">
        {url && pageStatus !== 'inaccessible' && <>
          <a className={buttonVariants({ variant: 'outline', className: 'lms-pdf-secondary-action' })} href={url} target="_blank" rel="noopener noreferrer" title="Open PDF (opens in a new tab)"><ExternalLink className="lms-icon" aria-hidden="true" /><span className="lms-pdf-label">Open PDF</span><span className="sr-only"> (opens in a new tab)</span></a>
          <a className={buttonVariants({ variant: 'outline', className: 'lms-pdf-secondary-action' })} href={url} download="material.pdf" title="Download PDF"><Download className="lms-icon" aria-hidden="true" /><span className="lms-pdf-label">Download PDF</span></a>
        </>}
        {/* A failed or cancelled load offers Retry PDF instead, so there is never more than one refresh action. */}
        {status === 'ready' && <Button variant="outline" className="lms-pdf-secondary-action" title="Reload material" disabled={!ready || refreshing || clock < retryAt} onClick={reload}><RotateCw className="lms-icon" aria-hidden="true" /><span className="lms-pdf-label">{refreshing ? 'Reloading material…' : 'Reload material'}</span></Button>}
      </div>
    </div>
    {invalidPage && <LiveMessage urgent id="pdf-page-error">Enter a whole page number from 1 to {document?.numPages}.</LiveMessage>}
    <LiveMessage aria-live="polite" className="sr-only">{status === 'loading' ? 'Loading material…' : document ? `Page ${page} of ${document.numPages}. ${fit ? 'Fit page width' : `${zoom}% zoom`}.` : 'PDF unavailable.'}</LiveMessage>
    {status === 'loading' && <Button variant="outline" disabled={!ready} onClick={cancel}>Cancel PDF loading</Button>}
    {(status === 'failed' || status === 'cancelled') && <UnavailableSection tone="error" message="This PDF could not be loaded." action={<Button disabled={!ready || clock < retryAt} onClick={() => setAttempt(value => value + 1)}>Retry PDF</Button>} />}
    {status === 'ready' && pageStatus === 'inaccessible' && <UnavailableSection message="An accessible version of this document isn’t available yet. Ask your tutor for one, or return to your class to continue." />}
    {status === 'ready' && pageStatus === 'failed' && <UnavailableSection tone="error" message="This PDF page could not be displayed." action={<Button disabled={!ready} onClick={() => setPageAttempt(value => value + 1)}>Retry page</Button>} />}
    <div ref={viewport} role="region" aria-label="Document viewport" tabIndex={0} className="min-w-0 max-w-full overflow-auto">
      <div className="relative w-fit border border-border" hidden={status !== 'ready' || pageStatus !== 'ready'}>
        <canvas ref={canvas} aria-hidden="true" />
        <div ref={text} className="lms-pdf-text-layer" aria-hidden="true" />
      </div>
    </div>
    {/* The page's text alternative, on demand (P14-03): a closed disclosure instead of a second copy below the page. */}
    {status === 'ready' && pageStatus === 'ready' && <details className="lms-disclosure"><summary className="lms-disclosure-summary">Page text</summary><section aria-label="PDF page text" className="pt-2"><p>{readingText.join(' ')}</p></section></details>}
  </section>;
}
function IconButton({ label, children, ...props }: { label: string; children: ReactNode } & Omit<ComponentProps<typeof Button>, 'aria-label' | 'title' | 'variant'>) {
  return <Button variant="outline" className="lms-icon-button" aria-label={label} title={label} {...props}>{children}</Button>;
}
export { PdfViewer as PDFViewer };
