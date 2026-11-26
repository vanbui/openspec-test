'use client';

import Link from 'next/link';
import { useSelectedLayoutSegments } from 'next/navigation';

import { cn } from '@/lib/utils';

/*
 * A record split across routes (direction "Record local navigation", X-58; 18-UI-SPEC §1.1): under the page header, a
 * navigation landmark named for the record with one link per route, the current one marked `aria-current="page"` with
 * the 2px ink indicator of §5's tab row. The indicator eases in on the direction's base duration and appears without
 * motion under reduced motion (a CSS transition, no animation class). Below 768px the links fill the width in equal parts
 * at the touch-target height. It renders once in the record's layout (18-17), and Next keeps a layout's render across its
 * child routes, so the current item comes from the selected segment below the layout (`segment`: null for the layout's
 * own page, `risks` for the Risks route), never from the server. Navigation is presentation only: each route gates and
 * Strapi authorises every read.
 */

export type RecordLocalNavItem = { href: string; label: string; segment: string | null };

export function RecordLocalNav({ label, items }: { label: string; items: readonly RecordLocalNavItem[] }) {
  /* WR-22: below the selected segment, the item is the current location (`true`), not the current page. */
  const [selected = null, ...below] = useSelectedLayoutSegments();
  return (
    <nav aria-label={label} className="border-b border-border" data-slot="record-local-nav">
      {/* The type token sits on the list, so no colour utility beside it in one cn() call drops it (tailwind-merge). */}
      <ul className="grid auto-cols-fr grid-flow-col text-button md:flex md:gap-6">
        {items.map((item) => ({ ...item, current: item.segment === selected })).map((item) => (
          <li className="min-w-0" key={item.href}>
            <Link
              aria-current={item.current ? (below.length > 0 ? 'true' : 'page') : undefined}
              className={cn(
                'relative flex min-h-11 items-center justify-center rounded-sm px-2 text-foreground-secondary hover:text-foreground md:min-h-10 md:px-0',
                'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                'after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:origin-center after:scale-x-0 after:bg-foreground',
                'after:transition-transform after:duration-(--duration-base) after:ease-(--ease-out-expo) motion-reduce:after:transition-none',
                item.current && 'text-foreground after:scale-x-100',
              )}
              data-current={item.current || undefined}
              href={item.href}
            >
              <span className="truncate">{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
