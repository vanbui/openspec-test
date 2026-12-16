'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCheck, Megaphone, SearchX } from 'lucide-react';
import { Card, EmptyState, Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { AnnouncementRow } from '@/components/learn/announcements';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { markAllAnnouncementsRead } from '@/lib/actions-learn';
import { announcementsFor, classesFor, isPast } from '@/lib/domain';
import { plural } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';

export default function AnnouncementsPage() {
  usePageTitle('Announcements');
  return (
    <RoleOnly roles={['student', 'tutor']} enrolled>
      <React.Suspense fallback={null}>
        <Announcements />
      </React.Suspense>
    </RoleOnly>
  );
}

function Announcements() {
  const db = useDB();
  const { me } = useSession();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const all = announcementsFor(db, me);
  const classes = classesFor(db, me).filter((c) => !isPast(c) || all.some((a) => a.classIds.includes(c.id)));
  const asked = sp.get('class') ?? '';
  const cls = classes.find((c) => c.id === asked);
  const list = cls ? all.filter((a) => a.classIds.includes(cls.id)) : all;
  const unreadAll = all.filter((a) => !a.readBy.includes(me.id)).length;
  const unreadHere = list.filter((a) => !a.readBy.includes(me.id));

  const setClass = (v: string) => router.replace(v && v !== 'all' ? `/announcements?class=${v}` : '/announcements', { scroll: false });

  const markAll = () => {
    const ids = unreadHere.map((a) => a.id);
    let n = 0;
    mutate((d) => {
      n = markAllAnnouncementsRead(d, ids, me.id);
    });
    toast({ tone: 'success', title: `Marked ${plural(n, 'announcement')} as read` });
  };

  return (
    <Page>
      <PageHeader
        title="Announcements"
        description="News from your tutors and the centre, newest first. Pinned notices stay at the top."
        meta={<span>{unreadAll ? `${unreadAll} unread` : 'All read'}</span>}
        actions={
          unreadHere.length ? (
            <Button variant="outline" onClick={markAll}>
              <CheckCheck aria-hidden="true" />
              Mark all read
            </Button>
          ) : undefined
        }
      />
      <div className="flex max-w-4xl flex-col gap-3">
        {classes.length > 1 ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:w-64">
              <Select
                aria-label="Class"
                size="sm"
                value={cls?.id ?? 'all'}
                onValueChange={setClass}
                options={[{ value: 'all', label: 'All classes' }, ...classes.map((c) => ({ value: c.id, label: c.name }))]}
                className="rounded-full"
              />
            </div>
            <p className="text-xs text-muted" aria-live="polite">
              {plural(list.length, 'announcement')}
              {cls ? ` for ${cls.name}` : ''}
              {unreadHere.length ? `, ${unreadHere.length} unread` : ''}
            </p>
          </div>
        ) : null}

        {list.length ? (
          <Card>
            <ul aria-label={cls ? `Announcements for ${cls.name}` : 'Announcements'}>
              {list.map((a) => (
                <AnnouncementRow key={a.id} db={db} me={me} a={a} excerpt showClasses={!cls} />
              ))}
            </ul>
          </Card>
        ) : cls ? (
          <EmptyState
            icon={SearchX}
            title={`No announcements for ${cls.name}`}
            body="There’s nothing for this class right now."
            action={
              <Button variant="outline" onClick={() => setClass('all')}>
                Show all classes
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Megaphone}
            title="No announcements yet"
            body="News from your tutors and the centre appears here."
            action={
              <Button asChild variant="outline">
                <Link href="/classes">View classes</Link>
              </Button>
            }
          />
        )}
      </div>
    </Page>
  );
}
