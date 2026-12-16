'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Hourglass } from 'lucide-react';
import { EmptyState, Page } from '@/components/csrm/page';
import { RecordNotFound } from '@/components/csrm/gates';
import { AssessmentReport } from '@/components/assessment/report';
import { canSee } from '@/components/assessment/access';
import { Button } from '@/components/ui/button';
import { useDB, useSession } from '@/lib/store';

export default function ParticipantReportPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const a = db.assessments.find((x) => x.id === id);
  if (!a) return <RecordNotFound noun="assessment" back="/app/assessments" backLabel="All assessments" />;
  if (!canSee(db, a, me))
    return (
      <Page>
        <EmptyState
          icon={Hourglass}
          title="This report is not available to you yet"
          heading
          className="mt-10"
          action={
            <Button asChild variant="outline">
              <Link href="/app/assessments">All assessments</Link>
            </Button>
          }
        />
      </Page>
    );
  return <AssessmentReport db={db} a={a} back={{ href: `/app/assessments/${a.id}`, label: a.number }} />;
}
