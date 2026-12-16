'use client';

import { Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { BandLegend, ProgressTabs, TopicsView } from '@/components/learn/progress-views';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

export default function MasteryPage() {
  usePageTitle('Progress: topics');
  return (
    <RoleOnly roles={['student']} enrolled>
      <Mastery />
    </RoleOnly>
  );
}

function Mastery() {
  const db = useDB();
  const { me } = useSession();
  return (
    <Page>
      <PageHeader title="Progress" description="How you’re doing in tests, writing and practice." />
      <ProgressTabs active="topics" />
      <div className="flex flex-col gap-10">
        <TopicsView db={db} studentId={me.id} />
        <BandLegend />
      </div>
    </Page>
  );
}
