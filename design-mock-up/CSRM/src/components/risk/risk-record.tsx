'use client';

import * as React from 'react';
import Link from 'next/link';
import { History, RotateCcw } from 'lucide-react';
import { Card, Dot, Facts, Page, PageHeader, Section } from '@/components/csrm/page';
import { HistorySheet, NextStep, NotesThread, OnThisPage, RailBlock, RecordLayout, RelatedLink } from '@/components/csrm/record';
import { Heatmap } from '@/components/csrm/heatmap';
import { RatingBadge, Tag } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Segmented, Textarea } from '@/components/ui/field';
import { Dialog } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ContestList, ControlsList, DecisionBadge, DecisionText, RatingPair, TreatmentBadge } from './risk-bits';
import { addProgressNote, answerContest, closeRisk, confirmReview, reopenRisk, setTreatment } from '@/lib/actions';
import { daysFromToday, fmtDate } from '@/lib/format';
import { partsOn, personName, residual, treatmentState, velocityLabel } from '@/lib/domain';
import { mutate } from '@/lib/store';
import type { DB, Person, Risk, TreatmentStatus } from '@/lib/types';

/*
  One risk page for everyone. Security sees the whole record with close and
  reopen; owners, executives and treatment owners see the same record with
  the actions their part allows (treatment updates, review confirmations).
*/
export function RiskRecord({ db, k, me, mode }: { db: DB; k: Risk; me: Person; mode: 'analyst' | 'participant' }) {
  const toast = useToast();
  const [history, setHistory] = React.useState(false);
  const [dialog, setDialog] = React.useState<null | 'close' | 'reopen'>(null);
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const a = db.assessments.find((x) => x.id === k.assessmentId)!;
  const r = db.requests.find((x) => x.id === a.requestId)!;
  const type = db.riskTypes.find((t) => t.id === k.riskTypeId);
  const sys = db.systems.find((s) => s.id === k.systemId);
  const asset = db.assets.find((s) => s.id === k.assetId);
  const parts = partsOn(k, me.id);
  const t = treatmentState(k);
  const released = a.stage === 'RELEASED';
  const canUpdateTreatment = released && !k.closureDate && k.decision?.action === 'TREAT' && (mode === 'analyst' || k.treatmentOwnerId === me.id || k.ownerId === me.id);
  const reviewDue = released && !k.closureDate && k.decision?.action === 'ACCEPT' && k.reviewDate && daysFromToday(k.reviewDate) <= 30;
  const canConfirmReview = reviewDue && (k.ownerId === me.id || (residual(k) === 'Critical' && k.executiveId === me.id));

  const base = mode === 'analyst' ? { label: 'Risk register', href: '/app/risks' } : { label: 'My risks', href: '/app/my-risks' };
  const sections = [
    { id: 'risk', label: 'The risk' },
    { id: 'rating', label: 'Rating' },
    { id: 'controls', label: 'Controls' },
    { id: 'decision', label: 'Decision' },
    ...(k.decision?.action === 'TREAT' ? [{ id: 'treatment', label: 'Treatment' }] : []),
    ...(k.contestPoints.length ? [{ id: 'contest', label: 'Contest points' }] : []),
  ];

  let next: React.ReactNode;
  if (k.closureDate) next = <NextStep tone="quiet" title="Closed" body={`Closed ${fmtDate(k.closureDate)}.`} />;
  else if (!released)
    next = (
      <NextStep tone="quiet" title="In the acceptance round" body="Decisions are recorded on the assessment.">
        <Button asChild variant="outline">
          <Link href={mode === 'analyst' ? `/app/review/assessments/${a.id}` : `/app/assessments/${a.id}#${k.id}`}>Open</Link>
        </Button>
      </NextStep>
    );
  else if (canConfirmReview)
    next = (
      <NextStep title="Confirm the acceptance" body={`Due ${fmtDate(k.reviewDate)}. Confirm that accepting it still holds for another year.`}>
        <Button
          onClick={() => {
            mutate((d) => confirmReview(d, k.id, me.id));
            toast({ tone: 'success', title: 'Acceptance confirmed', body: 'Next review in a year.' });
          }}
        >
          Confirm
        </Button>
      </NextStep>
    );
  else if (canUpdateTreatment && t !== 'COMPLETE')
    next = (
      <NextStep title={t === 'OVERDUE' ? 'Treatment overdue' : 'Keep the treatment moving'} body={`Due ${fmtDate(k.treatmentResolveDate)}. Post progress so security can see it.`}>
        <Button asChild>
          <a href="#treatment">Update</a>
        </Button>
      </NextStep>
    );
  else if (mode === 'analyst')
    next = (
      <NextStep tone="quiet" title={t === 'COMPLETE' ? 'Treatment complete' : k.decision?.action === 'ACCEPT' ? 'Accepted' : 'Being treated'} body={t === 'COMPLETE' ? 'Close the risk when you are satisfied it is done.' : undefined}>
        <Button variant={t === 'COMPLETE' ? 'primary' : 'outline'} onClick={() => setDialog('close')}>
          Close risk
        </Button>
      </NextStep>
    );
  else next = <NextStep tone="quiet" title="Nothing needed from you" body={k.decision?.action === 'ACCEPT' && k.reviewDate ? `Next review ${fmtDate(k.reviewDate)}.` : undefined} />;

  const closeDialog = () => {
    setDialog(null);
    setReason('');
    setError(null);
  };

  return (
    <Page>
      <PageHeader
        crumbs={[base, { label: k.number }]}
        eyebrow={`${k.number} · ${type?.name ?? 'Risk'}`}
        title={k.title}
        meta={
          <>
            <RatingBadge rating={residual(k)} />
            <DecisionBadge risk={k} assessment={a} />
            {t ? <TreatmentBadge risk={k} /> : null}
            {parts.length ? (
              <>
                <Dot />
                <span className="text-accent">{parts.join(' · ')}</span>
              </>
            ) : null}
          </>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setHistory(true)}>
              <History aria-hidden="true" />
              History
            </Button>
            {mode === 'analyst' && k.closureDate ? (
              <Button variant="outline" onClick={() => setDialog('reopen')}>
                <RotateCcw aria-hidden="true" />
                Reopen
              </Button>
            ) : null}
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
                <dt className="text-muted">Owner</dt>
                <dd className="text-ink">{personName(db, k.ownerId)}</dd>
                <dt className="text-muted">Executive</dt>
                <dd className="text-ink">{personName(db, k.executiveId)}</dd>
                {k.treatmentOwnerId ? (
                  <>
                    <dt className="text-muted">Treatment</dt>
                    <dd className="text-ink">{personName(db, k.treatmentOwnerId)}</dd>
                  </>
                ) : null}
              </dl>
            </RailBlock>
            <RailBlock title="From">
              <div className="flex flex-col gap-2">
                <RelatedLink
                  href={mode === 'analyst' ? `/app/review/assessments/${a.id}` : `/app/assessments/${a.id}`}
                  label={`${a.number} · Assessment`}
                  meta={r.title}
                />
              </div>
            </RailBlock>
            <OnThisPage items={sections} />
          </>
        }
      >
        <Section index="01" id="risk" title="The risk">
          <Card className="p-5">
            <p className="text-[0.9375rem] leading-relaxed text-ink">{k.riskStatement}</p>
            <Facts
              className="mt-5 border-t border-line pt-4"
              columns={2}
              items={[
                { label: 'Cause', value: k.riskCause || '—' },
                { label: 'Potential impact', value: k.potentialImpact || '—' },
                { label: 'System', value: sys?.name ?? '—' },
                { label: 'Information', value: asset?.name ?? '—' },
                { label: 'Identified', value: fmtDate(k.identifiedDate) },
                { label: 'Velocity', value: velocityLabel[k.velocity] },
              ]}
            />
            {type ? (
              <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                <Tag>{type.category}</Tag>
                {type.description}
              </p>
            ) : null}
          </Card>
        </Section>

        <Section index="02" id="rating" title="Rating">
          <Card className="grid min-w-0 gap-6 p-5 md:grid-cols-[auto_minmax(0,1fr)] md:gap-10">
            <div className="flex flex-col gap-4">
              <RatingPair risk={k} />
              {k.residualRationale ? <p className="max-w-xs text-sm text-ink-2">{k.residualRationale}</p> : null}
            </div>
            <Heatmap risks={[k]} which="residual" caption={`Where ${k.number} sits after controls`} size="sm" />
          </Card>
        </Section>

        <Section index="03" id="controls" title="Controls">
          <Card className="p-5">
            <ControlsList db={db} risk={k} />
          </Card>
        </Section>

        <Section index="04" id="decision" title="Decision">
          <Card className="p-5">
            <DecisionText db={db} risk={k} />
            {k.treatmentAction && !k.decision ? <p className="mt-2 text-xs text-muted">Security recommends: {k.treatmentAction === 'ACCEPT' ? 'Accept' : 'Treat'}.</p> : null}
          </Card>
        </Section>

        {k.decision?.action === 'TREAT' ? <TreatmentSection db={db} k={k} me={me} canUpdate={!!canUpdateTreatment} /> : null}

        {k.contestPoints.length ? (
          <Section index={k.decision?.action === 'TREAT' ? '06' : '05'} id="contest" title="Contest points">
            <ContestList
              db={db}
              risk={k}
              meId={me.id}
              canAnswer={mode === 'analyst' && a.stage === 'ACCEPTANCE_ROUND'}
              onAnswer={(cpId, reply, resolve) => {
                mutate((d) => answerContest(d, k.id, cpId, me.id, reply, resolve));
                toast({ tone: 'success', title: resolve ? 'Answered and resolved' : 'Reply sent' });
              }}
            />
          </Section>
        ) : null}
      </RecordLayout>

      <HistorySheet open={history} onOpenChange={setHistory} title={`${k.number} history`} items={k.history} db={db} />
      <Dialog
        open={!!dialog}
        onOpenChange={(v) => !v && closeDialog()}
        title={dialog === 'close' ? `Close ${k.number}?` : `Reopen ${k.number}?`}
        description={dialog === 'close' ? 'It leaves the open register and stops reminders. You can reopen it later.' : 'It returns to the open register with its decision and treatment as they were.'}
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (reason.trim().length < 5) return setError('Give a short reason.');
                mutate((d) => (dialog === 'close' ? closeRisk(d, k.id, me.id, reason.trim()) : reopenRisk(d, k.id, me.id, reason.trim())));
                toast({ tone: 'success', title: dialog === 'close' ? `${k.number} closed` : `${k.number} reopened` });
                closeDialog();
              }}
            >
              {dialog === 'close' ? 'Close risk' : 'Reopen'}
            </Button>
          </>
        }
      >
        <Field label="Reason" error={error}>
          {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => (setReason(e.target.value), setError(null))} />}
        </Field>
      </Dialog>
    </Page>
  );
}

function TreatmentSection({ db, k, me, canUpdate }: { db: DB; k: Risk; me: Person; canUpdate: boolean }) {
  const toast = useToast();
  const current = k.treatmentStatus ?? 'NOT_STARTED';
  const [status, setStatus] = React.useState<Exclude<TreatmentStatus, 'OVERDUE'>>(current === 'OVERDUE' ? 'IN_PROGRESS' : current);
  React.useEffect(() => setStatus(current === 'OVERDUE' ? 'IN_PROGRESS' : current), [current]);
  const t = treatmentState(k);
  return (
    <Section index="05" id="treatment" title="Treatment">
      <div className="flex flex-col gap-4">
        <Card className="p-5">
          <p className="text-sm text-ink">{k.treatmentPlan || 'No plan written.'}</p>
          <Facts
            className="mt-4 border-t border-line pt-4"
            columns={3}
            items={[
              { label: 'Status', value: <TreatmentBadge risk={k} /> },
              { label: 'Owner', value: personName(db, k.treatmentOwnerId) },
              { label: 'Done by', value: <span className={t === 'OVERDUE' ? 'font-medium text-danger-fg' : undefined}>{fmtDate(k.treatmentResolveDate)}</span> },
            ]}
          />
          {canUpdate ? (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Segmented
                ariaLabel="Treatment status"
                size="sm"
                value={status}
                onValueChange={setStatus}
                options={[
                  { value: 'NOT_STARTED', label: 'Not started' },
                  { value: 'IN_PROGRESS', label: 'In progress' },
                  { value: 'COMPLETE', label: 'Complete' },
                ]}
              />
              <Button
                size="sm"
                disabled={status === current}
                onClick={() => {
                  mutate((d) => setTreatment(d, k.id, me.id, status));
                  toast({ tone: 'success', title: 'Treatment updated', body: status === 'COMPLETE' ? 'Security will check and close the risk.' : undefined });
                }}
              >
                Save status
              </Button>
            </div>
          ) : null}
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Progress</h3>
          <NotesThread
            notes={k.progressNotes}
            db={db}
            meId={me.id}
            canAdd={canUpdate}
            placeholder="What changed since the last update?"
            emptyText="No progress posted yet."
            roleOf={(id) => partsOn(k, id).at(-1) ?? ''}
            onAdd={(body) => {
              mutate((d) => addProgressNote(d, k.id, me.id, body));
              toast({ tone: 'success', title: 'Progress posted' });
            }}
          />
        </Card>
      </div>
    </Section>
  );
}
