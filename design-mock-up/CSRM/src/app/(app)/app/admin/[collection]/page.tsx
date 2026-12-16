'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Plus, Upload } from 'lucide-react';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { Page, PageHeader } from '@/components/csrm/page';
import { Button } from '@/components/ui/button';
import { CollectionTable } from '@/components/admin/collection-table';
import { useDB } from '@/lib/store';
import { collections, isCollection } from '@/lib/admin';

export default function CollectionPage() {
  return (
    <AnalystOnly>
      <CollectionList />
    </AnalystOnly>
  );
}

function CollectionList() {
  const { collection } = useParams<{ collection: string }>();
  const db = useDB();
  if (!isCollection(collection)) return <RecordNotFound noun="collection" back="/app/admin" backLabel="Reference data" />;
  const cfg = collections[collection];
  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Reference data', href: '/app/admin' }, { label: cfg.plural }]}
        title={cfg.plural}
        description={cfg.description}
        actions={
          <>
            <Button asChild>
              <Link href={`/app/admin/${collection}/import`}>
                <Upload aria-hidden="true" />
                Import
              </Link>
            </Button>
            <Button variant="primary" asChild>
              <Link href={`/app/admin/${collection}/new`}>
                <Plus aria-hidden="true" />
                New
              </Link>
            </Button>
          </>
        }
      />
      <CollectionTable k={collection} db={db} />
    </Page>
  );
}
