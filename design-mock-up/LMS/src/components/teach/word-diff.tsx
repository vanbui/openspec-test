'use client';

import * as React from 'react';
import { cn } from '@/lib/cn';
import { changeCount, diffWords } from './diff';

/*
  "Show changes": the corrected copy with removed words struck through and
  added words underlined. Colour is a companion only: the strike and the
  underline carry the meaning, and screen readers hear "removed" and "added".
*/
export function WordDiff({
  from,
  to,
  className,
  empty = 'No correction yet.',
}: {
  from: string;
  to: string;
  className?: string;
  empty?: string;
}) {
  const parts = React.useMemo(() => (to.trim() ? diffWords(from, to) : []), [from, to]);
  if (!to.trim()) return <p className={cn('text-sm text-muted', className)}>{empty}</p>;
  const n = changeCount(parts);
  return (
    <div className={className}>
      <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="font-medium text-ink-2">{n === 0 ? 'No changes from the essay' : n === 1 ? '1 change' : `${n} changes`}</span>
        {n ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <del className="rounded-sm bg-danger-bg px-1 text-danger-fg decoration-1">removed</del>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ins className="rounded-sm bg-success-bg px-1 text-success-fg underline decoration-1 underline-offset-2">added</ins>
            </span>
          </>
        ) : null}
      </p>
      <div className="whitespace-pre-wrap font-serif text-[1.0625rem] leading-[1.75] text-ink-2 [overflow-wrap:anywhere]">
        {parts.map((p, i) =>
          p.type === 'same' ? (
            <React.Fragment key={i}>{p.text}</React.Fragment>
          ) : p.type === 'del' ? (
            <del key={i} className="rounded-sm bg-danger-bg text-danger-fg decoration-danger-fg/70 decoration-1">
              <span className="sr-only"> removed: </span>
              {p.text}
            </del>
          ) : (
            <ins key={i} className="rounded-sm bg-success-bg text-success-fg underline decoration-success-fg/70 decoration-1 underline-offset-[3px]">
              <span className="sr-only"> added: </span>
              {p.text}
            </ins>
          ),
        )}
      </div>
    </div>
  );
}
