'use client';

import { Card } from '@/components/kit/page';
import { ClassDot, ScoreText } from '@/components/kit/lms';
import { plural } from '@/lib/format';
import { classSummary, type WorkRowModel } from './rows';

/*
  A quiet per-class summary for results: the mean test score and the
  writing average, in the same score format as every row. Not a tile strip.
*/
export function ClassSummary({ rows, title = 'By class' }: { rows: WorkRowModel[]; title?: string }) {
  const list = classSummary(rows);
  if (!list.length) return null;
  return (
    <section aria-labelledby="by-class-title">
      <h2 id="by-class-title" className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
        {title}
      </h2>
      <Card>
        <ul>
          {list.map(({ cls, tests, writing }) => (
            <li key={cls.id} className="border-b border-line px-4 py-3 last:border-0">
              <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <ClassDot hue={cls.hue} />
                {cls.name}
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <dt className="text-xs text-muted">Tests, mean</dt>
                  <dd className="mt-0.5">
                    {tests ? (
                      <>
                        <ScoreText pct={tests.mean} />
                        <span className="ml-1.5 text-xs text-muted">{plural(tests.count, 'test')}</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted">No tests yet</span>
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">Writing, average</dt>
                  <dd className="mt-0.5">
                    {writing ? (
                      <>
                        <ScoreText points={writing.points} max={writing.max} />
                        <span className="ml-1.5 text-xs text-muted">{plural(writing.count, 'piece')}</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted">No writing yet</span>
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
