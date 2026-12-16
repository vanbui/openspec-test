'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { Page, PageHeader, Dot } from '@/components/csrm/page';
import { NextStep, OnThisPage, RailBlock, RecordLayout } from '@/components/csrm/record';
import { HolderText, JourneyBadge } from '@/components/csrm/journey';
import { RecordNotFound } from '@/components/csrm/gates';
import { JourneyCard, RequestBody, RequestRelated, requestSections } from '@/components/request/request-record';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { submitRequest } from '@/lib/actions';
import { journey, personName, progress, risksAwaiting, typeLabel } from '@/lib/domain';
import { ago, fmtDate } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import type { AssessmentRequest, DB } from '@/lib/types';

export default function RequestPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me, isAnalyst } = useSession();
  const r = db.requests.find((x) => x.id === id);
  if (!r) return <RecordNotFound noun="request" back="/app/requests" backLabel="All requests" />;
  const j = journey(db, r);
  const mine = r.requestorId === me.id && j.holder === 'requestor';
  const next = <RequestorNext db={db} r={r} meId={me.id} />;

  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Requests', href: '/app/requests' }, { label: r.number }]}
        eyebrow={`${r.number} · ${typeLabel[r.assessmentType]}`}
        title={r.title}
        meta={
          <>
            <JourneyBadge j={j} mine={mine} />
            <HolderText j={j} mine={mine} />
            <Dot />
            <span>Updated {ago(r.updatedAt)}</span>
          </>
        }
        actions={
          <>
            {isAnalyst ? (
              <Button asChild variant="outline">
                <Link href={`/app/review/requests/${r.id}`}>Open as security</Link>
              </Button>
            ) : null}
            {r.status === 'DRAFT' && r.requestorId === me.id ? (
              <Button asChild variant="outline">
                <Link href={`/app/requests/${r.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit
                </Link>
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
            <RailBlock title="At a glance">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[0.8125rem]">
                <dt className="text-muted">Security</dt>
                <dd className="text-ink">{r.analystId ? personName(db, r.analystId) : 'Not picked up'}</dd>
                <dt className="text-muted">Submitted</dt>
                <dd className="text-ink">{r.submittedDate ? fmtDate(r.submittedDate) : 'Not yet'}</dd>
                <dt className="text-muted">Needed by</dt>
                <dd className="text-ink">{r.dueDate ? fmtDate(r.dueDate) : 'No date'}</dd>
              </dl>
            </RailBlock>
            <RequestRelated db={db} r={r} side="requestor" />
            <OnThisPage items={requestSections} />
          </>
        }
      >
        <JourneyCard db={db} r={r} />
        <RequestBody db={db} r={r} meId={me.id} />
      </RecordLayout>
    </Page>
  );
}

function RequestorNext({ db, r, meId }: { db: DB; r: AssessmentRequest; meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const j = journey(db, r);
  const q = r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : undefined;
  const a = r.assessmentId ? db.assessments.find((x) => x.id === r.assessmentId) : undefined;
  const isRequestor = r.requestorId === meId;

  if (r.status === 'DRAFT') {
    if (!isRequestor) return <NextStep tone="quiet" title="Draft with the requestor" body="It has not been submitted yet." />;
    const missing = [!r.description && 'description', !r.division && 'division', !r.businessUnit && 'business unit', !r.businessPurpose && 'purpose', !r.businessCriticality && 'criticality'].filter(Boolean);
    return (
      <NextStep
        title={r.infoRequested ? 'Add what security asked for' : 'Finish and submit'}
        body={r.infoRequested ? <>Security asked: “{r.infoRequested}”</> : missing.length ? `Still to fill in: ${missing.join(', ')}.` : 'Everything is filled in.'}
      >
        <Button asChild variant={missing.length ? 'primary' : 'outline'}>
          <Link href={`/app/requests/${r.id}/edit`}>Edit</Link>
        </Button>
        {!missing.length ? (
          <Button
            onClick={() => {
              mutate((d) => submitRequest(d, r.id, meId));
              toast({ tone: 'success', title: 'Request submitted', body: 'Security will pick it up and let you know what comes next.' });
              router.refresh();
            }}
          >
            Submit
          </Button>
        ) : null}
      </NextStep>
    );
  }
  if (q?.status === 'RELEASED' && isRequestor) {
    const p = progress(q);
    return (
      <NextStep title="Answer the questionnaire" body={`${p.answered} of ${p.total} answered${q.dueDate ? ` · due ${fmtDate(q.dueDate)}` : ''}${q.revertReason ? `. Security asked: “${q.revertReason}”` : ''}`}>
        <Button asChild>
          <Link href={`/app/questionnaires/${q.id}`}>{p.answered ? 'Continue' : 'Start'}</Link>
        </Button>
      </NextStep>
    );
  }
  if (a && a.stage === 'ACCEPTANCE_ROUND') {
    const waiting = risksAwaiting(db, meId).filter((k) => k.assessmentId === a.id);
    if (waiting.length)
      return (
        <NextStep title={`Decide on ${waiting.length} risk${waiting.length === 1 ? '' : 's'}`} body="Accept each risk or say how it will be treated.">
          <Button asChild>
            <Link href={`/app/assessments/${a.id}?decide=1`}>Decide</Link>
          </Button>
        </NextStep>
      );
    return (
      <NextStep tone="quiet" title="Risk owners are deciding" body="You will hear when the assessment is released.">
        <Button asChild variant="outline">
          <Link href={`/app/assessments/${a.id}`}>View</Link>
        </Button>
      </NextStep>
    );
  }
  if (a && a.stage === 'RELEASED') {
    return (
      <NextStep tone="quiet" title="Assessment released" body={`Released ${fmtDate(a.approvalDate)}. Next review ${fmtDate(a.nextReviewDate)}.`}>
        <Button asChild variant="outline">
          <Link href={`/app/assessments/${a.id}/report`}>Report</Link>
        </Button>
      </NextStep>
    );
  }
  return <NextStep tone="quiet" title={j.detail} body={j.holder === 'analyst' ? 'Security has this. Nothing needed from you right now.' : undefined} />;
}
