import Link from 'next/link';
import { addDays, centreDate } from '@/features/classes/class-schedule';
import { AttendanceList } from './attendance-list';
import { SessionList } from './session-list';
import { rollTargets } from './timetable-roles';
import { getOwnAttendance, getSessions } from './timetable-service';

/** Class page "Sessions" (UI19-08): the next three sessions of this class from today; nothing when the read doesn't apply. */
export async function ClassSessions({ classId }: { classId: string }) {
  const now = new Date(), today = centreDate(now);
  const result = await getSessions(today, addDays(today, 41), classId);
  if (result.status !== 'available' || !result.data.length) return null;
  const rows = result.data.filter(row => Date.parse(row.endsAt) >= now.getTime()).slice(0, 3);
  if (!rows.length) return null;
  return <section aria-labelledby="class-sessions-title" className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-baseline justify-between gap-4"><h2 id="class-sessions-title" className="lms-section-title">Sessions</h2>
      <Link className="lms-inline-link" href="/timetable">Full timetable</Link></div>
    <SessionList rows={rows} now={now} label="Upcoming sessions" rollFor={await rollTargets(`/classes/${classId}`)} />
  </section>;
}

/** Class page "Your attendance" for a Student of the class (UI19-08). */
export async function ClassAttendance({ classId }: { classId: string }) {
  const result = await getOwnAttendance(1, classId);
  if (result.status !== 'available') return null;
  const { counts } = result.data.meta;
  const recorded = counts.present + counts.late + counts.absent + counts.excused;
  return <section aria-labelledby="class-attendance-title" className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-baseline justify-between gap-4"><h2 id="class-attendance-title" className="lms-section-title">Your attendance</h2>
      <Link className="lms-inline-link" href={`/attendance?classId=${classId}`}>All attendance</Link></div>
    {recorded ? <>
      <p>Attended {counts.present + counts.late} of {recorded} sessions</p>
      <AttendanceList rows={result.data.data.slice(0, 5)} label="Recent attendance" showClass={false} />
    </> : <p>No attendance recorded yet.</p>}
  </section>;
}
