'use client';

import { useEffect, useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';

/*
 * 20-UI-SPEC §16 (G-4 "Skeletons"; 20-UI-REVIEW U20-09): what a side sheet or a confirmation loaded on demand shows while
 * its module arrives. Nothing for the first 300ms, so a quick load never flashes; then a skeleton in the surface's own
 * place and shape, which says it is loading.
 */
const DELAY_MS = 300;

const SURFACES = {
  sheet: 'fixed inset-y-0 right-0 z-50 grid w-full content-start gap-4 border-l border-border bg-background p-4 shadow-overlay md:w-3/4 md:max-w-lg',
  dialog: 'fixed top-[50%] left-[50%] z-50 grid w-[min(640px,calc(100vw-32px))] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-2xl border border-border bg-surface p-6 shadow-overlay',
} as const;

export function OnDemandSkeleton({ surface }: { surface: keyof typeof SURFACES }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <div aria-busy="true" className={SURFACES[surface]} data-surface={surface} role="status">
      <span className="sr-only">Loading…</span>
      <Skeleton aria-hidden="true" className="h-6 w-56" />
      <Skeleton aria-hidden="true" className="h-20 w-full" />
      <Skeleton aria-hidden="true" className="h-9 w-40" />
    </div>
  );
}
