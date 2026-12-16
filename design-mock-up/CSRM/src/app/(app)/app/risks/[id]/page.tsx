'use client';

import { useParams } from 'next/navigation';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { RiskRecord } from '@/components/risk/risk-record';
import { partsOn } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';

export default function RiskPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me, isAnalyst } = useSession();
  const k = db.risks.find((x) => x.id === id);
  if (!k) return <RecordNotFound noun="risk" back={isAnalyst ? '/app/risks' : '/app/my-risks'} backLabel={isAnalyst ? 'Risk register' : 'My risks'} />;
  if (isAnalyst) return <RiskRecord db={db} k={k} me={me} mode="analyst" />;
  const a = db.assessments.find((x) => x.id === k.assessmentId);
  if (partsOn(k, me.id).length && a?.stage !== 'DRAFTING') return <RiskRecord db={db} k={k} me={me} mode="participant" />;
  return <AnalystOnly>{null}</AnalystOnly>;
}
