'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, ClipboardList, Inbox, ListChecks } from 'lucide-react';
import { DataTable, type Column, type Filter } from '@/components/kit/data-table';
import { DotField } from '@/components/kit/dot-field';
import { EmptyState } from '@/components/kit/page';
import { BadgeOf, ClassLabel, KindChip, ScoreText } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/field';
import { overdueBadge } from '@/lib/domain';
import { fmtDuration } from '@/lib/format';
import { cn } from '@/lib/cn';
import { actionText, dueShort, kindText, scoreProps, scoreSort, secondBadge, type WorkRowModel } from './rows';

/*
  The one work list: To do, Writing homework, Online tests and a parent's
  view of a child all use it. Views (To do · Overdue · Done · All) sit above
  the shared DataTable so each view can say its own "all clear", and the
  chosen view is kept in the address so a link can open "Overdue" directly.
*/

export type WorkView = 'todo' | 'overdue' | 'done' | 'all';

const viewTest: Record<WorkView, (r: WorkRowModel) => boolean> = {
  todo: (r) => r.w.open,
  overdue: (r) => r.w.overdue,
  done: (r) => !r.w.open,
  all: () => true,
};

const viewLabel: Record<WorkView, string> = { todo: 'To do', overdue: 'Overdue', done: 'Done', all: 'All' };

type Props = {
  rows: WorkRowModel[];
  /** Fixed kind: the Homework and Tests lists */
  kind?: 'homework' | 'test';
  defaultView?: WorkView;
  /** A parent's view: no links, no actions */
  readOnly?: boolean;
  /** First name, for a parent's empty states */
  who?: string;
  /** Tests list: show Open / Closed beside the state, and the time limit */
  testDetails?: boolean;
  caption: string;
};

export function WorkList(props: Props) {
  return (
    <React.Suspense fallback={null}>
      <WorkListInner {...props} />
    </React.Suspense>
  );
}

function WorkListInner({ rows, kind, defaultView = 'todo', readOnly, who, testDetails, caption }: Props) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = params.get('view') as WorkView | null;
  const [view, setView] = React.useState<WorkView>(
    fromUrl && fromUrl in viewTest && !(kind === 'test' && fromUrl === 'overdue') ? fromUrl : defaultView,
  );

  const changeView = (v: WorkView) => {
    setView(v);
    const next = new URLSearchParams(params.toString());
    if (v === defaultView) next.delete('view');
    else next.set('view', v);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const classParam = params.get('class');
  const initialFilters = React.useMemo(() => (classParam ? { class: classParam } : undefined), [classParam]);

  const inKind = kind ? rows.filter((r) => r.w.kind === kind) : rows;
  const inView = inKind.filter(viewTest[view]);

  const classes = [...new Map(inKind.map((r) => [r.cls.id, r.cls])).values()].sort((a, b) => a.name.localeCompare(b.name));

  const filters: Filter<WorkRowModel>[] = [
    {
      key: 'class',
      label: 'Class',
      inline: true,
      options: classes.map((c) => ({ value: c.id, label: c.name })),
      test: (r, v) => r.cls.id === v,
    },
  ];
  if (!kind) {
    filters.push({
      key: 'kind',
      label: 'Kind',
      inline: true,
      options: [
        { value: 'homework', label: kindText.homework },
        { value: 'test', label: kindText.test },
      ],
      test: (r, v) => r.w.kind === v,
    });
  }

  const columns: Column<WorkRowModel>[] = [
    {
      key: 'title',
      header: kind === 'test' ? 'Test' : kind === 'homework' ? 'Homework' : 'Work',
      card: 'title',
      sort: (r) => r.w.title,
      cell: (r) => <TitleCell r={r} readOnly={readOnly} />,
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
      key: 'due',
      header: 'Due',
      card: 'meta',
      sort: (r) => r.w.due,
      cell: (r) => (
        <span className={cn('tabular whitespace-nowrap font-mono text-xs', r.w.overdue ? 'font-medium text-warning-fg' : r.w.open ? 'text-ink-2' : 'text-muted')}>
          {dueShort(r.w.due)}
        </span>
      ),
    },
  ];
  if (testDetails) {
    columns.push({
      key: 'time',
      header: 'Time',
      card: 'meta',
      hideBelow: 'xl',
      sort: (r) => r.test?.durationSec ?? 0,
      cell: (r) => (
        <span className="tabular whitespace-nowrap font-mono text-xs text-ink-2">
          {r.av === 'OFFLINE' ? 'In class' : fmtDuration(r.test?.durationSec)}
        </span>
      ),
    });
  }
  columns.push(
    {
      key: 'status',
      header: 'Status',
      card: 'badge',
      cell: (r) => <StatusCell r={r} all={testDetails} />,
    },
    {
      key: 'score',
      header: 'Score',
      card: 'meta',
      align: 'right',
      sort: (r) => scoreSort(r.w),
      cell: (r) => {
        const s = scoreProps(r.w);
        return s ? (
          <ScoreText {...s} />
        ) : (
          <span className="text-muted">
            <span aria-hidden="true">—</span>
            <span className="sr-only">No score</span>
          </span>
        );
      },
    },
  );
  if (!readOnly) {
    columns.push({
      key: 'action',
      header: 'Action',
      card: 'hide',
      align: 'right',
      cell: (r) => (
        <Button asChild size="sm" variant={r.w.open && r.av !== 'UPCOMING' && r.av !== 'OFFLINE' ? 'primary' : 'outline'}>
          <Link href={r.w.href}>
            {actionText(r.w)}
            <span className="sr-only">: {r.w.title}</span>
          </Link>
        </Button>
      ),
    });
  }

  const noun = kind === 'test' ? 'test' : kind === 'homework' ? 'homework' : 'item';
  const nounPlural = kind === 'homework' ? 'homework' : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          ariaLabel={`Show ${kind === 'test' ? 'tests' : kind === 'homework' ? 'homework' : 'work'}`}
          value={view}
          onValueChange={changeView}
          options={(Object.keys(viewTest) as WorkView[])
            // Tests are never overdue (they close instead), so that view would always be empty
            .filter((v) => !(kind === 'test' && v === 'overdue'))
            .map((v) => ({
            value: v,
            label: viewLabel[v],
            count: inKind.filter(viewTest[v]).length,
          }))}
        />
      </div>
      {inView.length === 0 ? (
        <ViewEmpty view={view} kind={kind} readOnly={readOnly} who={who} />
      ) : (
        <DataTable
          rows={inView}
          columns={columns}
          rowKey={(r) => r.w.key}
          rowHref={readOnly ? undefined : (r) => r.w.href}
          noun={noun}
          nounPlural={nounPlural}
          filters={filters}
          initialFilters={initialFilters}
          caption={`${caption}: ${viewLabel[view]}`}
          empty={{ icon: ListChecks, title: 'Nothing here', body: 'Change the view to see more.' }}
        />
      )}
    </div>
  );
}

function TitleCell({ r, readOnly }: { r: WorkRowModel; readOnly?: boolean }) {
  const offline = r.av === 'OFFLINE';
  return (
    <span className="flex min-w-0 items-start gap-3">
      <KindChip kind={r.w.kind} className="max-md:hidden" />
      <span className="min-w-0">
        {readOnly ? (
          <span className="block font-medium text-ink">{r.w.title}</span>
        ) : (
          <Link href={r.w.href} className="record-link">
            {r.w.title}
          </Link>
        )}
        <span className="mt-0.5 block text-xs text-muted">
          {kindText[r.w.kind]}
          <span className="lg:hidden"> · {r.cls.name}</span>
        </span>
        {offline && r.w.open ? (
          <span className="mt-1 block text-xs text-ink-2">
            {readOnly ? 'Done in class: the tutor explains how.' : 'Your tutor will tell you how to complete this test.'}
          </span>
        ) : null}
        {!readOnly ? (
          <span aria-hidden="true" className="mt-1.5 block text-xs font-medium text-accent md:hidden">
            {actionText(r.w)}
          </span>
        ) : null}
      </span>
    </span>
  );
}

export function StatusCell({ r, all }: { r: WorkRowModel; all?: boolean }) {
  const second = secondBadge(r, all);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {r.w.overdue ? <BadgeOf b={overdueBadge} /> : null}
      <BadgeOf b={r.w.badge} />
      {second ? <BadgeOf b={second} /> : null}
    </span>
  );
}

function ViewEmpty({ view, kind, readOnly, who }: { view: WorkView; kind?: 'homework' | 'test'; readOnly?: boolean; who?: string }) {
  const what = kind === 'homework' ? 'writing homework' : kind === 'test' ? 'tests' : 'homework or tests';
  if (view === 'todo') {
    return (
      <EmptyState
        icon={CheckCircle2}
        title={readOnly ? `Nothing to do for ${who ?? 'now'}` : 'You’re all caught up'}
        body={
          readOnly
            ? `${who ?? 'Your child'} has no unfinished ${what}. New work appears here as tutors set it.`
            : `No unfinished ${what}. New work appears here as your tutors set it.`
        }
        texture={readOnly ? undefined : <DotField variant="quiet" />}
        action={
          readOnly ? undefined : (
            <Button asChild variant="outline">
              <Link href="/results">See your results</Link>
            </Button>
          )
        }
        className="py-14"
      />
    );
  }
  if (view === 'overdue') return <EmptyState icon={CheckCircle2} title="Nothing overdue" body="Everything due so far has been handed in." />;
  if (view === 'done')
    return (
      <EmptyState
        icon={Inbox}
        title="Nothing finished yet"
        body={readOnly ? 'Work appears here once it is handed in.' : 'Work you hand in and tests you finish appear here.'}
      />
    );
  return (
    <EmptyState
      icon={ClipboardList}
      title={`No ${what} yet`}
      body={readOnly ? 'Tutors haven’t set any work for these classes yet.' : 'Your tutors haven’t set any for your classes yet.'}
    />
  );
}
