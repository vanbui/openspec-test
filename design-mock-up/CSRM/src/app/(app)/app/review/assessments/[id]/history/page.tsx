'use client';

import { useParams } from 'next/navigation';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { AssessmentHistory } from '@/components/assessment/history';
import { useDB } from '@/lib/store';

export default function ReviewHistoryPage() {
  return (
    <AnalystOnly>
      <HistoryView />
    </AnalystOnly>
  );
}

function HistoryView() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const a = db.assessments.find((x) => x.id === id);
  if (!a) return <RecordNotFound noun="assessment" back="/app/review/assessments" backLabel="All assessments" />;
  return (
    <AssessmentHistory
      db={db}
      a={a}
      crumbs={[{ label: 'Assessments', href: '/app/review/assessments' }, { label: a.number, href: `/app/review/assessments/${a.id}` }, { label: 'History' }]}
      riskHref={(rid) => `/app/risks/${rid}`}
    />
  );
}
