'use client';

import { useParams } from 'next/navigation';
import { RecordNotFound } from '@/components/csrm/gates';
import { AssessmentHistory } from '@/components/assessment/history';
import { canSee } from '@/components/assessment/access';
import { useDB, useSession } from '@/lib/store';

export default function ParticipantHistoryPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const a = db.assessments.find((x) => x.id === id);
  if (!a || !canSee(db, a, me)) return <RecordNotFound noun="assessment" back="/app/assessments" backLabel="All assessments" />;
  return (
    <AssessmentHistory
      db={db}
      a={a}
      crumbs={[{ label: 'Assessments', href: '/app/assessments' }, { label: a.number, href: `/app/assessments/${a.id}` }, { label: 'History' }]}
      riskHref={(rid) => (me.role === 'analyst' ? `/app/risks/${rid}` : `/app/assessments/${a.id}#${rid}`)}
    />
  );
}
