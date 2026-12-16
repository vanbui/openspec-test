'use client';

import { useParams } from 'next/navigation';
import { BandLegend, ScoresView, TopicsView } from '@/components/learn/progress-views';
import { childrenOf, personById } from '@/lib/domain';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

/*
  Content only: the child frame (h1, tabs, access check) comes from
  children/[id]/layout.tsx. Same views as the student's Progress, read-only,
  headings from h2, no links into the child's work or practice.
*/
export default function ChildProgressPage() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const child = personById(db, id);
  usePageTitle(child ? `${child.firstName}: progress` : 'Progress');
  // The layout checks access too; this page only ever shows a parent their own child
  if (!child || !childrenOf(db, me.id).some((x) => x.child.id === child.id)) return null;
  return (
    <div className="flex flex-col gap-10">
      <ScoresView db={db} studentId={child.id} links={false} who={child.firstName} />
      <BandLegend className="max-w-xl" />
      <TopicsView db={db} studentId={child.id} startIndex={3} practiceLinks={false} who={child.firstName} />
    </div>
  );
}
