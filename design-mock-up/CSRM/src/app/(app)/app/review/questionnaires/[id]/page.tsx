'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRight, BellRing, History, Loader2, Plus, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import { Card, Dot, Facts, Page, PageHeader, Section, Skeleton } from '@/components/csrm/page';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { FileList, HistorySheet, NextStep, NotesThread, OnThisPage, RailBlock, RecordLayout, RelatedLink } from '@/components/csrm/record';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, RadioCards, Textarea } from '@/components/ui/field';
import { Dialog } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { GovernanceList } from '@/components/questionnaire/governance-list';
import { QuestionEditor } from '@/components/questionnaire/question-editor';
import { analystStatus, AnswersBySection, groupSections, ProgressMeter } from '@/components/questionnaire/shared';
import { mutate, useDB, useSession } from '@/lib/store';
import {
  addFiles,
  addNote,
  confirmQuestion,
  generateAssessment,
  rejectQuestion,
  releaseQuestionnaire,
  returnQuestionnaire,
  upsertQuestion,
} from '@/lib/actions';
import { questionnaireHistory, remindRequestor, suggestQuestions, takeBackQuestionnaire } from '@/lib/questionnaire';
import { personName, progress, visibleQuestions } from '@/lib/domain';
import { fmtDate, fmtDateTime, fmtShort, isoDaysFromToday, plural, relDays } from '@/lib/format';
import type { Question } from '@/lib/types';

export default function QuestionnaireReviewPage() {
  return (
    <AnalystOnly>
      <QuestionnaireReview />
    </AnalystOnly>
  );
}

type EditorState = { open: boolean; question: Question | null; section?: string };

function QuestionnaireReview() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const db = useDB();
  const { me } = useSession();

  const [editor, setEditor] = React.useState<EditorState>({ open: false, question: null });
  const [releaseOpen, setReleaseOpen] = React.useState(false);
  const [dueIn, setDueIn] = React.useState<'5' | '7' | '14'>('7');
  const [returnOpen, setReturnOpen] = React.useState(false);
  const [takeBackOpen, setTakeBackOpen] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [suggestOpen, setSuggestOpen] = React.useState(false);
  const [instruction, setInstruction] = React.useState('');
  const [suggesting, setSuggesting] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const q = db.questionnaires.find((x) => x.id === id);
  if (!q) return <RecordNotFound noun="questionnaire" back="/app/review/questionnaires" backLabel="Questionnaires" />;
  const r = db.requests.find((x) => x.id === q.requestId)!;
  const requestor = personName(db, r.requestorId);
  const first = requestor.split(' ')[0];
  const st = analystStatus[q.status];
  const proposals = q.questions.filter((x) => x.proposal);
  const p = progress(q);
  const aiFiles = r.files.filter((f) => f.aiInput).length;
  const assessment = r.assessmentId ? db.assessments.find((a) => a.id === r.assessmentId) : undefined;

  /* ---------- Actions ---------- */

  const accept = (question: Question) => mutate((d) => confirmQuestion(d, q.id, question.id));

  const acceptAll = () => {
    mutate((d) => proposals.forEach((x) => confirmQuestion(d, q.id, x.id)));
    toast({ tone: 'success', title: `${plural(proposals.length, 'proposal')} accepted` });
  };

  const remove = (question: Question) => {
    const before = q.questions;
    const followUps = before.filter((x) => x.showIf?.questionId === question.id).length;
    mutate((d) => rejectQuestion(d, q.id, question.id));
    toast({
      tone: 'info',
      title: question.proposal ? 'Proposal removed' : 'Question removed',
      body: followUps ? `Its follow-up question${followUps > 1 ? 's' : ''} went too.` : undefined,
      action: {
        label: 'Undo',
        onClick: () =>
          mutate((d) => {
            d.questionnaires.find((x) => x.id === q.id)!.questions = before;
          }),
      },
    });
  };

  const saveQuestion = (question: Question) => {
    const isNew = !q.questions.some((x) => x.id === question.id);
    mutate((d) => upsertQuestion(d, q.id, question));
    setEditor({ open: false, question: null });
    toast({ tone: 'success', title: isNew ? 'Question added' : 'Question saved' });
  };

  const runSuggest = () => {
    setSuggestOpen(false);
    setSuggesting(true);
    const text = instruction.trim();
    timers.current.push(
      setTimeout(() => {
        let n = 0;
        mutate((d) => {
          n = suggestQuestions(d, q.id, me.id, text);
        });
        setSuggesting(false);
        setInstruction('');
        toast(
          n
            ? { tone: 'info', title: `${plural(n, 'question')} proposed`, body: 'Accept, edit or remove each before release.' }
            : { tone: 'info', title: 'Nothing new to propose', body: 'The AI found no gaps it hasn’t already covered.' },
        );
      }, 1400),
    );
  };

  const release = () => {
    const days = Number(dueIn);
    mutate((d) => releaseQuestionnaire(d, q.id, me.id, days));
    setReleaseOpen(false);
    toast({ tone: 'success', title: `Released to ${first}`, body: `Due ${fmtDate(isoDaysFromToday(days))}. ${first} has been notified.` });
  };

  const openReason = (which: 'return' | 'takeBack') => {
    setReason('');
    setReasonError(null);
    if (which === 'return') setReturnOpen(true);
    else setTakeBackOpen(true);
  };

  const confirmReason = (which: 'return' | 'takeBack') => {
    if (!reason.trim()) {
      setReasonError(which === 'return' ? 'Say what needs to change, so the requestor knows what to fix.' : 'Say why, so the requestor knows what’s happening.');
      setTimeout(() => document.getElementById('reason')?.focus(), 0);
      return;
    }
    if (which === 'return') {
      mutate((d) => returnQuestionnaire(d, q.id, me.id, reason.trim()));
      setReturnOpen(false);
      toast({ tone: 'info', title: `Returned to ${first}`, body: 'They can change their answers and submit again.' });
    } else {
      mutate((d) => takeBackQuestionnaire(d, q.id, me.id, reason.trim()));
      setTakeBackOpen(false);
      toast({ tone: 'info', title: 'Taken back for review', body: `${first} can’t answer until you release it again. Answers so far are kept.` });
    }
  };

  const remind = () => {
    mutate((d) => remindRequestor(d, q.id, me.id));
    toast({ tone: 'success', title: `Reminder sent to ${first}` });
  };

  const generate = () => {
    setGenerating(true);
    timers.current.push(
      setTimeout(() => {
        let newId = '';
        mutate((d) => {
          newId = generateAssessment(d, r.id, me.id);
        });
        toast({ tone: 'success', title: 'Assessment draft ready', body: 'Three AI-proposed risks are waiting for you to confirm.' });
        router.push(`/app/review/assessments/${newId}`);
      }, 1100),
    );
  };

  /* ---------- Layout pieces ---------- */

  const answerSections = groupSections(visibleQuestions(q));
  const outline =
    q.status === 'DRAFTING'
      ? [
          { id: 'questions', label: 'Questions' },
          { id: 'notes', label: 'Notes and files' },
        ]
      : [...answerSections.map((s) => ({ id: s.slug, label: s.name })), { id: 'notes', label: 'Notes and files' }];

  const nextStep =
    q.status === 'DRAFTING' ? (
      proposals.length ? (
        <NextStep
          title={`Decide ${plural(proposals.length, 'AI proposal')}`}
          body="Release waits until each one is accepted, edited or removed."
        >
          <Button asChild variant="primary">
            <a href="#questions">Review</a>
          </Button>
        </NextStep>
      ) : (
        <NextStep title={`Release to ${first}`} body="Pick a due date. They’re notified straight away.">
          <Button variant="primary" onClick={() => setReleaseOpen(true)}>
            Release
          </Button>
        </NextStep>
      )
    ) : q.status === 'RELEASED' ? (
      <NextStep
        tone="quiet"
        title={`With ${first}`}
        body={
          <span className="tabular">
            {p.answered} of {p.total} answered · due {fmtShort(q.dueDate)} ({relDays(q.dueDate)})
          </span>
        }
      >
        <Button onClick={remind}>
          <BellRing aria-hidden="true" />
          Remind
        </Button>
        <Button variant="ghost" onClick={() => openReason('takeBack')}>
          Take back
        </Button>
      </NextStep>
    ) : q.status === 'SUBMITTED' ? (
      <NextStep title="Review the answers" body="Generate the assessment draft, or return them with a reason.">
        <Button variant="primary" onClick={generate} disabled={generating}>
          {generating ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {generating ? 'Generating…' : 'Generate'}
        </Button>
        <Button onClick={() => openReason('return')} disabled={generating}>
          <Undo2 aria-hidden="true" />
          Return
        </Button>
      </NextStep>
    ) : (
      <NextStep tone="quiet" title="Assessment drafted" body="These answers fed the assessment draft.">
        {assessment ? (
          <Button asChild>
            <Link href={`/app/review/assessments/${assessment.id}`}>
              Open {assessment.number}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </NextStep>
    );

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Review', href: '/app/review/assigned' },
          { label: 'Questionnaires', href: '/app/review/questionnaires' },
          { label: q.number },
        ]}
        eyebrow={`${q.number} · for ${r.number}`}
        title={r.title}
        meta={
          <>
            <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
            <Dot />
            <span>Requestor: {requestor}</span>
            <Dot />
            <span>Generated {fmtShort(q.generatedDate)}</span>
          </>
        }
        actions={
          <Button onClick={() => setHistoryOpen(true)}>
            <History aria-hidden="true" />
            History
          </Button>
        }
      />

      <RecordLayout
        railTop={nextStep}
        rail={
          <>
            {nextStep}
            <RailBlock title="Details">
              <Facts
                columns={1}
                items={[
                  { label: 'Analyst', value: r.analystId === me.id ? 'You' : personName(db, r.analystId) },
                  { label: 'Released', value: fmtDate(q.releasedDate) },
                  { label: 'Due', value: q.status === 'RELEASED' ? fmtDate(q.dueDate) : '—' },
                  { label: 'Submitted', value: fmtDate(q.submittedDate) },
                ]}
              />
            </RailBlock>
            <OnThisPage items={outline} />
            <RailBlock title="Related">
              <div className="flex flex-col gap-2">
                <RelatedLink
                  href={`/app/review/requests/${r.id}`}
                  label={r.title}
                  meta={`${r.number} · ${plural(r.notes.length, 'note')} · ${plural(r.files.length, 'file')}`}
                />
                {assessment ? <RelatedLink href={`/app/review/assessments/${assessment.id}`} label="Assessment draft" meta={assessment.number} /> : null}
              </div>
            </RailBlock>
          </>
        }
      >
        {q.status === 'DRAFTING' ? (
          <p className="-mt-4 flex max-w-2xl items-start gap-2 text-sm text-ink-2">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
            <span>
              Generated with AI from the request{aiFiles ? ` and ${plural(aiFiles, 'file')}` : ''} on {fmtDateTime(q.generatedDate)}. Only
              security can see it until you release it.
            </span>
          </p>
        ) : null}

        {q.revertReason && q.status !== 'DRAFTING' ? (
          <div role="note" className="flex gap-3 rounded-2xl border border-warning-line bg-warning-bg p-4">
            <RotateCcw className="mt-0.5 size-4 shrink-0 text-warning-fg" aria-hidden="true" />
            <p className="min-w-0 text-sm text-ink">
              <span className="font-medium text-warning-fg">Returned to {first}: </span>
              {q.revertReason}
            </p>
          </div>
        ) : null}

        {q.status === 'DRAFTING' ? (
          <Section
            id="questions"
            index="01"
            title="Questions"
            actions={
              <>
                <Button size="sm" onClick={() => setSuggestOpen(true)} disabled={suggesting}>
                  <Sparkles aria-hidden="true" />
                  Suggest
                </Button>
                <Button size="sm" onClick={() => setEditor({ open: true, question: null })}>
                  <Plus aria-hidden="true" />
                  Add question
                </Button>
              </>
            }
          >
            {proposals.length ? (
              <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-warning-line bg-warning-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink">
                  <span className="font-medium text-warning-fg">{plural(proposals.length, 'AI proposal')}</span> marked below. Accept, edit or
                  remove each one.
                </p>
                <Button size="sm" onClick={acceptAll}>
                  Accept all
                </Button>
              </div>
            ) : null}
            <GovernanceList
              questionnaire={q}
              onAccept={accept}
              onEdit={(question) => setEditor({ open: true, question })}
              onRemove={remove}
              onAdd={(section) => setEditor({ open: true, question: null, section })}
              pending={
                suggesting ? (
                  <Card className="flex flex-col gap-3 p-5" aria-busy="true">
                    <p aria-live="polite" className="flex items-center gap-2 text-sm text-ink-2">
                      <Sparkles className="size-4 text-warning-fg" aria-hidden="true" />
                      Drafting follow-up questions…
                    </p>
                    <Skeleton className="w-3/4" />
                    <Skeleton className="w-1/2" />
                  </Card>
                ) : null
              }
            />
          </Section>
        ) : (
          <>
            {q.status === 'RELEASED' ? (
              <div className="flex flex-col gap-2">
                <ProgressMeter answered={p.answered} total={p.total} className="max-w-sm" label={`${first}’s progress`} />
                <p className="text-xs text-muted">Answers stay with {first} until they submit; you can see which are done.</p>
              </div>
            ) : null}
            <AnswersBySection questionnaire={q} questions={visibleQuestions(q)} answersHidden={q.status === 'RELEASED'} />
          </>
        )}

        <Section
          id="notes"
          index={String(q.status === 'DRAFTING' ? 2 : answerSections.length + 1).padStart(2, '0')}
          title="Notes and files"
          description={`From ${r.number}. Notes are shared with ${first}.`}
        >
          <div className="grid gap-8 lg:grid-cols-2">
            <NotesThread
              notes={r.notes}
              db={db}
              meId={me.id}
              onAdd={(body) => {
                mutate((d) => addNote(d, r.id, me.id, body));
                toast({ tone: 'success', title: 'Note posted', body: `${first} has been notified.` });
              }}
              placeholder={`Ask ${first} a question or leave context`}
            />
            <FileList files={r.files} db={db} onAdd={(files) => mutate((d) => addFiles(d, r.id, me.id, files))} />
          </div>
        </Section>
      </RecordLayout>

      {/* ---------- Dialogs ---------- */}

      <QuestionEditor
        open={editor.open}
        onOpenChange={(v) => setEditor((e) => ({ ...e, open: v }))}
        questionnaire={q}
        initial={editor.question}
        defaultSection={editor.section}
        onSave={saveQuestion}
      />

      <Dialog
        open={releaseOpen}
        onOpenChange={setReleaseOpen}
        size="sm"
        title={`Release to ${first}?`}
        description={`${requestor} is notified and asked to answer ${q.questions.some((x) => x.showIf) ? 'up to ' : ''}${plural(q.questions.length, 'question')}.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setReleaseOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={release} disabled={proposals.length > 0}>
              Release
            </Button>
          </>
        }
      >
        <RadioCards
          ariaLabel="Due date"
          value={dueIn}
          onValueChange={setDueIn}
          options={(['5', '7', '14'] as const).map((n) => ({
            value: n,
            label: `In ${n} days`,
            description: fmtDate(isoDaysFromToday(Number(n))),
          }))}
        />
      </Dialog>

      <Dialog
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        size="sm"
        title="Suggest questions"
        description="The AI reads the request, its files and the questions so far, and proposes follow-ups for you to decide."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSuggestOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={runSuggest}>
              <Sparkles aria-hidden="true" />
              Suggest
            </Button>
          </>
        }
      >
        <Field label="What should it look for?" optional hint="For example: backups, logging, or how leavers lose access.">
          {(fp) => <Textarea {...fp} rows={3} value={instruction} onChange={(e) => setInstruction(e.target.value)} />}
        </Field>
      </Dialog>

      {(['return', 'takeBack'] as const).map((which) => (
        <Dialog
          key={which}
          open={which === 'return' ? returnOpen : takeBackOpen}
          onOpenChange={which === 'return' ? setReturnOpen : setTakeBackOpen}
          size="sm"
          title={which === 'return' ? `Return to ${first}?` : 'Take back for review?'}
          description={
            which === 'return'
              ? `${first} sees your reason, can change the answers and submits again.`
              : `${first} can’t answer until you release it again. Answers so far are kept.`
          }
          footer={
            <>
              <Button variant="ghost" onClick={() => (which === 'return' ? setReturnOpen(false) : setTakeBackOpen(false))}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => confirmReason(which)}>
                {which === 'return' ? 'Return' : 'Take back'}
              </Button>
            </>
          }
        >
          <Field label={which === 'return' ? 'What needs to change?' : 'Reason'} error={reasonError} id="reason">
            {(fp) => (
              <Textarea
                {...fp}
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (reasonError && e.target.value.trim()) setReasonError(null);
                }}
              />
            )}
          </Field>
        </Dialog>
      ))}

      <HistorySheet open={historyOpen} onOpenChange={setHistoryOpen} title={`${q.number} history`} items={questionnaireHistory(db, q)} db={db} />
    </Page>
  );
}
