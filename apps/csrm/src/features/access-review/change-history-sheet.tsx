'use client';

import { History } from 'lucide-react';
import { useId, useState } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { RecordLink } from '@/components/csrm/record-link';
import { EmptyState, ErrorState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';

import { readChangeHistoryAction } from './access-review-actions';
import {
  COULD_NOT_BE_READ,
  changeActionLabel,
  changeLogSearch,
  changeFieldLabel,
  changeFieldValue,
  changedByLabel,
  isUnreadableChange,
  type ChangeSubjectType,
} from './access-review-domain';
import type { ConfigurationChangeItem } from './access-review-schema';

/*
 * A record's history (22-19; D-12; X-29, X-78): the change log's entries for one subject, read when the sheet opens,
 * newest first, in X-78's entry form. An unreadable entry keeps its place as `Couldn’t be read` with its instant, and a
 * departed person's change reads `{name} (deleted user)` (P22-E1 item 2). `Open in the change log` shows the rest.
 */

/* 22-UI-SPEC §5 (a setting's Recent changes) and §10 (the change log's first use). */
const SETTING_HISTORY_EMPTY = 'These are CSRM’s default values.';
const HISTORY_EMPTY = 'Changes appear here from the first change after this release. Earlier changes weren’t recorded.';

type Load = { status: 'idle' | 'loading' } | { status: 'error' } | { status: 'ready'; changes: readonly ConfigurationChangeItem[] };

function Entry({ item }: { item: ConfigurationChangeItem }) {
  if (isUnreadableChange(item)) {
    return (
      <li className="grid gap-1 border-t border-border py-3 first:border-t-0 first:pt-0">
        <p className="text-sm font-medium text-foreground">{COULD_NOT_BE_READ}</p>
        <p className="text-xs tabular-nums text-foreground-secondary"><LocalInstant style="date-time" value={item.createdAt} /></p>
      </li>
    );
  }
  return (
    <li className="grid gap-2 border-t border-border py-3 first:border-t-0 first:pt-0">
      <div className="grid gap-1">
        <p className="text-sm font-medium text-foreground">{changeActionLabel(item.action)}</p>
        <p className="text-xs tabular-nums text-foreground-secondary"><LocalInstant style="date-time" value={item.createdAt} /> · {changedByLabel(item.changedBy)}</p>
      </div>
      {item.reason ? <p className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{item.reason}</p> : null}
      {item.fields.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="py-1.5 pr-4 font-medium" scope="col">Field</th>
                <th className="py-1.5 pr-4 font-medium" scope="col">Before</th>
                <th className="py-1.5 font-medium" scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {item.fields.map((field) => (
                <tr className="align-top" key={field.field}>
                  <th className="py-1.5 pr-4 font-normal [overflow-wrap:anywhere]" scope="row">{changeFieldLabel(field.field, item)}</th>
                  <td className="whitespace-pre-wrap py-1.5 pr-4 [overflow-wrap:anywhere]">{changeFieldValue(field, 'before', item)}</td>
                  <td className="whitespace-pre-wrap py-1.5 [overflow-wrap:anywhere]">{changeFieldValue(field, 'after', item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </li>
  );
}

export type ChangeHistorySheetProps = {
  subjectType: ChangeSubjectType;
  subjectRef: string;
  /** The record's name, the sheet's title. */
  title: string;
};

export function ChangeHistorySheet({ subjectRef, subjectType, title }: ChangeHistorySheetProps) {
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const titleId = useId();
  const changeLogHref = `/app/admin/change-log?${changeLogSearch({ subjectType, subjectRef, page: 1, pageSize: 25 })}`;

  async function read() {
    setLoad({ status: 'loading' });
    try {
      const result = await readChangeHistoryAction({ subjectType, subjectRef });
      setLoad(result.ok ? { status: 'ready', changes: result.data.data } : { status: 'error' });
    } catch {
      setLoad({ status: 'error' });
    }
  }

  function openChange(next: boolean) {
    setOpen(next);
    if (next) void read();
  }

  return (
    <>
      <Button onClick={() => openChange(true)} type="button" variant="outline">
        <History aria-hidden />
        History
      </Button>
      <Sheet onOpenChange={openChange} open={open}>
        <SheetContent aria-labelledby={titleId} className="w-full max-w-none gap-0 overflow-y-auto md:w-3/4 md:max-w-xl" side="right">
          <div className="grid gap-4 p-4">
            <SheetHeader className="p-0">
              <SheetTitle id={titleId}>{title}</SheetTitle>
              <SheetDescription className="sr-only">{title}</SheetDescription>
            </SheetHeader>
            {load.status === 'error'
              ? <ErrorState density="compact" headingLevel="h3" noun="the history" retry={() => void read()} />
              : load.status === 'ready'
                ? load.changes.length
                  ? <ul className="grid" role="list">{load.changes.map((item, index) => <Entry item={item} key={item.id ?? `unreadable-${index}`} />)}</ul>
                  : <EmptyState density="compact" description={subjectType === 'setting' ? SETTING_HISTORY_EMPTY : HISTORY_EMPTY} headingLevel="h3" title="No changes yet" />
                : <div aria-busy="true" className="grid gap-3"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}
            <RecordLink className="w-fit text-sm" href={changeLogHref}>Open in the change log</RecordLink>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
