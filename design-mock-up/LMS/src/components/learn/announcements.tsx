'use client';

import Link from 'next/link';
import { ChevronRight, Pin } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { classesFor } from '@/lib/domain';
import { fmtShort } from '@/lib/format';
import type { Announcement, DB, Person } from '@/lib/types';

/* Announcement rows shared by the list, the class page and Home-like summaries. */

/** "Posted 3 Dec" */
export const postedText = (a: Announcement) => `Posted ${fmtShort(a.start)}`;

/** The viewer's classes an announcement went to: "All your classes" or their names */
export function forClassesText(db: DB, me: Person, a: Announcement) {
  const mine = classesFor(db, me);
  const hit = mine.filter((c) => a.classIds.includes(c.id));
  if (mine.length > 1 && hit.length === mine.length) return 'All your classes';
  return hit.map((c) => c.name).join(', ');
}

export function AnnouncementRow({
  db,
  me,
  a,
  excerpt = false,
  showClasses = true,
}: {
  db: DB;
  me: Person;
  a: Announcement;
  excerpt?: boolean;
  showClasses?: boolean;
}) {
  const unread = !a.readBy.includes(me.id);
  const lead = a.body.split(/\n{2,}/)[0];
  return (
    <li className="border-b border-line last:border-0">
      <Link href={`/announcements/${a.id}`} className="group flex gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-hover sm:px-5">
        <span aria-hidden="true" className="mt-[0.4375rem] flex size-2 shrink-0">
          {unread ? <span className="size-2 rounded-full bg-accent" /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {unread ? <span className="sr-only">Unread: </span> : null}
            <span
              className={cn(
                'text-sm transition-colors duration-150 group-hover:text-accent',
                unread ? 'font-medium text-ink' : 'text-ink-2',
              )}
            >
              {a.title}
            </span>
            {a.pinned ? (
              <StatusBadge tone="neutral" icon={Pin}>
                Pinned
              </StatusBadge>
            ) : null}
          </span>
          {excerpt ? <span className="mt-1 line-clamp-2 block text-[0.8125rem] leading-relaxed text-muted">{lead}</span> : null}
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[0.6875rem] text-muted">
            <span>{postedText(a)}</span>
            <span aria-hidden="true" className="text-faint">
              ·
            </span>
            <span>{a.author}</span>
            {showClasses ? (
              <>
                <span aria-hidden="true" className="text-faint">
                  ·
                </span>
                <span>{forClassesText(db, me, a)}</span>
              </>
            ) : null}
          </span>
        </span>
        <ChevronRight
          className="mt-0.5 size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}
