'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { useAnnouncementRefusal } from '@/features/announcements/announcement-content';
import { useRequiredMedia } from './required-media';
import { imageAdmission } from './image-admission';
import { loadPrivateFile } from './private-file-actions';
import { LiveMessage, UnavailableSection } from '@/features/shell/states';
const subscribe = () => () => {};
export function PrivateImage({ fileId, scope, alt = 'Announcement attachment', onReady }: { fileId: string; scope: string; alt?: string; onReady?: (fileId: string, loaded: boolean) => void }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const refuse = useAnnouncementRefusal();
  const { report: contextReport } = useRequiredMedia();
  const onReadyRef = useRef(onReady); onReadyRef.current = onReady;
  const report = useCallback((id: string, loaded: boolean) => { contextReport(id, loaded); onReadyRef.current?.(id, loaded); }, [contextReport]);
  const [attempt, setAttempt] = useState(0);
  const [retryAllowed, setRetryAllowed] = useState(true);
  const [state, setState] = useState<{ key: string; url?: string; error?: boolean; retryAt?: number }>({ key: '' });
  useEffect(() => {
    if (state.retryAt === undefined) { setRetryAllowed(true); return; }
    const check = () => setRetryAllowed(Date.now() >= state.retryAt!);
    check(); const timer = window.setInterval(check, 1000);
    return () => window.clearInterval(timer);
  }, [state.retryAt]);
  const controller = useRef<AbortController | undefined>(undefined);
  const generation = useRef(0), blob = useRef<string | undefined>(undefined);
  const key = `${scope}:${fileId}:${attempt}`;
  function release() { if (blob.current) URL.revokeObjectURL(blob.current); blob.current = undefined; }
  function cancel() { controller.current?.abort(); report(fileId, false); generation.current++; release(); setState({ key, error: true }); }
  useEffect(() => {
    const version = ++generation.current;
    const abort = new AbortController(); controller.current = abort;
    report(fileId, false); release(); setState({ key });
    void imageAdmission(abort.signal).then(async releaseSlot => {
      try { return await loadPrivateFile({ fileId, scope }); } finally { releaseSlot(); }
    }).then(result => {
      if (version !== generation.current) return;
      if (result.status !== 'available') {
        setState({ key, error: true, ...(result.status === 'rate-limited' ? { retryAt: result.retryAt } : {}) });
        if (['refused', 'expired', 'not-found'].includes(result.status) || (result.status === 'unavailable' && result.reason === 'malformed')) refuse();
        return;
      }
      const url = URL.createObjectURL(new Blob([result.data.bytes], { type: result.data.mime }));
      blob.current = url; setState({ key, url });
    }).catch(() => { if (version === generation.current) setState({ key, error: true }); });
    const storage = (event: StorageEvent) => { if (event.key?.includes('auth') || event.key === null) { cancel(); refuse(); } };
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('next-auth') : undefined;
    if (channel) channel.onmessage = () => { cancel(); refuse(); };
    window.addEventListener('pagehide', cancel); window.addEventListener('storage', storage);
    return () => { abort.abort(); report(fileId, false); generation.current++; release(); channel?.close(); window.removeEventListener('pagehide', cancel); window.removeEventListener('storage', storage); };
    // The identity and retry generation own the lifetime of each object URL.
  }, [fileId, scope, attempt, refuse, report]);
  const current = state.key === key ? state : undefined;
  return <section aria-label={alt === 'Announcement attachment' ? 'Announcement image' : alt} className="min-w-0 space-y-4">
    {current?.url ? <img src={current.url} alt={alt} onLoad={() => report(fileId, true)} className="h-auto max-w-full" onError={() => { report(fileId, false); release(); setState({ key, error: true }); refuse(); }} /> : current?.error ? <UnavailableSection tone="error" message="This image could not be loaded." detail={alt === 'Announcement attachment' ? 'Some announcement content could not be displayed.' : 'Required image content could not be displayed. Dependent work is blocked until it loads.'} action={<Button disabled={!ready || !retryAllowed || (current.retryAt !== undefined && Date.now() < current.retryAt)} onClick={() => setAttempt(value => value + 1)}>Retry image</Button>} /> : <><LiveMessage>{alt === 'Announcement attachment' ? 'Loading announcement image…' : 'Loading required image…'}</LiveMessage><Button disabled={!ready} onClick={cancel}>Cancel image loading</Button></>}
    <p>An accessible version is not available for this image yet. Ask your tutor for an accessible version if the image contains instructions.</p>
  </section>;
}
