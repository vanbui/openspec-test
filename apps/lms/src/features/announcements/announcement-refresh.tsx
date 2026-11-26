'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { LocalTime } from '@/components/page/local-time';
import { Button } from '@/components/ui/button';
import { LiveMessage } from '@/features/shell/states';
const subscribe = () => () => {};
/** Native GET navigation rechecks all content and never retains a previous private body on failure. */
export function AnnouncementRefresh({ classId, action, label, retryAt }: { classId?: string; action?: string; label: string; retryAt?: number }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [allowed, setAllowed] = useState(retryAt === undefined);
  useEffect(() => {
    if (retryAt === undefined) { setAllowed(true); return; }
    const check = () => setAllowed(Date.now() >= retryAt);
    check(); const timer = window.setInterval(check, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  return <form method="get" action={action}>{classId && <input type="hidden" name="classId" value={classId} />}{retryAt !== undefined && !allowed && <LiveMessage>Try again after <LocalTime value={new Date(retryAt).toISOString()} /></LiveMessage>}<Button type="submit" variant="outline" disabled={!ready || !allowed}>{label}</Button></form>;
}
