'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BarChart3, WifiOff } from 'lucide-react';
import { Card, EmptyState, Facts, Page, PageHeader } from '@/components/kit/page';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { BadgeOf, ClassDot, PassagePanel, QuestionView } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { classById, testQuestions } from '@/lib/domain';
import { fmtDuration, plural } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Passage, Question } from '@/lib/types';
import { testStatus, tutorTest, windowText } from '@/components/teach/data';

export default function TestPreviewPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <Preview />
    </RoleOnly>
  );
}

function Preview() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const t = tutorTest(db, me.id, id);
  usePageTitle(t ? `Preview: ${t.title}` : 'Test preview');
  if (!t) return <RecordNotFound noun="test" back="/teaching/tests" backLabel="Back to tests" />;

  const c = classById(db, t.classId)!;
  const qs = testQuestions(db, t);
  const points = qs.reduce((s, q) => s + q.points, 0);
  const topicName = (tid: string) => db.topics.find((x) => x.id === tid)?.title ?? tid;

  // Questions that share a passage sit under it
  const groups: { passage?: Passage; items: { q: Question; n: number }[] }[] = [];
  qs.forEach((q, i) => {
    const last = groups[groups.length - 1];
    if (last && (last.passage?.id ?? null) === (q.passageId ?? null)) last.items.push({ q, n: i + 1 });
    else groups.push({ passage: q.passageId ? db.passages.find((p) => p.id === q.passageId) : undefined, items: [{ q, n: i + 1 }] });
  });

  const header = (
    <PageHeader
      crumbs={[{ label: 'Tests', href: '/teaching/tests' }, { label: t.title }]}
      eyebrow={
        <span className="inline-flex items-center gap-1.5">
          <ClassDot hue={c.hue} />
          Test preview · {c.name}
        </span>
      }
      title={t.title}
      description="Read-only. The right answers are marked, and nothing you do here is recorded."
      actions={
        t.delivery === 'ONLINE' ? (
          <Button asChild variant="outline">
            <Link href={`/tests/${t.id}/insights`}>
              <BarChart3 aria-hidden="true" />
              Insights
            </Link>
          </Button>
        ) : null
      }
    />
  );

  if (t.delivery === 'OFFLINE' || !qs.length) {
    return (
      <Page width="read">
        {header}
        <EmptyState
          icon={WifiOff}
          title={t.delivery === 'OFFLINE' ? 'This test happens in class' : 'No questions in this test yet'}
          body={
            t.delivery === 'OFFLINE'
              ? 'There are no online questions to preview. Results are recorded in the gradebook.'
              : 'Questions appear here once the centre adds them.'
          }
          action={
            <Button asChild variant="outline">
              <Link href={`/classes/${c.id}/gradebook?column=${t.id}`}>Open the gradebook</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  return (
    <Page>
      {header}
      <Card className="mb-8 p-5">
        <Facts
          columns={3}
          className="lg:grid-cols-5"
          items={[
            { label: 'Status', value: <BadgeOf b={testStatus(t)} /> },
            { label: 'Window', value: windowText(t.opens, t.closes) },
            { label: 'Time limit', value: t.durationSec ? fmtDuration(t.durationSec) : 'No time limit' },
            { label: 'Questions', value: plural(qs.length, 'question') },
            { label: 'Points', value: plural(points, 'point') },
          ]}
        />
      </Card>

      <div className="grid gap-8 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Questions" className="lg:sticky lg:top-20 lg:self-start">
          <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Jump to</p>
          <ol className="flex flex-wrap gap-1.5">
            {qs.map((q, i) => (
              <li key={q.id}>
                <a
                  href={`#q-${i + 1}`}
                  className="tabular grid size-9 place-items-center rounded-lg border border-line-strong bg-card font-mono text-xs text-ink-2 transition-[border-color,color] duration-150 hover:border-accent hover:text-accent"
                >
                  <span className="sr-only">Question </span>
                  {i + 1}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex min-w-0 flex-col gap-8">
          {groups.map((g, gi) => (
            <div key={gi} className="flex flex-col gap-4">
              {g.passage ? <PassagePanel passage={g.passage} /> : null}
              {g.items.map(({ q, n }) => (
                <Card key={q.id} as="article" id={`q-${n}`} className="scroll-mt-20 p-5 sm:p-6" aria-label={`Question ${n}`}>
                  <QuestionView q={q} chosen={[]} reveal index={n} idPrefix="pv" />
                  <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-muted">
                    <span>
                      Topics: <span className="text-ink-2">{q.topicIds.map(topicName).join(', ') || 'None'}</span>
                    </span>
                    <span>
                      Difficulty <span className="tabular font-mono text-ink-2">{q.difficulty}</span> of 5
                    </span>
                    <span>{q.mode === 'MULTIPLE' ? 'More than one answer' : 'One answer'}</span>
                  </p>
                </Card>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}
