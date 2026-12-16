'use client';

import Link from 'next/link';
import { ArrowRight, Inbox } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { AnalystOnly } from '@/components/csrm/gates';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { JourneyBadge } from '@/components/csrm/journey';
import { DueText } from '@/components/csrm/due';
import { Button } from '@/components/ui/button';
import { journey, personName, type Journey } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';
import type { AssessmentRequest, DB } from '@/lib/types';

type Row = { r: AssessmentRequest; j: Journey; next: { label: string; href: string; yours: boolean } };

/** What the assigned analyst does next on a request, in words, with the page to do it on */
function nextFor(db: DB, r: AssessmentRequest): Row['next'] {
  const q = r.questionnaireId ? db.questionnaires.find((x) => x.id === r.questionnaireId) : undefined;
  const a = r.assessmentId ? db.assessments.find((x) => x.id === r.assessmentId) : undefined;
  const open = (label: string, href: string, yours = true) => ({ label, href, yours });
  if (r.status === 'DRAFT') return open('Waiting for the requestor', `/app/review/requests/${r.id}`, false);
  if (a) {
    if (a.stage === 'DRAFTING') {
      const ai = db.risks.filter((k) => k.assessmentId === a.id && k.aiProposed && !k.withdrawn).length;
      return open(ai ? `Confirm ${ai} AI-proposed risk${ai === 1 ? '' : 's'}` : a.reviewed ? 'Submit the final assessment' : 'Review the draft', `/app/review/assessments/${a.id}`);
    }
    if (a.stage === 'ACCEPTANCE_ROUND') {
      const open1 = db.risks.filter((k) => k.assessmentId === a.id).flatMap((k) => k.contestPoints).filter((c) => c.status === 'OPEN').length;
      return open1 ? open(`Answer ${open1} contest point${open1 === 1 ? '' : 's'}`, `/app/review/assessments/${a.id}`) : open('Waiting for decisions', `/app/review/assessments/${a.id}`, false);
    }
    return open('Released', `/app/review/assessments/${a.id}`, false);
  }
  if (q) {
    if (q.status === 'DRAFTING') return open('Release the questionnaire', `/app/review/questionnaires/${q.id}`);
    if (q.status === 'RELEASED') return open('Waiting for answers', `/app/review/questionnaires/${q.id}`, false);
    if (q.status === 'SUBMITTED') return open('Review the answers', `/app/review/questionnaires/${q.id}`);
    return open('Generate the assessment draft', `/app/review/requests/${r.id}`);
  }
  if (r.generating) return open('Questionnaire generating', `/app/review/requests/${r.id}`, false);
  return open('Generate the questionnaire', `/app/review/requests/${r.id}`);
}

export default function AssignedPage() {
  return (
    <AnalystOnly>
      <Assigned />
    </AnalystOnly>
  );
}

function Assigned() {
  const db = useDB();
  const { me } = useSession();
  const rows: Row[] = db.requests
    .filter((r) => r.analystId === me.id)
    .map((r) => ({ r, j: journey(db, r), next: nextFor(db, r) }));

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Request',
      card: 'title',
      sort: (x) => x.r.number,
      cell: (x) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/app/review/requests/${x.r.id}`} className="record-link truncate font-medium text-ink">
            {x.r.title}
          </Link>
          <span className="tabular font-mono text-[0.6875rem] text-muted">
            {x.r.number} · {personName(db, x.r.requestorId)}
          </span>
        </span>
      ),
    },
    { key: 'step', header: 'Step', card: 'badge', sort: (x) => x.j.index, cell: (x) => <JourneyBadge j={x.j} mine={x.next.yours} /> },
    {
      key: 'next',
      header: 'Next step',
      card: 'meta',
      sort: (x) => (x.next.yours ? 0 : 1),
      cell: (x) =>
        x.next.yours ? (
          <Button asChild size="sm" variant="outline" className="max-w-full">
            <Link href={x.next.href}>
              <span className="truncate">{x.next.label}</span>
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <span className="text-sm text-ink-2">{x.next.label}</span>
        ),
    },
    { key: 'due', header: 'Needed by', align: 'right', card: 'meta', sort: (x) => x.r.dueDate ?? '9', cell: (x) => <DueText due={x.r.dueDate} done={x.j.index === 5} /> },
  ];

  return (
    <Page>
      <PageHeader eyebrow="Review" title="Assigned to me" description="Requests you hold, with the one thing each needs from you." />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.r.id}
        rowHref={(x) => x.next.href}
        noun="request"
        caption="Requests assigned to you"
        search={{ placeholder: 'Search title or number', text: (x) => `${x.r.title} ${x.r.number}` }}
        views={[
          { value: 'you', label: 'Needs you', test: (x) => x.next.yours && x.j.index < 5 },
          { value: 'waiting', label: 'Waiting on others', test: (x) => !x.next.yours && x.j.index < 5 },
          { value: 'closed', label: 'Closed', test: (x) => x.j.index === 5 },
          { value: 'all', label: 'All', test: () => true },
        ]}
        initialSort={{ key: 'due', dir: 'asc' }}
        empty={{
          icon: Inbox,
          title: 'Nothing assigned to you here',
          body: 'Pick up a request from the queue to start.',
          action: (
            <Button asChild variant="outline">
              <Link href="/app/review/requests">Open queue</Link>
            </Button>
          ),
        }}
      />
    </Page>
  );
}
