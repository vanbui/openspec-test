'use client';

import * as React from 'react';
import { changeCount, wordDiff } from './diff';

/*
  The correction shown against the student's writing. Removed words are
  struck through, added words underlined, and both carry hidden "removed" /
  "added" words for screen readers: the change never rests on colour.
*/
export function DiffText({ before, after, className }: { before: string; after: string; className?: string }) {
  const parts = React.useMemo(() => wordDiff(before, after), [before, after]);
  const n = changeCount(parts);
  return (
    <div className={className}>
      <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="tabular font-mono text-ink-2">{n === 1 ? '1 change' : `${n} changes`}</span>
        <span>
          <del className="text-danger-fg line-through decoration-2">Struck through</del> is removed
        </span>
        <span>
          <ins className="text-success-fg underline decoration-2 underline-offset-4">Underlined</ins> is added
        </span>
      </p>
      <div className="whitespace-pre-wrap font-serif text-[1.0625rem] leading-[1.8] text-ink-2">
        {parts.map((p, i) =>
          p.type === 'same' ? (
            <React.Fragment key={i}>{p.text}</React.Fragment>
          ) : p.type === 'del' ? (
            <del key={i} className="rounded-sm bg-danger-bg px-0.5 text-danger-fg line-through decoration-2">
              <span className="sr-only">[removed: </span>
              {p.text}
              <span className="sr-only">]</span>
            </del>
          ) : (
            <ins key={i} className="rounded-sm bg-success-bg px-0.5 text-success-fg underline decoration-2 underline-offset-4">
              <span className="sr-only">[added: </span>
              {p.text}
              <span className="sr-only">]</span>
            </ins>
          ),
        )}
      </div>
    </div>
  );
}
