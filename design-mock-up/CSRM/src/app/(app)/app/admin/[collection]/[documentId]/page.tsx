'use client';

import * as React from 'react';
import { useParams } from 'next/navigation';
import { History, PenLine } from 'lucide-react';
import { AnalystOnly, RecordNotFound } from '@/components/csrm/gates';
import { Card, Dot, Facts, Page, PageHeader, Section } from '@/components/csrm/page';
import { HistorySheet, OnThisPage, RailBlock, RecordLayout, RelatedLink } from '@/components/csrm/record';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { RecordForm, focusFirstError } from '@/components/admin/record-form';
import { UsagePanel } from '@/components/admin/usage-panel';
import { classTone, lifecycleTone } from '@/components/admin/collection-table';
import { mutate, useDB, useSession } from '@/lib/store';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { ratingOrder } from '@/components/ui/badge';
import { residual } from '@/lib/domain';
import {
  collections,
  displayValue,
  findRecord,
  hrefOf,
  isCollection,
  recordKey,
  recordsOf,
  toValues,
  updateRecord,
  usageOf,
  validate,
  type AdminRecord,
  type CollectionKey,
  type FormValues,
} from '@/lib/admin';

export default function RecordPage() {
  return (
    <AnalystOnly>
      <RecordRoute />
    </AnalystOnly>
  );
}

function RecordRoute() {
  const { collection, documentId } = useParams<{ collection: string; documentId: string }>();
  const db = useDB();
  if (!isCollection(collection)) return <RecordNotFound noun="collection" back="/app/admin" backLabel="Reference data" />;
  const rec = findRecord(db, collection, documentId);
  if (!rec) {
    const cfg = collections[collection];
    return <RecordNotFound noun={cfg.running} back={`/app/admin/${collection}`} backLabel={cfg.plural} />;
  }
  return <RecordView k={collection} rec={rec} />;
}

function RecordView({ k, rec }: { k: CollectionKey; rec: AdminRecord }) {
  const cfg = collections[k];
  const db = useDB();
  const { me } = useSession();
  const toast = useToast();
  const [editing, setEditing] = React.useState(false);
  const [values, setValues] = React.useState<FormValues>(() => toValues(cfg, rec));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [history, setHistory] = React.useState(false);
  const editBtn = React.useRef<HTMLButtonElement>(null);
  const formTop = React.useRef<HTMLDivElement>(null);
  const usage = usageOf(db, k, rec.id);

  const startEdit = () => {
    setValues(toValues(cfg, rec));
    setErrors({});
    setEditing(true);
    requestAnimationFrame(() => {
      const first = formTop.current?.querySelector<HTMLElement>('input,textarea,button[role="combobox"]');
      first?.focus();
    });
  };

  const stopEdit = () => {
    setEditing(false);
    setErrors({});
    requestAnimationFrame(() => editBtn.current?.focus());
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(db, cfg, values, rec.id);
    setErrors(errs);
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => focusFirstError(cfg, errs));
      return;
    }
    let changed: string[] = [];
    mutate((d) => {
      changed = updateRecord(d, k, rec.id, me.id, values);
    });
    toast(
      changed.length
        ? { tone: 'success', title: 'Changes saved', body: `${changed.length} field${changed.length === 1 ? '' : 's'} updated` }
        : { tone: 'info', title: 'Nothing changed' },
    );
    stopEdit();
  };

  const facts = cfg.fields
    .filter((f) => f.kind !== 'longtext' && f.key !== 'name' && f.kind !== 'controls')
    .map((f) => {
      let value: React.ReactNode = displayValue(db, f, rec[f.key]);
      if (f.key === 'lifecycleState') value = <StatusBadge tone={lifecycleTone[String(rec.lifecycleState)] ?? 'neutral'}>{value}</StatusBadge>;
      if (f.key === 'dataClassification') value = <StatusBadge tone={classTone[String(rec.dataClassification)] ?? 'neutral'}>{value}</StatusBadge>;
      if (f.key === 'number') value = <span className="font-mono text-[0.8125rem]">{value}</span>;
      if (value === 'Not set') value = <span className="text-muted">Not set</span>;
      return { label: f.label, value };
    });
  const longs = cfg.fields.filter((f) => f.kind === 'longtext');

  const byRating = ratingOrder
    .slice()
    .reverse()
    .map((r) => ({ r, n: usage.openRisks.filter((x) => residual(x) === r).length }))
    .filter((x) => x.n);

  const second =
    k === 'risk-types'
      ? { label: 'Assessments', n: new Set(usage.risks.map((r) => r.assessmentId)).size }
      : k === 'controls'
        ? { label: 'Risk types', n: usage.related.length }
        : { label: 'Requests', n: usage.requests.length };
  const isNew = !!rec.createdAt && rec.createdAt === rec.updatedAt;

  const rail = (
    <>
      <RailBlock title="Used in">
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-line bg-card px-3 py-2.5">
            <dt className="text-xs text-muted">Open risks</dt>
            <dd className="tabular font-serif text-xl font-medium text-ink">{usage.openRisks.length}</dd>
          </div>
          <div className="rounded-xl border border-line bg-card px-3 py-2.5">
            <dt className="text-xs text-muted">{second.label}</dt>
            <dd className="tabular font-serif text-xl font-medium text-ink">{second.n}</dd>
          </div>
        </dl>
        {byRating.length ? (
          <p className="mt-2 text-xs text-ink-2">
            {byRating.map((x, i) => (
              <React.Fragment key={x.r}>
                {i ? ' · ' : ''}
                {x.n} {x.r}
              </React.Fragment>
            ))}
          </p>
        ) : null}
      </RailBlock>
      <RailBlock title="Record">
        <dl className="flex flex-col gap-1.5 text-[0.8125rem]">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Added</dt>
            <dd className="text-ink-2">{rec.createdAt ? fmtDate(rec.createdAt) : 'With the seed data'}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Last changed</dt>
            <dd className="text-ink-2">{rec.updatedAt ? fmtDate(rec.updatedAt) : '—'}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Changes</dt>
            <dd className="tabular text-ink-2">{rec.history?.length ?? 0}</dd>
          </div>
        </dl>
      </RailBlock>
      <OnThisPage
        items={[
          { id: 'details', label: 'Details' },
          { id: 'used-in', label: 'Used in' },
        ]}
      />
      <RailBlock title="Also in reference data">
        <div className="flex flex-col gap-2">
          <RelatedLink href={`/app/admin/${k}`} label={`All ${cfg.runningPlural}`} meta={`${recordsOf(db, k).length} records`} />
          <RelatedLink href={`/app/admin/${k}/import`} label={`Import ${cfg.runningPlural}`} meta="CSV, checked before saving" />
        </div>
      </RailBlock>
    </>
  );

  return (
    <Page>
      <PageHeader
        crumbs={[
          { label: 'Reference data', href: '/app/admin' },
          { label: cfg.plural, href: `/app/admin/${k}` },
          { label: recordKey(cfg, rec) },
        ]}
        eyebrow={
          <>
            {cfg.label}
            {cfg.naturalKey === 'number' ? <> · {String(rec.number)}</> : null}
          </>
        }
        title={rec.name}
        meta={
          <>
            <span>{usage.openRisks.length ? `${usage.openRisks.length} open risk${usage.openRisks.length === 1 ? '' : 's'}` : 'No open risks'}</span>
            {rec.updatedAt ? (
              <>
                <Dot />
                <span>{isNew ? 'Added' : 'Changed'} {fmtDateTime(rec.updatedAt)}</span>
              </>
            ) : null}
          </>
        }
        actions={
          editing ? null : (
            <>
              <Button onClick={() => setHistory(true)}>
                <History aria-hidden="true" />
                History
              </Button>
              <Button ref={editBtn} variant="primary" onClick={startEdit}>
                <PenLine aria-hidden="true" />
                Edit
              </Button>
            </>
          )
        }
      />

      <RecordLayout rail={rail}>
        <Section index="01" title={editing ? `Edit ${cfg.running}` : 'Details'} id="details">
          {editing ? (
            <form onSubmit={save} noValidate>
              {Object.keys(errors).length ? (
                <p role="alert" className="mb-4 rounded-xl border border-danger-line bg-danger-bg px-4 py-3 text-sm font-medium text-danger-fg">
                  {Object.keys(errors).length === 1 ? 'One field needs attention.' : `${Object.keys(errors).length} fields need attention.`}
                </p>
              ) : null}
              <Card className="p-5 sm:p-6">
                <div ref={formTop}>
                  <RecordForm cfg={cfg} db={db} values={values} errors={errors} onChange={(key, v) => setValues((s) => ({ ...s, [key]: v }))} />
                </div>
              </Card>
              {usage.openRisks.length + usage.requests.length ? (
                <p className="mt-3 text-xs text-muted">
                  Saving updates every request and risk that uses this {cfg.running}.
                </p>
              ) : null}
              <div className="mt-5 flex flex-wrap justify-end gap-2 [&>*]:max-sm:flex-1">
                <Button variant="ghost" onClick={stopEdit}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save
                </Button>
              </div>
            </form>
          ) : (
            <Card className="p-5 sm:p-6">
              <div className="flex flex-col gap-6">
                {longs.map((f) => (
                  <div key={f.key}>
                    <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{f.label}</p>
                    <p className="mt-1 max-w-prose whitespace-pre-line text-sm text-ink">
                      {String(rec[f.key] ?? '').trim() || <span className="text-muted">Not set</span>}
                    </p>
                  </div>
                ))}
                <Facts items={facts} />
                {k === 'risk-types' ? (
                  <div>
                    <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Applicable controls</p>
                    {usage.related.length ? (
                      <ul className="mt-2 flex flex-col gap-2 sm:grid sm:grid-cols-2">
                        {usage.related.map((c) => (
                          <li key={c.id}>
                            <RelatedLink href={hrefOf('controls', c.id)} label={c.name} meta={String(c.number)} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-muted">None listed. Edit to choose the controls that usually apply.</p>
                    )}
                  </div>
                ) : null}
              </div>
            </Card>
          )}
        </Section>

        <UsagePanel k={k} usage={usage} db={db} recordId={rec.id} index="02" />
      </RecordLayout>

      <HistorySheet open={history} onOpenChange={setHistory} title={`History · ${recordKey(cfg, rec)}`} items={rec.history ?? []} db={db} />
    </Page>
  );
}
