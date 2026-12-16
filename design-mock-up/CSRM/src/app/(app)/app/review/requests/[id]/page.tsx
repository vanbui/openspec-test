'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ChevronDown, Sparkles, Undo2 } from 'lucide-react';
import { Dot, Page, PageHeader } from '@/components/csrm/page';
import { NextStep, OnThisPage, RailBlock, RecordLayout } from '@/components/csrm/record';
import { JourneyBadge } from '@/components/csrm/journey';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { JourneyCard, RequestBody, RequestRelated, requestSections } from '@/components/request/request-record';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Dialog, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { generateAssessment, generateQuestionnaire, pickUp, returnToDraft, returnToQueue } from '@/lib/actions';
import { journey, personName, progress, typeLabel } from '@/lib/domain';
import { ago, fmtDate } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import type { AssessmentRequest, DB } from '@/lib/types';

export default function TriagePage() {
  return (
    <AnalystOnly>
      <Triage />
    </AnalystOnly>
  );
}

function Triage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const r = db.requests.find((x) => x.id === id);

  /* The AI job: if a request is marked as generating (also after a refresh), finish it shortly */
  React.useEffect(() => {
    if (!r?.generating) return;
    const t = window.setTimeout(() => {
      mutate((d) => {
        const x = d.requests.find((y) => y.id === r.id);
        if (x?.generating === 'questionnaire') generateQuestionnaire(d, r.id, me.id);
      });
    }, 1800);
    return () => window.clearTimeout(t);
  }, [r?.generating, r?.id, me.id]);

  if (!r || r.status === 'DRAFT' && !r.submittedDate) {
    return <RecordNotFound noun="submitted request" back="/app/review/requests" backLabel="All requests" />;
  }
  const j = journey(db, r);
  const next = <AnalystNext db={db} r={r} meId={me.id} />;

  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Requests', href: '/app/review/requests' }, { label: r.number }]}
        eyebrow={`${r.number} · ${typeLabel[r.assessmentType]} · ${r.businessUnit}`}
        title={r.title}
        meta={
          <>
            <JourneyBadge j={j} mine={j.holder === 'analyst' && r.analystId === me.id} />
            <span>{j.detail}</span>
            <Dot />
            <span>
              From {personName(db, r.requestorId)}, {r.submittedDate ? ago(r.submittedDate) : 'not submitted'}
            </span>
          </>
        }
      />
      <RecordLayout
        railTop={next}
        rail={
          <>
            {next}
            <RailBlock title="Assigned to">
              <AssignControl db={db} r={r} meId={me.id} />
            </RailBlock>
            <RailBlock title="Dates">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[0.8125rem]">
                <dt className="text-muted">Submitted</dt>
                <dd className="text-ink">{fmtDate(r.submittedDate)}</dd>
                <dt className="text-muted">Needed by</dt>
                <dd className="text-ink">{r.dueDate ? fmtDate(r.dueDate) : 'No date'}</dd>
              </dl>
            </RailBlock>
            <RequestRelated db={db} r={r} side="analyst" />
            <OnThisPage items={requestSections} />
          </>
        }
      >
        <div className="xl:hidden">
          <AssignControl db={db} r={r} meId={me.id} inline />
        </div>
        <JourneyCard db={db} r={r} />
        <RequestBody db={db} r={r} meId={me.id} />
      </RecordLayout>
    </Page>
  );
}

function AssignControl({ db, r, meId, inline }: { db: DB; r: AssessmentRequest; meId: string; inline?: boolean }) {
  const toast = useToast();
  const analysts = db.people.filter((p) => p.role === 'analyst');
  const closed = r.status === 'CLOSED';
  return (
    <div className={inline ? 'flex flex-wrap items-center gap-2 text-sm' : 'flex flex-col items-start gap-2'}>
      {inline ? <span className="text-muted">Assigned to</span> : null}
      <span className={r.analystId === meId ? 'text-sm font-medium text-accent' : 'text-sm text-ink'}>
        {r.analystId ? (r.analystId === meId ? 'You' : personName(db, r.analystId)) : 'Nobody yet'}
      </span>
      {!closed ? (
        <Menu>
          <MenuTrigger asChild>
            <Button size="sm" variant="ghost" className={inline ? '' : '-ml-3'}>
              {r.analystId ? 'Change' : 'Assign'}
              <ChevronDown aria-hidden="true" />
            </Button>
          </MenuTrigger>
          <MenuContent align="start">
            <MenuLabel>Assign to</MenuLabel>
            {analysts.map((a) => (
              <MenuItem
                key={a.id}
                disabled={a.id === r.analystId}
                onSelect={() => {
                  mutate((d) => pickUp(d, r.id, a.id, meId));
                  toast({ tone: 'success', title: a.id === meId ? `Picked up ${r.number}` : `Assigned to ${a.name}` });
                }}
              >
                {a.id === meId ? `${a.name} (you)` : a.name}
              </MenuItem>
            ))}
            {r.analystId && !r.questionnaireId ? (
              <>
                <MenuSeparator />
                <MenuItem
                  onSelect={() => {
                    mutate((d) => returnToQueue(d, r.id, meId));
                    toast({ tone: 'info', title: `${r.number} is back in the queue` });
                  }}
                >
                  <Undo2 aria-hidden="true" />
                  Return to queue
                </MenuItem>
              </>
            ) : null}
          </MenuContent>
        </Menu>
      ) : null}
    </div>
  );
}

function AnalystNext({ db, r, meId }: { db: DB; r: AssessmentRequest; meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [returning, setReturning] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const q = r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : undefined;
  const a = r.assessmentId ? db.assessments.find((x) => x.id === r.assessmentId) : undefined;

  const returnDialog = (
    <Dialog
      open={returning}
      onOpenChange={(v) => {
        setReturning(v);
        if (!v) setError(null);
      }}
      title="Return to the requestor"
      description="The request goes back to draft with your question. The requestor is notified."
      footer={
        <>
          <Button variant="ghost" onClick={() => setReturning(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (reason.trim().length < 10) return setError('Say what you need, in at least 10 characters.');
              mutate((d) => returnToDraft(d, r.id, meId, reason.trim()));
              setReturning(false);
              setReason('');
              toast({ tone: 'success', title: `${r.number} returned to draft`, body: `${personName(db, r.requestorId)} has been notified.` });
            }}
          >
            Return
          </Button>
        </>
      }
    >
      <Field label="What do you need from them?" error={error}>
        {(p) => <Textarea {...p} rows={4} value={reason} onChange={(e) => (setReason(e.target.value), setError(null))} placeholder="e.g. Name the SMS provider and where it hosts data." />}
      </Field>
    </Dialog>
  );

  if (r.status === 'DRAFT') return <NextStep tone="quiet" title="Returned to the requestor" body={r.infoRequested ? `You asked: “${r.infoRequested}”` : undefined} />;

  if (!r.analystId)
    return (
      <NextStep title="Pick up this request" body="Nobody in security has it yet.">
        <Button
          onClick={() => {
            mutate((d) => pickUp(d, r.id, meId, meId));
            toast({ tone: 'success', title: `Picked up ${r.number}` });
          }}
        >
          Pick up
        </Button>
      </NextStep>
    );

  if (r.generating === 'questionnaire')
    return (
      <NextStep title="Generating the questionnaire" body="AI is drafting questions from the request and its files. This takes a moment.">
        <Button disabled>
          <Sparkles aria-hidden="true" className="animate-pulse motion-reduce:animate-none" />
          Generating…
        </Button>
      </NextStep>
    );

  if (!q && !a)
    return (
      <>
        <NextStep title="Generate the questionnaire" body="AI drafts questions from the request; you confirm each one before release.">
          <Button
            onClick={() => {
              mutate((d) => {
                d.requests.find((x) => x.id === r.id)!.generating = 'questionnaire';
              });
              toast({ tone: 'info', title: 'Generating questionnaire', body: 'You can leave this page; it carries on.' });
            }}
          >
            <Sparkles aria-hidden="true" />
            Generate
          </Button>
          <Button variant="outline" onClick={() => setReturning(true)}>
            Return
          </Button>
        </NextStep>
        {returnDialog}
      </>
    );

  if (q && !a) {
    if (q.status === 'DRAFTING')
      return (
        <NextStep title="Review and release the questionnaire" body={`${q.questions.filter((x) => x.proposal).length} AI-proposed questions to confirm.`}>
          <Button asChild>
            <Link href={`/app/review/questionnaires/${q.id}`}>Review</Link>
          </Button>
        </NextStep>
      );
    if (q.status === 'RELEASED') {
      const p = progress(q);
      return (
        <NextStep tone="quiet" title="Waiting for answers" body={`${p.answered} of ${p.total} answered · due ${fmtDate(q.dueDate)}`}>
          <Button asChild variant="outline">
            <Link href={`/app/review/questionnaires/${q.id}`}>View</Link>
          </Button>
        </NextStep>
      );
    }
    if (q.status === 'SUBMITTED')
      return (
        <NextStep title="Review the answers" body={`Submitted ${fmtDate(q.submittedDate)}.`}>
          <Button asChild>
            <Link href={`/app/review/questionnaires/${q.id}`}>Review</Link>
          </Button>
        </NextStep>
      );
    return (
      <NextStep title="Generate the assessment draft" body="AI proposes risks from the answers; you confirm each one.">
        <Button
          onClick={() => {
            let nid = '';
            mutate((d) => {
              nid = generateAssessment(d, r.id, meId);
            });
            toast({ tone: 'success', title: 'Assessment draft ready', body: 'Three risks were proposed for you to confirm.' });
            router.push(`/app/review/assessments/${nid}`);
          }}
        >
          <Sparkles aria-hidden="true" />
          Generate
        </Button>
      </NextStep>
    );
  }

  if (a) {
    const title = {
      DRAFTING: a.reviewed ? 'Submit the final assessment' : 'Finish the assessment draft',
      RESPONSE_ROUND: 'Response round open',
      ACCEPTANCE_ROUND: `Acceptance round ${a.round} open`,
      RELEASED: 'Assessment released',
    }[a.stage];
    return (
      <NextStep tone={a.stage === 'DRAFTING' ? 'accent' : 'quiet'} title={title}>
        <Button asChild variant={a.stage === 'DRAFTING' ? 'primary' : 'outline'}>
          <Link href={`/app/review/assessments/${a.id}`}>Open</Link>
        </Button>
      </NextStep>
    );
  }
  return null;
}
