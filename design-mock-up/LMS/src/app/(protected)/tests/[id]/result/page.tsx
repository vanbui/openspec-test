'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight, BookOpen, CheckCircle2, CircleDashed, Hourglass, Target, XCircle } from 'lucide-react';
import { Card, Dot, EmptyState, Micro, Page, PageHeader, Section } from '@/components/kit/page';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { ClassLabel, PassagePanel, QuestionView, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { StatusBadge, type Tone } from '@/components/ui/badge';
import { Switch } from '@/components/ui/field';
import { Redirect } from '@/components/work/redirect';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { attemptOf, attemptResult, classesOfStudent, testBadge, testState } from '@/lib/domain';
import { fmtDateTime, plural } from '@/lib/format';
import type { Outcome } from '@/lib/scoring';
import type { LucideIcon } from 'lucide-react';

export default function TestResultPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { isTutor } = useSession();
  const t = db.tests.find((x) => x.id === id);
  usePageTitle(t ? `Result: ${t.title}` : 'Test result');
  // Tutors see how the class did
  if (isTutor) return <Redirect to={`/tests/${id}/insights`} />;
  return (
    <RoleOnly roles={['student']} enrolled>
      <StudentResult id={id} />
    </RoleOnly>
  );
}

const outcomeStyle: Record<Outcome, { label: string; tone: Tone; icon: LucideIcon }> = {
  RIGHT: { label: 'Right', tone: 'success', icon: CheckCircle2 },
  WRONG: { label: 'Wrong', tone: 'danger', icon: XCircle },
  UNANSWERED: { label: 'Unanswered', tone: 'neutral', icon: CircleDashed },
};

function StudentResult({ id }: { id: string }) {
  const db = useDB();
  const { me } = useSession();
  const [onlyMissed, setOnlyMissed] = React.useState(false);
  const t = db.tests.find((x) => x.id === id);
  const cls = t && t.type === 'MODULE' ? classesOfStudent(db, me.id).find((c) => c.id === t.classId) : undefined;
  if (!t || !cls) return <RecordNotFound noun="test" back="/results" backLabel="Back to results" />;
  const a = attemptOf(db, t.id, me.id);

  const crumbs = [
    { label: 'Results', href: '/results' },
    { label: t.title, href: `/tests/${t.id}` },
    { label: 'Result' },
  ];

  if (!a || a.status !== 'SUBMITTED') {
    const missed = testState(t, a) === 'MISSED';
    return (
      <Page width="read">
        <PageHeader crumbs={crumbs} eyebrow="Online test · Result" title={t.title} />
        <EmptyState
          icon={Hourglass}
          title={missed ? 'No result for this test' : 'Result unavailable'}
          body={
            missed
              ? `This test closed ${fmtDateTime(t.closes)} before it was started. Talk to your tutor if that looks wrong.`
              : 'Your result is available after you submit this test.'
          }
          action={
            <Button asChild variant="outline">
              <Link href={`/tests/${t.id}`}>Go to the test</Link>
            </Button>
          }
        />
      </Page>
    );
  }

  const res = attemptResult(db, t, a);
  const counts = { RIGHT: 0, WRONG: 0, UNANSWERED: 0 } as Record<Outcome, number>;
  res.per.forEach((p) => counts[p.outcome]++);
  const missed = res.per.filter((p) => p.outcome !== 'RIGHT');
  const shown = onlyMissed ? missed : res.per;
  const topics = [...new Set(missed.flatMap((p) => p.q.topicIds))]
    .map((tid) => db.topics.find((x) => x.id === tid))
    .filter((x): x is NonNullable<typeof x> => !!x);
  const subjectLevelId = res.per[0]?.q.subjectLevelId ?? cls.subjectLevelId;

  return (
    <Page width="read">
      <PageHeader
        crumbs={crumbs}
        eyebrow="Online test · Result"
        title={t.title}
        meta={
          <>
            <StatusBadge tone={testBadge.SUBMITTED.tone} icon={testBadge.SUBMITTED.icon}>
              Submitted
            </StatusBadge>
            <span>{fmtDateTime(a.submittedAt)}</span>
            <Dot />
            <ClassLabel c={cls} />
          </>
        }
      />

      <div className="flex flex-col gap-10">
        <Card as="section" aria-label="Score" className="p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div>
              <Micro>Score</Micro>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2 font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
                <span>
                  {res.points} out of {res.max}
                </span>
                <span className="text-muted">
                  (<ScoreText pct={res.pct} size="lg" />)
                </span>
              </p>
              {a.origin === 'TIMER_EXPIRED' ? (
                <p className="mt-2 text-sm text-ink-2">Time ran out. Your answers were submitted as they were.</p>
              ) : null}
            </div>
            <ul className="flex flex-wrap gap-2" aria-label="Answers">
              {(['RIGHT', 'WRONG', 'UNANSWERED'] as Outcome[]).map((o) => (
                <li key={o}>
                  <StatusBadge tone={outcomeStyle[o].tone} icon={outcomeStyle[o].icon}>
                    {counts[o]} {outcomeStyle[o].label.toLowerCase()}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          </div>

          {missed.length ? (
            <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-sm text-ink-2">
                <p>
                  {plural(missed.length, 'question')} you got wrong or skipped {missed.length === 1 ? 'is' : 'are'} now in your practice.
                </p>
                {topics.length ? (
                  <p className="mt-1 text-xs text-muted">Topics: {topics.map((x) => x.title).join(', ')}</p>
                ) : null}
              </div>
              <Button asChild variant="primary" className="shrink-0">
                <Link href={`/practice/${subjectLevelId}?review=due`}>
                  <Target aria-hidden="true" />
                  Practise these
                </Link>
              </Button>
            </div>
          ) : (
            <p className="mt-5 border-t border-line pt-4 text-sm text-ink-2">Every question right. Nothing to practise from this test.</p>
          )}
        </Card>

        <Section
          index="01"
          title="Your answers"
          id="answers"
          actions={
            missed.length ? <Switch checked={onlyMissed} onCheckedChange={setOnlyMissed} label="Show only wrong and unanswered" /> : null
          }
        >
          <p className="sr-only" aria-live="polite">
            {onlyMissed ? `Showing ${plural(shown.length, 'question')}` : `Showing all ${plural(shown.length, 'question')}`}
          </p>
          <ol className="flex flex-col gap-4">
            {shown.map((p) => {
              const n = res.per.indexOf(p) + 1;
              const passage = p.q.passageId ? db.passages.find((x) => x.id === p.q.passageId) : undefined;
              const st = outcomeStyle[p.outcome];
              const got = p.outcome === 'RIGHT' ? p.q.points : 0;
              return (
                <li key={p.q.id}>
                  <Card as="article" className="p-5 sm:p-6" aria-labelledby={`r-${p.q.id}`}>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 id={`r-${p.q.id}`} className="font-mono text-xs text-muted">
                        Question {n}
                        <span className="sr-only">: {st.label}</span>
                      </h3>
                      <span className="flex items-center gap-2">
                        <StatusBadge tone={st.tone} icon={st.icon}>
                          {st.label}
                        </StatusBadge>
                        <span className="tabular font-mono text-xs text-muted">
                          {got} out of {plural(p.q.points, 'point')}
                        </span>
                      </span>
                    </div>
                    {passage ? (
                      <details className="group mb-4">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:text-accent [&::-webkit-details-marker]:hidden">
                          <BookOpen className="size-3.5" aria-hidden="true" />
                          <span className="group-open:hidden">Show the passage: {passage.title}</span>
                          <span className="hidden group-open:inline">Hide the passage</span>
                        </summary>
                        <PassagePanel passage={passage} className="mt-3" />
                      </details>
                    ) : null}
                    <QuestionView q={p.q} chosen={p.chosen} reveal idPrefix={`res-${t.id}`} />
                  </Card>
                </li>
              );
            })}
          </ol>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href="/results">
                All results
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </Section>
      </div>
    </Page>
  );
}
