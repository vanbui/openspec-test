'use client';
import Link from 'next/link';
import { PAGE_UNAVAILABLE } from '@/features/shell/page-unavailable';
import { Breadcrumb, type Crumb } from '@/components/ui/breadcrumb';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { refreshPlayback } from './playback-actions';
import { playbackSchema, type PlaybackResource } from './playback-schema';
import type { PlaybackModel } from './playback-service';
import { PageHeader } from '@/components/page/page-header';
import { EmptyState, FailureNotice, LiveMessage } from '@/features/shell/states';
import { LocalTime } from '@/components/page/local-time';
const subscribe = () => () => {};
export function VideoViewer(props: { initial: PlaybackModel; resource: PlaybackResource; classId?: string; trail?: Crumb[] }) {
  return <Player key={`${props.resource}:${props.initial.scope}:${props.initial.media.documentId}`} {...props} />;
}
function Player({ initial, resource, trail }: { initial: PlaybackModel; resource: PlaybackResource; classId?: string; trail?: Crumb[] }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [media, setMedia] = useState(initial.media), [state, setState] = useState<'ready' | 'loading' | 'failed' | 'expired' | 'blocked'>('ready');
  const [retryAt, setRetryAt] = useState(0), [clock, setClock] = useState(0);
  const video = useRef<HTMLVideoElement>(null), position = useRef(0), generation = useRef(0);
  const attachVideo = useCallback((node: HTMLVideoElement | null) => {
    const previous = video.current;
    if (previous && previous !== node) { previous.pause(); previous.removeAttribute('src'); previous.load(); }
    video.current = node;
  }, []);
  const stop = () => { const node = video.current; if (node) { node.pause(); node.removeAttribute('src'); node.load(); } };
  useEffect(() => {
    const block = () => { generation.current++; stop(); setState('blocked'); };
    const storage = (event: StorageEvent) => { if (event.key === null || event.key?.includes('auth')) block(); };
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('next-auth') : undefined;
    if (channel) channel.onmessage = block;
    window.addEventListener('pagehide', block); window.addEventListener('storage', storage);
    return () => { generation.current++; stop(); channel?.close(); window.removeEventListener('pagehide', block); window.removeEventListener('storage', storage); };
  }, []);
  useEffect(() => { if (!retryAt) return; const timer = window.setInterval(() => setClock(Date.now()), 1000); return () => window.clearInterval(timer); }, [retryAt]);
  async function refresh() {
    const version = ++generation.current;
    position.current = video.current?.currentTime || position.current;
    stop(); setState('loading');
    try {
      const result = await refreshPlayback({ resource, id: initial.media.documentId, scope: initial.scope });
      if (version !== generation.current) return;
      if (result.status === 'available') {
        const parsed = playbackSchema.safeParse(result.data.media);
        if (!parsed.success || (parsed.data.playbackUrl && parsed.data.uploadStatus !== 'READY') || result.data.scope !== initial.scope || parsed.data.documentId !== initial.media.documentId) { setState('blocked'); return; }
        setMedia(parsed.data); setState('ready'); setRetryAt(0);
      } else if (['refused', 'expired', 'not-found'].includes(result.status) || (result.status === 'unavailable' && result.reason === 'malformed')) setState('blocked');
      else { setState('failed'); if (result.status === 'rate-limited') { setRetryAt(result.retryAt ?? 0); setClock(Date.now()); } }
    } catch { if (version === generation.current) setState('failed'); }
  }
  const label = resource === 'recording' ? 'recording' : 'homework video';
  const playable = !!media.playbackUrl && media.uploadStatus === 'READY';
  return <article aria-label={`${label} content`} className="mx-auto w-full max-w-3xl min-w-0 space-y-6 wrap-anywhere">
    {state === 'blocked' ? <><PageHeader title="Page unavailable" /><FailureNotice message={PAGE_UNAVAILABLE}><Link className="lms-inline-link" href="/classes">View my classes</Link></FailureNotice></> : <>
      <PageHeader breadcrumb={<Breadcrumb trail={trail} current={media.title?.trim() || (resource === 'recording' ? 'Class recording' : 'Homework video')} />} title={media.title?.trim() || (resource === 'recording' ? 'Class recording' : 'Homework video')} />
      {state === 'ready' && <>
        {media.description?.trim() && <p className="whitespace-pre-wrap">{media.description.trim()}</p>}
        {media.uploadDate && <p><LocalTime value={media.uploadDate} prefix="Uploaded" /></p>}
        <p role="note">An accessible version is not available for this video yet. Ask your tutor for an accessible version.</p>
        {media.playbackUrl && media.uploadStatus === 'READY' ? <video ref={attachVideo} aria-label={resource === 'recording' ? 'Class recording player' : 'Homework video player'} controls={ready} preload="none" className="aspect-video w-full bg-muted" src={ready ? media.playbackUrl : undefined} onError={() => { position.current = video.current?.currentTime || position.current; stop(); setState('expired'); }} onLoadedMetadata={() => { const node = video.current; if (node && Number.isFinite(node.duration) && position.current > 0 && position.current < node.duration) { try { node.currentTime = position.current; } catch { position.current = 0; } } }} /> : <EmptyState message={`This ${label} isn't ready yet.`} />}
      </>}
      {state === 'loading' && <LiveMessage>Loading video…</LiveMessage>}
      {(state === 'expired' || state === 'failed') && <LiveMessage urgent>{`We couldn't play this ${label}. Try again later.`}</LiveMessage>}
      {retryAt > clock && <LiveMessage>Try again after <LocalTime value={new Date(retryAt).toISOString()} />.</LiveMessage>}
      <Button variant="outline" disabled={!ready || state === 'loading' || retryAt > clock} onClick={() => void refresh()}>{state === 'failed' || state === 'expired' ? 'Retry playback' : !playable ? `Check ${label}` : 'Refresh playback access'}</Button>
    </>}
  </article>;
}
