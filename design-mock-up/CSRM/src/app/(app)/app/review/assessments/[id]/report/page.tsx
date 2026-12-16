'use client';

import { useParams } from 'next/navigation';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { AssessmentReport } from '@/components/assessment/report';
import { useDB } from '@/lib/store';

export default function ReviewReportPage() {
  return (
    <AnalystOnly>
      <Report />
    </AnalystOnly>
  );
}

function Report() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const a = db.assessments.find((x) => x.id === id);
  if (!a) return <RecordNotFound noun="assessment" back="/app/review/assessments" backLabel="All assessments" />;
  return <AssessmentReport db={db} a={a} back={{ href: `/app/review/assessments/${a.id}`, label: a.number }} />;
}
