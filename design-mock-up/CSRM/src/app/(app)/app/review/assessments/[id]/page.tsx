'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Check, Circle, FileText, History, MoreHorizontal, Pencil, Plus, Sparkles, Upload, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card, Dot, Page, PageHeader, Section } from '@/components/csrm/page';
import { HistorySheet, NextStep, OnThisPage, RailBlock, RecordLayout, RelatedLink } from '@/components/csrm/record';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { RatingBadge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Dialog, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ContestList, DecisionBadge, RatingPair } from '@/components/risk/risk-bits';
import { RiskEditor, blankRisk, draftOf, type RiskDraft } from '@/components/risk/risk-editor';
import {
  addRisk,
  answerContest,
  confirmRisk,
  markReviewed,
  recallRound,
  releaseAndClose,
  submitFinal,
  updateAssessment,
  updateRisk,
  withdrawRisk,
} from '@/lib/actions';
import { assessmentRisks, decisionState, effLabel, highestRating, personName, readiness, residual, stageInfo, visibleQuestions } from '@/lib/domain';
import { fmtDate, plural } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import type { Assessment, DB, Effectiveness, Risk } from '@/lib/types';

export default function WorkspacePage() {
  return (
    <AnalystOnly>
      <Workspace />
    </AnalystOnly>
  );
}

function Workspace() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const [history, setHistory] = React.useState(false);
  const a = db.assessments.find((x) => x.id === id);
  if (!a) return <RecordNotFound noun="assessment" back="/app/review/assessments" backLabel="All assessments" />;
  const r = db.requests.find((x) => x.id === a.requestId)!;
  const q = r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : undefined;
  const risks = assessmentRisks(db, a.id);
  const withdrawn = assessmentRisks(db, a.id, true).filter((k) => k.withdrawn);
  const drafting = a.stage === 'DRAFTING';
  const ready = readiness(db, a);
  const next = <WorkspaceNext db={db} a={a} meId={me.id} />;
  const openContests = risks.flatMap((k) => k.contestPoints.filter((c) => c.status === 'OPEN')).length;

  const sections = [
    { id: 'summary', label: 'Summary' },
    { id: 'risks', label: 'Risks' },
    ...(a.stage === 'ACCEPTANCE_ROUND' || openContests ? [{ id: 'contest', label: 'Contest points' }] : []),
  ];

  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Assessments', href: '/app/review/assessments' }, { label: a.number }]}
        eyebrow={`${a.number} · ${r.number} · ${r.businessUnit}`}
        title={r.title}
        meta={
          <>
            <StatusBadge tone={stageInfo[a.stage].tone}>{a.stage === 'ACCEPTANCE_ROUND' ? `Acceptance round ${a.round}` : stageInfo[a.stage].label}</StatusBadge>
            <RatingBadge rating={highestRating(risks)} />
            {drafting && a.reviewed ? (
              <StatusBadge tone="success" icon={Check}>
                Reviewed
              </StatusBadge>
            ) : null}
            <Dot />
            <span>
              {risks.length} risk{risks.length === 1 ? '' : 's'}
              {withdrawn.length ? ` · ${withdrawn.length} withdrawn` : ''}
            </span>
          </>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setHistory(true)}>
              <History aria-hidden="true" />
              History
            </Button>
            <Button asChild variant="outline">
              <Link href={`/app/review/assessments/${a.id}/report`}>
                <FileText aria-hidden="true" />
                Report
              </Link>
            </Button>
          </>
        }
      />
      <RecordLayout
        railTop={
          <div className="flex flex-col gap-4">
            {next}
            {drafting ? <Readiness items={ready.items} /> : null}
          </div>
        }
        rail={
          <>
            {next}
            {drafting ? <Readiness items={ready.items} /> : null}
            <RailBlock title="Related">
              <div className="flex flex-col gap-2">
                <RelatedLink href={`/app/review/requests/${r.id}`} label={`${r.number} · Request`} meta={personName(db, r.requestorId)} />
                {q ? <RelatedLink href={`/app/review/questionnaires/${q.id}`} label={`${q.number} · Answers`} meta={plural(visibleQuestions(q).length, 'question')} /> : null}
                <RelatedLink href={`/app/review/assessments/${a.id}/history`} label="Full history" meta={plural(a.history.length, 'change')} />
              </div>
            </RailBlock>
            <OnThisPage items={sections} />
          </>
        }
      >
        <SummaryEditor key={a.id} a={a} editable={drafting} />
        <RiskSection db={db} a={a} risks={risks} withdrawn={withdrawn.length} meId={me.id} />
        {sections.some((s) => s.id === 'contest') ? <ContestSection db={db} risks={risks} meId={me.id} /> : null}
      </RecordLayout>
      <HistorySheet open={history} onOpenChange={setHistory} title={`${a.number} history`} items={a.history} db={db} />
    </Page>
  );
}

function Readiness({ items }: { items: ReturnType<typeof readiness>['items'] }) {
  return (
    <RailBlock title="Before you submit">
      <ul className="flex flex-col gap-2">
        {items.map((i) => (
          <li key={i.key} className="flex items-start gap-2 text-[0.8125rem]">
            {i.done ? (
              <Check className="mt-0.5 size-3.5 shrink-0 text-success-fg" aria-hidden="true" />
            ) : (
              <Circle className="mt-0.5 size-3.5 shrink-0 text-warning-fg" aria-hidden="true" />
            )}
            <span className={i.done ? 'text-ink-2' : 'text-ink'}>
              {i.label}
              {!i.done && i.count ? <span className="ml-1 font-mono text-[0.6875rem] text-warning-fg">({i.count} left)</span> : null}
              <span className="sr-only">{i.done ? ', done' : ', not done'}</span>
            </span>
          </li>
        ))}
      </ul>
    </RailBlock>
  );
}

function WorkspaceNext({ db, a, meId }: { db: DB; a: Assessment; meId: string }) {
  const toast = useToast();
  const [dialog, setDialog] = React.useState<null | 'submit' | 'recall' | 'release'>(null);
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const ready = readiness(db, a);
  const risks = ready.risks;
  const waiting = risks.filter((k) => ['awaiting-owner', 'awaiting-executive'].includes(decisionState(k, a)));
  const contests = risks.flatMap((k) => k.contestPoints.filter((c) => c.status === 'OPEN'));
  const deciders = new Set(risks.map((k) => (residual(k) === 'Critical' ? k.executiveId : k.ownerId)).filter(Boolean)).size;

  let card: React.ReactNode;
  if (a.stage === 'DRAFTING') {
    const left = ready.items.filter((i) => !i.done).length;
    if (!ready.ready) card = <NextStep title="Finish the draft" body={`${left} thing${left === 1 ? '' : 's'} left before you can submit.`} />;
    else if (!a.reviewed)
      card = (
        <NextStep title="Mark it reviewed" body="Confirms you have read every risk and the summary.">
          <Button
            onClick={() => {
              mutate((d) => markReviewed(d, a.id, meId));
              toast({ tone: 'success', title: 'Marked reviewed' });
            }}
          >
            Mark reviewed
          </Button>
        </NextStep>
      );
    else
      card = (
        <NextStep title="Submit the final assessment" body={`Opens acceptance round ${a.round + 1} and asks ${deciders} ${deciders === 1 ? 'person' : 'people'} to decide.`}>
          <Button onClick={() => setDialog('submit')}>Submit</Button>
        </NextStep>
      );
  } else if (a.stage === 'ACCEPTANCE_ROUND') {
    if (!waiting.length && !contests.length)
      card = (
        <NextStep title="Release and close" body="Every decision is in. Releasing notifies everyone and starts treatments.">
          <Button onClick={() => setDialog('release')}>Release</Button>
          <Button variant="outline" onClick={() => setDialog('recall')}>
            Recall
          </Button>
        </NextStep>
      );
    else
      card = (
        <NextStep
          tone={contests.length ? 'accent' : 'quiet'}
          title={contests.length ? `Answer ${contests.length} contest point${contests.length === 1 ? '' : 's'}` : `Waiting for ${waiting.length} decision${waiting.length === 1 ? '' : 's'}`}
          body={waiting.length ? `From ${Array.from(new Set(waiting.map((k) => personName(db, decisionState(k, a) === 'awaiting-owner' ? k.ownerId : k.executiveId)))).join(', ')}.` : undefined}
        >
          {contests.length ? (
            <Button asChild>
              <a href="#contest">Answer</a>
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setDialog('recall')}>
            Recall
          </Button>
        </NextStep>
      );
  } else {
    card = <NextStep tone="quiet" title="Released" body={`Released ${fmtDate(a.approvalDate)}. Next review ${fmtDate(a.nextReviewDate)}.`} />;
  }

  const close = () => {
    setDialog(null);
    setReason('');
    setError(null);
  };

  return (
    <>
      {card}
      <Dialog
        open={dialog === 'submit'}
        onOpenChange={(v) => !v && close()}
        title="Submit the final assessment?"
        description={`Acceptance round ${a.round + 1} opens. ${deciders} ${deciders === 1 ? 'person is' : 'people are'} notified to decide, and the draft locks until you recall it.`}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                mutate((d) => submitFinal(d, a.id, meId));
                close();
                toast({ tone: 'success', title: `Acceptance round ${a.round + 1} open`, body: 'Owners and executives have been notified.' });
              }}
            >
              Submit
            </Button>
          </>
        }
      />
      <Dialog
        open={dialog === 'recall'}
        onOpenChange={(v) => !v && close()}
        title="Recall the round?"
        description="The assessment goes back to drafting. Decisions already recorded stay; people waiting to decide are told it has been recalled."
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (reason.trim().length < 10) return setError('Say why, in at least 10 characters.');
                mutate((d) => recallRound(d, a.id, meId, reason.trim()));
                close();
                toast({ tone: 'info', title: 'Round recalled', body: 'The assessment is back in drafting.' });
              }}
            >
              Recall
            </Button>
          </>
        }
      >
        <Field label="Reason" error={error}>
          {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => (setReason(e.target.value), setError(null))} />}
        </Field>
      </Dialog>
      <Dialog
        open={dialog === 'release'}
        onOpenChange={(v) => !v && close()}
        title="Release and close?"
        description="The assessment is released to everyone involved, the request closes, and treatments start their clocks. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                mutate((d) => releaseAndClose(d, a.id, meId));
                close();
                toast({ tone: 'success', title: `${a.number} released`, body: 'Everyone involved has been notified.' });
              }}
            >
              Release
            </Button>
          </>
        }
      />
    </>
  );
}

function SummaryEditor({ a, editable }: { a: Assessment; editable: boolean }) {
  const toast = useToast();
  const [summary, setSummary] = React.useState(a.summary);
  const [recs, setRecs] = React.useState(a.recommendationsSummary);
  const [eff, setEff] = React.useState<Effectiveness>(a.overallControlEffectiveness);
  const dirty = summary !== a.summary || recs !== a.recommendationsSummary || eff !== a.overallControlEffectiveness;
  React.useEffect(() => {
    setSummary(a.summary);
    setRecs(a.recommendationsSummary);
    setEff(a.overallControlEffectiveness);
  }, [a.summary, a.recommendationsSummary, a.overallControlEffectiveness]);

  if (!editable)
    return (
      <Section index="01" id="summary" title="Summary">
        <Card className="p-5">
          <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink-2">{a.summary}</p>
          <h3 className="mb-1.5 mt-5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Recommendations</h3>
          <p className="whitespace-pre-line text-sm text-ink-2">{a.recommendationsSummary || '—'}</p>
          <p className="mt-4 text-xs text-muted">Controls overall: {effLabel[a.overallControlEffectiveness]}</p>
        </Card>
      </Section>
    );

  return (
    <Section index="01" id="summary" title="Summary" description="What the reader needs before the list of risks.">
      <Card className="flex flex-col gap-5 p-5">
        <Field label="Summary" hint={a.summary.startsWith('AI draft') ? 'Drafted by AI. Rewrite it in your own words.' : undefined}>
          {(p) => <Textarea {...p} rows={5} value={summary} onChange={(e) => setSummary(e.target.value)} />}
        </Field>
        <Field label="Recommendations">{(p) => <Textarea {...p} rows={3} value={recs} onChange={(e) => setRecs(e.target.value)} />}</Field>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Field label="Controls overall" className="w-full sm:w-56">
            {(p) => <Select {...p} value={eff} onValueChange={setEff} options={Object.entries(effLabel).map(([value, label]) => ({ value: value as Effectiveness, label }))} />}
          </Field>
          <div className="flex gap-2">
            {dirty ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setSummary(a.summary);
                  setRecs(a.recommendationsSummary);
                  setEff(a.overallControlEffectiveness);
                }}
              >
                Discard
              </Button>
            ) : null}
            <Button
              disabled={!dirty}
              onClick={() => {
                mutate((d) => updateAssessment(d, a.id, { summary, recommendationsSummary: recs, overallControlEffectiveness: eff }));
                toast({ tone: 'success', title: 'Summary saved', body: a.reviewed ? 'The assessment needs reviewing again.' : undefined });
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Card>
    </Section>
  );
}

function RiskSection({ db, a, risks, withdrawn, meId }: { db: DB; a: Assessment; risks: Risk[]; withdrawn: number; meId: string }) {
  const toast = useToast();
  const [editing, setEditing] = React.useState<Risk | 'new' | null>(null);
  const [withdrawing, setWithdrawing] = React.useState<Risk | null>(null);
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const drafting = a.stage === 'DRAFTING';
  const ai = risks.filter((k) => k.aiProposed);

  const save = (f: RiskDraft) => {
    if (editing === 'new') {
      mutate((d) => addRisk(d, a.id, meId, f));
      toast({ tone: 'success', title: 'Risk added' });
    } else if (editing) {
      const k = editing;
      // Saving an edit is a review, so it also confirms an AI-proposed risk
      mutate((d) => updateRisk(d, k.id, meId, k.aiProposed ? { ...f, aiProposed: false } : f, k.aiProposed ? 'Edited and confirmed the AI-proposed risk' : 'Edited the risk'));
      toast({ tone: 'success', title: k.aiProposed ? `${k.number} saved and confirmed` : `${k.number} saved` });
    }
    setEditing(null);
  };

  return (
    <Section
      index="02"
      id="risks"
      title="Risks"
      description={drafting && ai.length ? `${ai.length} proposed by AI. Confirm, edit or withdraw each before you submit.` : undefined}
      actions={
        <>
          <Button asChild size="sm" variant="ghost">
            <Link href={`/app/review/assessments/${a.id}/risks`}>All{withdrawn ? ` (${withdrawn} withdrawn)` : ''}</Link>
          </Button>
          {drafting ? (
            <>
              <Button asChild size="sm" variant="outline">
                <Link href={`/app/review/assessments/${a.id}/risks/import`}>
                  <Upload aria-hidden="true" />
                  Import
                </Link>
              </Button>
              <Button size="sm" onClick={() => setEditing('new')}>
                <Plus aria-hidden="true" />
                Add risk
              </Button>
            </>
          ) : null}
        </>
      }
    >
      {risks.length ? (
        <Card as="section" className="overflow-hidden">
          <ul>
            {risks.map((k) => (
              <li key={k.id} className={cn('flex flex-col gap-3 border-b border-line px-4 py-4 last:border-0 sm:px-5', k.aiProposed && 'bg-warning-bg/40')}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1 basis-full sm:basis-0">
                    <p className="tabular font-mono text-[0.6875rem] text-muted">{k.number}</p>
                    <Link href={`/app/risks/${k.id}`} className="record-link font-medium text-ink">
                      {k.title}
                    </Link>
                    <p className="mt-1 line-clamp-2 text-sm text-ink-2">{k.riskStatement}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <RatingPair risk={k} compact />
                    <DecisionBadge risk={k} assessment={a} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-2">
                  <span>
                    Owner: <span className={k.ownerId ? 'text-ink' : 'font-medium text-warning-fg'}>{k.ownerId ? personName(db, k.ownerId) : 'Not set'}</span>
                  </span>
                  {['High', 'Critical'].includes(residual(k)) ? (
                    <span>
                      Executive: <span className={k.executiveId ? 'text-ink' : 'font-medium text-warning-fg'}>{k.executiveId ? personName(db, k.executiveId) : 'Not set'}</span>
                    </span>
                  ) : null}
                  <span>Recommend: {k.treatmentAction === 'ACCEPT' ? 'Accept' : k.treatmentAction === 'TREAT' ? 'Treat' : '—'}</span>
                  <span className="flex-1" />
                  {drafting ? (
                    <span className="flex items-center gap-1.5">
                      {k.aiProposed ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => {
                              mutate((d) => confirmRisk(d, k.id, meId));
                              toast({ tone: 'success', title: `${k.number} confirmed` });
                            }}
                          >
                            <Check aria-hidden="true" />
                            Confirm
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setEditing(k)}>
                            <Pencil aria-hidden="true" />
                            Edit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setWithdrawing(k)} aria-label={`Withdraw ${k.number}`}>
                            <X aria-hidden="true" />
                            Withdraw
                          </Button>
                        </>
                      ) : (
                        <Menu>
                          <MenuTrigger asChild>
                            <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${k.number}`}>
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </MenuTrigger>
                          <MenuContent>
                            <MenuItem onSelect={() => setEditing(k)}>
                              <Pencil aria-hidden="true" />
                              Edit
                            </MenuItem>
                            <MenuItem asChild>
                              <Link href={`/app/risks/${k.id}`}>Open risk page</Link>
                            </MenuItem>
                            <MenuSeparator />
                            <MenuItem danger onSelect={() => setWithdrawing(k)}>
                              <X aria-hidden="true" />
                              Withdraw
                            </MenuItem>
                          </MenuContent>
                        </Menu>
                      )}
                    </span>
                  ) : null}
                </div>
                {k.aiProposed ? (
                  <p className="flex items-center gap-1.5 text-xs text-warning-fg">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    Proposed by AI from the questionnaire answers. Check the rating and statement before confirming.
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="p-6 text-center text-sm text-muted">No risks yet. Add one, or import a spreadsheet.</Card>
      )}

      <RiskEditor
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        db={db}
        initial={editing && editing !== 'new' ? draftOf(editing) : blankRisk()}
        title={editing === 'new' ? 'Add a risk' : editing ? `Edit ${editing.number}` : ''}
        onSave={save}
      />
      <Dialog
        open={!!withdrawing}
        onOpenChange={(v) => {
          if (!v) {
            setWithdrawing(null);
            setReason('');
            setError(null);
          }
        }}
        title={`Withdraw ${withdrawing?.number}?`}
        description="It leaves the assessment but stays on record. You can reinstate it from All risks."
        footer={
          <>
            <Button variant="ghost" onClick={() => setWithdrawing(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (reason.trim().length < 5) return setError('Give a short reason.');
                const k = withdrawing!;
                mutate((d) => withdrawRisk(d, k.id, meId, reason.trim()));
                setWithdrawing(null);
                setReason('');
                toast({ tone: 'info', title: `${k.number} withdrawn` });
              }}
            >
              Withdraw
            </Button>
          </>
        }
      >
        <Field label="Reason" error={error}>
          {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => (setReason(e.target.value), setError(null))} placeholder="e.g. Duplicate of RSK-301." />}
        </Field>
      </Dialog>
    </Section>
  );
}

function ContestSection({ db, risks, meId }: { db: DB; risks: Risk[]; meId: string }) {
  const toast = useToast();
  const withPoints = risks.filter((k) => k.contestPoints.length);
  return (
    <Section index="03" id="contest" title="Contest points" description="Questions participants raised about a risk. Answer each one; resolve it when it is settled.">
      {withPoints.length ? (
        <div className="flex flex-col gap-6">
          {withPoints.map((k) => (
            <div key={k.id}>
              <p className="mb-2 text-sm">
                <span className="mr-2 font-mono text-xs text-muted">{k.number}</span>
                <span className="font-medium text-ink">{k.title}</span>
              </p>
              <ContestList
                db={db}
                risk={k}
                meId={meId}
                canAnswer
                onAnswer={(cpId, reply, resolve) => {
                  mutate((d) => answerContest(d, k.id, cpId, meId, reply, resolve));
                  toast({ tone: 'success', title: resolve ? 'Answered and resolved' : 'Reply sent' });
                }}
              />
            </div>
          ))}
        </div>
      ) : (
        <Card className="p-5 text-sm text-muted">No contest points raised in this round.</Card>
      )}
    </Section>
  );
}
