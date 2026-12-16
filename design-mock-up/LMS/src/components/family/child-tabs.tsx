'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

/*
  The child's pages as a segmented strip of links. It scrolls sideways on
  phones (with a fade while more tabs wait off-screen), keeps the current tab
  in view, and the marker slides between tabs because the frame stays mounted.
*/

export const childTabs = [
  { seg: '', label: 'Overview' },
  { seg: 'timetable', label: 'Timetable' },
  { seg: 'work', label: 'To do' },
  { seg: 'results', label: 'Results' },
  { seg: 'attendance', label: 'Attendance' },
  { seg: 'progress', label: 'Progress' },
  { seg: 'consents', label: 'Consents' },
] as const;

export type ChildTab = (typeof childTabs)[number];

export function tabOf(pathname: string, base: string): ChildTab {
  const seg = pathname.slice(base.length).replace(/^\//, '').split('/')[0] ?? '';
  return childTabs.find((t) => t.seg === seg) ?? childTabs[0];
}

export function ChildTabs({
  base,
  label,
  counts = {},
}: {
  base: string;
  label: string;
  counts?: Partial<Record<ChildTab['seg'], number>>;
}) {
  const pathname = usePathname();
  const current = tabOf(pathname, base);
  const scroller = React.useRef<HTMLDivElement>(null);
  const [marker, setMarker] = React.useState<{ left: number; width: number } | null>(null);
  const [more, setMore] = React.useState(false);

  const checkMore = React.useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  React.useLayoutEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const el = root.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el) return;
    const measure = () => {
      setMarker({ left: el.offsetLeft, width: el.offsetWidth });
      checkMore();
    };
    measure();
    const left = el.offsetLeft;
    const right = left + el.offsetWidth;
    if (left < root.scrollLeft || right > root.scrollLeft + root.clientWidth) root.scrollLeft = Math.max(0, left - 24);
    checkMore();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [current.seg, checkMore]);

  return (
    <nav aria-label={label} className="min-w-0">
      <div
        ref={scroller}
        onScroll={checkMore}
        className={cn(
          'scroll-quiet relative inline-flex max-w-full overflow-x-auto rounded-full border border-line-strong bg-card p-0.5',
          more && 'scroll-fade-end',
        )}
      >
        {marker ? (
          <span
            aria-hidden="true"
            className="slide-marker absolute bottom-0.5 left-0 top-0.5 rounded-full bg-accent-soft"
            style={{ width: marker.width, transform: `translateX(${marker.left}px)` }}
          />
        ) : null}
        <ul className="flex items-center gap-0.5">
          {childTabs.map((t) => {
            const on = t.seg === current.seg;
            const n = counts[t.seg];
            return (
              <li key={t.seg} className="shrink-0">
                <Link
                  href={t.seg ? `${base}/${t.seg}` : base}
                  aria-current={on ? 'page' : undefined}
                  scroll={false}
                  className={cn(
                    'relative z-10 inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[0.8125rem] font-medium transition-colors duration-150 pointer-coarse:h-11',
                    on ? 'text-accent' : 'text-muted hover:text-ink',
                    !marker && on && 'bg-accent-soft',
                  )}
                >
                  {t.label}
                  {n ? (
                    <span className="tabular font-mono text-[0.6875rem]">
                      {n}
                      <span className="sr-only"> open</span>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
