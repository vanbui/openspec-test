'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Pin } from 'lucide-react';
import { Dot, Page, PageHeader } from '@/components/kit/page';
import { RailBlock } from '@/components/kit/record';
import { ClassLabel, Prose } from '@/components/kit/lms';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { markAnnouncementRead } from '@/lib/actions';
import { announcementsFor, classById, classesFor } from '@/lib/domain';
import { fmtDay } from '@/lib/format';
import { mutate, useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { Announcement, Class } from '@/lib/types';

export default function AnnouncementPage() {
  return (
    <RoleOnly roles={['student', 'tutor']} enrolled>
      <AnnouncementRecord />
    </RoleOnly>
  );
}

const audienceText: Record<Announcement['audience'], string> = {
  ALL: 'Students and tutors',
  STUDENTS: 'Students',
  TUTORS: 'Tutors',
};

function AnnouncementRecord() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const a = announcementsFor(db, me).find((x) => x.id === id);
  const unread = !!a && !a.readBy.includes(me.id);
  usePageTitle(a ? a.title : 'Announcement');

  // Opening an announcement marks it read
  React.useEffect(() => {
    if (a && unread) mutate((d) => markAnnouncementRead(d, a.id, me.id));
  }, [a, unread, me.id]);

  if (!a) return <RecordNotFound noun="announcement" back="/announcements" backLabel="All announcements" />;
  const mine = new Set(classesFor(db, me).map((c) => c.id));
  const sentTo = a.classIds.map((cid) => classById(db, cid)).filter((c): c is Class => !!c);
  const yours = sentTo.filter((c) => mine.has(c.id));
  const others = sentTo.length - yours.length;

  return (
    <Page width="read">
      <PageHeader
        crumbs={[{ label: 'Announcements', href: '/announcements' }, { label: a.title }]}
        eyebrow="Announcement"
        title={a.title}
        meta={
          <>
            {a.pinned ? (
              <StatusBadge tone="neutral" icon={Pin}>
                Pinned
              </StatusBadge>
            ) : null}
            <span>Posted {fmtDay(a.start)}</span>
            <Dot />
            <span>{a.author}</span>
          </>
        }
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-14">
        <article aria-label={a.title} className="min-w-0 max-w-[65ch]">
          <Prose text={a.body} className="text-base leading-[1.75]" />
        </article>
        <aside aria-label="About this announcement" className="flex flex-col gap-6 lg:border-l lg:border-line lg:pl-6">
          <RailBlock title="Sent to">
            <ul className="flex flex-col gap-1.5 text-sm">
              {yours.map((c) => (
                <li key={c.id} className="min-w-0">
                  <ClassLabel c={c} href={`/classes/${c.id}`} className="max-w-full text-ink-2" />
                </li>
              ))}
              {others ? <li className="text-xs text-muted">and {others === 1 ? '1 other class' : `${others} other classes`}</li> : null}
            </ul>
          </RailBlock>
          <RailBlock title="For">
            <p className="text-sm text-ink-2">{audienceText[a.audience]}</p>
          </RailBlock>
          <RailBlock title="Showing until">
            <p className="text-sm text-ink-2">{fmtDay(a.end)}</p>
          </RailBlock>
        </aside>
      </div>
      <div className="mt-10">
        <Button asChild variant="ghost">
          <Link href="/announcements">
            <ArrowLeft aria-hidden="true" />
            All announcements
          </Link>
        </Button>
      </div>
    </Page>
  );
}
