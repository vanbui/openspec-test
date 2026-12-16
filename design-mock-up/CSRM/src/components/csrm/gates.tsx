'use client';

import * as React from 'react';
import Link from 'next/link';
import { FileQuestion, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, Page } from '@/components/csrm/page';
import { useSession } from '@/lib/store';

/*
  Shared guards so every screen answers the same way when the viewer's role
  can't use it, or when a record number doesn't exist.
*/

export function AnalystOnly({ children }: { children: React.ReactNode }) {
  const { isAnalyst } = useSession();
  if (isAnalyst) return <>{children}</>;
  return (
    <Page>
      <h1 className="sr-only">This page is for the security team</h1>
      <EmptyState
        icon={Lock}
        title="This page is for the security team"
        body="Switch to the Security analyst with Demo role, at the bottom of the navigation."
        action={
          <Button asChild variant="outline">
            <Link href="/app">Go home</Link>
          </Button>
        }
        className="mt-10"
      />
    </Page>
  );
}

export function RecordNotFound({ noun, back, backLabel }: { noun: string; back: string; backLabel: string }) {
  return (
    <Page>
      <h1 className="sr-only">{`No ${noun} with that number`}</h1>
      <EmptyState
        icon={FileQuestion}
        title={`No ${noun} with that number`}
        body="It may have been removed, or the link is mistyped. Reset demo in the account menu restores the sample data."
        action={
          <Button asChild variant="outline">
            <Link href={back}>{backLabel}</Link>
          </Button>
        }
        className="mt-10"
      />
    </Page>
  );
}
