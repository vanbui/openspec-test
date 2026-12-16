'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, ChevronDown, FileText, Hourglass, MessageCircleQuestion } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card, Dot, EmptyState, Facts, Page, PageHeader, Section } from '@/components/csrm/page';
import { NextStep, OnThisPage, RailBlock, RecordLayout, RelatedLink } from '@/components/csrm/record';
import { RecordNotFound } from '@/components/csrm/gates';
import { Heatmap } from '@/components/csrm/heatmap';
import { RatingBadge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/field';
import { canSee, participantRole } from '@/components/assessment/access';
import { ContestList, ControlsList, DecisionBadge, DecisionText, RatingPair } from '@/components/risk/risk-bits';
import { ContestDialog, askOf } from '@/components/risk/decide';
import { DecisionDesk } from '@/components/risk/decision-desk';
import { loadDrafts } from '@/components/risk/decision-drafts';
import { assessmentRisks, decisionState, effLabel, highestRating, partsOn, personName, residual, risksAwaiting, stageInfo } from '@/lib/domain';
import { fmtDate, plural } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import type { Assessment, DB, Person, Risk } from '@/lib/types';

/*
  The assessment as a participant reads it. With ?decide=1 (and optionally
  &risk=<risk id>) it becomes the Decision desk for the decisions waiting on
  the viewer; with nothing waiting, that address falls back to the record.
*/
export default function ParticipantAssessmentPage() {
  return (
    <React.Suspense fallback={null}>
      <ParticipantAssessment />
    </React.Suspense>
  );
}

function ParticipantAssessment() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const db = useDB();
  const { me, isAnalyst } = useSession();
  const [filter, setFilter] = React.useState<'you' | 'all'>('you');
  // Who is sitting at the desk: it stays open for them after their last decision, to show the summary
  const [seated, setSeated] = React.useState<string | null>(null);
  const a = db.assessments.find((x) => x.id === id);
  const wantDesk = search.get('decide') === '1';
  const mine = a && canSee(db, a, me) ? risksAwaiting(db, me.id).filter((k) => k.assessmentId === a.id) : [];
  const seat = `${id}:${me.id}`;
  if (wantDesk && mine.length && seated !== seat) setSeated(seat);
  if (!wantDesk && seated) setSeated(null);
  const atDesk = wantDesk && !!a && (mine.length > 0 || seated === seat);
  React.useEffect(() => {
    if (wantDesk && !atDesk) router.replace(`/app/assessments/${id}`, { scroll: false });
  }, [wantDesk, atDesk, router, id]);

  if (!a) return <RecordNotFound noun="assessment" back="/app/assessments" backLabel="All assessments" />;
  const r = db.requests.find((x) => x.id === a.requestId)!;
  const crumbs = [{ label: 'Assessments', href: '/app/assessments' }, { label: a.number }];

  if (!canSee(db, a, me)) {
    return (
      <Page>
        <PageHeader crumbs={crumbs} eyebrow={a.number} title={r.title} />
        <EmptyState
          icon={Hourglass}
          title={a.stage === 'DRAFTING' ? 'Security is still drafting this' : 'You have no part in this assessment'}
          body={a.stage === 'DRAFTING' ? 'You will be notified when it is ready for decisions.' : 'Ask the requestor or security if you think you should.'}
          action={
            r.requestorId === me.id ? (
              <Button asChild variant="outline">
                <Link href={`/app/requests/${r.id}`}>Open request</Link>
              </Button>
            ) : undefined
          }
        />
      </Page>
    );
  }

  if (atDesk) return <DecisionDesk key={seat} db={db} a={a} request={r} me={me} startRiskId={search.get('risk')} />;

  const risks = assessmentRisks(db, a.id);
  const waiting = mine;
  const deskHref = `/app/assessments/${a.id}?decide=1`;
  const toApprove = waiting.filter((k) => askOf(k, a, me.id) === 'approve').length;
  const approving = waiting.length > 0 && toApprove === waiting.length;
  const kept = waiting.filter((k) => loadDrafts(me.id, [k.id])[k.id]).map((k) => k.number);
  const mineAll = risks.filter((k) => partsOn(k, me.id).length);
  const shown = filter === 'you' && mineAll.length ? mineAll : risks;
  const parts = participantRole(db, a, me);
  const open = a.stage === 'ACCEPTANCE_ROUND';
  const othersDeciding = risks.some((k) => ['awaiting-owner', 'awaiting-executive'].includes(decisionState(k, a)));

  const next = waiting.length ? (
    <NextStep
      title={approving ? `Approve ${plural(waiting.length, 'decision')}` : `Decide on ${plural(waiting.length, 'risk')}`}
      body={
        kept.length
          ? `Your draft on ${kept.join(' and ')} is kept.`
          : approving
            ? 'Approve each one, or send it back to its owner.'
            : toApprove
              ? `${waiting.length - toApprove} to decide, ${toApprove} to approve.`
              : 'Accept each one, or commit to treating it by a date.'
      }
    >
      <Button asChild variant="primary" className="max-sm:h-11">
        <Link href={deskHref}>{kept.length ? 'Continue' : 'Start'}</Link>
      </Button>
    </NextStep>
  ) : a.stage === 'RELEASED' ? (
    <NextStep tone="quiet" title="Released" body={`Released ${fmtDate(a.approvalDate)}. Next review ${fmtDate(a.nextReviewDate)}.`}>
      <Button asChild variant="outline">
        <Link href={`/app/assessments/${a.id}/report`}>Report</Link>
      </Button>
    </NextStep>
  ) : (
    <NextStep tone="quiet" title="Nothing waiting on you" body={open ? (othersDeciding ? 'Others are still deciding. Security releases the assessment when every decision is in.' : 'Every decision is in. Security releases the assessment next.') : undefined} />
  );

  return (
    <Page>
      <PageHeader
        crumbs={crumbs}
        eyebrow={`${a.number} · ${r.businessUnit}`}
        title={r.title}
        meta={
          <>
            <StatusBadge tone={stageInfo[a.stage].tone}>{open ? `Acceptance round ${a.round}` : stageInfo[a.stage].label}</StatusBadge>
            <RatingBadge rating={highestRating(risks)} />
            <Dot />
            <span>{parts.join(' · ')}</span>
          </>
        }
        actions={
          <>
            {isAnalyst ? (
              <Button asChild variant="outline">
                <Link href={`/app/review/assessments/${a.id}`}>Open as security</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={`/app/assessments/${a.id}/report`}>
                <FileText aria-hidden="true" />
                Report
              </Link>
            </Button>
          </>
        }
      />
      <RecordLayout
        railTop={next}
        rail={
          <>
            {next}
            <RailBlock title="People">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[0.8125rem]">
                <dt className="text-muted">Requestor</dt>
                <dd className="text-ink">{personName(db, r.requestorId)}</dd>
                <dt className="text-muted">Security</dt>
                <dd className="text-ink">{personName(db, r.analystId)}</dd>
              </dl>
            </RailBlock>
            <RailBlock title="Related">
              <div className="flex flex-col gap-2">
                {r.requestorId === me.id ? <RelatedLink href={`/app/requests/${r.id}`} label={`${r.number} · Request`} /> : null}
                <RelatedLink href={`/app/assessments/${a.id}/history`} label="History" meta={plural(a.history.length, 'change')} />
              </div>
            </RailBlock>
            <OnThisPage
              items={[
                { id: 'summary', label: 'Summary' },
                { id: 'risks', label: 'Risks' },
                { id: 'profile', label: 'Risk profile' },
              ]}
            />
          </>
        }
      >
        <Section index="01" id="summary" title="Summary">
          <Card className="p-5">
            <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink-2">{a.summary}</p>
            {a.recommendationsSummary ? (
              <>
                <h3 className="mb-1.5 mt-5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Recommendations</h3>
                <p className="whitespace-pre-line text-sm text-ink-2">{a.recommendationsSummary}</p>
              </>
            ) : null}
            <Facts
              className="mt-5 border-t border-line pt-4"
              columns={3}
              items={[
                { label: 'Controls overall', value: effLabel[a.overallControlEffectiveness] },
                { label: 'Risks', value: String(risks.length) },
                { label: 'Next review', value: a.nextReviewDate ? fmtDate(a.nextReviewDate) : '—' },
              ]}
            />
          </Card>
        </Section>

        <Section
          index="02"
          id="risks"
          title="Risks"
          actions={
            mineAll.length && mineAll.length < risks.length ? (
              <Segmented
                size="sm"
                ariaLabel="Show risks"
                value={filter}
                onValueChange={setFilter}
                options={[
                  { value: 'you', label: 'Yours', count: mineAll.length },
                  { value: 'all', label: 'All', count: risks.length },
                ]}
              />
            ) : null
          }
        >
          <ul className="flex flex-col gap-4">
            {shown.map((k) => (
              <ParticipantRisk key={k.id} db={db} a={a} k={k} me={me} deskHref={deskHref} />
            ))}
          </ul>
        </Section>

        <Section index="03" id="profile" title="Risk profile" description="Where each risk sits after controls.">
          <Card className="p-4 sm:p-5">
            <Heatmap risks={risks} which="residual" caption="Risks in this assessment after controls" />
          </Card>
        </Section>
      </RecordLayout>
    </Page>
  );
}

function ParticipantRisk({ db, a, k, me, deskHref }: { db: DB; a: Assessment; k: Risk; me: Person; deskHref: string }) {
  const [more, setMore] = React.useState(false);
  const [contesting, setContesting] = React.useState(false);
  const rating = residual(k);
  // A risk that waits on the viewer has one way forward: the desk, which also holds its questions
  const ask = askOf(k, a, me.id);
  const parts = partsOn(k, me.id);
  const canQuestion = !ask && a.stage === 'ACCEPTANCE_ROUND' && parts.length > 0;
  const detailsId = `${k.id}-more`;

  return (
    <li id={k.id} className="scroll-mt-24">
      <Card className={cn('overflow-hidden', ask && 'border-accent/45')}>
        <div className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-full sm:basis-0">
              <p className="tabular font-mono text-[0.6875rem] text-muted">
                {k.number}
                {parts.length ? <span className="ml-2 text-accent">{parts.join(' · ')}</span> : null}
              </p>
              <h3 className="mt-1 font-serif text-lg font-medium leading-snug tracking-tight text-ink">{k.title}</h3>
            </div>
            <div className="flex items-center gap-2">
              <RatingBadge rating={rating} />
              <DecisionBadge risk={k} assessment={a} />
            </div>
          </div>
          <p className="text-sm text-ink-2">{k.riskStatement}</p>
          <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:gap-8">
            <RatingPair risk={k} />
            <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1.5 text-[0.8125rem]">
              <dt className="text-muted">Owner</dt>
              <dd className="text-ink">{personName(db, k.ownerId)}</dd>
              {k.executiveId ? (
                <>
                  <dt className="text-muted">Executive</dt>
                  <dd className="text-ink">{personName(db, k.executiveId)}</dd>
                </>
              ) : null}
              <dt className="text-muted">Security says</dt>
              <dd className="text-ink">{k.treatmentAction === 'ACCEPT' ? 'Accept' : k.treatmentAction === 'TREAT' ? 'Treat' : '—'}</dd>
            </dl>
          </div>

          {k.decision ? <DecisionText db={db} risk={k} /> : null}
          <ContestList db={db} risk={k} meId={me.id} />

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {ask ? (
              <Button asChild variant="outline" className="max-sm:h-11">
                <Link href={`${deskHref}&risk=${k.id}`}>
                  {ask === 'approve' ? 'Review decision' : 'Decide'}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
            {canQuestion ? (
              <Button variant="outline" className="max-sm:h-11" onClick={() => setContesting(true)}>
                <MessageCircleQuestion aria-hidden="true" />
                Question
              </Button>
            ) : null}
            <span className="flex-1" />
            <Button variant="ghost" size="sm" className="max-sm:h-11" aria-expanded={more} aria-controls={detailsId} onClick={() => setMore((v) => !v)}>
              {more ? 'Less' : 'Details'}
              <ChevronDown aria-hidden="true" className={cn('transition-[rotate] duration-[250ms]', more && 'rotate-180')} />
            </Button>
          </div>
        </div>
        {more ? (
          <div id={detailsId} className="page-fade grid gap-5 border-t border-line bg-paper/50 p-5 sm:grid-cols-2">
            <Facts
              columns={1}
              items={[
                { label: 'Cause', value: k.riskCause || '—' },
                { label: 'Potential impact', value: k.potentialImpact || '—' },
                { label: 'Why it is lower after controls', value: k.residualRationale || '—' },
              ]}
            />
            <div>
              <h4 className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Controls</h4>
              <ControlsList db={db} risk={k} />
              {k.decision?.action === 'TREAT' ? (
                <>
                  <h4 className="mb-1.5 mt-5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Treatment</h4>
                  <p className="text-sm text-ink-2">{k.treatmentPlan}</p>
                  <p className="mt-1 text-xs text-muted">
                    {personName(db, k.treatmentOwnerId)} · by {fmtDate(k.treatmentResolveDate)}
                  </p>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>
      {canQuestion ? <ContestDialog open={contesting} onOpenChange={setContesting} risk={k} meId={me.id} /> : null}
    </li>
  );
}

