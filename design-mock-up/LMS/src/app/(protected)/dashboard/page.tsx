'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, Megaphone, UserRound } from 'lucide-react';
import { Card, Dot, EmptyState, Page, PageHeader, Section } from '@/components/kit/page';
import { DotField } from '@/components/kit/dot-field';
import { ClassDot, JoinButton, Meter, SessionCard } from '@/components/kit/lms';
import { ChildCard } from '@/components/home/child-card';
import { NowBand } from '@/components/home/now-band';
import { CameBackPanel, NewsList, NewsPanel, PracticePanel } from '@/components/home/panels';
import { WeekRunway } from '@/components/home/runway';
import { cameBack, weekPlan, weekRangeText } from '@/components/home/week';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { useDB, useSession } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import {
  announcementsFor,
  childrenOf,
  classById,
  classesOfTutor,
  followUps,
  followUpText,
  isEnrolled,
  isLive,
  isPast,
  liveOrNext,
  markingQueue,
  practiceDue,
  rollLabel,
  rollState,
  sessionsFor,
} from '@/lib/domain';
import { dayKey, fmtDay, fmtShort, fmtWeekdayShort, plural, TODAY, TODAY_KEY } from '@/lib/format';
import type { DB, Person } from '@/lib/types';

const greeting = () => {
  const h = Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hour12: false, timeZone: 'Australia/Sydney' }).format(TODAY));
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

const eyebrow = `${fmtDay(TODAY.toISOString())} · Term 4, week 8`;

export default function HomePage() {
  const db = useDB();
  const { me, isTutor, isParent } = useSession();
  usePageTitle('Home');
  if (isTutor) return <TutorHome db={db} me={me} />;
  if (isParent) return <ParentHome db={db} me={me} />;
  if (!isEnrolled(db, me.id)) return <NewHome me={me} />;
  return <StudentHome db={db} me={me} />;
}

/* ---------- Student: Home is "Today" ---------- */

function StudentHome({ db, me }: { db: DB; me: Person }) {
  const plan = weekPlan(db, me.id);
  const next = liveOrNext(
    db,
    plan.classes.map((c) => c.id),
  );
  const back = cameBack(plan.work, 7);
  const practice = practiceDue(db, me.id);
  const news = announcementsFor(db, me);
  const lastDay = plan.days[plan.days.length - 1].iso;

  return (
    <Page>
      <NowBand db={db} next={next} eyebrow={eyebrow} greeting={`${greeting()}, ${me.firstName}`} />

      <section aria-labelledby="week-title" className="mt-8 lg:mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 items-baseline gap-3">
            <h2 id="week-title" className="font-serif text-xl font-medium tracking-tight text-ink">
              This week
            </h2>
            <span className="tabular whitespace-nowrap font-mono text-xs text-muted">{weekRangeText(plan.days)}</span>
            <span aria-hidden="true" className="rule-draw mb-1.5 hidden h-px min-w-6 flex-1 bg-line sm:block" />
          </div>
          <Link href="/todo" className="link inline-block text-sm max-md:-my-3 max-md:py-3">
            All to do
          </Link>
        </div>
        <WeekRunway plan={plan} />
        {plan.later.length ? (
          <p className="mt-3 text-sm text-muted">
            {plural(plan.later.length, 'more item')} due after {fmtWeekdayShort(lastDay)} {fmtShort(lastDay)}, in{' '}
            <Link href="/todo" className="link inline-block max-md:-my-3 max-md:py-3">
              To do
            </Link>
            .
          </p>
        ) : null}
      </section>

      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:mt-10 xl:grid-cols-3 xl:gap-6">
        <CameBackPanel items={back} classes={plan.classes} />
        <PracticePanel db={db} due={practice} studentId={me.id} />
        <NewsPanel items={news} me={me} />
      </div>
    </Page>
  );
}

function News({ items, me }: { items: ReturnType<typeof announcementsFor>; me: Person }) {
  return (
    <section aria-labelledby="news-title">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="news-title" className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
          News
        </h2>
        <Link href="/announcements" className="link text-xs">
          All announcements
        </Link>
      </div>
      {items.length ? (
        <Card>
          <NewsList items={items} me={me} />
        </Card>
      ) : (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">No news this week.</p>
      )}
    </section>
  );
}

/* ---------- Tutor ---------- */

function TutorHome({ db, me }: { db: DB; me: Person }) {
  const classes = classesOfTutor(db, me.id).filter((c) => !isPast(c));
  const all = sessionsFor(
    db,
    classes.map((c) => c.id),
  );
  const today = all.filter((s) => dayKey(s.start) === TODAY_KEY);
  const otherRolls = all.filter((s) => dayKey(s.start) !== TODAY_KEY && rollState(db, s).kind === 'due');
  const queue = markingQueue(db, me.id);
  const toMark = queue.filter((x) => x.state === 'TO_MARK').sort((a, b) => a.sub.submittedAt!.localeCompare(b.sub.submittedAt!));
  const ready = queue.filter((x) => x.state === 'READY');
  const byClass = classes
    .map((c) => ({
      c,
      toMark: toMark.filter((x) => x.hw.classId === c.id).length,
      ready: ready.filter((x) => x.hw.classId === c.id).length,
    }))
    .filter((x) => x.toMark || x.ready);
  const students = [...new Set(classes.flatMap((c) => c.studentIds))]
    .map((id) => ({ p: db.people.find((x) => x.id === id)!, f: followUps(db, me.id, id) }))
    .filter((x) => x.f.total)
    .sort((a, b) => b.f.total - a.f.total || a.p.name.localeCompare(b.p.name));
  const news = announcementsFor(db, me).slice(0, 3);

  return (
    <Page>
      <PageHeader eyebrow={eyebrow} title={`${greeting()}, ${me.firstName}`} />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-12 2xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-10">
          <Section
            index="01"
            title="Today"
            actions={
              <Link href="/timetable" className="link text-sm">
                Timetable
              </Link>
            }
          >
            {today.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {today.map((s) => {
                  const c = classById(db, s.classId)!;
                  const r = rollState(db, s);
                  return (
                    <li key={s.id}>
                      <SessionCard
                        s={s}
                        c={c}
                        live={isLive(s)}
                        status={<RollBadge r={r} />}
                        actions={
                          <>
                            {r.kind === 'due' ? (
                              <Button asChild variant="primary" size="sm">
                                <Link href={`/timetable/sessions/${s.id}/roll`}>
                                  <ClipboardCheck aria-hidden="true" />
                                  Take the roll
                                </Link>
                              </Button>
                            ) : null}
                            {isLive(s) ? <JoinButton c={c} size="sm" variant="outline" /> : null}
                            <Button asChild variant="outline" size="sm">
                              <Link href={`/classes/${c.id}`}>Class page</Link>
                            </Button>
                          </>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={CalendarDays} title="No classes today" />
            )}
            {otherRolls.length ? (
              <div className="mt-4 rounded-2xl border border-warning-line bg-warning-bg px-4 py-3">
                <p className="text-sm font-medium text-warning-fg">
                  {plural(otherRolls.length, 'roll')} still to take from earlier this fortnight
                </p>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {otherRolls.map((s) => (
                    <li key={s.id}>
                      <Link href={`/timetable/sessions/${s.id}/roll`} className="link text-sm">
                        {classById(db, s.classId)!.name}, {fmtDay(s.start)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Section>

          <Section
            index="02"
            title="Marking"
            actions={
              <Link href="/marking" className="link text-sm">
                Marking queue
              </Link>
            }
          >
            {byClass.length ? (
              <Card className="p-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <p className="text-sm text-ink-2">
                    <span className="font-serif text-3xl font-medium tracking-tight text-ink">{toMark.length}</span>{' '}
                    to mark
                    {ready.length ? (
                      <>
                        <Dot className="mx-2" />
                        {ready.length} ready to publish
                      </>
                    ) : null}
                  </p>
                  {toMark[0] ? (
                    <Button asChild variant="primary">
                      <Link href={`/marking/${toMark[0].sub.id}`}>
                        Mark the oldest
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : null}
                </div>
                <ul className="mt-5 flex flex-col gap-3">
                  {byClass.map(({ c, toMark: n, ready: r }) => (
                    <li key={c.id}>
                      <Link href={`/marking?class=${c.id}`} className="group block">
                        <span className="flex items-center justify-between gap-3 text-sm">
                          <span className="inline-flex items-center gap-1.5 text-ink group-hover:text-accent">
                            <ClassDot hue={c.hue} />
                            {c.name}
                          </span>
                          <span className="tabular font-mono text-xs text-muted">
                            {n} to mark{r ? ` · ${r} ready` : ''}
                          </span>
                        </span>
                        <Meter
                          className="mt-1.5"
                          value={r}
                          max={n + r}
                          label={`${c.name}: ${r} of ${n + r} marked`}
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <EmptyState icon={CheckCircle2} title="All marked" body="New submissions land here as students submit." />
            )}
          </Section>

          <Section
            index="03"
            title="Follow up"
            description="Missed tests and overdue homework this term."
            actions={
              <Link href="/students" className="link text-sm">
                Students
              </Link>
            }
          >
            {students.length ? (
              <Card>
                <ul>
                  {students.slice(0, 6).map(({ p, f }) => (
                    <li key={p.id} className="border-b border-line last:border-0">
                      <Link href={`/students/${p.id}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover sm:px-5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-paper font-mono text-[0.6875rem] text-ink-2">
                          {p.initials}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-ink group-hover:text-accent">{p.name}</span>
                          <span className="block text-xs text-muted">{followUpText(f)}</span>
                        </span>
                        <ArrowRight className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <EmptyState icon={CheckCircle2} title="Everyone is up to date" />
            )}
          </Section>
        </div>
        <aside aria-label="News" className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20 xl:self-start">
          <News items={news} me={me} />
          <Card className="p-5">
            <h2 className="font-serif text-lg font-medium tracking-tight text-ink">Your classes</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {classes.map((c) => (
                <li key={c.id}>
                  <Link href={`/classes/${c.id}`} className="group flex items-center justify-between gap-3 text-sm">
                    <span className="inline-flex items-center gap-1.5 text-ink-2 group-hover:text-accent">
                      <ClassDot hue={c.hue} />
                      {c.name}
                    </span>
                    <span className="text-xs text-muted">{plural(c.studentIds.length, 'student')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </Page>
  );
}

function RollBadge({ r }: { r: ReturnType<typeof rollState> }) {
  const tone = r.kind === 'due' ? 'warning' : r.kind === 'done' ? 'success' : 'neutral';
  return <StatusBadge tone={tone} icon={r.kind === 'done' ? CheckCircle2 : ClipboardCheck}>{rollLabel(r)}</StatusBadge>;
}

/* ---------- Parent: a headline per child ---------- */

function ParentHome({ db, me }: { db: DB; me: Person }) {
  const kids = childrenOf(db, me.id);
  return (
    <Page>
      <PageHeader eyebrow={eyebrow} title={`${greeting()}, ${me.firstName}`} />
      {kids.length ? (
        <ul className="grid grid-cols-1 gap-6 min-[86rem]:grid-cols-2">
          {kids.map(({ child }) => (
            <li key={child.id} className="min-w-0">
              <ChildCard db={db} child={child} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={UserRound} title="No children linked yet" body="The front desk links your children to your account once their enrolment is approved." />
      )}
    </Page>
  );
}

/* ---------- New student (no classes) ---------- */

function NewHome({ me }: { me: Person }) {
  return (
    <Page>
      <PageHeader eyebrow={eyebrow} title={`Welcome, ${me.firstName}`} />
      <EmptyState
        icon={BookOpen}
        title="You’re not in a class yet"
        body="Your learning centre adds you to classes once your enrolment is approved. Your timetable, work and results will appear here."
        texture={<DotField variant="quiet" />}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="primary">
              <Link href="/profile">
                <UserRound aria-hidden="true" />
                Check your details
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/classes">
                <BookOpen aria-hidden="true" />
                Classes
              </Link>
            </Button>
          </div>
        }
        className="py-16"
      />
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {[
          { icon: CalendarDays, t: 'Your timetable', b: 'Every class for the week, with changes marked.' },
          { icon: ClipboardCheck, t: 'Homework and tests', b: 'What is due, in one list, most urgent first.' },
          { icon: Megaphone, t: 'News from the centre', b: 'Announcements from your tutors and the front desk.' },
        ].map(({ icon: Icon, t, b }) => (
          <Card key={t} className="p-5">
            <Icon className="size-4 text-muted" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-medium text-ink">{t}</h2>
            <p className="mt-1 text-sm text-muted">{b}</p>
          </Card>
        ))}
      </div>
    </Page>
  );
}
