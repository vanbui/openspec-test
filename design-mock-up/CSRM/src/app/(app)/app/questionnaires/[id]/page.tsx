'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertCircle, ArrowRight, Check, Hourglass, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { Card, Dot, EmptyState, Facts, Page, PageHeader, Section } from '@/components/csrm/page';
import { NextStep, OnThisPage, RailBlock, RecordLayout, RelatedLink } from '@/components/csrm/record';
import { RecordNotFound } from '@/components/csrm/gates';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { AnswerField, type AnswerValue } from '@/components/questionnaire/answer-field';
import { AnswersBySection, groupSections, numberMap, ProgressMeter, ShownWhen } from '@/components/questionnaire/shared';
import { mutate, useDB, useSession } from '@/lib/store';
import { answerQuestion, submitQuestionnaire } from '@/lib/actions';
import { isAnswered, personName, progress, questionnaireStatus, visibleQuestions } from '@/lib/domain';
import { daysFromToday, fmtDate, fmtDateTime, plural, relDays } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { AssessmentRequest, Questionnaire } from '@/lib/types';

export default function QuestionnairePage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me, isAnalyst } = useSession();
  const q = db.questionnaires.find((x) => x.id === id);
  if (!q) return <RecordNotFound noun="questionnaire" back="/app/questionnaires" backLabel="Questionnaires" />;
  const r = db.requests.find((x) => x.id === q.requestId)!;
  const owner = r.requestorId === me.id;

  if (!owner && !isAnalyst) {
    return (
      <Page>
        <EmptyState
          icon={Lock}
          heading
          title="This questionnaire isn’t shared with you"
          body="Only the person who raised the request and the security team can open it."
          action={
            <Button asChild variant="outline">
              <Link href="/app/questionnaires">Questionnaires</Link>
            </Button>
          }
          className="mt-10"
        />
      </Page>
    );
  }
  if (owner && q.status === 'RELEASED') return <AnswerQuestionnaire q={q} r={r} />;
  return <ReadOnlyQuestionnaire q={q} r={r} owner={owner} />;
}

/* ---------- Header shared by both views ---------- */

function Header({ q, r, extra }: { q: Questionnaire; r: AssessmentRequest; extra?: React.ReactNode }) {
  const db = useDB();
  const { me } = useSession();
  const owner = r.requestorId === me.id;
  const st = questionnaireStatus[q.status];
  const due = q.dueDate ? daysFromToday(q.dueDate) : null;
  return (
    <PageHeader
      crumbs={[{ label: 'Questionnaires', href: owner ? '/app/questionnaires' : '/app/review/questionnaires' }, { label: q.number }]}
      eyebrow={`${q.number} · for ${r.number}`}
      title={r.title}
      meta={
        <>
          <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
          {q.status === 'RELEASED' && q.dueDate ? (
            <>
              <Dot />
              <span className={cn('tabular', due! < 0 ? 'font-medium text-danger-fg' : due! <= 3 ? 'font-medium text-warning-fg' : '')}>
                Due {fmtDate(q.dueDate)} ({relDays(q.dueDate)})
              </span>
            </>
          ) : null}
          <Dot />
          <span>Security contact: {personName(db, r.analystId)}</span>
          {extra}
        </>
      }
    />
  );
}

/* ---------- The requestor answering ---------- */

type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' };

function SaveStatus({ s, className }: { s: SaveState; className?: string }) {
  return (
    <p aria-live="polite" className={cn('flex items-center gap-1.5 text-xs', s.kind === 'saved' ? 'text-success-fg' : 'text-muted', className)}>
      {s.kind === 'saved' ? <Check className="size-3.5" aria-hidden="true" /> : null}
      {s.kind === 'saving'
        ? 'Saving…'
        : s.kind === 'saved'
          ? 'All answers saved'
          : 'Answers save as you go'}
    </p>
  );
}

function AnswerQuestionnaire({ q, r }: { q: Questionnaire; r: AssessmentRequest }) {
  const db = useDB();
  const toast = useToast();
  const { me } = useSession();
  const [save, setSave] = React.useState<SaveState>({ kind: 'idle' });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [confirm, setConfirm] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const visible = visibleQuestions(q);
  const sections = groupSections(visible);
  const numbers = numberMap(sections);
  const p = progress(q);
  // An error stays only while its question is still unanswered and still asked
  const liveErrors = visible.filter((x) => errors[x.id] && !isAnswered(x));

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const onSave = (questionId: string, value: AnswerValue) => {
    setSave({ kind: 'saving' });
    mutate((d) => answerQuestion(d, q.id, questionId, value));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSave({ kind: 'saved' }), 450);
  };

  const dismissError = React.useRef<(() => void) | null>(null);

  const trySubmit = () => {
    const missing = visible.filter((x) => x.required && !isAnswered(x));
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((x) => [x.id, 'Answer this question before you submit.'])));
      dismissError.current?.();
      dismissError.current = toast({
        tone: 'danger',
        title: `${plural(missing.length, 'question')} still need${missing.length === 1 ? 's' : ''} an answer`,
        body: 'They’re marked on the page. Answers you’ve given are saved.',
      });
      setTimeout(() => document.getElementById(`ans-${missing[0].id}`)?.focus(), 0);
      return;
    }
    setErrors({});
    dismissError.current?.();
    dismissError.current = null;
    setConfirm(true);
  };

  const submit = () => {
    mutate((d) => submitQuestionnaire(d, q.id, me.id));
    setConfirm(false);
    toast({ tone: 'success', title: 'Answers submitted', body: `${personName(db, r.analystId)} will review them next.` });
    window.scrollTo({ top: 0 });
  };

  const outline = sections.map((s) => ({ id: s.slug, label: s.name }));

  const nextStep = (
    <NextStep
      title={p.requiredLeft ? `${plural(p.requiredLeft, 'required question')} left` : 'Ready to submit'}
      body={p.requiredLeft ? 'Answers save as you go, so you can come back later.' : 'Security reviews your answers next.'}
    >
      <Button variant={p.requiredLeft ? 'outline' : 'primary'} onClick={trySubmit}>
        Submit
      </Button>
    </NextStep>
  );

  return (
    <Page>
      <Header q={q} r={r} />
      <RecordLayout
        railTop={
          <Card className="flex flex-col gap-3 p-4">
            <ProgressMeter answered={p.answered} total={p.total} />
            <SaveStatus s={save} />
          </Card>
        }
        rail={
          <>
            {nextStep}
            <RailBlock title="Progress">
              <ProgressMeter answered={p.answered} total={p.total} />
              <SaveStatus s={save} className="mt-2" />
            </RailBlock>
            <OnThisPage items={outline} />
            <RailBlock title="Request">
              <RelatedLink href={`/app/requests/${r.id}`} label={r.title} meta={r.number} />
            </RailBlock>
          </>
        }
      >
        {q.revertReason ? (
          <div role="note" className="flex gap-3 rounded-2xl border border-warning-line bg-warning-bg p-4">
            <RotateCcw className="mt-0.5 size-4 shrink-0 text-warning-fg" aria-hidden="true" />
            <div className="min-w-0 text-sm">
              <p className="font-medium text-warning-fg">Returned by security</p>
              <p className="mt-0.5 text-ink">{q.revertReason}</p>
              <p className="mt-1 text-ink-2">Update your answers, then submit again.</p>
            </div>
          </div>
        ) : null}

        <p className="-mt-4 max-w-2xl text-sm text-ink-2">
          Answer in plain words. “Not sure” is a good answer when it’s true; security will follow up. Some questions appear only after an
          earlier answer.
        </p>

        {liveErrors.length ? (
          <div role="alert" className="rounded-2xl border border-danger-line bg-danger-bg p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-danger-fg">
              <AlertCircle className="size-4" aria-hidden="true" />
              Answer {liveErrors.length === 1 ? 'this question' : `these ${liveErrors.length} questions`}, then submit again
            </p>
            <ul className="mt-2 flex flex-col gap-1 pl-6 text-sm">
              {liveErrors.map((x) => (
                <li key={x.id}>
                  <a
                    href={`#ans-${x.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(`ans-${x.id}`)?.focus();
                    }}
                    className="text-ink underline decoration-danger-line underline-offset-2 hover:text-danger-fg"
                  >
                    {numbers.get(x.id)} {x.text}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {sections.map((s, si) => {
          const done = s.items.filter(({ q: x }) => isAnswered(x)).length;
          return (
            <Section
              key={s.slug}
              id={s.slug}
              index={String(si + 1).padStart(2, '0')}
              title={s.name}
              actions={
                <span className="tabular text-xs text-muted">
                  {done} of {s.items.length}
                </span>
              }
            >
              <Card className="overflow-hidden">
                {s.items.map(({ q: question, num }) => (
                  <div key={question.id} className={question.showIf ? 'rise' : undefined}>
                    <AnswerField
                      q={question}
                      num={num}
                      focusId={`ans-${question.id}`}
                      error={errors[question.id] && !isAnswered(question) ? errors[question.id] : null}
                      onSave={(v) => onSave(question.id, v)}
                      shownWhen={<ShownWhen q={question} numbers={numbers} />}
                    />
                  </div>
                ))}
              </Card>
            </Section>
          );
        })}

        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0">
            <p className="font-serif text-lg font-medium tracking-tight text-ink">
              {p.requiredLeft ? `${plural(p.requiredLeft, 'required question')} left` : 'Everything required is answered'}
            </p>
            <p className="text-sm text-ink-2">Once submitted, answers can’t change unless security returns the questionnaire.</p>
          </div>
          <Button variant="primary" size="lg" onClick={trySubmit}>
            Submit
          </Button>
        </Card>
      </RecordLayout>

      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        size="sm"
        title="Submit your answers?"
        description="Security reviews them next. You can’t change them afterwards unless security returns the questionnaire."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submit}>
              Submit
            </Button>
          </>
        }
      >
        <p className="tabular text-sm text-ink-2">
          {p.answered} of {p.total} questions answered{p.total - p.answered ? ` · ${p.total - p.answered} optional left blank` : ''}.
        </p>
      </Dialog>
    </Page>
  );
}

/* ---------- Read-only: submitted, reviewed, or opened by security ---------- */

function ReadOnlyQuestionnaire({ q, r, owner }: { q: Questionnaire; r: AssessmentRequest; owner: boolean }) {
  const visible = visibleQuestions(q);
  const sections = groupSections(visible);
  const p = progress(q);
  const inProgress = q.status === 'RELEASED';

  const securityNote = !owner ? (
    <div role="note" className="flex flex-col gap-3 rounded-2xl border border-info-line bg-info-bg p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-sm text-ink">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-info-fg" aria-hidden="true" />
        <span>
          This is the requestor’s view.{' '}
          {inProgress ? 'Their answers stay private until they submit; you can see which are done.' : 'Governance and review happen on the security side.'}
        </span>
      </p>
      <Button asChild size="sm" variant="outline">
        <Link href={`/app/review/questionnaires/${q.id}`}>
          Review
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </div>
  ) : null;

  if (q.status === 'DRAFTING') {
    return (
      <Page>
        <Header q={q} r={r} />
        <div className="flex flex-col gap-6">
          {securityNote}
          <EmptyState
            icon={Hourglass}
            title="Security is preparing this questionnaire"
            body={owner ? 'You’ll get a notification when it’s ready to answer.' : 'Release it from the review page when the questions are settled.'}
          />
        </div>
      </Page>
    );
  }

  const next =
    q.status === 'SUBMITTED' ? (
      <NextStep
        tone="quiet"
        title={owner ? 'With security' : 'Submitted'}
        body={`Submitted ${fmtDateTime(q.submittedDate)}. ${owner ? 'You’ll be told if anything else is needed.' : ''}`}
      />
    ) : q.status === 'REVIEWED' ? (
      <NextStep tone="quiet" title="Reviewed" body="These answers informed the risk assessment." />
    ) : (
      <NextStep tone="quiet" title="Waiting for answers" body={`${p.answered} of ${p.total} answered so far.`} />
    );

  return (
    <Page>
      <Header q={q} r={r} />
      <RecordLayout
        railTop={owner ? next : undefined}
        rail={
          <>
            {next}
            <RailBlock title="Dates">
              <Facts
                columns={1}
                items={[
                  { label: 'Released', value: fmtDate(q.releasedDate) },
                  { label: 'Due', value: fmtDate(q.dueDate) },
                  { label: 'Submitted', value: fmtDate(q.submittedDate) },
                ]}
              />
            </RailBlock>
            <OnThisPage items={sections.map((s) => ({ id: s.slug, label: s.name }))} />
            <RailBlock title="Request">
              <RelatedLink href={owner ? `/app/requests/${r.id}` : `/app/review/requests/${r.id}`} label={r.title} meta={r.number} />
            </RailBlock>
          </>
        }
      >
        {securityNote}
        {inProgress ? <ProgressMeter answered={p.answered} total={p.total} className="max-w-sm" /> : null}
        <AnswersBySection questionnaire={q} questions={visible} answersHidden={inProgress} />
      </RecordLayout>
    </Page>
  );
}
