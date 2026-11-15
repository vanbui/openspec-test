'use client';

import { useEffect, useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';

/*
 * What the notification panel shows while it waits (Phase 19.1 UI-SPEC §4.3, §4.6), and the one 300ms timer every
 * notification surface waits on before it shows a skeleton (direction §5): the panel's own read, the frames the header
 * control shows before the panel's code arrives, and the Notifications page's navigations (UI-11). The header control
 * imports this module on every route's first load, so it holds nothing more (D-32).
 */

/** Whether a wait has run past the 300ms after which a skeleton shows; it starts again with each new wait. */
export function useLate(waiting: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = window.setTimeout(() => setLate(true), 300);
    return () => {
      window.clearTimeout(timer);
      setLate(false);
    };
  }, [waiting]);
  return waiting && late;
}

/** UI-SPEC §4.3: four skeleton items mirroring the item (an icon, a sentence and a meta block), in a busy list. */
export function NotificationPanelSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Latest notifications" className="notification-panel-list">
      {[0, 1, 2, 3].map((index) => (
        <li aria-hidden="true" className="notification-item notification-item-skeleton" key={index}>
          <Skeleton className="size-4 shrink-0" />
          <span className="notification-item-text">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
          </span>
        </li>
      ))}
    </ul>
  );
}
