'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, Minus, MoveHorizontal, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import type { Material } from '@/lib/types';

/*
  PDF viewer mock: no real file. Pages are drawn as paper placeholders
  (A4 proportions) carrying the material's title, so page navigation, the
  page box, zoom and fit-to-width all behave as they would with a real PDF.
  The pages scroll inside the viewer, never the page itself, so a zoomed
  page can't push the layout sideways on a phone.
*/

const PAGE_W = 595;
const PAGE_H = 842;
const MIN_ZOOM = 25;
const MAX_ZOOM = 200;
const STEP = 25;

/** Stable pseudo-random widths so every page looks like a different page */
function widths(seed: number, n: number) {
  const out: number[] = [];
  let x = seed * 9301 + 49297;
  for (let i = 0; i < n; i++) {
    x = (x * 9301 + 49297) % 233280;
    out.push(62 + Math.round((x / 233280) * 34));
  }
  return out;
}

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function PdfViewer({ material, className }: { material: Material; className?: string }) {
  const total = material.pages;
  const viewport = React.useRef<HTMLDivElement>(null);
  const pageRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [zoom, setZoom] = React.useState(100);
  const [fit, setFit] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [draft, setDraft] = React.useState('1');
  const [announce, setAnnounce] = React.useState('');
  const pageRef = React.useRef(1);

  const fitZoom = React.useCallback(() => {
    const el = viewport.current;
    if (!el) return 100;
    const avail = el.clientWidth - 32;
    return Math.max(MIN_ZOOM, Math.min(100, Math.floor((avail / PAGE_W) * 100)));
  }, []);

  // Fit to width on load and whenever the viewer resizes while "fit" is on
  React.useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    let raf = 0;
    const apply = () => {
      if (fit) setZoom(fitZoom());
    };
    apply();
    // Next frame, so a resize never feeds back into the same layout pass
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [fit, fitZoom]);

  const scrollToPage = React.useCallback((n: number, smooth: boolean) => {
    const el = viewport.current;
    const target = pageRefs.current[n - 1];
    if (!el || !target) return;
    el.scrollTo({ top: target.offsetTop - 16, behavior: smooth && !reduceMotion() ? 'smooth' : 'auto' });
  }, []);

  // Keep the current page in view when the zoom changes
  React.useLayoutEffect(() => {
    scrollToPage(pageRef.current, false);
  }, [zoom, scrollToPage]);

  const go = (n: number) => {
    const p = Math.max(1, Math.min(total, n));
    pageRef.current = p;
    setPage(p);
    setDraft(String(p));
    setAnnounce(`Page ${p} of ${total}`);
    scrollToPage(p, true);
  };

  const onScroll = () => {
    const el = viewport.current;
    if (!el) return;
    const line = el.scrollTop + el.clientHeight / 3;
    let current = 1;
    pageRefs.current.forEach((p, i) => {
      if (p && p.offsetTop <= line) current = i + 1;
    });
    if (el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2) current = total;
    if (current !== pageRef.current) {
      pageRef.current = current;
      setPage(current);
      setDraft(String(current));
    }
  };

  const zoomBy = (dir: 1 | -1) => {
    setFit(false);
    setZoom((z) => {
      const next = dir > 0 ? Math.floor(z / STEP) * STEP + STEP : Math.ceil(z / STEP) * STEP - STEP;
      return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    });
  };

  const w = Math.round((PAGE_W * zoom) / 100);
  const h = Math.round((PAGE_H * zoom) / 100);
  const inputId = React.useId();

  return (
    <section aria-label={`PDF viewer: ${material.fileName}`} className={cn('overflow-hidden rounded-2xl border border-line bg-card', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-2 py-2 sm:px-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <form
            className="flex items-center gap-1.5 text-[0.8125rem] text-ink-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(draft);
              if (Number.isFinite(n)) go(Math.round(n));
              else setDraft(String(page));
            }}
          >
            <label htmlFor={inputId} className="sr-only sm:not-sr-only">
              Page
            </label>
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={draft}
              onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
              onBlur={() => {
                const n = Number(draft);
                if (draft && n >= 1 && n <= total && n !== page) go(n);
                else setDraft(String(page));
              }}
              aria-describedby={`${inputId}-of`}
              className="tabular h-8 w-11 rounded-lg border border-field bg-card text-center font-mono text-[0.8125rem] text-ink transition-[border-color] duration-150 hover:border-ink-2 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent"
            />
            <span id={`${inputId}-of`} className="tabular whitespace-nowrap font-mono text-xs text-muted">
              of {total}
            </span>
          </form>
          <Button variant="ghost" size="icon-sm" aria-label="Next page" disabled={page >= total} onClick={() => go(page + 1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => zoomBy(-1)}>
            <Minus aria-hidden="true" />
          </Button>
          <output aria-label="Zoom" className="tabular w-12 text-center font-mono text-xs text-ink-2">
            {zoom}%
          </output>
          <Button variant="ghost" size="icon-sm" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => zoomBy(1)}>
            <Plus aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={fit}
            onClick={() => {
              setFit(true);
              setZoom(fitZoom());
            }}
            className={cn(fit && 'text-accent')}
          >
            <MoveHorizontal aria-hidden="true" />
            <span className="max-sm:sr-only">Fit width</span>
          </Button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div
        ref={viewport}
        onScroll={onScroll}
        tabIndex={0}
        role="region"
        aria-label={`${material.title}, ${total} ${total === 1 ? 'page' : 'pages'}`}
        className="scroll-quiet relative h-[min(72vh,52rem)] min-h-80 overflow-auto bg-inset p-4 [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        <div className="mx-auto flex w-max flex-col items-center gap-4">
          {Array.from({ length: total }, (_, i) => (
            <div
              key={i}
              ref={(el) => {
                pageRefs.current[i] = el;
              }}
              className="relative shrink-0 overflow-hidden rounded-sm bg-white text-[#1c1917] shadow-[0_1px_2px_rgb(28_25_23/0.12),0_6px_18px_rgb(28_25_23/0.08)]"
              style={{ width: w, height: h, fontSize: (16 * zoom) / 100 }}
            >
              <PagePlaceholder material={material} n={i + 1} total={total} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PagePlaceholder({ material, n, total }: { material: Material; n: number; total: number }) {
  const lines = widths(n + material.pages * 7, 22);
  const bar = (wPct: number, k: number, strong = false) => (
    <div key={k} className={cn('h-[0.45em] rounded-full', strong ? 'bg-[#d6d2cc]' : 'bg-[#e8e5e1]')} style={{ width: `${wPct}%` }} />
  );
  return (
    <div aria-hidden="true" className="flex h-full flex-col px-[3.2em] pb-[2.4em] pt-[3em]">
      {n === 1 ? (
        <>
          <p className="font-mono text-[0.6em] uppercase tracking-[0.12em] text-[#79716b]">{material.fileName}</p>
          <p className="mt-[0.6em] font-serif text-[1.9em] font-medium leading-[1.15] tracking-tight">{material.title}</p>
          <p className="mt-[0.8em] text-[0.8em] leading-[1.5] text-[#44403b]">{material.description}</p>
          <div className="my-[1.6em] h-px bg-[#e8e5e1]" />
          <div className="flex flex-col gap-[0.75em]">{lines.slice(0, 12).map((x, k) => bar(x, k))}</div>
          <div className="mt-[1.6em] grid grid-cols-2 gap-[1em]">
            <div className="h-[6em] rounded-[0.3em] border border-[#e8e5e1] bg-[#faf9f7]" />
            <div className="flex flex-col gap-[0.75em] pt-[0.3em]">{lines.slice(12, 17).map((x, k) => bar(x, k))}</div>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-[0.6em]">
            {bar(38, 0, true)}
          </div>
          <div className="mt-[1.4em] flex flex-col gap-[0.75em]">{lines.slice(0, 9).map((x, k) => bar(x, k))}</div>
          {n % 2 === 0 ? <div className="my-[1.6em] h-[8em] rounded-[0.3em] border border-[#e8e5e1] bg-[#faf9f7]" /> : <div className="h-[1.4em]" />}
          <div className="flex flex-col gap-[0.6em]">{bar(30, 0, true)}</div>
          <div className="mt-[1.2em] flex flex-col gap-[0.75em]">{lines.slice(9, n % 2 === 0 ? 15 : 20).map((x, k) => bar(x, k))}</div>
        </>
      )}
      <p className="mt-auto flex justify-between pt-[1em] font-mono text-[0.55em] text-[#a8a29e]">
        <span className="truncate pr-[1em]">{material.title}</span>
        <span className="tabular shrink-0">
          {n} / {total}
        </span>
      </p>
    </div>
  );
}
