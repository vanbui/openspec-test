'use client';

import Link from 'next/link';
import { FileStack } from 'lucide-react';
import { Page, PageHeader } from '@/components/csrm/page';
import { AnalystOnly } from '@/components/csrm/gates';
import { DataTable, type Column } from '@/components/csrm/data-table';
import { RatingBadge, StatusBadge } from '@/components/ui/badge';
import { assessmentRisks, decisionState, highestRating, personName, readiness, stageInfo } from '@/lib/domain';
import { fmtShort } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import type { Assessment, AssessmentRequest } from '@/lib/types';

type Row = { a: Assessment; r: AssessmentRequest; progress: string; needs: number };

export default function ReviewAssessmentsPage() {
  return (
    <AnalystOnly>
      <List />
    </AnalystOnly>
  );
}

function List() {
  const db = useDB();
  const { me } = useSession();
  const rows: Row[] = db.assessments.map((a) => {
    const r = db.requests.find((x) => x.id === a.requestId)!;
    const risks = assessmentRisks(db, a.id);
    let progress = '';
    let needs = 0;
    if (a.stage === 'DRAFTING') {
      const ready = readiness(db, a);
      const done = ready.items.filter((i) => i.done).length;
      progress = ready.ready ? (a.reviewed ? 'Ready to submit' : 'Ready to review') : `${done} of ${ready.items.length} ready`;
      needs = 1;
    } else if (a.stage === 'ACCEPTANCE_ROUND') {
      const decided = risks.filter((k) => decisionState(k, a) === 'decided').length;
      const contests = risks.flatMap((k) => k.contestPoints.filter((c) => c.status === 'OPEN')).length;
      progress = `${decided} of ${risks.length} decided${contests ? ` · ${contests} question${contests === 1 ? '' : 's'}` : ''}`;
      needs = contests || decided === risks.length ? 1 : 0;
    } else progress = `Next review ${fmtShort(a.nextReviewDate)}`;
    return { a, r, progress, needs };
  });

  const columns: Column<Row>[] = [
    {
      key: 'title',
      header: 'Assessment',
      card: 'title',
      sort: (x) => x.a.number,
      cell: (x) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/app/review/assessments/${x.a.id}`} className="record-link truncate font-medium text-ink">
            {x.r.title}
          </Link>
          <span className="tabular font-mono text-[0.6875rem] text-muted">
            {x.a.number} · {personName(db, x.r.requestorId)}
          </span>
        </span>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      card: 'badge',
      sort: (x) => ['DRAFTING', 'RESPONSE_ROUND', 'ACCEPTANCE_ROUND', 'RELEASED'].indexOf(x.a.stage),
      cell: (x) => <StatusBadge tone={stageInfo[x.a.stage].tone}>{x.a.stage === 'ACCEPTANCE_ROUND' ? `Round ${x.a.round} open` : stageInfo[x.a.stage].label}</StatusBadge>,
    },
    { key: 'progress', header: 'Progress', card: 'meta', cell: (x) => <span className={x.needs ? 'text-sm font-medium text-ink' : 'text-sm text-ink-2'}>{x.progress}</span> },
    { key: 'rating', header: 'Highest', card: 'meta', sort: (x) => ['Low', 'Moderate', 'High', 'Critical'].indexOf(highestRating(assessmentRisks(db, x.a.id)) ?? ''), cell: (x) => <RatingBadge rating={highestRating(assessmentRisks(db, x.a.id))} /> },
    { key: 'analyst', header: 'Analyst', hideBelow: 'lg', card: 'hide', sort: (x) => personName(db, x.r.analystId), cell: (x) => <span className={x.r.analystId === me.id ? 'text-sm font-medium text-accent' : 'text-sm text-ink-2'}>{x.r.analystId === me.id ? 'You' : personName(db, x.r.analystId)}</span> },
    { key: 'date', header: 'Started', align: 'right', hideBelow: 'xl', card: 'hide', sort: (x) => x.a.generatedDate, cell: (x) => <span className="tabular font-mono text-xs text-ink-2">{fmtShort(x.a.generatedDate)}</span> },
  ];

  return (
    <Page>
      <PageHeader eyebrow="Review" title="Assessments" description="Drafts to finish, rounds waiting on decisions, and released assessments." />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(x) => x.a.id}
        rowHref={(x) => `/app/review/assessments/${x.a.id}`}
        noun="assessment"
        caption="Assessments"
        search={{ placeholder: 'Search title, number or requestor', text: (x) => `${x.r.title} ${x.a.number} ${x.r.number} ${personName(db, x.r.requestorId)}` }}
        views={[
          { value: 'drafting', label: 'Drafting', test: (x) => x.a.stage === 'DRAFTING' },
          { value: 'round', label: 'In a round', test: (x) => x.a.stage === 'ACCEPTANCE_ROUND' || x.a.stage === 'RESPONSE_ROUND' },
          { value: 'released', label: 'Released', test: (x) => x.a.stage === 'RELEASED' },
          { value: 'all', label: 'All', test: () => true },
        ]}
        initialView="all"
        filters={[
          { key: 'analyst', label: 'Analyst', inline: true, options: db.people.filter((p) => p.role === 'analyst').map((p) => ({ value: p.id, label: p.id === me.id ? 'You' : p.name })), test: (x, v) => x.r.analystId === v },
          { key: 'rating', label: 'Highest rating', inline: true, options: ['Low', 'Moderate', 'High', 'Critical'].map((v) => ({ value: v, label: v })), test: (x, v) => highestRating(assessmentRisks(db, x.a.id)) === v },
        ]}
        initialSort={{ key: 'stage', dir: 'asc' }}
        empty={{ icon: FileStack, title: 'No assessments here', body: 'Generate an assessment draft from a reviewed questionnaire.' }}
      />
    </Page>
  );
}
