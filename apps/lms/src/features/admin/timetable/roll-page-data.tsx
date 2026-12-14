import 'server-only';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { currentSession } from '@/lib/auth/session-adapter';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability } from '@/features/access/route-registry';
import { changes, place, sessionDateText, timeRange, weekStart } from '@/features/timetable/timetable-model';
import { centreDate } from '@/features/classes/class-schedule';
import { ClassFailure, checkClassSession } from '../classes/page-data';
import { createPeopleService } from '../people/service';
import { createAdminTimetableService } from './service';
import { rollCapability, timetableHref } from './schema';
import { AdminRollForm } from './roll-form';
/** Identify known own attendance by an exact admitted email match, never by a display name.
 * Missing People grants leave identity unknown; Strapi still enforces self refusal on every write. */
export async function knownRollSelfId() {
  const session = await currentSession();
  if (!session?.email || session.email.length > 120) return undefined;
  const people = await createPeopleService({ baseUrl: process.env.LMS_API_BASE_URL }).list({ q: session.email, page: 1, pageSize: 100 });
  if (people.status !== 'available') return undefined;
  const matching = people.data.data.filter(person => person.email.toLowerCase() === session.email!.toLowerCase());
  return matching.length === 1 ? matching[0].documentId : undefined;
}
export async function AdminRollPageData({ sessionId }: { sessionId: string }) {
  const path = `/admin/timetable/sessions/${sessionId}/roll`;
  const result = await createAdminTimetableService({ baseUrl: process.env.LMS_API_BASE_URL }).roll(sessionId);
  checkClassSession(result.status, path);
  if (result.status === 'not-found') notFound();
  if (result.status !== 'available') return <ClassFailure result={result} title="Correct roll" path={path} label="session roll" retry="Retry session roll" />;
  const [access, selfId] = await Promise.all([getShellAccess(), knownRollSelfId()]);
  checkClassSession(access.status, path);
  const { session } = result.data;
  const view = changes(session);
  return <section className="grid min-w-0 gap-6 wrap-anywhere"><PageHeader title="Correct roll" headingTabIndex={-1} />
    <Link className="lms-inline-link" href={timetableHref({ week: weekStart(centreDate(new Date(session.startsAt))), classId: session.class.documentId })}>Back to class timetable</Link>
    <div className="grid gap-2"><h2 className="lms-section-title">{session.class.name}</h2>{session.class.subjectLevelName && <p>{session.class.subjectLevelName}</p>}
      <p><time dateTime={session.startsAt}>{sessionDateText(session.startsAt)}, {timeRange(session)}</time> · Australia/Sydney</p><p>{place(session).text}</p>
      <p>{session.status === 'CANCELLED' ? 'Cancelled' : 'Scheduled'} · {session.kind === 'MAKE_UP' ? 'Make-up' : 'Regular'}</p>
      {view.lines.map(line => <p key={line}>{line}</p>)}
      <p className="lms-metadata">{result.data.updatedAt ? `Roll last saved: ${sessionDateText(result.data.updatedAt)}` : 'This roll has not been saved.'}</p>
    </div>
    <AdminRollForm initial={result.data} selfId={selfId} canCorrect={access.status === 'available' && hasCapability(access.access, rollCapability('correct'))} />
  </section>;
}
