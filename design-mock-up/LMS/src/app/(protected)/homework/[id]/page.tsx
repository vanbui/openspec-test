'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { Info, Send } from 'lucide-react';
import { Card, Dot, Micro, Page, PageHeader, Section } from '@/components/kit/page';
import { OnThisPage, RecordLayout } from '@/components/kit/record';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { BadgeOf, ClassLabel, Prose, ScoreText } from '@/components/kit/lms';
import { Switch } from '@/components/ui/field';
import { Redirect } from '@/components/work/redirect';
import { RubricGrid, RubricList } from '@/components/work/rubric';
import { WritingEditor } from '@/components/work/editor';
import { DiffText } from '@/components/work/diff-text';
import { dueShort } from '@/components/work/rows';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import {
  classesOfStudent,
  homeworkBadge,
  homeworkState,
  isOverdue,
  overdueBadge,
  personById,
  submissionOf,
  writingScore,
} from '@/lib/domain';
import { rubricMax, wordCount } from '@/lib/scoring';
import { fmtDate, fmtDateTime } from '@/lib/format';
import type { DB, Homework, Submission } from '@/lib/types';

export default function HomeworkPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { isTutor } = useSession();
  const hw = db.homework.find((h) => h.id === id);
  usePageTitle(hw?.title ?? 'Writing homework');
  // Tutors see the class homework page: submissions and marking
  if (isTutor) return <Redirect to={hw ? `/classes/${hw.classId}/homework/${hw.id}` : '/marking'} />;
  return (
    <RoleOnly roles={['student']} enrolled>
      <StudentHomework id={id} />
    </RoleOnly>
  );
}

function StudentHomework({ id }: { id: string }) {
  const db = useDB();
  const { me } = useSession();
  const hw = db.homework.find((h) => h.id === id);
  const cls = hw ? classesOfStudent(db, me.id).find((c) => c.id === hw.classId) : undefined;
  if (!hw || !cls) return <RecordNotFound noun="homework" back="/homework" backLabel="Back to writing homework" />;

  const sub = submissionOf(db, hw.id, me.id);
  const state = homeworkState(sub);
  const overdue = isOverdue(hw, state);

  // Not started or a draft: the page is the writing and nothing else (the frame steps back)
  if (state === 'NOT_STARTED' || state === 'DRAFT') {
    return (
      <WritingEditor
        hw={hw}
        sub={sub}
        studentId={me.id}
        overdue={overdue}
        meta={
          <>
            <span className="max-sm:hidden">{hw.writingType} · </span>
            {overdue ? <span className="text-warning-fg">Overdue, was due {dueShort(hw.due)}</span> : <>Due {dueShort(hw.due)}</>}
            <span className="max-md:hidden"> · {cls.name}</span>
          </>
        }
      />
    );
  }

  const header = (
    <PageHeader
      crumbs={[
        { label: 'To do', href: '/todo' },
        { label: 'Writing homework', href: '/homework' },
        { label: hw.title },
      ]}
      eyebrow={`Writing homework · ${hw.writingType}`}
      title={hw.title}
      meta={
        <>
          <BadgeOf b={homeworkBadge[state]} />
          {overdue ? <BadgeOf b={overdueBadge} /> : null}
          <span className={overdue ? 'font-medium text-warning-fg' : undefined}>Due {dueShort(hw.due)}</span>
          <Dot />
          <ClassLabel c={cls} />
          {hw.words ? (
            <>
              <Dot />
              <span>
                {hw.words[0]}–{hw.words[1]} words
              </span>
            </>
          ) : null}
        </>
      }
    />
  );

  if (state === 'FEEDBACK') return <Feedback db={db} hw={hw} sub={sub!} header={header} />;

  // Submitted: a reading page again, in the normal frame
  return (
    <Page width="read">
      {header}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-10">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <Task hw={hw} />
        </div>
        <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <Section index="02" title="Your writing" id="write">
            <Submitted sub={sub!} />
          </Section>
        </div>
        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <Section index="03" title="How it’s marked" description={`${hw.criteria.length} criteria, ${rubricMax(hw.criteria)} marks in total.`}>
            <Card className="p-5">
              <RubricList criteria={hw.criteria} />
            </Card>
          </Section>
        </div>
      </div>
    </Page>
  );
}

function Task({ hw, index = '01' }: { hw: Homework; index?: string }) {
  return (
    <Section index={index} title="Task" id="task">
      <Card className="p-5 sm:p-6">
        <Prose text={hw.prompt} />
        {hw.words ? (
          <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
            Suggested length: {hw.words[0]}–{hw.words[1]} words
          </p>
        ) : null}
      </Card>
    </Section>
  );
}

function Essay({ text }: { text: string }) {
  return <div className="whitespace-pre-wrap font-serif text-[1.0625rem] leading-[1.8] text-ink">{text}</div>;
}

function Submitted({ sub }: { sub: Submission }) {
  const words = wordCount(sub.text);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3 rounded-2xl border border-info-line bg-info-bg px-4 py-3">
        <Send className="mt-0.5 size-4 shrink-0 text-info-fg" aria-hidden="true" />
        <div className="min-w-0 text-sm">
          <p className="font-medium text-info-fg">Submitted {fmtDateTime(sub.submittedAt)}</p>
          <p className="mt-0.5 text-ink-2">
            Your tutor is checking your writing. Feedback appears here and in Results when it’s ready.
          </p>
        </div>
      </div>
      <Card className="px-4 py-5 sm:px-6">
        <p className="sr-only">Your writing, as submitted:</p>
        <Essay text={sub.text} />
        <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
          <span className="tabular font-mono text-ink-2">{words.toLocaleString('en-AU')}</span> words · locked after submitting
        </p>
      </Card>
    </div>
  );
}

/* ---------- After feedback ---------- */

function Feedback({ db, hw, sub, header }: { db: DB; hw: Homework; sub: Submission; header: React.ReactNode }) {
  const m = sub.marking!;
  const score = writingScore(db, sub)!;
  const tutor = m.publishedBy ? personById(db, m.publishedBy) : undefined;
  const [changes, setChanges] = React.useState(true);
  const hasCorrection = m.correction.trim() !== '' && m.correction !== sub.text;

  const sections = [
    { id: 'rubric', label: 'Rubric' },
    { id: 'feedback', label: 'Feedback' },
    ...(hasCorrection ? [{ id: 'correction', label: 'Correction' }] : []),
    { id: 'writing', label: 'Your writing' },
    { id: 'task', label: 'Task' },
  ];
  const n = (id: string) => String(sections.findIndex((s) => s.id === id) + 1).padStart(2, '0');

  const scoreCard = <ScoreCard score={score} publishedAt={m.publishedAt!} tutor={tutor?.name} amendedAt={m.amendedAt} amendNote={m.amendNote} />;

  return (
    <Page width="read">
      {header}
      <RecordLayout
        railTop={scoreCard}
        rail={
          <>
            {scoreCard}
            <OnThisPage items={sections} />
          </>
        }
      >
        <Section index={n('rubric')} title="Rubric" id="rubric" description="Each level, with the one your tutor chose marked.">
          <Card className="p-5">
            <RubricGrid criteria={hw.criteria} achieved={m.rubric} />
          </Card>
        </Section>

        <Section index={n('feedback')} title="Feedback" id="feedback">
          <Card className="p-5 sm:p-6">
            {m.feedback.trim() ? <Prose text={m.feedback} /> : <p className="text-sm text-muted">Your tutor hasn’t added a comment.</p>}
            <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
              {tutor ? `From ${tutor.name} · ` : ''}
              {fmtDate(m.amendedAt ?? m.publishedAt)}
            </p>
          </Card>
        </Section>

        {hasCorrection ? (
          <Section
            index={n('correction')}
            title="Correction"
            id="correction"
            actions={<Switch checked={changes} onCheckedChange={setChanges} label="Show changes" />}
          >
            <Card className="px-4 py-5 sm:px-6">
              {changes ? <DiffText before={sub.text} after={m.correction} /> : <Essay text={m.correction} />}
            </Card>
          </Section>
        ) : null}

        <Section index={n('writing')} title="Your writing" id="writing">
          <Card className="px-4 py-5 sm:px-6">
            <Essay text={sub.text} />
            <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
              Submitted {fmtDateTime(sub.submittedAt)} · <span className="tabular font-mono">{wordCount(sub.text)}</span> words
            </p>
          </Card>
        </Section>

        <Task hw={hw} index={n('task')} />
      </RecordLayout>
    </Page>
  );
}

function ScoreCard({
  score,
  publishedAt,
  tutor,
  amendedAt,
  amendNote,
}: {
  score: { points: number; max: number };
  publishedAt: string;
  tutor?: string;
  amendedAt?: string;
  amendNote?: string;
}) {
  return (
    <section aria-label="Score" className="rounded-2xl border border-line bg-card p-5">
      <Micro>Score</Micro>
      <p className="mt-1.5">
        <ScoreText points={score.points} max={score.max} size="lg" />
      </p>
      <p className="mt-1 text-xs text-muted">
        Feedback ready {fmtDate(publishedAt)}
        {tutor ? ` · ${tutor}` : ''}
      </p>
      {amendedAt ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-info-line bg-info-bg px-3 py-2.5">
          <Info className="mt-0.5 size-3.5 shrink-0 text-info-fg" aria-hidden="true" />
          <div className="min-w-0 text-xs">
            <p className="font-medium text-info-fg">Updated by your tutor on {fmtDate(amendedAt)}</p>
            {amendNote ? <p className="mt-0.5 text-ink-2">{amendNote}</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

