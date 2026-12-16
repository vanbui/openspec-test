'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ClipboardCheck, Flag, History, Megaphone, Table2, Users } from 'lucide-react';
import { Card, Dot, EmptyState, Page, PageHeader, Section } from '@/components/kit/page';
import { OnThisPage, RailBlock, RecordLayout, RelatedLink } from '@/components/kit/record';
import { AttendanceBadge, JoinButton, Meter, SessionCard, placeText } from '@/components/kit/lms';
import { DataTable, type Column } from '@/components/kit/data-table';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { ModuleTimeline } from '@/components/learn/class-modules';
import { AnnouncementRow } from '@/components/learn/announcements';
import { RollBadge, classForViewer, isTutorOf } from '@/components/learn/shared';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import {
  announcementsFor,
  attendanceOf,
  attendanceRate,
  followUps,
  followUpText,
  isPast,
  liveOrNext,
  markingQueue,
  personById,
  rollState,
  sessionsOfClass,
  subjectLevelOf,
} from '@/lib/domain';
import { fmtDate, fmtDay, fmtShort, keyToIso, plural } from '@/lib/format';
import type { Attendance, Class, DB, Person, Session } from '@/lib/types';

export default function ClassPage() {
  return (
    <RoleOnly roles={['student', 'tutor']}>
      <ClassRecord />
    </RoleOnly>
  );
}

function ClassRecord() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const c = classForViewer(db, me, id);
  usePageTitle(c ? c.name : 'Class');
  if (!c) return <RecordNotFound noun="class" back="/classes" backLabel="All classes" />;
  return isTutorOf(c, me) ? <TutorClass db={db} me={me} c={c} /> : <StudentClass db={db} me={me} c={c} />;
}

const tutorNames = (db: DB, c: Class) =>
  c.tutorIds
    .map((t) => personById(db, t)?.name)
    .filter(Boolean)
    .join(', ') || 'To be confirmed';

function Header({ db, c, actions }: { db: DB; c: Class; actions?: React.ReactNode }) {
  const past = isPast(c);
  return (
    <PageHeader
      crumbs={[{ label: 'Classes', href: '/classes' }, { label: c.name }]}
      eyebrow={`${subjectLevelOf(db, c).name} · ${c.period}`}
      title={c.name}
      description={c.description}
      meta={
        <>
          {past ? (
            <StatusBadge tone="neutral" icon={History}>
              Past term
            </StatusBadge>
          ) : null}
          <span>{c.schedule}</span>
          <Dot />
          <span>{placeText(c)}</span>
          <Dot />
          <span>Tutor: {tutorNames(db, c)}</span>
        </>
      }
      actions={actions}
    />
  );
}

/* ---------- Next session (rail and, below xl, above the content) ---------- */

function NextSession({ db, c, tutor }: { db: DB; c: Class; tutor: boolean }) {
  const headingId = React.useId();
  const past = isPast(c);
  const next = past ? null : liveOrNext(db, [c.id]);
  const r = next && tutor ? rollState(db, next.session) : null;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
        {next?.live ? 'Class now' : 'Next session'}
      </h2>
      {next ? (
        <SessionCard
          s={next.session}
          c={c}
          showDay={!next.live}
          live={next.live}
          headingLevel={3}
          status={r ? <RollBadge r={r} /> : undefined}
          actions={
            r?.kind === 'due' || next.live ? (
              <>
                {r?.kind === 'due' ? (
                  <Button asChild variant="primary" size="sm">
                    <Link href={`/timetable/sessions/${next.session.id}/roll`}>
                      <ClipboardCheck aria-hidden="true" />
                      Take the roll
                    </Link>
                  </Button>
                ) : null}
                {next.live ? <JoinButton c={c} size="sm" variant={tutor ? 'outline' : 'primary'} /> : null}
              </>
            ) : undefined
          }
        />
      ) : (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
          {past ? `This class finished on ${fmtDate(keyToIso(c.end))}.` : 'No more sessions this term.'}
        </p>
      )}
      {!past ? (
        <Link href="/timetable" className="link mt-2 inline-block text-xs">
          Full timetable
        </Link>
      ) : null}
    </section>
  );
}

const ClassFacts = ({ db, c }: { db: DB; c: Class }) => (
  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[0.8125rem]">
    <dt className="text-muted">Schedule</dt>
    <dd className="text-ink">{c.schedule}</dd>
    <dt className="text-muted">Place</dt>
    <dd className="text-ink">{placeText(c)}</dd>
    <dt className="text-muted">Tutor</dt>
    <dd className="text-ink">{tutorNames(db, c)}</dd>
    <dt className="text-muted">Term</dt>
    <dd className="text-ink">{c.period}</dd>
  </dl>
);

/* ---------- Student ---------- */

const studentSections = [
  { id: 'modules', label: 'Modules' },
  { id: 'announcements', label: 'Announcements' },
];

function StudentAttendance({ db, me, c, compact = false }: { db: DB; me: Person; c: Class; compact?: boolean }) {
  const rows = attendanceOf(db, me.id, c.id);
  const rate = attendanceRate(rows);
  const came = rows.filter(({ a }) => a.status === 'PRESENT' || a.status === 'LATE').length;
  return (
    <RailBlock title="Your attendance">
      {rate != null ? (
        <>
          <p className="flex items-baseline gap-2 text-sm text-ink-2">
            <span className="tabular font-serif text-2xl font-medium text-ink">{rate}%</span>
            attended
          </p>
          <Meter value={rate} max={100} tone={rate >= 90 ? 'success' : 'warning'} label={`Attendance in ${c.name}: ${rate}%`} className="mt-2" />
          <p className="mt-2 text-xs text-muted">
            Came to {came} of {plural(rows.length, 'session')} so far
          </p>
          {!compact ? (
            <ul className="mt-3 flex flex-col gap-1.5">
              {rows.slice(0, 3).map(({ a, s }) => (
                <li key={a.id} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-ink-2">{fmtDay(s.start)}</span>
                  <AttendanceBadge a={a} />
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted">No sessions recorded yet.</p>
      )}
      <Link href={`/attendance?class=${c.id}`} className="link mt-3 inline-block text-xs">
        All attendance for this class
      </Link>
    </RailBlock>
  );
}

function ClassAnnouncements({ db, me, c, index }: { db: DB; me: Person; c: Class; index: string }) {
  const list = announcementsFor(db, me).filter((a) => a.classIds.includes(c.id));
  return (
    <Section
      id="announcements"
      index={index}
      title="Announcements"
      actions={
        list.length ? (
          <Link href={`/announcements?class=${c.id}`} className="link text-sm">
            All for this class
          </Link>
        ) : undefined
      }
    >
      {list.length ? (
        <Card>
          <ul>
            {list.slice(0, 5).map((a) => (
              <AnnouncementRow key={a.id} db={db} me={me} a={a} showClasses={false} />
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState icon={Megaphone} title="No announcements for this class" body="News from your tutor and the centre shows up here." />
      )}
    </Section>
  );
}

function StudentClass({ db, me, c }: { db: DB; me: Person; c: Class }) {
  return (
    <Page>
      <Header db={db} c={c} />
      <RecordLayout
        railTop={
          <div className="grid gap-4 md:grid-cols-2">
            <NextSession db={db} c={c} tutor={false} />
            <Card className="p-4">
              <StudentAttendance db={db} me={me} c={c} compact />
            </Card>
          </div>
        }
        rail={
          <>
            <NextSession db={db} c={c} tutor={false} />
            <RailBlock title="Class">
              <ClassFacts db={db} c={c} />
            </RailBlock>
            <StudentAttendance db={db} me={me} c={c} />
            <OnThisPage items={studentSections} />
          </>
        }
      >
        <Section id="modules" index="01" title="Modules" description="Everything for this class, in teaching order, with where you’re up to.">
          <ModuleTimeline db={db} c={c} me={me} view="student" />
        </Section>
        <ClassAnnouncements db={db} me={me} c={c} index="02" />
      </RecordLayout>
    </Page>
  );
}

/* ---------- Tutor ---------- */

const tutorSections = [
  { id: 'modules', label: 'Modules' },
  { id: 'students', label: 'Students' },
  { id: 'announcements', label: 'Announcements' },
];

function OtherRolls({ db, c, skip }: { db: DB; c: Class; skip?: string }) {
  const due = sessionsOfClass(db, c.id).filter((s) => s.id !== skip && rollState(db, s).kind === 'due');
  if (!due.length) return null;
  return (
    <div className="rounded-2xl border border-warning-line bg-warning-bg px-4 py-3">
      <p className="text-sm font-medium text-warning-fg">{plural(due.length, 'earlier roll')} still to take</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {due.map((s: Session) => (
          <li key={s.id}>
            <Link href={`/timetable/sessions/${s.id}/roll`} className="link text-sm">
              {fmtDay(s.start)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

type RosterRow = {
  p: Person;
  rate: number | null;
  last?: Attendance;
  f: ReturnType<typeof followUps>;
};

function Roster({ db, me, c }: { db: DB; me: Person; c: Class }) {
  const rows: RosterRow[] = React.useMemo(
    () =>
      c.studentIds
        .map((sid) => personById(db, sid))
        .filter((p): p is Person => !!p)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) => {
          const att = attendanceOf(db, p.id, c.id);
          return { p, rate: attendanceRate(att), last: att[0]?.a, f: followUps(db, me.id, p.id) };
        }),
    [db, me.id, c],
  );
  const columns: Column<RosterRow>[] = [
    {
      key: 'name',
      header: 'Student',
      card: 'title',
      sort: (r) => r.p.name,
      cell: (r) => (
        <span className="flex items-center gap-2.5">
          <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-paper font-mono text-[0.625rem] text-ink-2">
            {r.p.initials}
          </span>
          <Link href={`/students/${r.p.id}`} className="record-link">
            {r.p.name}
          </Link>
        </span>
      ),
    },
    {
      key: 'rate',
      header: 'Attendance',
      card: 'meta',
      sort: (r) => r.rate ?? -1,
      cell: (r) =>
        r.rate != null ? (
          <span className="flex items-center gap-2">
            <span className="tabular w-9 font-mono text-xs">{r.rate}%</span>
            <Meter value={r.rate} max={100} tone={r.rate >= 90 ? 'success' : 'warning'} label={`${r.p.name}: attendance ${r.rate}%`} className="hidden w-16 md:block" />
          </span>
        ) : (
          <span className="text-xs text-muted">No sessions yet</span>
        ),
    },
    {
      key: 'last',
      header: 'Last session',
      card: 'badge',
      cell: (r) => (r.last ? <AttendanceBadge a={r.last} /> : <span className="text-xs text-muted">Not marked</span>),
    },
    {
      key: 'follow',
      header: 'Follow up',
      card: 'meta',
      sort: (r) => r.f.total,
      cell: (r) =>
        r.f.total ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning-fg">
            <Flag className="size-3.5 shrink-0" aria-hidden="true" />
            {followUpText(r.f)}
          </span>
        ) : (
          <span className="text-xs text-muted">Up to date</span>
        ),
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      rowKey={(r) => r.p.id}
      rowHref={(r) => `/students/${r.p.id}`}
      noun="student"
      caption={`Students in ${c.name}`}
      search={{ placeholder: 'Search students', text: (r) => r.p.name }}
      views={[
        { value: 'all', label: 'All', test: () => true },
        { value: 'follow', label: 'Follow up', test: (r) => r.f.total > 0 },
      ]}
      empty={{ title: 'No students in this class yet', body: 'Students appear here once the centre enrols them.', icon: Users }}
    />
  );
}

function TutorClass({ db, me, c }: { db: DB; me: Person; c: Class }) {
  const queue = markingQueue(db, me.id).filter((x) => x.hw.classId === c.id);
  const toMark = queue.filter((x) => x.state === 'TO_MARK').length;
  const ready = queue.filter((x) => x.state === 'READY').length;
  const next = isPast(c) ? null : liveOrNext(db, [c.id]);
  const gradebook = `/classes/${c.id}/gradebook`;
  return (
    <Page>
      <Header
        db={db}
        c={c}
        actions={
          <Button asChild variant="outline">
            <Link href={gradebook}>
              <Table2 aria-hidden="true" />
              Gradebook
            </Link>
          </Button>
        }
      />
      <RecordLayout
        railTop={
          <div className="flex flex-col gap-3">
            <NextSession db={db} c={c} tutor />
            <OtherRolls db={db} c={c} skip={next?.session.id} />
          </div>
        }
        rail={
          <>
            <NextSession db={db} c={c} tutor />
            <OtherRolls db={db} c={c} skip={next?.session.id} />
            <RailBlock title="At a glance">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[0.8125rem]">
                <dt className="text-muted">Students</dt>
                <dd className="tabular text-ink">{c.studentIds.length}</dd>
                <dt className="text-muted">To mark</dt>
                <dd className="tabular text-ink">{toMark}</dd>
                <dt className="text-muted">Ready to publish</dt>
                <dd className="tabular text-ink">{ready}</dd>
                <dt className="text-muted">Term</dt>
                <dd className="text-ink">
                  {c.period}, ends {fmtShort(keyToIso(c.end))}
                </dd>
              </dl>
            </RailBlock>
            <RailBlock title="Go to">
              <div className="flex flex-col gap-2">
                <RelatedLink href={gradebook} label="Gradebook" meta="Every score for every student" />
                <RelatedLink href={`/marking?class=${c.id}`} label="Marking" meta={toMark ? `${toMark} to mark` : 'All marked'} />
                <RelatedLink href="/timetable" label="Timetable" meta="Sessions and rolls" />
              </div>
            </RailBlock>
            <OnThisPage items={tutorSections} />
          </>
        }
      >
        <Section
          id="modules"
          index="01"
          title="Modules"
          description="Each item with its submissions. Homework opens its submission list; tests have insights and a preview."
        >
          <ModuleTimeline db={db} c={c} me={me} view="tutor" />
        </Section>
        <Section
          id="students"
          index="02"
          title="Students"
          actions={
            <Link href={gradebook} className="link text-sm">
              Open gradebook
            </Link>
          }
          description="Attendance in this class and anything to follow up: missed tests and overdue homework."
        >
          <Roster db={db} me={me} c={c} />
        </Section>
        <ClassAnnouncements db={db} me={me} c={c} index="03" />
      </RecordLayout>
    </Page>
  );
}
