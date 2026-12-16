'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRight, Play, RotateCcw } from 'lucide-react';
import { Card, Dot, Facts, Page, PageHeader, Section } from '@/components/kit/page';
import { NextStep, RecordLayout } from '@/components/kit/record';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { ClassLabel, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { Redirect } from '@/components/work/redirect';
import { StatusCell } from '@/components/work/work-list';
import { dueShort, workRows } from '@/components/work/rows';
import { TestPlayer } from '@/components/work/test-player';
import { clearClock, readClock, warnAtFor, writeClock } from '@/components/work/clock';
import { mutate, useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { answerQuestion, saveElapsed, startAttempt, submitAttempt, toggleFlag } from '@/lib/actions';
import { attemptOf, availability, classesOfStudent, testQuestions, testState, type TestState } from '@/lib/domain';
import { fmtClock, fmtDateTime, fmtDay, fmtDuration, fmtRange, fmtTime, plural } from '@/lib/format';
import type { Attempt, Class, DB, Question, Test } from '@/lib/types';

export default function TestPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { isTutor } = useSession();
  const t = db.tests.find((x) => x.id === id);
  usePageTitle(t?.title ?? 'Online test');
  // Tutors see the test as a preview, with answers
  if (isTutor) return <Redirect to={`/tests/${id}/preview`} />;
  return (
    <RoleOnly roles={['student']} enrolled>
      <StudentTest id={id} />
    </RoleOnly>
  );
}

function StudentTest({ id }: { id: string }) {
  const db = useDB();
  const { me } = useSession();
  const [playing, setPlaying] = React.useState(false);
  const t = db.tests.find((x) => x.id === id);
  const cls = t && t.type === 'MODULE' ? classesOfStudent(db, me.id).find((c) => c.id === t.classId) : undefined;
  if (!t || !cls) return <RecordNotFound noun="test" back="/tests" backLabel="Back to online tests" />;
  const a = attemptOf(db, t.id, me.id);
  const qs = testQuestions(db, t);

  if (playing && a) return <Player db={db} t={t} a={a} cls={cls} qs={qs} />;

  const start = () => {
    let attemptId = '';
    mutate((d) => {
      attemptId = startAttempt(d, t.id, me.id).id;
    });
    if (attemptId && !a) writeClock(attemptId, 0);
    setPlaying(true);
    window.scrollTo({ top: 0 });
  };
  return <Intro db={db} t={t} a={a} cls={cls} qs={qs} studentId={me.id} onStart={start} />;
}

/* ---------- Intro: reflects the real state ---------- */

function Intro({
  db,
  t,
  a,
  cls,
  qs,
  studentId,
  onStart,
}: {
  db: DB;
  t: Test;
  a?: Attempt;
  cls: Class;
  qs: Question[];
  studentId: string;
  onStart: () => void;
}) {
  const state = testState(t, a);
  const av = availability(t);
  const row = workRows(db, studentId, { includePast: true }).find((r) => r.w.key === `test-${t.id}`);
  const points = qs.reduce((s, q) => s + q.points, 0);

  // Time spent away counts: if it ran out meanwhile, the attempt submits itself
  const elapsedNow = a && a.status === 'IN_PROGRESS' ? readClock(a.id, a.elapsedSec) : 0;
  const left = t.durationSec && a?.status === 'IN_PROGRESS' ? Math.max(0, t.durationSec - elapsedNow) : null;
  React.useEffect(() => {
    if (left === 0 && a && a.status === 'IN_PROGRESS') {
      mutate((d) => {
        saveElapsed(d, a.id, t.durationSec!);
        submitAttempt(d, a.id, 'TIMER_EXPIRED');
      });
      clearClock(a.id);
    }
  }, [left, a, t.durationSec]);

  const topics = [...new Set(qs.flatMap((q) => q.topicIds))]
    .map((tid) => db.topics.find((x) => x.id === tid))
    .filter((x): x is NonNullable<typeof x> => !!x);

  const next = nextStepFor({ t, a, state, av, left, onStart, points });
  const offline = av === 'OFFLINE';

  return (
    <Page width="read">
      <PageHeader
        crumbs={[
          { label: 'To do', href: '/todo' },
          { label: 'Online tests', href: '/tests' },
          { label: t.title },
        ]}
        eyebrow={offline ? 'Test in class' : 'Online test'}
        title={t.title}
        meta={
          <>
            {row ? <StatusCell r={row} all /> : null}
            <ClassLabel c={cls} />
            {state !== 'SUBMITTED' ? (
              <>
                <Dot />
                <span>Due {dueShort(t.due)}</span>
              </>
            ) : null}
          </>
        }
      />
      <RecordLayout railTop={next} rail={next}>
        <Section index="01" title="About this test">
          <Card className="p-5">
            <Facts
              items={
                offline
                  ? [
                      { label: 'Where', value: 'In class, with your tutor' },
                      { label: 'When', value: `${fmtDay(t.opens)}, ${fmtRange(t.opens, t.closes)}` },
                      { label: 'Class', value: cls.name },
                    ]
                  : [
                      { label: 'Time limit', value: fmtDuration(t.durationSec) },
                      { label: 'Questions', value: `${plural(qs.length, 'question')}, ${plural(points, 'point')}` },
                      { label: 'Opens', value: fmtDateTime(t.opens) },
                      { label: 'Closes', value: fmtDateTime(t.closes) },
                    ]
              }
            />
          </Card>
        </Section>

        {!offline ? (
          <Section index="02" title="Before you start">
            <Card className="p-5">
              <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-ink-2 marker:text-faint">
                {t.durationSec ? (
                  <li>
                    The timer starts when you press Start test and <strong className="font-medium text-ink">keeps running if you leave</strong>{' '}
                    this page. At {fmtDuration(warnAtFor(t.durationSec))} left you get one reminder.
                  </li>
                ) : (
                  <li>There is no time limit. Finish before the test closes.</li>
                )}
                <li>Your answers save as you choose them. There is no Save button.</li>
                <li>Flag a question to come back to it. The numbers along the bottom show what is answered and flagged.</li>
                <li>You get one attempt. If the timer reaches zero, your answers are sent as they are.</li>
              </ul>
            </Card>
          </Section>
        ) : null}

        {topics.length ? (
          <Section index={offline ? '02' : '03'} title="What it covers">
            <ul className="flex flex-wrap gap-2">
              {topics.map((tp) => (
                <li key={tp.id} className="rounded-full border border-line-strong bg-card px-3 py-1 text-xs text-ink-2">
                  {tp.title}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </RecordLayout>
    </Page>
  );
}

function nextStepFor({
  t,
  a,
  state,
  av,
  left,
  onStart,
  points,
}: {
  t: Test;
  a?: Attempt;
  state: TestState;
  av: ReturnType<typeof availability>;
  left: number | null;
  onStart: () => void;
  points: number;
}) {
  if (av === 'OFFLINE') {
    return (
      <NextStep tone="quiet" title="Done in class" body="Your tutor will tell you how to complete this test." />
    );
  }
  if (state === 'SUBMITTED') {
    return (
      <NextStep
        title="Submitted"
        body={
          <>
            {a?.submittedAt ? `Sent ${fmtDateTime(a.submittedAt)}. ` : ''}
            {a?.score != null ? (
              <>
                Score <ScoreText pct={a.score} size="sm" />
              </>
            ) : null}
          </>
        }
      >
        <Button asChild variant="primary">
          <Link href={`/tests/${t.id}/result`}>
            View result
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </NextStep>
    );
  }
  if (state === 'MISSED') {
    return (
      <NextStep
        tone="quiet"
        title="Missed"
        body={`This test closed ${fmtDateTime(t.closes)} before it was started. Talk to your tutor if that looks wrong.`}
      >
        <Button asChild>
          <Link href="/tests">Back to tests</Link>
        </Button>
      </NextStep>
    );
  }
  if (state === 'IN_PROGRESS' && a) {
    const answered = Object.values(a.answers).filter((x) => x.length).length;
    return (
      <NextStep
        title="Pick up where you left off"
        body={
          <>
            {left != null ? (
              <>
                <span className="tabular font-mono font-medium text-ink">{fmtClock(left)}</span> left ·{' '}
              </>
            ) : null}
            {answered} of {t.questionIds.length} answered
            {a.flagged.length ? ` · ${a.flagged.length} flagged` : ''}. The timer is still running.
          </>
        }
      >
        <Button variant="primary" onClick={onStart} disabled={left === 0}>
          <RotateCcw aria-hidden="true" />
          Resume test
        </Button>
      </NextStep>
    );
  }
  if (av === 'UPCOMING') {
    return (
      <NextStep
        tone="quiet"
        title={`Opens ${fmtDay(t.opens)}, ${fmtTime(t.opens)}`}
        body={`You can start it any time until ${fmtDateTime(t.closes)}. Come back then.`}
      />
    );
  }
  return (
    <NextStep
      title="Ready when you are"
      body={`${fmtDuration(t.durationSec)} · ${plural(t.questionIds.length, 'question')} · ${plural(points, 'point')}. The timer starts when you press Start test.`}
    >
      <Button variant="primary" onClick={onStart}>
        <Play aria-hidden="true" />
        Start test
      </Button>
    </NextStep>
  );
}

/* ---------- Player, in place ---------- */

function Player({ db, t, a, cls, qs }: { db: DB; t: Test; a: Attempt; cls: Class; qs: Question[] }) {
  const router = useRouter();
  const toast = useToast();
  const [start] = React.useState(() => Math.min(t.durationSec ?? Number.MAX_SAFE_INTEGER, readClock(a.id, a.elapsedSec)));

  return (
    <TestPlayer
      frame="shell"
      idPrefix={`tp-${t.id}`}
      title={t.title}
      context={cls.name}
      questions={qs}
      passages={db.passages}
      durationSec={t.durationSec}
      startElapsed={start}
      answers={a.answers}
      flagged={a.flagged}
      onAnswer={(qid, chosen, e) => {
        mutate((d) => answerQuestion(d, a.id, qid, chosen, e));
        writeClock(a.id, Math.max(a.elapsedSec, e));
      }}
      onFlag={(qid) => mutate((d) => toggleFlag(d, a.id, qid))}
      onPersist={(e) => {
        mutate((d) => saveElapsed(d, a.id, e));
        writeClock(a.id, Math.max(a.elapsedSec, e));
      }}
      onSubmit={(origin, e) => {
        mutate((d) => {
          saveElapsed(d, a.id, e);
          submitAttempt(d, a.id, origin);
        });
        clearClock(a.id);
        toast(
          origin === 'TIMER_EXPIRED'
            ? { tone: 'info', title: 'Time is up', body: 'Your answers were submitted.' }
            : { tone: 'success', title: 'Test submitted', body: 'Wrong and unanswered questions are now in your practice.' },
        );
        router.push(`/tests/${t.id}/result`);
      }}
      leave={{
        label: 'Leave the test',
        body: 'Your answers are saved. The timer keeps running.',
        onLeave: () => router.push('/tests'),
      }}
    />
  );
}
