'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { WorkList } from '@/components/work/work-list';
import { workRows } from '@/components/work/rows';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

export default function HomeworkListPage() {
  usePageTitle('Writing homework');
  return (
    <RoleOnly roles={['student']} enrolled>
      <HomeworkList />
    </RoleOnly>
  );
}

function HomeworkList() {
  const db = useDB();
  const { me } = useSession();
  const rows = workRows(db, me.id).filter((r) => r.w.kind === 'homework');
  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'To do', href: '/todo' }, { label: 'Writing homework' }]}
        title="Writing homework"
        description="Every piece of writing set for your classes. The same list as To do, showing writing only."
        actions={
          <Button asChild size="sm">
            <Link href="/todo">
              <ArrowLeft aria-hidden="true" />
              All of To do
            </Link>
          </Button>
        }
      />
      <WorkList rows={rows} kind="homework" defaultView="all" caption="Your writing homework" />
    </Page>
  );
}
