'use client';

import { Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { ProgressTabs, ScoresView } from '@/components/learn/progress-views';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

export default function ProgressPage() {
  usePageTitle('Progress');
  return (
    <RoleOnly roles={['student']} enrolled>
      <Progress />
    </RoleOnly>
  );
}

function Progress() {
  const db = useDB();
  const { me } = useSession();
  return (
    <Page>
      <PageHeader title="Progress" description="How you’re doing in tests, writing and practice." />
      <ProgressTabs active="scores" />
      <div className="flex flex-col gap-10">
        <ScoresView db={db} studentId={me.id} />
      </div>
    </Page>
  );
}
