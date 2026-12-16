'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlarmClock, ArrowRight, CalendarX2, ChevronRight, CircleDashed } from 'lucide-react';
import { Card, Dot, EmptyState, Facts, Page, PageHeader, Section } from '@/components/kit/page';
import { NextStep, OnThisPage, RailBlock, RecordLayout } from '@/components/kit/record';
import { RecordNotFound, RoleOnly } from '@/components/kit/gates';
import { AttendanceBadge, ClassDot, ClassLabel, KindChip, Meter } from '@/components/kit/lms';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  attendanceLabel,
  attendanceRate,
  classesOfTutor,
  consentOf,
  consentStatus,
  followUps,
  followUpText,
  gradebookCell,
  gradebookColumns,
  isPast,
  personById,
  rollState,
  type GradebookColumn,
} from '@/lib/domain';
import { fmtDate, fmtDay, fmtRange, fmtShort, plural, TODAY } from '@/lib/format';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { AttendanceStatus, Class, DB, Person } from '@/lib/types';
import { CellBadge } from '@/components/teach/cell-badge';
import { cellBadge, cellHref, kindText, subOf, type Cell } from '@/components/teach/data';

export default function StudentPage() {
  return (
    <RoleOnly roles={['tutor']}>
      <StudentRecord />
    </RoleOnly>
  );
}

function StudentRecord() {
  const { id } = useParams<{ id: string }>();
  const db = useDB();
  const { me } = useSession();
  const p = personById(db, id);
  const shared = classesOfTutor(db, me.id).filter((c) => c.studentIds.includes(id));
  usePageTitle(p && shared.length ? p.name : 'Student');
  if (!p || !p.roles.includes('student') || !shared.length) {
    return <RecordNotFound noun="student" back="/students" backLabel="Back to students" />;
  }
  return <Record db={db} tutorId={me.id} p={p} shared={shared} />;
}

function workHref(col: GradebookColumn, cell: Cell, classId: string) {
  const direct = cellHref(col, cell);
  if (direct) return direct;
  if (col.kind === 'WRITING') return `/classes/${classId}/homework/${col.id}`;
  if (col.kind === 'TEST') return `/tests/${col.id}/insights`;
  return `/classes/${classId}/gradebook?column=${col.id}`;
}

function Record({ db, tutorId, p, shared }: { db: DB; tutorId: string; p: Person; shared: Class[] }) {
  const current = shared.filter((c) => !isPast(c));
  const classIds = new Set(shared.map((c) => c.id));

  /* Work in every shared class, most recent first */
  const work = shared.map((c) => ({
    c,
    items: gradebookColumns(db, c.id)
      .map((col) => {
        const cell = gradebookCell(db, col, p.id);
        return { col, cell, b: cellBadge(db, col, cell), href: workHref(col, cell, c.id) };
      })
      .sort((a, b) => b.col.due.localeCompare(a.col.due)),
  }));
  const toMark = work
    .flatMap((w) => w.items)
    .filter((x) => x.cell.state === 'TO_MARK' || x.cell.state === 'READY');

  /* Attendance: every past session in shared classes, recorded or not */
  const now = TODAY.getTime();
  const sessions = db.sessions
    .filter((s) => classIds.has(s.classId) && s.status === 'SCHEDULED' && new Date(s.start).getTime() < now)
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((s) => ({ s, a: db.attendance.find((x) => x.sessionId === s.id && x.studentId === p.id) }));
  const recorded = sessions.filter((x) => x.a).map((x) => ({ a: x.a! }));
  const rate = attendanceRate(recorded);
  const came = recorded.filter(({ a }) => a.status === 'PRESENT' || a.status === 'LATE').length;
  const tally = (['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as AttendanceStatus[]).map((st) => ({
    st,
    n: recorded.filter(({ a }) => a.status === st).length,
  }));
  const notRecorded = sessions.length - recorded.length;

  const follow = followUps(db, tutorId, p.id);
  const consent = consentStatus(db, p.id, 'AI_MARKING');
  const consentAt = consentOf(db, p.id, 'AI_MARKING')?.history.at(-1)?.at;
  const consentText =
    consent === 'GIVEN' ? `Given ${fmtDate(consentAt)}` : consent === 'WITHDRAWN' ? `Withdrawn ${fmtDate(consentAt)}` : 'Not recorded';

  const facts = [
    {
      label: 'Classes',
      value: (
        <span className="flex flex-col gap-1">
          {shared.map((c) => (
            <ClassLabel key={c.id} c={c} href={`/classes/${c.id}`} />
          ))}
        </span>
      ),
    },
    {
      label: 'Attendance',
      value:
        rate == null ? (
          'No sessions recorded yet'
        ) : (
          <span className="flex flex-col gap-1.5">
            <span>
              <span className="tabular font-mono font-medium">{rate}%</span>
              <span className="text-muted">
                , {came} of {plural(recorded.length, 'session')}
              </span>
            </span>
            <Meter value={rate} max={100} label={`Attendance ${rate}%`} tone={rate < 85 ? 'warning' : 'success'} className="max-w-48" />
          </span>
        ),
    },
    {
      label: 'Follow-up',
      value: follow.total ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-warning-fg">
          <AlarmClock className="size-3.5" aria-hidden="true" />
          {followUpText(follow)}
        </span>
      ) : (
        'Nothing to follow up'
      ),
    },
    {
      label: 'AI-assisted marking',
      value: (
        <span className={consent === 'GIVEN' ? 'text-ink' : 'text-muted'}>
          {consentText}
          {consent !== 'GIVEN' ? <span className="block text-xs">AI suggestions are off for {p.firstName}.</span> : null}
        </span>
      ),
    },
  ];

  const next = toMark[0] ? (
    <NextStep
      title={toMark.length === 1 ? `${toMark[0].col.title} is waiting` : `${toMark.length} pieces of writing are waiting`}
      body={toMark[0].cell.state === 'TO_MARK' ? 'Submitted and not marked yet.' : 'Marked and ready to publish.'}
    >
      <Button asChild variant="primary">
        <Link href={`/marking/${subOf(toMark[0].cell)!.id}`}>
          {toMark[0].cell.state === 'TO_MARK' ? 'Mark it' : 'Review it'}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </NextStep>
  ) : null;

  return (
    <Page>
      <PageHeader
        crumbs={[{ label: 'Students', href: '/students' }, { label: p.name }]}
        eyebrow={[p.yearLevel ? `Year ${p.yearLevel}` : null, p.school].filter(Boolean).join(' · ')}
        title={p.name}
        meta={
          <>
            {current.map((c, i) => (
              <React.Fragment key={c.id}>
                {i ? <Dot /> : null}
                <ClassLabel c={c} href={`/classes/${c.id}`} />
              </React.Fragment>
            ))}
            {follow.total ? (
              <StatusBadge tone="warning" icon={AlarmClock}>
                {followUpText(follow)}
              </StatusBadge>
            ) : null}
          </>
        }
      />

      <RecordLayout
        railTop={
          <div className="flex flex-col gap-4">
            {next}
            <Card className="p-5">
              <Facts items={facts} />
            </Card>
          </div>
        }
        rail={
          <>
            {next}
            <RailBlock title="Summary">
              <Facts items={facts} columns={1} />
            </RailBlock>
            <OnThisPage
              items={[
                { id: 'work', label: 'Work' },
                { id: 'attendance', label: 'Attendance' },
              ]}
            />
          </>
        }
      >
        <Section id="work" index="01" title="Work" description="Every homework and test in your classes, latest first.">
          <div className="flex flex-col gap-6">
            {work.map(({ c, items }) => (
              <div key={c.id}>
                {work.length > 1 ? (
                  <h3 className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                    <ClassDot hue={c.hue} />
                    {c.name}
                  </h3>
                ) : null}
                {items.length ? (
                  <Card>
                    <ul>
                      {items.map(({ col, cell, b, href }) => (
                        <li key={col.id} className="border-b border-line last:border-0">
                          <Link href={href} className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5">
                            <KindChip kind={col.kind === 'WRITING' ? 'homework' : 'test'} />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-ink group-hover:text-accent">{col.title}</span>
                              <span className="mt-0.5 block text-xs text-muted">
                                {kindText[col.kind]} · {col.kind === 'WRITING' ? 'Due' : 'Closes'} {fmtShort(col.due)}
                                {work.length === 1 ? ` · ${c.name}` : ''}
                              </span>
                              <span className="mt-2 flex sm:hidden">
                                <CellBadge b={b} />
                              </span>
                            </span>
                            <span className="hidden shrink-0 sm:flex">
                              <CellBadge b={b} />
                            </span>
                            <ChevronRight
                              className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
                              aria-hidden="true"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Card>
                ) : (
                  <EmptyState title="No homework or tests yet" />
                )}
              </div>
            ))}
          </div>
        </Section>

        <Section
          id="attendance"
          index="02"
          title="Attendance"
          description="Notes are for tutors only. Students and families never see them."
        >
          {sessions.length ? (
            <>
              <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                {tally.map(({ st, n }) => (
                  <span key={st}>
                    {attendanceLabel[st]} <span className="tabular font-mono text-ink">{n}</span>
                  </span>
                ))}
                {notRecorded ? (
                  <span>
                    Not recorded <span className="tabular font-mono text-ink">{notRecorded}</span>
                  </span>
                ) : null}
              </p>
              <Card>
                <ul>
                  {sessions.map(({ s, a }) => {
                    const c = shared.find((x) => x.id === s.classId)!;
                    return (
                      <li key={s.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-line px-4 py-3 last:border-0 sm:px-5">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm text-ink">
                            {fmtDay(s.start)}
                            <span className="text-muted">, {fmtRange(s.start, s.end)}</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                            <ClassDot hue={c.hue} />
                            {c.name}
                            {s.focus ? (
                              <>
                                <Dot />
                                {s.focus}
                              </>
                            ) : null}
                          </span>
                          {a?.note ? (
                            <span className="mt-1.5 block border-l-2 border-line-strong pl-2.5 text-xs text-ink-2">
                              <span className="font-medium">Tutor note:</span> {a.note}
                            </span>
                          ) : null}
                        </span>
                        {a ? (
                          <AttendanceBadge a={a} />
                        ) : (
                          <span className="flex flex-wrap items-center gap-2">
                            <StatusBadge tone="neutral" icon={CircleDashed}>
                              Not recorded
                            </StatusBadge>
                            {rollState(db, s).kind === 'due' ? (
                              <Link href={`/timetable/sessions/${s.id}/roll`} className="link text-xs">
                                Take the roll
                              </Link>
                            ) : null}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </>
          ) : (
            <EmptyState icon={CalendarX2} title="No sessions yet" body={`${p.firstName}’s attendance appears here after the first class.`} />
          )}
        </Section>
      </RecordLayout>
    </Page>
  );
}
