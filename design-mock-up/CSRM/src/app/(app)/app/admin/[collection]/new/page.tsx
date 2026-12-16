'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { Card, Page, PageHeader } from '@/components/csrm/page';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { RecordForm, focusFirstError } from '@/components/admin/record-form';
import { mutate, useDB, useSession } from '@/lib/store';
import { collections, createRecord, emptyValues, hrefOf, isCollection, validate, type CollectionKey, type FormValues } from '@/lib/admin';

export default function NewRecordPage() {
  return (
    <AnalystOnly>
      <NewRecord />
    </AnalystOnly>
  );
}

function NewRecord() {
  const { collection } = useParams<{ collection: string }>();
  if (!isCollection(collection)) return <RecordNotFound noun="collection" back="/app/admin" backLabel="Reference data" />;
  return <NewForm k={collection} />;
}

function NewForm({ k }: { k: CollectionKey }) {
  const cfg = collections[k];
  const db = useDB();
  const { me } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = React.useState<FormValues>(() => emptyValues(cfg));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Errors update on Create only: Field re-mounts its control when its error
  // appears or clears, so clearing on each keystroke would drop focus.
  const onChange = (key: string, v: FormValues[string]) => setValues((s) => ({ ...s, [key]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(db, cfg, values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => focusFirstError(cfg, errs));
      return;
    }
    let id = '';
    mutate((d) => {
      id = createRecord(d, k, me.id, values);
    });
    const label = cfg.naturalKey === 'number' ? String(values.number) : String(values.name);
    toast({ tone: 'success', title: `${cfg.label} added`, body: label.trim() });
    router.push(hrefOf(k, id));
  };

  const errorCount = Object.keys(errors).length;

  return (
    <Page width="read">
      <PageHeader
        crumbs={[
          { label: 'Reference data', href: '/app/admin' },
          { label: cfg.plural, href: `/app/admin/${k}` },
          { label: 'New' },
        ]}
        title={`New ${cfg.running}`}
        description={cfg.description}
      />
      <form onSubmit={submit} noValidate aria-describedby={errorCount ? 'form-errors' : undefined}>
        {errorCount ? (
          <p id="form-errors" role="alert" className="mb-4 rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm font-medium text-danger-fg">
            {errorCount === 1 ? 'One field needs attention.' : `${errorCount} fields need attention.`}
          </p>
        ) : null}
        <Card className="p-5 sm:p-6">
          <RecordForm cfg={cfg} db={db} values={values} errors={errors} onChange={onChange} />
        </Card>
        <div className="mt-6 flex flex-wrap justify-end gap-2 [&>*]:max-sm:flex-1">
          <Button variant="ghost" asChild>
            <Link href={`/app/admin/${k}`}>Cancel</Link>
          </Button>
          <Button type="submit" variant="primary">
            Create
          </Button>
        </div>
      </form>
    </Page>
  );
}
