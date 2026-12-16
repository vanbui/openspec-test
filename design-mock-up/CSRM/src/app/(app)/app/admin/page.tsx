'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Upload } from 'lucide-react';
import { AnalystOnly } from '@/components/csrm/gates';
import { BlockLink, Card, Dot, Page, PageHeader, Section } from '@/components/csrm/page';
import { Button } from '@/components/ui/button';
import { useDB } from '@/lib/store';
import { ago } from '@/lib/format';
import { collectionKeys, collections, hrefOf, recordKey, recordsOf, usageOf } from '@/lib/admin';

export default function AdminHome() {
  return (
    <AnalystOnly>
      <AdminLanding />
    </AnalystOnly>
  );
}

function AdminLanding() {
  const db = useDB();

  const changes = collectionKeys
    .flatMap((k) =>
      recordsOf(db, k).flatMap((r) =>
        (r.history ?? []).map((h) => ({ ...h, k, r })),
      ),
    )
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);

  return (
    <Page>
      <PageHeader
        eyebrow="Administration"
        title="Reference data"
        description="The lists that requests and risks choose from. Keep them tidy here; changes show up everywhere they’re used."
      />

      <Section index="01" title="Collections">
        <ul className="grid gap-3 md:grid-cols-2">
          {collectionKeys.map((k, i) => {
            const cfg = collections[k];
            const recs = recordsOf(db, k);
            const used = recs.filter((r) => {
              const u = usageOf(db, k, r.id);
              return u.openRisks.length + u.requests.length > 0;
            }).length;
            const Icon = cfg.icon;
            return (
              <li key={k} className="rise" style={{ ['--i' as string]: i }}>
                <Card className="group relative flex h-full flex-col p-5 transition-[border-color] duration-150 hover:border-line-strong">
                  <div className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-paper text-muted">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-serif text-lg font-medium tracking-tight text-ink">
                        <Link href={`/app/admin/${k}`} className="after:absolute after:inset-0 after:rounded-2xl after:content-['']">
                          {cfg.plural}
                        </Link>
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[0.8125rem] text-muted">
                        <span className="tabular">{recs.length} records</span>
                        <Dot />
                        <span className="tabular">{used} in use</span>
                      </p>
                    </div>
                    <ArrowRight
                      className="mt-1.5 size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-3 flex-1 text-sm text-ink-2">{cfg.description}</p>
                  <div className="relative z-10 mt-4 flex flex-wrap gap-2">
                    <Button size="sm" asChild>
                      <Link href={`/app/admin/${k}/new`} aria-label={`New ${cfg.running}`}>
                        <Plus aria-hidden="true" />
                        New
                      </Link>
                    </Button>
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={`/app/admin/${k}/import`} aria-label={`Import ${cfg.runningPlural}`}>
                        <Upload aria-hidden="true" />
                        Import
                      </Link>
                    </Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section index="02" title="Recent changes" className="mt-12">
        {changes.length ? (
          <Card className="overflow-hidden">
            <ul>
              {changes.map((c, i) => {
                const cfg = collections[c.k];
                return (
                  <li key={`${c.r.id}-${i}`} className="border-b border-line last:border-0">
                    <BlockLink href={hrefOf(c.k, c.r.id)} className="px-4 py-3 sm:px-5">
                      <p className="text-sm text-ink">
                        {c.text} <span className="text-ink-2">· {recordKey(cfg, c.r)}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {cfg.label} · {db.people.find((p) => p.id === c.actorId)?.name ?? 'Someone'} · {ago(c.at)}
                      </p>
                    </BlockLink>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <p className="rounded-2xl border border-dashed border-line-strong px-5 py-6 text-sm text-muted">
            No changes in this demo yet. Edits, new records and imports appear here.
          </p>
        )}
      </Section>
    </Page>
  );
}
