'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlarmClock,
  Bell,
  Check,
  CheckCheck,
  ClipboardList,
  FileCheck2,
  MessageSquare,
  PartyPopper,
  Scale,
  Send,
  Undo2,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { Card, EmptyState, Page, PageHeader } from '@/components/csrm/page';
import { DotField } from '@/components/csrm/dot-field';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/field';
import { Tooltip } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { markAllRead, markRead } from '@/lib/actions';
import { cn } from '@/lib/cn';
import { ago, daysFromToday, fmtDateTime } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import type { Notification, NotificationKind } from '@/lib/types';

/*
  Everything the bell has held, newest first, grouped by day. Opening one
  marks it read (as the bell does); unread ones can also be cleared in place.
*/

const kindIcon: Record<NotificationKind, LucideIcon> = {
  questionnaire: ClipboardList,
  note: MessageSquare,
  released: FileCheck2,
  decision: Scale,
  assigned: UserCheck,
  reminder: AlarmClock,
  returned: Undo2,
  submitted: Send,
};

function groupOf(iso: string) {
  const n = -daysFromToday(iso);
  if (n <= 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n <= 7) return 'Earlier this week';
  if (n <= 31) return 'Earlier this month';
  return 'Older';
}

export default function NotificationsPage() {
  const db = useDB();
  const { me } = useSession();
  const toast = useToast();
  const mine = React.useMemo(
    () => db.notifications.filter((n) => n.personId === me.id).sort((a, b) => b.at.localeCompare(a.at)),
    [db, me.id],
  );
  const unread = mine.filter((n) => !n.read).length;
  const [view, setView] = React.useState<'unread' | 'all'>(() => (unread ? 'unread' : 'all'));
  /* Keep items that were unread when this view opened, so reading one doesn't make the list jump */
  const [kept, setKept] = React.useState<Set<string>>(() => new Set(mine.filter((n) => !n.read).map((n) => n.id)));
  React.useEffect(() => {
    if (view === 'unread') setKept(new Set(mine.filter((n) => !n.read).map((n) => n.id)));
    // only when the view changes or the person changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, me.id]);

  const shown = view === 'unread' ? mine.filter((n) => kept.has(n.id)) : mine;
  const groups = shown.reduce<{ label: string; items: Notification[] }[]>((acc, n) => {
    const g = groupOf(n.at);
    const last = acc[acc.length - 1];
    if (last?.label === g) last.items.push(n);
    else acc.push({ label: g, items: [n] });
    return acc;
  }, []);

  const allRead = () => {
    mutate((d) => markAllRead(d, me.id));
    toast({ tone: 'success', title: `${unread} notification${unread === 1 ? '' : 's'} marked read` });
  };

  return (
    <Page width="read">
      <PageHeader
        title="Notifications"
        description="Updates on the requests, questionnaires, assessments and risks you have a part in."
        actions={
          unread ? (
            <Button onClick={allRead}>
              <CheckCheck aria-hidden="true" />
              Mark all read
            </Button>
          ) : null
        }
      />
      <div className="mb-5">
        <Segmented
          ariaLabel="Show notifications"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'unread', label: 'Unread', count: unread },
            { value: 'all', label: 'All', count: mine.length },
          ]}
        />
      </div>

      {shown.length ? (
        <div className="flex flex-col gap-8">
          {groups.map((g) => (
            <section key={g.label} aria-labelledby={`ng-${g.label}`}>
              <h2 id={`ng-${g.label}`} className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
                {g.label}
              </h2>
              <Card className="overflow-hidden">
                <ul>
                  {g.items.map((n, i) => (
                    <Item key={n.id} n={n} i={i} />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      ) : view === 'unread' ? (
        <EmptyState
          icon={PartyPopper}
          title="You’re all caught up"
          body="New updates on your work will appear here and on the bell."
          action={<Button onClick={() => setView('all')}>Show all</Button>}
          texture={<DotField variant="quiet" />}
          className="border-solid border-line bg-card"
        />
      ) : (
        <EmptyState icon={Bell} title="No notifications yet" body="Updates on your work will appear here and on the bell." />
      )}
    </Page>
  );
}

function Item({ n, i }: { n: Notification; i: number }) {
  const Icon = kindIcon[n.kind];
  return (
    <li className="rise group relative flex items-start gap-3 border-b border-line px-4 py-3.5 transition-colors duration-150 last:border-0 hover:bg-hover has-[a:focus-visible]:outline-2 has-[a:focus-visible]:-outline-offset-2 has-[a:focus-visible]:outline-accent sm:px-5" style={{ ['--i' as string]: Math.min(i, 6) }}>
      <span
        className={cn(
          'mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border',
          n.read ? 'border-line bg-paper text-muted' : 'border-accent/35 bg-accent-soft text-accent',
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={n.href}
          onClick={() => !n.read && mutate((d) => markRead(d, n.id))}
          className={cn(
            'block text-sm after:absolute after:inset-0 focus-visible:outline-none',
            n.read ? 'text-ink-2' : 'font-medium text-ink',
          )}
        >
          {n.text}
          {!n.read ? <span className="sr-only"> (unread)</span> : null}
        </Link>
        <p className="mt-0.5 font-mono text-[0.6875rem] text-muted">
          <time dateTime={n.at} title={fmtDateTime(n.at)}>
            {ago(n.at)}
          </time>
        </p>
      </div>
      {!n.read ? (
        <Tooltip content="Mark read">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Mark read: ${n.text}`}
            onClick={() => mutate((d) => markRead(d, n.id))}
            className="relative z-10 -my-1 text-muted"
          >
            <Check aria-hidden="true" />
          </Button>
        </Tooltip>
      ) : null}
    </li>
  );
}
