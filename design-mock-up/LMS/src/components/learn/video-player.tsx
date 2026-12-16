'use client';

import * as React from 'react';
import { AlertTriangle, Gauge, Loader, Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Menu, MenuContent, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { fmtDate } from '@/lib/format';
import type { Video } from '@/lib/types';
import { fmtHms, spokenTime, videoKindLabel } from './shared';

/*
  Video player mock: a poster in the class colour, play and pause that run
  the clock in real time (requestAnimationFrame, a few state updates a
  second), a scrubber that works with pointer and keyboard, chapters that
  seek, and a speed menu. Nothing animates for decoration, so reduced motion
  only stills the small "playing" pulse.
*/

const SPEEDS = ['0.75', '1', '1.25', '1.5', '2'] as const;

export function VideoPlayer({ video, hue, className }: { video: Video; hue: number; className?: string }) {
  if (video.status !== 'READY') return <VideoNotReady video={video} hue={hue} className={className} />;
  return <ReadyPlayer video={video} hue={hue} className={className} />;
}

function poster(hue: number) {
  return {
    background: `radial-gradient(120% 90% at 15% 10%, oklch(0.42 0.06 ${hue}) 0%, transparent 60%), linear-gradient(140deg, oklch(0.3 0.04 ${hue}) 0%, oklch(0.2 0.02 ${hue}) 100%)`,
  };
}

function ReadyPlayer({ video, hue, className }: { video: Video; hue: number; className?: string }) {
  const duration = video.durationSec;
  const chapters = video.chapters ?? [];
  const [t, setT] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [rate, setRate] = React.useState<(typeof SPEEDS)[number]>('1');
  const tRef = React.useRef(0);
  const ended = t >= duration;

  const seek = React.useCallback(
    (sec: number) => {
      const n = Math.max(0, Math.min(duration, sec));
      tRef.current = n;
      setT(n);
    },
    [duration],
  );

  // The clock: real time × speed, with state updated about four times a second
  React.useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let shown = Math.floor(tRef.current * 4);
    const speed = Number(rate);
    const tick = (now: number) => {
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      tRef.current = Math.min(duration, tRef.current + dt * speed);
      const q = Math.floor(tRef.current * 4);
      if (q !== shown || tRef.current >= duration) {
        shown = q;
        setT(tRef.current);
      }
      if (tRef.current >= duration) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, rate, duration]);

  const toggle = () => {
    if (ended) {
      seek(0);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  };

  const chapterIndex = chapters.reduce((acc, ch, i) => (ch.at <= t ? i : acc), -1);
  const current = chapterIndex >= 0 ? chapters[chapterIndex] : null;
  const pct = duration ? (t / duration) * 100 : 0;

  /* Scrubber: pointer drag and keyboard */
  const track = React.useRef<HTMLDivElement>(null);
  const dragging = React.useRef(false);
  const fromPointer = (clientX: number) => {
    const el = track.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    seek(((clientX - r.left) / r.width) * duration);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 60, PageDown: -60 };
    if (e.key in step) seek(tRef.current + step[e.key]);
    else if (e.key === 'Home') seek(0);
    else if (e.key === 'End') seek(duration);
    else return;
    e.preventDefault();
  };

  return (
    <section aria-label={`Video player: ${video.title}`} className={cn('overflow-hidden rounded-2xl border border-line bg-card', className)}>
      <div className="relative aspect-video w-full overflow-hidden text-white" style={poster(hue)}>
        {/* Pointer convenience: the frame toggles play; the labelled button below is the accessible control */}
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={toggle} className="absolute inset-0 z-10 cursor-pointer" />
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
          <p className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.1em] text-white/70">
            {playing ? <span className="size-1.5 rounded-full bg-white/90 motion-safe:animate-pulse" aria-hidden="true" /> : null}
            {videoKindLabel[video.kind]}
          </p>
          <div className="max-w-[80%]">
            <p className="font-serif text-xl font-medium leading-tight tracking-tight sm:text-3xl">{video.title}</p>
            {current ? <p className="mt-1.5 text-xs text-white/75 sm:text-sm">{current.title}</p> : null}
          </div>
        </div>
        {!playing ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#1c1917] sm:size-16"
          >
            {ended ? <RotateCcw className="size-6" /> : <Play className="ml-0.5 size-6" fill="currentColor" />}
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:px-4">
        <Button variant="primary" size="icon" aria-label={ended ? 'Replay' : playing ? 'Pause' : 'Play'} onClick={toggle}>
          {ended ? <RotateCcw aria-hidden="true" /> : playing ? <Pause aria-hidden="true" fill="currentColor" /> : <Play aria-hidden="true" fill="currentColor" className="ml-0.5" />}
        </Button>
        <p className="tabular whitespace-nowrap font-mono text-xs text-ink-2">
          {fmtHms(t)} <span className="text-muted">/ {fmtHms(duration)}</span>
        </p>
        <div
          ref={track}
          role="slider"
          tabIndex={0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.floor(t)}
          aria-valuetext={`${spokenTime(t)} of ${spokenTime(duration)}${current ? `, ${current.title}` : ''}`}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            fromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (dragging.current) fromPointer(e.clientX);
          }}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onPointerCancel={() => {
            dragging.current = false;
          }}
          className="order-first flex h-9 basis-full cursor-pointer touch-none items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:order-none sm:h-8 sm:flex-1 sm:basis-auto"
        >
          <span className="relative block h-1.5 w-full rounded-full bg-inset">
            <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${pct}%` }} />
            {chapters
              .filter((ch) => ch.at > 0)
              .map((ch) => (
                <span key={ch.at} aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-card" style={{ left: `${(ch.at / duration) * 100}%` }} />
              ))}
            <span
              aria-hidden="true"
              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-card"
              style={{ left: `${pct}%` }}
            />
          </span>
        </div>
        <Menu>
          <MenuTrigger asChild>
            <Button variant="ghost" size="sm" aria-label={`Playback speed: ${rate} times`} className="ml-auto sm:ml-0">
              <Gauge aria-hidden="true" />
              <span className="tabular font-mono text-xs">{rate}×</span>
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuLabel>Speed</MenuLabel>
            <MenuRadioGroup value={rate} onValueChange={(v) => setRate(v as (typeof SPEEDS)[number])}>
              {SPEEDS.map((s) => (
                <MenuRadioItem key={s} value={s}>
                  {s === '1' ? 'Normal' : `${s}×`}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      </div>

      {chapters.length ? (
        <div className="border-t border-line px-3 py-3 sm:px-4">
          <h2 className="px-2 pb-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Chapters</h2>
          <ol className="flex flex-col">
            {chapters.map((ch, i) => {
              const on = i === chapterIndex;
              return (
                <li key={ch.at}>
                  <button
                    type="button"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => {
                      seek(ch.at);
                      setPlaying(true);
                    }}
                    className={cn(
                      'flex min-h-10 w-full items-center gap-3 rounded-lg border-l-2 px-2 py-1.5 text-left text-sm transition-colors duration-150 hover:bg-hover',
                      on ? 'border-accent text-ink' : 'border-transparent text-ink-2',
                    )}
                  >
                    <span className="tabular w-14 shrink-0 font-mono text-xs text-muted">{fmtHms(ch.at)}</span>
                    <span className="min-w-0 flex-1">{ch.title}</span>
                    {on ? <span className="sr-only">(playing now)</span> : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

function VideoNotReady({ video, hue, className }: { video: Video; hue: number; className?: string }) {
  const toast = useToast();
  const failed = video.status === 'FAILED';
  const noun = video.kind === 'RECORDING' ? 'recording' : 'video';
  return (
    <section aria-label={`Video player: ${video.title}`} className={cn('overflow-hidden rounded-2xl border border-line bg-card', className)}>
      <div className="relative grid aspect-video w-full place-items-center overflow-hidden p-6 text-center text-white" style={poster(hue)}>
        <div className="flex max-w-md flex-col items-center">
          <span className="grid size-12 place-items-center rounded-full bg-white/15">
            {failed ? <AlertTriangle className="size-5" aria-hidden="true" /> : <Loader className="size-5 motion-safe:animate-spin" aria-hidden="true" />}
          </span>
          <p className="mt-3 font-serif text-xl font-medium tracking-tight sm:text-2xl">
            {failed ? `This ${noun} couldn’t be processed` : `This ${noun} isn’t ready yet`}
          </p>
          <p className="mt-1.5 text-sm text-white/80">
            {failed
              ? 'The upload didn’t finish. The centre team has been told and will upload it again.'
              : `It was uploaded on ${fmtDate(video.uploaded)} and is still processing. Most videos are ready within a few hours.`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="text-sm text-muted" role="status">
          {failed ? 'Upload failed' : 'Processing'}
        </p>
        {!failed ? (
          <Button
            size="sm"
            onClick={() =>
              toast({ tone: 'info', title: 'Still processing', body: `The ${noun} will play here as soon as it’s ready. You don’t need to stay on this page.` })
            }
          >
            Check again
          </Button>
        ) : null}
      </div>
    </section>
  );
}
