'use client';

import * as React from 'react';
import { Award, ChevronRight, Info } from 'lucide-react';
import { Card, EmptyState, Section } from '@/components/kit/page';
import { KindChip, Prose, ScoreText } from '@/components/kit/lms';
import { Segmented } from '@/components/ui/field';
import { useChild } from '@/components/family/child-context';
import { ClassSummary } from '@/components/work/class-summary';
import { kindText, scoreProps, whenShort, workRows, type WorkRowModel } from '@/components/work/rows';
import { personById, submissionOf } from '@/lib/domain';
import { fmtDate } from '@/lib/format';
import { useDB } from '@/lib/store';
import type { DB } from '@/lib/types';

type Kind = 'all' | 'homework' | 'test';

/*
  The child's results, read-only: score in the one format, when it came
  back, and for writing the tutor's feedback behind a disclosure.
*/
export default function ChildResultsPage() {
  const db = useDB();
  const { child } = useChild();
  const [kind, setKind] = React.useState<Kind>('all');
  const rows = workRows(db, child.id, { includePast: true })
    .filter((r) => r.w.resultAt && r.w.score)
    .sort((a, b) => b.w.resultAt!.localeCompare(a.w.resultAt!));
  const shown = kind === 'all' ? rows : rows.filter((r) => r.w.kind === kind);

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-12">
      <Section index="01" title="Results" description={`Feedback and test scores for ${child.firstName}, newest first.`} className="min-w-0">
        {rows.length ? (
          <>
            <div className="mb-3">
              <Segmented
                ariaLabel="Show results"
                value={kind}
                onValueChange={setKind}
                options={[
                  { value: 'all', label: 'All', count: rows.length },
                  { value: 'homework', label: 'Writing', count: rows.filter((r) => r.w.kind === 'homework').length },
                  { value: 'test', label: 'Online tests', count: rows.filter((r) => r.w.kind === 'test').length },
                ]}
              />
            </div>
            {shown.length ? (
              <Card>
                <ul>
                  {shown.map((r) => (
                    <ResultRow key={r.w.key} db={db} r={r} studentId={child.id} />
                  ))}
                </ul>
              </Card>
            ) : (
              <EmptyState icon={Award} title="Nothing of this kind yet" body="Choose All to see every result." />
            )}
          </>
        ) : (
          <EmptyState
            icon={Award}
            title={`No results for ${child.firstName} yet`}
            body="Feedback on writing and test scores appear here once they come back."
          />
        )}
      </Section>
      <aside aria-label="Summary" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
        <ClassSummary rows={rows} />
      </aside>
    </div>
  );
}

function ResultRow({ db, r, studentId }: { db: DB; r: WorkRowModel; studentId: string }) {
  const s = scoreProps(r.w)!;
  const sub = r.w.kind === 'homework' ? submissionOf(db, r.w.id, studentId) : undefined;
  const m = sub?.marking;
  const tutor = m?.publishedBy ? personById(db, m.publishedBy) : undefined;
  return (
    <li className="border-b border-line px-4 py-4 last:border-0 sm:px-5">
      <div className="flex items-start gap-3">
        <KindChip kind={r.w.kind} className="max-sm:hidden" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="min-w-0 text-sm font-medium text-ink">{r.w.title}</h3>
            <ScoreText {...s} />
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {r.cls.name} · {kindText[r.w.kind]} · {r.w.kind === 'homework' ? 'Feedback' : 'Submitted'} {whenShort(r.w.resultAt!)}
          </p>
          {m ? (
            <details className="group mt-2.5">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-xs font-medium text-ink-2 transition-colors duration-150 hover:text-accent [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-3.5 transition-[rotate] duration-150 group-open:rotate-90" aria-hidden="true" />
                Read the tutor’s feedback
              </summary>
              <div className="mt-2 rounded-xl border border-line bg-paper px-4 py-3">
                {m.feedback.trim() ? <Prose text={m.feedback} className="text-sm" /> : <p className="text-sm text-muted">The tutor hasn’t added a comment.</p>}
                <p className="mt-3 text-xs text-muted">
                  {tutor ? `${tutor.name} · ` : ''}
                  {fmtDate(m.publishedAt)}
                </p>
                {m.amendedAt ? (
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-info-fg">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Updated by the tutor on {fmtDate(m.amendedAt)}
                      {m.amendNote ? `: ${m.amendNote}` : ''}
                    </span>
                  </p>
                ) : null}
              </div>
            </details>
          ) : null}
        </div>
      </div>
    </li>
  );
}
