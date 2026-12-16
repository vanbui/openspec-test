'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, ListTodo, Users } from 'lucide-react';
import { Card, Dot, EmptyState, Page, PageHeader } from '@/components/kit/page';
import { RoleOnly } from '@/components/kit/gates';
import { ClassDot } from '@/components/kit/lms';
import { relationshipLabel } from '@/components/family/child-context';
import { childrenOf, classById, classesOfStudent, isPast, liveOrNext, workFor } from '@/lib/domain';
import { fmtDate, fmtDay, fmtTime, plural } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { DB, GuardianLink, Person } from '@/lib/types';

export default function ChildrenPage() {
  usePageTitle('My children');
  return (
    <RoleOnly roles={['parent']}>
      <MyChildren />
    </RoleOnly>
  );
}

function MyChildren() {
  const db = useDB();
  const { me } = useSession();
  const kids = childrenOf(db, me.id);
  return (
    <Page>
      <PageHeader
        title="My children"
        description="Everyone linked to your account. Open a child to see their week, work, results, attendance and consents."
      />
      {kids.length ? (
        <ul className="grid gap-6 lg:grid-cols-2">
          {kids.map(({ child, link }) => (
            <li key={child.id}>
              <ChildCard db={db} child={child} link={link} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Users}
          title="No children are linked to your account"
          body="The centre links children once an enrolment is approved. Contact the centre if this looks wrong."
        />
      )}
    </Page>
  );
}

function ChildCard({ db, child, link }: { db: DB; child: Person; link: GuardianLink }) {
  const classes = classesOfStudent(db, child.id).filter((c) => !isPast(c));
  const open = workFor(db, child.id).filter((w) => w.open);
  const overdue = open.filter((w) => w.overdue).length;
  const next = liveOrNext(
    db,
    classes.map((c) => c.id),
  );
  const href = `/children/${child.id}`;
  return (
    <Card as="article" className="group relative flex h-full flex-col overflow-hidden transition-[border-color] duration-150 hover:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line-strong bg-paper font-mono text-xs text-ink-2">
          {child.initials}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-xl font-medium tracking-tight text-ink">
            {/* One link, stretched over the card */}
            <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
              {child.name}
            </Link>
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Year {child.yearLevel}
            {child.school ? (
              <>
                {' '}
                <Dot /> {child.school}
              </>
            ) : null}
          </p>
        </div>
        <ArrowRight
          className="mt-1.5 size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
          aria-hidden="true"
        />
      </header>
      <div className="flex flex-1 flex-col gap-4 px-5 py-4">
        <div>
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Classes</p>
          {classes.length ? (
            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
              {classes.map((c) => (
                <li key={c.id} className="inline-flex items-center gap-1.5 text-sm text-ink">
                  <ClassDot hue={c.hue} />
                  {c.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-sm text-muted">No classes yet</p>
          )}
        </div>
        <ul className="flex flex-col gap-1.5 text-sm text-ink-2">
          {next ? (
            <li className="flex items-start gap-2">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
              <span>
                {next.live ? 'In class now: ' : 'Next class: '}
                <span className="text-ink">{classById(db, next.session.classId)!.name}</span>
                {next.live ? '' : `, ${fmtDay(next.session.start)}, ${fmtTime(next.session.start)}`}
              </span>
            </li>
          ) : null}
          <li className="flex items-start gap-2">
            <ListTodo className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
            <span>
              {open.length ? `${plural(open.length, 'item')} to do` : 'Nothing to do right now'}
              {overdue ? <span className="font-medium text-warning-fg">, {overdue} overdue</span> : null}
            </span>
          </li>
        </ul>
        <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-3">
          <div>
            <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Relationship</dt>
            <dd className="mt-0.5 text-sm text-ink">{relationshipLabel[link.relationship]}</dd>
          </div>
          <div>
            <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Linked since</dt>
            <dd className="mt-0.5 text-sm text-ink">{fmtDate(link.since)}</dd>
          </div>
        </dl>
      </div>
    </Card>
  );
}
