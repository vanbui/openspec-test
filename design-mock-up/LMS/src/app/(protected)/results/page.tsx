'use client';

import Link from 'next/link';
import { Award } from 'lucide-react';
import { Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { DataTable, type Column } from '@/components/kit/data-table';
import { ClassLabel, KindChip, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { ClassSummary } from '@/components/work/class-summary';
import { kindText, scoreProps, scoreSort, whenShort, workRows, type WorkRowModel } from '@/components/work/rows';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import { fmtDateTime } from '@/lib/format';

export default function ResultsPage() {
  usePageTitle('Results');
  return (
    <RoleOnly roles={['student']} enrolled>
      <Results />
    </RoleOnly>
  );
}

const cameBack = (r: WorkRowModel) => (r.w.kind === 'homework' ? `Feedback ${whenShort(r.w.resultAt!)}` : `Submitted ${whenShort(r.w.resultAt!)}`);

function Results() {
  const db = useDB();
  const { me } = useSession();
  const rows = workRows(db, me.id, { includePast: true })
    .filter((r) => r.w.resultAt && r.w.score)
    .sort((a, b) => b.w.resultAt!.localeCompare(a.w.resultAt!));
  const classes = [...new Map(rows.map((r) => [r.cls.id, r.cls])).values()].sort((a, b) => a.name.localeCompare(b.name));

  const columns: Column<WorkRowModel>[] = [
    {
      key: 'title',
      header: 'Work',
      card: 'title',
      sort: (r) => r.w.title,
      cell: (r) => (
        <span className="flex min-w-0 items-start gap-3">
          <KindChip kind={r.w.kind} className="max-md:hidden" />
          <span className="min-w-0">
            <Link href={r.w.href} className="record-link">
              {r.w.title}
            </Link>
            <span className="mt-0.5 block text-xs text-muted">
              {kindText[r.w.kind]}
              <span className="lg:hidden"> · {r.cls.name}</span>
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'class',
      header: 'Class',
      card: 'hide',
      hideBelow: 'lg',
      sort: (r) => r.cls.name,
      cell: (r) => <ClassLabel c={r.cls} className="text-[0.8125rem] text-ink-2" />,
    },
    {
      key: 'back',
      header: 'Came back',
      card: 'meta',
      sort: (r) => r.w.resultAt!,
      cell: (r) => (
        <span className="whitespace-nowrap text-xs text-ink-2" title={fmtDateTime(r.w.resultAt)}>
          {cameBack(r)}
        </span>
      ),
    },
    {
      key: 'score',
      header: 'Score',
      card: 'meta',
      align: 'right',
      sort: (r) => scoreSort(r.w),
      cell: (r) => <ScoreText {...scoreProps(r.w)!} />,
    },
    {
      key: 'action',
      header: 'Action',
      card: 'hide',
      align: 'right',
      cell: (r) => (
        <Button asChild size="sm">
          <Link href={r.w.href}>
            {r.w.kind === 'homework' ? 'See feedback' : 'See result'}
            <span className="sr-only">: {r.w.title}</span>
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <Page>
      <PageHeader title="Results" description="Feedback on your writing and your test scores, newest first." />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-10">
        <div className="min-w-0">
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(r) => r.w.key}
            rowHref={(r) => r.w.href}
            noun="result"
            caption="Your results, newest first"
            filters={[
              {
                key: 'class',
                label: 'Class',
                inline: true,
                options: classes.map((c) => ({ value: c.id, label: c.name })),
                test: (r, v) => r.cls.id === v,
              },
              {
                key: 'kind',
                label: 'Kind',
                inline: true,
                options: [
                  { value: 'homework', label: kindText.homework },
                  { value: 'test', label: kindText.test },
                ],
                test: (r, v) => r.w.kind === v,
              },
            ]}
            empty={{
              icon: Award,
              title: 'No results yet',
              body: 'When your tutor sends feedback or you finish a test, it appears here.',
              action: (
                <Button asChild variant="outline">
                  <Link href="/todo">View to do</Link>
                </Button>
              ),
            }}
          />
        </div>
        <aside aria-label="Summary" className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <ClassSummary rows={rows} />
        </aside>
      </div>
    </Page>
  );
}
