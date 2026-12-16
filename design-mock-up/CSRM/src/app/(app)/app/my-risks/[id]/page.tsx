'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Lock } from 'lucide-react';
import { EmptyState, Page } from '@/components/csrm/page';
import { RecordNotFound } from '@/components/csrm/gates';
import { RiskRecord } from '@/components/risk/risk-record';
import { Button } from '@/components/ui/button';
import { partsOn } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';

export default function MyRiskPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me, isAnalyst } = useSession();
  const k = db.risks.find((x) => x.id === id);
  if (!k) return <RecordNotFound noun="risk" back="/app/my-risks" backLabel="My risks" />;
  const a = db.assessments.find((x) => x.id === k.assessmentId);
  if (partsOn(k, me.id).length && a?.stage !== 'DRAFTING') return <RiskRecord db={db} k={k} me={me} mode="participant" />;
  return (
    <Page>
      <EmptyState
        icon={Lock}
        className="mt-10"
        heading
        title="You have no part on this risk"
        body={isAnalyst ? 'Open it from the risk register instead.' : 'Risks appear here when you own, approve or treat them.'}
        action={
          <Button asChild variant="outline">
            <Link href={isAnalyst ? `/app/risks/${k.id}` : '/app/my-risks'}>{isAnalyst ? 'Open in register' : 'My risks'}</Link>
          </Button>
        }
      />
    </Page>
  );
}
