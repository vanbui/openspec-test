'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronRight, Eye, Inbox, WifiOff } from 'lucide-react';
import { Card, EmptyState, Facts, Page, PageHeader, Section } from '@/components/kit/page';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { BadgeOf, ClassDot, MasteryBadge } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { attemptResult, band, classById, testBadge, testQuestions, type TestState } from '@/lib/domain';
import { fmtDate, fmtDateTime, plural } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Question } from '@/lib/types';
import { pctText, round1, testStatus, testSummary, tutorTest, windowText } from '@/components/teach/data';
import { ScoreDistribution } from '@/components/teach/score-chart';

export default function TestInsightsPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <Insights />
    </RoleOnly>
  );
}

const stateRank: Record<TestState, number> = { SUBMITTED: 0, IN_PROGRESS: 1, MISSED: 2, NOT_STARTED: 3 };

function Insights() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const t = tutorTest(db, me.id, id);
  usePageTitle(t ? `Insights: ${t.title}` : 'Test insights');
  if (!t) return <RecordNotFound noun="test" back="/teaching/tests" backLabel="Back to tests" />;

  const c = classById(db, t.classId)!;
  const s = testSummary(db, t);
  const qs = testQuestions(db, t);

  /* Per question, across submitted attempts */
  const tally = new Map(qs.map((q) => [q.id, { right: 0, wrong: 0, blank: 0 }]));
  for (const r of s.rows) {
    if (r.state !== 'SUBMITTED' || !r.a) continue;
    for (const p of attemptResult(db, t, r.a).per) {
      const x = tally.get(p.q.id)!;
      if (p.outcome === 'RIGHT') x.right++;
      else if (p.outcome === 'WRONG') x.wrong++;
      else x.blank++;
    }
  }
  const questions = qs
    .map((q, i) => {
      const x = tally.get(q.id)!;
      const n = x.right + x.wrong + x.blank;
      return { q, n: i + 1, ...x, total: n, rate: n ? (x.right / n) * 100 : null };
    })
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || a.n - b.n);

  /* Topic evidence */
  const topics = new Map<string, { correct: number; total: number }>();
  for (const row of questions) {
    for (const tid of row.q.topicIds) {
      const e = topics.get(tid) ?? { correct: 0, total: 0 };
      e.correct += row.right;
      e.total += row.total;
      topics.set(tid, e);
    }
  }
  const topicRows = [...topics.entries()]
    .map(([tid, e]) => ({ topic: db.topics.find((x) => x.id === tid), ...e, rate: e.total ? (e.correct / e.total) * 100 : null }))
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101));

  const students = [...s.rows].sort(
    (a, b) => stateRank[a.state] - stateRank[b.state] || (a.pct ?? 0) - (b.pct ?? 0) || a.p.name.localeCompare(b.p.name),
  );

  const header = (
    <PageHeader
      crumbs={[{ label: 'Tests', href: '/teaching/tests' }, { label: t.title }]}
      eyebrow={
        <span className="inline-flex items-center gap-1.5">
          <ClassDot hue={c.hue} />
          Test insights · {c.name}
        </span>
      }
      title={t.title}
      meta={
        <>
          <BadgeOf b={testStatus(t)} />
          <span>{windowText(t.opens, t.closes)}</span>
        </>
      }
      actions={
        <>
          {t.delivery === 'ONLINE' ? (
            <Button asChild variant="outline">
              <Link href={`/tests/${t.id}/preview`}>
                <Eye aria-hidden="true" />
                Preview
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href={`/classes/${c.id}/gradebook?column=${t.id}`}>In the gradebook</Link>
          </Button>
        </>
      }
    />
  );

  if (t.delivery === 'OFFLINE') {
    return (
      <Page width="read">
        {header}
        <EmptyState
          icon={WifiOff}
          title="This test happens in class"
          body="There are no online answers to analyse. Results are recorded in the gradebook."
        />
      </Page>
    );
  }

  if (!s.submitted) {
    return (
      <Page width="read">
        {header}
        <EmptyState
          icon={Inbox}
          title="No one has submitted this test yet"
          body={`${plural(s.total, 'student')} ${s.total === 1 ? 'is' : 'are'} in this class. ${
            testStatus(t).label === 'Upcoming' ? `It opens ${fmtDateTime(t.opens)}.` : `It closes ${fmtDateTime(t.closes)}.`
          }${s.inProgress ? ` ${s.inProgress} in progress now.` : ''}`}
        />
      </Page>
    );
  }

  return (
    <Page width="read">
      {header}

      <Card className="mb-10 p-5">
        <Facts
          columns={3}
          className="lg:grid-cols-5"
          items={[
            {
              label: 'Submitted',
              value: (
                <span>
                  <span className="tabular font-mono text-base font-medium">
                    {s.submitted} of {s.total}
                  </span>
                  {s.missed || s.inProgress ? (
                    <span className="block text-xs text-muted">
                      {[s.missed ? `${s.missed} missed` : null, s.inProgress ? `${s.inProgress} in progress` : null].filter(Boolean).join(', ')}
                    </span>
                  ) : null}
                </span>
              ),
            },
            { label: 'Mean', value: <span className="tabular font-mono text-base font-medium">{pctText(s.mean)}</span> },
            { label: 'Median', value: <span className="tabular font-mono text-base font-medium">{pctText(s.median)}</span> },
            { label: 'Lowest', value: <span className="tabular font-mono text-base font-medium">{pctText(s.min)}</span> },
            { label: 'Highest', value: <span className="tabular font-mono text-base font-medium">{pctText(s.max)}</span> },
          ]}
        />
      </Card>

      <div className="flex flex-col gap-12">
        <Section index="01" title="Score distribution">
          <Card className="p-5">
            <ScoreDistribution scores={s.scores} />
          </Card>
        </Section>

        <Section index="02" title="Students" description="Lowest score first, then anyone who has not submitted.">
          <Card>
            <ul>
              {students.map((r) => (
                <li key={r.p.id} className="border-b border-line last:border-0">
                  <Link
                    href={`/students/${r.p.id}`}
                    className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5"
                  >
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block text-sm font-medium text-ink group-hover:text-accent">{r.p.name}</span>
                      <span className="block text-xs text-muted">
                        {r.a?.submittedAt ? `Submitted ${fmtDate(r.a.submittedAt)}` : r.state === 'IN_PROGRESS' ? 'Started, not submitted' : 'No attempt'}
                      </span>
                    </span>
                    <BadgeOf b={testBadge[r.state]} />
                    <span className="tabular w-16 text-right font-mono text-sm text-ink">
                      {r.pct != null ? (
                        `${round1(r.pct)}%`
                      ) : (
                        <span className="text-muted">
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">No score</span>
                        </span>
                      )}
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </Section>

        <Section index="03" title="Questions" description="Weakest first, from every submitted attempt.">
          <Card>
            <ol>
              {questions.map((row) => (
                <QuestionRow key={row.q.id} testId={t.id} topicName={(tid) => db.topics.find((x) => x.id === tid)?.title ?? tid} {...row} />
              ))}
            </ol>
          </Card>
        </Section>

        <Section index="04" title="Topics" description="Answers on each topic across this test. A band needs at least 3 answers.">
          {topicRows.length ? (
            <Card>
              <ul>
                {topicRows.map((r) => (
                  <li key={r.topic?.id ?? 'x'} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-4 py-3 last:border-0 sm:px-5">
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block text-sm text-ink">{r.topic?.title ?? 'Topic'}</span>
                      <span className="tabular block font-mono text-[0.6875rem] text-muted">{r.topic?.code}</span>
                    </span>
                    <span className="tabular text-xs text-ink-2">
                      {r.correct} of {r.total} right
                    </span>
                    <span className="tabular w-14 text-right font-mono text-sm text-ink">{pctText(r.rate)}</span>
                    <MasteryBadge band={band(r.correct, r.total)} className="min-w-[6.5rem] justify-center" />
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState title="No topics on these questions" />
          )}
        </Section>
      </div>
    </Page>
  );
}

function QuestionRow({
  q,
  n,
  right,
  wrong,
  blank,
  total,
  rate,
  testId,
  topicName,
}: {
  q: Question;
  n: number;
  right: number;
  wrong: number;
  blank: number;
  total: number;
  rate: number | null;
  testId: string;
  topicName: (id: string) => string;
}) {
  const stem = q.body.length > 200 ? `${q.body.slice(0, 197).trimEnd()}…` : q.body;
  const seg = (v: number) => (total ? `${(v / total) * 100}%` : '0%');
  return (
    <li className="border-b border-line px-4 py-4 last:border-0 sm:px-5">
      <div className="flex items-start gap-3">
        <span className="tabular mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border border-line-strong bg-paper font-mono text-xs text-ink-2">
          {n}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink">
            <span className="sr-only">Question {n}: </span>
            {stem}
          </p>
          <p className="mt-1 text-xs text-muted">{q.topicIds.map(topicName).join(', ')}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <span aria-hidden="true" className="flex h-2 w-full max-w-xs gap-0.5 overflow-hidden rounded-full sm:w-56">
              {right ? <span className="h-full rounded-sm bg-success-fg" style={{ width: seg(right) }} /> : null}
              {wrong ? <span className="h-full rounded-sm bg-danger-fg" style={{ width: seg(wrong) }} /> : null}
              {blank ? <span className="h-full rounded-sm bg-line-strong" style={{ width: seg(blank) }} /> : null}
            </span>
            <span className="tabular flex flex-wrap gap-x-3 text-xs text-ink-2">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-sm bg-success-fg" aria-hidden="true" />
                {right} correct
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-sm bg-danger-fg" aria-hidden="true" />
                {wrong} incorrect
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-sm bg-line-strong" aria-hidden="true" />
                {blank} unanswered
              </span>
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="tabular font-mono text-sm font-medium text-ink">
            {rate == null ? '—' : `${Math.round(rate)}%`}
            <span className="sr-only"> correct</span>
          </span>
          <Link href={`/tests/${testId}/preview#q-${n}`} className="link text-xs">
            Preview<span className="sr-only"> question {n}</span>
          </Link>
        </div>
      </div>
    </li>
  );
}
