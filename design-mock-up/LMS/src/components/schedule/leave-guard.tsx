'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlay';

/*
  Unsaved-changes guard: the browser's own prompt on reload or close, and a
  dialog for links inside the app (caught before the router sees the click).
*/
export function LeaveGuard({
  when,
  title,
  body,
  stayLabel,
  leaveLabel = 'Leave without saving',
}: {
  when: boolean;
  title: string;
  body: string;
  stayLabel: string;
  leaveLabel?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!when) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(url.pathname + url.search + url.hash);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [when]);

  return (
    <Dialog
      open={pending !== null}
      onOpenChange={(v) => {
        if (!v) setPending(null);
      }}
      size="sm"
      title={title}
      description={body}
      footer={
        <>
          <Button variant="ghost" onClick={() => setPending(null)}>
            {stayLabel}
          </Button>
          <Button
            variant="danger-outline"
            onClick={() => {
              const to = pending;
              setPending(null);
              if (to) router.push(to);
            }}
          >
            {leaveLabel}
          </Button>
        </>
      }
    />
  );
}
