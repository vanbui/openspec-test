'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CheckCircle2, Copy, LinkIcon, Play, RotateCcw, TimerOff } from 'lucide-react';
import { Card, Facts, Micro, Page, PageHeader, Section } from '@/components/kit/page';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { Wordmark } from '@/components/shell/app-shell';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import { TestPlayer, type SubmitOrigin } from '@/components/work/test-player';
import { warnAtFor } from '@/components/work/clock';
import { submitExam } from '@/lib/actions';
import { testQuestions } from '@/lib/domain';
import { fmtClock, fmtDateTime, fmtDuration, plural, TODAY } from '@/lib/format';
import { mutate, useDB, useHydrated } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { ExamLink, Test } from '@/lib/types';

/*
  A test by link: no account, no navigation. The candidate's answers stay in
  this browser tab until they submit (so a reload resumes, and time away
  still counts), then the centre gets them and the candidate gets a receipt
  with a reference.

  While the test is being sat the page is the player and nothing else: the
  wordmark bar steps aside, and the way out goes back to the start screen
  (the timer keeps running).
*/

type Progress = { elapsed: number; at: number; answers: Record<string, number[]>; flagged: string[] };
const pkey = (token: string) => `lms-exam-${token}`;

function readProgress(token: string): Progress | null {
  try {
    const raw = window.sessionStorage.getItem(pkey(token));
    return raw ? (JSON.parse(raw) as Progress) : null;
  } catch {
    return null;
  }
}
function writeProgress(token: string, p: Progress) {
  try {
    window.sessionStorage.setItem(pkey(token), JSON.stringify(p));
  } catch {
    /* storage blocked: answers stay in memory */
  }
}
function clearProgress(token: string) {
  try {
    window.sessionStorage.removeItem(pkey(token));
  } catch {
    /* ignore */
  }
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export default function ExamPage() {
  const { token } = useParams<{ token: string }>();
  const hydrated = useHydrated();
  const [playing, setPlaying] = React.useState(false);
  usePageTitle('Test by link');
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {!playing ? (
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4 sm:px-6">
          <Wordmark />
          <ThemeToggle />
        </header>
      ) : null}
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        {hydrated ? (
          <Exam token={safeDecode(token)} playing={playing} setPlaying={setPlaying} />
        ) : (
          <Page width="read" className="max-w-3xl">
            <div aria-busy="true" aria-label="Loading">
              <div className="skeleton mb-3 h-3 w-24" />
              <div className="skeleton mb-8 h-8 w-72 max-w-full" />
              <div className="skeleton h-48 w-full rounded-2xl" />
            </div>
          </Page>
        )}
      </main>
    </div>
  );
}

function Exam({ token, playing, setPlaying }: { token: string; playing: boolean; setPlaying: (v: boolean) => void }) {
  const db = useDB();
  const toast = useToast();
  const link = db.examLinks.find((l) => l.token === token);
  const test = link ? db.tests.find((t) => t.id === link.testId) : undefined;
  const [progress, setProgress] = React.useState<Progress | null>(() => readProgress(token));
  const progRef = React.useRef(progress);
  const [timedOut, setTimedOut] = React.useState(false);

  const update = (fn: (p: Progress) => Progress) => {
    if (!progRef.current) return;
    const next = fn(progRef.current);
    progRef.current = next;
    writeProgress(token, next);
    setProgress(next);
  };

  const submit = React.useCallback(
    (origin: SubmitOrigin) => {
      const answers = progRef.current?.answers ?? {};
      mutate((d) => {
        submitExam(d, token, answers);
      });
      clearProgress(token);
      setPlaying(false);
      setTimedOut(origin === 'TIMER_EXPIRED');
      toast(
        origin === 'TIMER_EXPIRED'
          ? { tone: 'info', title: 'Time is up', body: 'Your answers were sent as they were.' }
          : { tone: 'success', title: 'Test submitted', body: 'Keep the reference on this page.' },
      );
      window.scrollTo({ top: 0 });
    },
    [token, toast, setPlaying],
  );

  // Time spent away counts; if it ran out meanwhile, send what was saved
  const duration = test?.durationSec;
  const elapsedNow = progress ? progress.elapsed + Math.max(0, (Date.now() - progress.at) / 1000) : 0;
  const left = duration && progress ? Math.max(0, duration - elapsedNow) : null;
  const pendingSubmit = !playing && left === 0 && !!link && !link.submitted;
  React.useEffect(() => {
    if (pendingSubmit) submit('TIMER_EXPIRED');
  }, [pendingSubmit, submit]);

  if (!link || !test) return <Notice icon={LinkIcon} title="This link isn’t valid" body="Check that you opened the whole link from your message. If it still doesn’t work, contact your learning centre for a new link." />;
  if (link.submitted) return <Receipt link={link} test={test} timedOut={timedOut} />;
  if (new Date(link.expiresAt).getTime() < TODAY.getTime()) {
    return (
      <Notice
        icon={TimerOff}
        title="This link has expired"
        body={`It could be used until ${fmtDateTime(link.expiresAt)}. Contact your learning centre for a new link.`}
      />
    );
  }

  const qs = testQuestions(db, test);

  if (playing && progress) {
    return (
      <TestPlayer
        frame="public"
        idPrefix={`ex-${token}`}
        title={test.title}
        context={`For ${link.candidate}`}
        questions={qs}
        passages={db.passages}
        durationSec={duration}
        startElapsed={Math.min(duration ?? Number.MAX_SAFE_INTEGER, elapsedNow)}
        answers={progress.answers}
        flagged={progress.flagged}
        onAnswer={(qid, chosen, e) =>
          update((p) => {
            const answers = { ...p.answers };
            if (chosen.length) answers[qid] = chosen;
            else delete answers[qid];
            return { ...p, answers, elapsed: e, at: Date.now() };
          })
        }
        onFlag={(qid) =>
          update((p) => ({ ...p, flagged: p.flagged.includes(qid) ? p.flagged.filter((x) => x !== qid) : [...p.flagged, qid] }))
        }
        onPersist={(e) => update((p) => ({ ...p, elapsed: e, at: Date.now() }))}
        onSubmit={(origin) => submit(origin)}
        leave={{
          label: 'Leave the test',
          body: 'Your answers are kept in this browser tab. The timer keeps running.',
          onLeave: () => {
            setPlaying(false);
            window.scrollTo({ top: 0 });
          },
        }}
      />
    );
  }

  const begin = () => {
    if (!progRef.current) {
      const fresh: Progress = { elapsed: 0, at: Date.now(), answers: {}, flagged: [] };
      progRef.current = fresh;
      writeProgress(token, fresh);
      setProgress(fresh);
    }
    setPlaying(true);
    window.scrollTo({ top: 0 });
  };
  const points = qs.reduce((s, q) => s + q.points, 0);
  const answered = progress ? Object.values(progress.answers).filter((x) => x.length).length : 0;

  return (
    <Page width="read" className="max-w-3xl">
      <PageHeader eyebrow="Test by link" title={test.title} description={`For ${link.candidate}. No account or password needed.`} />
      <div className="flex flex-col gap-8">
        <Card className="p-5">
          <Facts
            items={[
              { label: 'Candidate', value: link.candidate },
              { label: 'Link valid until', value: fmtDateTime(link.expiresAt) },
              { label: 'Time limit', value: fmtDuration(duration) },
              { label: 'Questions', value: `${plural(qs.length, 'question')}, ${plural(points, 'point')}` },
            ]}
          />
        </Card>

        <Section index="01" title="Before you start">
          <Card className="p-5">
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-ink-2 marker:text-faint">
              {duration ? (
                <li>
                  Once you start, the timer <strong className="font-medium text-ink">keeps running even if you leave</strong> this page. At{' '}
                  {fmtDuration(warnAtFor(duration))} left you get one reminder.
                </li>
              ) : (
                <li>There is no time limit. Finish before the link expires.</li>
              )}
              <li>Your answers are kept in this browser tab as you choose them. Use one tab and one device.</li>
              <li>Flag a question to come back to it. You can change any answer until you submit.</li>
              <li>When you submit, you get a reference number to keep.</li>
            </ul>
          </Card>
        </Section>

        <div className="flex flex-col gap-3 rounded-2xl border border-accent/35 bg-accent-soft p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-2">
            {progress ? (
              <>
                {left != null ? (
                  <>
                    <span className="tabular font-mono font-medium text-ink">{fmtClock(left)}</span> left ·{' '}
                  </>
                ) : null}
                {answered} of {qs.length} answered. The timer is still running.
              </>
            ) : (
              <>Ready when you are. The timer starts when you press Start test.</>
            )}
          </p>
          <Button variant="primary" size="lg" onClick={begin} disabled={left === 0}>
            {progress ? <RotateCcw aria-hidden="true" /> : <Play aria-hidden="true" />}
            {progress ? 'Resume test' : 'Start test'}
          </Button>
        </div>
      </div>
    </Page>
  );
}

function Notice({ icon: Icon, title, body }: { icon: typeof LinkIcon; title: string; body: string }) {
  return (
    <Page width="read" className="max-w-xl">
      <div className="mt-6 rounded-2xl border border-line bg-card p-6 sm:p-8">
        <span className="grid size-10 place-items-center rounded-full border border-line bg-paper text-muted">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-serif text-2xl font-medium tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-2">{body}</p>
        <p className="mt-6 border-t border-line pt-4 text-xs text-muted">
          Have an account?{' '}
          <Link href="/sign-in" className="link">
            Go to sign in
          </Link>
        </p>
      </div>
    </Page>
  );
}

function Receipt({ link, test, timedOut }: { link: ExamLink; test: Test; timedOut: boolean }) {
  const toast = useToast();
  const s = link.submitted!;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.reference);
      toast({ tone: 'success', title: 'Reference copied' });
    } catch {
      toast({ tone: 'warning', title: 'Couldn’t copy', body: 'Select the reference and copy it yourself.' });
    }
  };
  return (
    <Page width="read" className="max-w-xl">
      <div className="mt-6 rounded-2xl border border-line bg-card p-6 sm:p-8">
        <span className="grid size-10 place-items-center rounded-full border border-success-line bg-success-bg text-success-fg">
          <CheckCircle2 className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-serif text-2xl font-medium tracking-tight text-ink sm:text-3xl">Test submitted</h1>
        <p className="mt-2 text-sm text-ink-2">
          Your answers for {test.title} have been sent to your learning centre. They will be in touch about the result.
        </p>
        {timedOut ? <p className="mt-2 text-sm text-ink-2">Time ran out, so your answers were sent as they were.</p> : null}

        <div className="mt-6 rounded-xl border border-dashed border-line-strong bg-paper p-4">
          <Micro>Your reference</Micro>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <p className="select-all font-mono text-2xl font-medium tracking-[0.06em] text-ink">{s.reference}</p>
            <Button size="sm" onClick={copy}>
              <Copy aria-hidden="true" />
              Copy reference
            </Button>
          </div>
          <p className="mt-2 text-xs text-ink-2">
            <strong className="font-medium text-ink">Keep this reference.</strong> Quote it if you contact the centre about this test.
          </p>
        </div>

        <Facts
          className="mt-6"
          items={[
            { label: 'Submitted', value: fmtDateTime(s.at) },
            { label: 'Candidate', value: link.candidate },
            { label: 'Test', value: test.title, wide: true },
          ]}
        />
        <p className="mt-6 border-t border-line pt-4 text-sm text-muted">You can close this page.</p>
      </div>
    </Page>
  );
}
