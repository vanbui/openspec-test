'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/page/page-header';
import { FailureNotice } from '@/features/shell/states';
import { bodySegments } from './announcement-body';
const RefusalContext = createContext<() => void>(() => {});
export const useAnnouncementRefusal = () => useContext(RefusalContext);
/** A refusal or possible session change discards the entire sensitive subtree. */
export function AnnouncementContent({ children, title = 'Announcement unavailable', message = 'This announcement is not available to you. Refresh the announcement to check your session and class access.' }: { children: ReactNode; title?: string; message?: string }) {
  const [blocked, setBlocked] = useState(false);
  const refuse = useCallback(() => setBlocked(true), []);
  useEffect(() => {
    const storage = (event: StorageEvent) => { if (event.key?.includes('auth') || event.key === null) refuse(); };
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('next-auth') : undefined;
    if (channel) channel.onmessage = refuse;
    window.addEventListener('pagehide', refuse); window.addEventListener('storage', storage);
    return () => { channel?.close(); window.removeEventListener('pagehide', refuse); window.removeEventListener('storage', storage); };
  }, [refuse]);
  if (blocked) return <section className="space-y-4"><PageHeader title={title} /><FailureNotice message={message} /></section>;
  return <RefusalContext value={refuse}>{children}</RefusalContext>;
}

/**
 * R10: the full authored body, always open. Text stays text (React escapes it); only http(s) links from
 * `bodySegments` become same-tab links with their own label. No HTML is injected and no preview is fetched.
 */
export function AnnouncementBody({ body }: { body: string }) {
  return <div aria-label="Announcement body" role="region" className="max-w-prose whitespace-pre-wrap wrap-anywhere">
    {bodySegments(body).map((segment, index) => segment.kind === 'link'
      ? <a key={index} href={segment.href} className="lms-inline-link wrap-anywhere">{segment.text}</a>
      : <span key={index}>{segment.text}</span>)}
  </div>;
}
