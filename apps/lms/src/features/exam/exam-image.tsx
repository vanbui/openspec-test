'use client';
import { useEffect, useRef, useState } from 'react';
import type { Result } from '@/features/shell/result';
import { validExamImage, type ExamImageBytes } from './exam-image-data';
export type ExamImageAction = (fileId: string) => Promise<Result<ExamImageBytes>>;
export const examImageError = 'Image unavailable on this link. Contact your test organiser.';
/** Bound server action holds the capability; only validated private bytes reach this component. */
export function ExamImage({ fileId, alt, load, expiresAt, onReady }: { fileId: string; alt: string; load: ExamImageAction; expiresAt?: string; onReady: (id: string, ready: boolean) => void }) {
  const [state, setState] = useState<{ fileId: string; url?: string; error?: boolean }>({ fileId });
  const cancel = useRef<() => void>(() => {});
  const report = useRef(onReady); report.current = onReady;
  useEffect(() => {
    let active = true, pending = false, url: string | undefined;
    let timer: number | undefined, poll: number | undefined;
    const release = () => { if (url) URL.revokeObjectURL(url); url = undefined; };
    const clear = () => { active = false; window.clearTimeout(timer); window.clearInterval(poll); release(); report.current(fileId, false); setState({ fileId, error: true }); };
    cancel.current = clear;
    const deadline = expiresAt ? Date.parse(expiresAt) : NaN;
    report.current(fileId, false); setState({ fileId });
    if (!Number.isFinite(deadline) || deadline <= Date.now()) { clear(); return; }
    const scheduleExpiry = () => {
      if (Date.now() >= deadline) clear();
      else timer = window.setTimeout(scheduleExpiry, Math.min(deadline - Date.now(), 2_147_483_647));
    };
    scheduleExpiry();
    const refresh = () => { if (!active || pending) return; pending = true; void load(fileId).then(result => {
      if (!active) return;
      if (Date.now() >= deadline || result.status !== 'available' || !validExamImage(result.data)) { clear(); return; }
      release();
      url = URL.createObjectURL(new Blob([result.data.bytes], { type: result.data.mime }));
      setState({ fileId, url });
    }).catch(() => { if (active) clear(); }).finally(() => { pending = false; }); };
    refresh();
    poll = window.setInterval(refresh, 30_000);
    window.addEventListener('pagehide', clear);
    return () => { active = false; window.clearTimeout(timer); window.clearInterval(poll); release(); report.current(fileId, false); window.removeEventListener('pagehide', clear); };
  }, [fileId, load, expiresAt]);
  return <section aria-label={alt} className="min-w-0">{state.fileId === fileId && state.url
    ? <img src={state.url} alt={alt} className="h-auto max-w-full" onLoad={() => onReady(fileId, true)} onError={() => cancel.current()} />
    : <p className="text-muted-foreground">{state.error ? examImageError : 'Loading required image…'}</p>}</section>;
}
