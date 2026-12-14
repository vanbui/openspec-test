'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Native details/summary for secondary detail (UI16-06, UI16-07, UI16-08). `secondary` opens at 768px and wider and
 * starts closed below it; `about` always starts closed; `mobileOpen` keeps one secondary section open on phones too.
 * The server renders it open, so content is never hidden without script. A user's own toggle is kept through
 * re-renders and resizes; give the component a `key` of the admitted record or identity to reset it.
 */
export function SecondaryDetails({ summary, children, variant = 'secondary', mobileOpen = false, className, summaryClassName }: {
  summary: ReactNode; children: ReactNode; variant?: 'secondary' | 'about'; mobileOpen?: boolean; className?: string; summaryClassName?: string;
}) {
  const [open, setOpen] = useState(variant !== 'about');
  const element = useRef<HTMLDetailsElement>(null);
  const chosen = useRef(false);
  const settled = useRef(false);
  useEffect(() => {
    if (settled.current) return;
    settled.current = true;
    // A reader who toggled the server-rendered section before hydration keeps that choice.
    if (element.current && element.current.open !== open) { chosen.current = true; setOpen(element.current.open); return; }
    if (variant === 'secondary' && !mobileOpen && !chosen.current && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767.98px)').matches) setOpen(false);
  }, [variant, mobileOpen]);
  return <details ref={element} data-slot="secondary-details" open={open} className={cn('group min-w-0', className)}
    onToggle={event => { const next = event.currentTarget.open; if (next !== open) { chosen.current = true; setOpen(next); } }}>
    <summary className={cn('lms-action flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden', summaryClassName)}>
      <span className="min-w-0 wrap-anywhere">{summary}</span>
      <ChevronDown className="lms-icon shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
    </summary>
    <div className="min-w-0 pt-2">{children}</div>
  </details>;
}
