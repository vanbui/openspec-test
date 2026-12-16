'use client';

import { Prose } from '@/components/kit/lms';
import { RubricList } from '@/components/work/rubric';
import { rubricMax } from '@/lib/scoring';
import { fmtDateTime } from '@/lib/format';
import type { Homework } from '@/lib/types';

/*
  "Task and marking": what was asked and how it will be marked. While
  writing it lives in a panel beside the page (or a sheet on narrower
  screens), so the prompt is always one action away and never in the way.
  Its headings start at h3: the panel or sheet around it holds the h2.
*/
export function Brief({ hw, overdue }: { hw: Homework; overdue?: boolean }) {
  const label = 'font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted';
  return (
    <div className="flex flex-col gap-7">
      <section aria-labelledby="brief-task">
        <h3 id="brief-task" className={label}>
          Task
        </h3>
        <Prose text={hw.prompt} className="mt-2 text-ink" />
        <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3 text-xs text-muted">
          {hw.words ? (
            <div className="flex gap-2">
              <dt className="w-28 shrink-0">Suggested length</dt>
              <dd className="tabular font-mono text-ink-2">
                {hw.words[0]}–{hw.words[1]} words
              </dd>
            </div>
          ) : null}
          <div className="flex gap-2">
            <dt className="w-28 shrink-0">Due</dt>
            <dd className={overdue ? 'font-medium text-warning-fg' : 'text-ink-2'}>{fmtDateTime(hw.due)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="brief-marking">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="brief-marking" className={label}>
            How it’s marked
          </h3>
          <p className="tabular font-mono text-xs text-muted">
            {hw.criteria.length} criteria · {rubricMax(hw.criteria)} marks
          </p>
        </div>
        <div className="mt-3">
          <RubricList criteria={hw.criteria} headingLevel={4} />
        </div>
      </section>
    </div>
  );
}
