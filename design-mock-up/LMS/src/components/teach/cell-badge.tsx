'use client';

import Link from 'next/link';
import { StatusBadge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import type { Badge } from '@/lib/domain';

/*
  A gradebook cell: icon + words (never colour alone). Scores carry a spoken
  form, and cells with somewhere to go are links with a visible hover.
*/
export function CellBadge({
  b,
  href,
  label,
  className,
}: {
  b: Badge & { spoken?: string };
  href?: string | null;
  /** Extra words for screen readers, such as the student and the item */
  label?: string;
  className?: string;
}) {
  const badge = (
    <StatusBadge tone={b.tone} icon={b.icon} className={cn(href && 'transition-[border-color] duration-150 group-hover:border-current', className)}>
      {b.spoken ? (
        <>
          <span aria-hidden="true">{b.label}</span>
          <span className="sr-only">{b.spoken}</span>
        </>
      ) : (
        b.label
      )}
      {label ? <span className="sr-only">, {label}</span> : null}
    </StatusBadge>
  );
  if (!href) return badge;
  return (
    <Link href={href} className="group inline-flex rounded-md">
      {badge}
    </Link>
  );
}
