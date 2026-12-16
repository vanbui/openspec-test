'use client';

import Link from 'next/link';
import { ListChecks, PenLine } from 'lucide-react';
import { Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { WorkList } from '@/components/work/work-list';
import { workRows } from '@/components/work/rows';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { plural } from '@/lib/format';

export default function TodoPage() {
  usePageTitle('To do');
  return (
    <RoleOnly roles={['student']} enrolled>
      <Todo />
    </RoleOnly>
  );
}

function Todo() {
  const db = useDB();
  const { me } = useSession();
  const rows = workRows(db, me.id);
  const open = rows.filter((r) => r.w.open).length;
  const overdue = rows.filter((r) => r.w.overdue).length;
  return (
    <Page>
      <PageHeader
        title="To do"
        description="Homework and tests from your classes, most urgent first."
        meta={
          <span>
            {open ? plural(open, 'item') + ' to do' : 'Nothing to do'}
            {overdue ? <span className="font-medium text-warning-fg">{` · ${overdue} overdue`}</span> : null}
          </span>
        }
        actions={
          <>
            <Button asChild size="sm">
              <Link href="/homework">
                <PenLine aria-hidden="true" />
                Writing homework
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/tests">
                <ListChecks aria-hidden="true" />
                Online tests
              </Link>
            </Button>
          </>
        }
      />
      <WorkList rows={rows} caption="Your work" />
    </Page>
  );
}
