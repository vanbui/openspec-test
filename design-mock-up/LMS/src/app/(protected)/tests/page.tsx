'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { Redirect } from '@/components/work/redirect';
import { WorkList } from '@/components/work/work-list';
import { workRows } from '@/components/work/rows';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

export default function TestsListPage() {
  const { isTutor } = useSession();
  usePageTitle('Online tests');
  // Tutors manage tests from Teaching: their "Tests" nav entry owns this path too
  if (isTutor) return <Redirect to="/teaching/tests" />;
  return (
    <RoleOnly roles={['student']} enrolled>
      <TestsList />
    </RoleOnly>
  );
}

function TestsList() {
  const db = useDB();
  const { me } = useSession();
  const rows = workRows(db, me.id).filter((r) => r.w.kind === 'test');
  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'To do', href: '/todo' }, { label: 'Online tests' }]}
        title="Online tests"
        description="Every test set for your classes, with when it opens and how long it takes."
        actions={
          <Button asChild size="sm">
            <Link href="/todo">
              <ArrowLeft aria-hidden="true" />
              All of To do
            </Link>
          </Button>
        }
      />
      <WorkList rows={rows} kind="test" defaultView="all" testDetails caption="Your online tests" />
    </Page>
  );
}
