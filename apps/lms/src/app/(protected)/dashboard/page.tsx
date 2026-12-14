import { Suspense, type ReactNode } from 'react';
import { getAdminQueue, getDashboard, getNews, getStudentWork, getToMark, type DashboardModel } from '@/features/dashboard/dashboard-service';
import { AdminQueueView } from '@/features/admin/enrolments/home-view';
import { LoadingState } from '@/features/shell/states';
import { CameBackView, DashboardClasses, DashboardSkeleton, DashboardView, DueThisWeekView, FollowUpView, NewsView, NextClassView, TimetableChangesView, TodayView, ToMarkView } from '@/features/dashboard/dashboard-view';
import { addDays, centreDate } from '@/features/classes/class-schedule';
import { rollTargets } from '@/features/timetable/timetable-roles';
import { getSessions } from '@/features/timetable/timetable-service';
import { SectionRefusal, StatePanel } from '@/features/shell/state-panel';
import { getTutorRosters } from '@/features/tutor/roster-service';
import { selectResults } from '@/features/work/results-model';
import { AccessRecovery } from '../error';
import { getChildResults, getChildSessions, getChildWork, getChildren } from '@/features/family/family-service';
import { ChildCards } from '@/features/family/family-view';
import { familyCardLines } from '@/features/family/family-model';

async function retryClasses() {
  'use server';
  const result = await getDashboard();
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={false} />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t check your LMS access. Please try again." retryLabel="Retry access" retry={retryClasses} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  return <DashboardClasses result={result.data.classes} retry={retryClasses} />;
}

/** Each Home section streams and fails on its own, so no item type waits for or hides another (P18-08, P18-16). */
function Streamed({ label, children }: { label: string; children: ReactNode }) {
  return <Suspense fallback={<LoadingState label={label} rows={1} />}>{children}</Suspense>;
}
async function StudentWork({ part }: { part: 'due' | 'came-back' }) {
  const inventory = await getStudentWork();
  const now = new Date();
  return part === 'due' ? <DueThisWeekView inventory={inventory} now={now} /> : <CameBackView inventory={inventory} results={inventory ? selectResults(inventory, now) : []} now={now} />;
}
async function News() { return <NewsView model={await getNews()} />; }
async function Marking() { return <ToMarkView model={await getToMark()} />; }
async function FollowUp() { return <FollowUpView rosters={await getTutorRosters()} now={new Date()} />; }
/** The classes the caller tutors, from the gradebooks Strapi admits; undefined when that read does not apply. */
async function teachingClasses(): Promise<Set<string> | undefined> {
  const rosters = await getTutorRosters();
  return rosters.applicable ? new Set(rosters.rosters.map(roster => `/classes/${roster.classId}`)) : undefined;
}
/** Dated sessions from today for 42 days (P19-12); undefined when the read doesn't apply or fails, so Homes fall back. */
async function upcomingSessions() {
  const today = centreDate(new Date());
  const result = await getSessions(today, addDays(today, 41));
  return result.status === 'available' ? result.data : undefined;
}
async function Today({ classes }: { classes: DashboardModel['classes'] }) {
  return <TodayView classes={classes} now={new Date()} teaching={await teachingClasses()} sessions={await upcomingSessions()} rollFor={await rollTargets('/dashboard')} />;
}
async function NextClass({ classes, tutor }: { classes: DashboardModel['classes']; tutor: boolean }) {
  return <NextClassView classes={classes} now={new Date()} teaching={tutor ? await teachingClasses() : undefined} sessions={await upcomingSessions()} />;
}
/** UI20-02: each linked child's next session, work due this week and latest published result. */
async function Family() {
  const children = await getChildren();
  if (children.status !== 'available') return <StatePanel message="We couldn't load your children. Please try again." retryLabel="Retry" retry={retryClasses} />;
  const now = new Date(), today = centreDate(now);
  const lines = Object.fromEntries(await Promise.all(children.data.map(async child => {
    const [sessions, work, results] = await Promise.all([getChildSessions(child.documentId, today, addDays(today, 13)), getChildWork(child.documentId), getChildResults(child.documentId, 1)]);
    return [child.documentId, familyCardLines(sessions.status === 'available' ? sessions.data : undefined, work.status === 'available' ? work.data : undefined,
      results.status === 'available' ? results.data.data : undefined, now)] as const;
  })));
  return <section aria-labelledby="home-children" className="grid min-w-0 gap-3"><h2 id="home-children" className="lms-section-title">Your children</h2>
    <ChildCards family={children.data} lines={lines} /></section>;
}
async function AdminQueue({ kind }: { kind: 'pending' | 'contact' }) { return <AdminQueueView kind={kind} model={await getAdminQueue(kind)} />; }
async function Changes() { return <TimetableChangesView sessions={await upcomingSessions()} now={new Date()} />; }

async function DashboardContent() {
  const result = await getDashboard();
  if (result.status !== 'available') return <AccessRecovery refused={result.status === 'refused'} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  const { role, classes } = result.data;
  // A person with both roles sees the Tutor's day first, then their own week (the union rule, P18-05).
  // Student sections stream only for an enrolled Student, so no one hears a loading state for nothing (WR-06).
  return <DashboardView model={result.data} retry={retryClasses} sections={<>
    {/* UI21-02: Admin work precedes the person's other sections; each queue streams and fails on its own. */}
    {role.admin && <Streamed label="pending enrolments"><AdminQueue kind="pending" /></Streamed>}
    {role.admin && <Streamed label="family contact"><AdminQueue kind="contact" /></Streamed>}
    {role.parent && <Streamed label="your children"><Family /></Streamed>}
    {role.tutor && <Streamed label="today’s classes"><Today classes={classes} /></Streamed>}
    {role.tutor && <Streamed label="timetable changes"><Changes /></Streamed>}
    {role.tutor && <Streamed label="marking counts"><Marking /></Streamed>}
    {role.tutor && <Streamed label="Students to follow up"><FollowUp /></Streamed>}
    {role.student && <Streamed label="next class"><NextClass classes={classes} tutor={role.tutor} /></Streamed>}
    {role.student && !role.tutor && <Streamed label="timetable changes"><Changes /></Streamed>}
    {role.student && <Streamed label="work due this week"><StudentWork part="due" /></Streamed>}
    {role.student && <Streamed label="results"><StudentWork part="came-back" /></Streamed>}
    {role.student && <Streamed label="news"><News /></Streamed>}
  </>} />;
}

export default function DashboardPage() {
  return <Suspense fallback={<DashboardSkeleton />}><DashboardContent /></Suspense>;
}
