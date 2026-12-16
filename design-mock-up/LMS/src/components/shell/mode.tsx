'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/cn';

/*
  Shell modes. A page can ask the frame to step back while someone does
  focused work:

  - 'focus': no side rail, no top bar, no phone tab bar. The page draws its
    own <FocusBar> (sitting a test, writing, practising).
  - 'compact': the side rail folds to icons to give a wide workspace room
    (marking beside a queue).

  Usage: call useShellMode('focus') in the component that is on screen while
  the mode applies. Pass null or false to stay in the normal frame.
*/

export type ShellMode = 'focus' | 'compact';

const counts: Record<ShellMode, number> = { focus: 0, compact: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const snapshot = (): ShellMode | '' => (counts.focus > 0 ? 'focus' : counts.compact > 0 ? 'compact' : '');
const serverSnapshot = (): ShellMode | '' => '';

// Before paint in the browser, so the frame never flashes around a focused page
const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

export function useShellMode(mode: ShellMode | null | false | undefined) {
  useIsoLayoutEffect(() => {
    if (!mode) return;
    counts[mode] += 1;
    emit();
    return () => {
      counts[mode] -= 1;
      emit();
    };
  }, [mode]);
}

/** For the shell: the mode pages are asking for right now */
export function useActiveShellMode() {
  return React.useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/*
  The slim bar a focused page shows instead of the app frame: a way out on
  the left, what you are doing in the middle, the page's own controls
  (timer, save state, submit) on the right.
*/
export function FocusBar({
  leave,
  title,
  meta,
  children,
  className,
}: {
  /** Where "leave" goes: a link, or a handler when the page needs to confirm first */
  leave: { label: string; href?: string; onClick?: () => void };
  title: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const leaveCls =
    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-card pl-2.5 pr-3 max-sm:size-11 max-sm:justify-center max-sm:px-0 text-xs font-medium text-ink-2 transition-[border-color,color,scale] duration-150 ease-[var(--ease-out)] hover:border-field hover:text-ink active:scale-95';
  const inner = (
    <>
      <ArrowLeft className="size-4" aria-hidden="true" />
      <span className="max-sm:sr-only">{leave.label}</span>
    </>
  );
  return (
    <header
      className={cn(
        'no-print bar-glass sticky top-0 z-40 flex min-h-14 items-center gap-3 border-b border-line px-3 py-2 sm:px-5',
        className,
      )}
    >
      {leave.href ? (
        <Link href={leave.href} className={leaveCls} aria-label={leave.label}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={leave.onClick} className={leaveCls} aria-label={leave.label}>
          {inner}
        </button>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-base font-medium leading-tight tracking-tight text-ink">{title}</p>
        {meta ? <p className="truncate font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-muted">{meta}</p> : null}
      </div>
      {children ? <div className="flex shrink-0 items-center gap-2">{children}</div> : null}
    </header>
  );
}
