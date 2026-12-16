'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { Page, PageHeader } from '@/components/csrm/page';
import { ImportWizard, type ImportField } from '@/components/csrm/import-wizard';
import { mutate, useDB, useSession } from '@/lib/store';
import { checkImport, collections, commitImport, isCollection, sampleCsv, type CollectionKey, type ImportCheck } from '@/lib/admin';

export default function ImportPage() {
  return (
    <AnalystOnly>
      <ImportRoute />
    </AnalystOnly>
  );
}

function ImportRoute() {
  const { collection } = useParams<{ collection: string }>();
  if (!isCollection(collection)) return <RecordNotFound noun="collection" back="/app/admin" backLabel="Reference data" />;
  return <CollectionImport k={collection} />;
}

function CollectionImport({ k }: { k: CollectionKey }) {
  const cfg = collections[k];
  const db = useDB();
  const { me } = useSession();
  const keyField = cfg.fields.find((f) => f.key === cfg.naturalKey)!;

  // The natural key first, so it maps and reads first
  const fields: ImportField[] = [keyField, ...cfg.fields.filter((f) => f !== keyField)].map((f) => ({
    key: f.key,
    label: f.label,
    required: f.required,
    aliases: f.aliases,
    format: f.format,
  }));

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Reference data', href: '/app/admin' },
          { label: cfg.plural, href: `/app/admin/${k}` },
          { label: 'Import' },
        ]}
        title={`Import ${cfg.runningPlural}`}
        description={`A row whose ${keyField.label.toLowerCase()} matches a stored ${cfg.running} updates it; other rows create new ${cfg.runningPlural}. You see every row before anything is saved.`}
      />
      <ImportWizard<ImportCheck>
        noun={cfg.running}
        nounPlural={cfg.runningPlural}
        keyLabel={keyField.label}
        fields={fields}
        sample={sampleCsv[k]}
        rules={[`${keyField.label} matches whatever its capitals and spacing; the stored ${keyField.label.toLowerCase()} is kept.`]}
        check={(rows) => checkImport(db, k, rows)}
        commit={(rows) => {
          let res = { created: 0, updated: 0 };
          mutate((d) => {
            res = commitImport(d, k, me.id, rows);
          });
          return res;
        }}
        done={{ href: `/app/admin/${k}`, label: `View ${cfg.runningPlural}` }}
      />
    </Page>
  );
}
