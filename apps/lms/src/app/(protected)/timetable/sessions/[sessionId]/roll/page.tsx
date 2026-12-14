import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { RollForm } from '@/features/timetable/roll-form';
import { changes, place, sessionDateText, timeRange } from '@/features/timetable/timetable-model';
import { getRoll } from '@/features/timetable/timetable-service';

export const dynamic = 'force-dynamic';

/** The roll of one session for a Tutor of its class (SCH-04; UI19-05, UI19-06). Anything else is the uniform 404. */
export default async function RollPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!documentIdSchema.safeParse(sessionId).success) notFound();
  const result = await getRoll(sessionId);
  if (result.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(`/timetable/sessions/${sessionId}/roll`)}`);
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const trail = [{ href: '/timetable', label: 'Timetable' }];
  if (result.status !== 'available') return <section className="grid gap-6"><PageHeader breadcrumb={<Breadcrumb trail={trail} current="Roll" />} title="Roll" headingTabIndex={-1} />
    <UnavailableSection announce="status" message="We couldn't load this roll. Try again." action={<Link className="lms-inline-link" href={`/timetable/sessions/${sessionId}/roll`} prefetch={false}>Retry roll</Link>} /></section>;
  const { session } = result.data;
  const view = changes(session);
  return <section className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader breadcrumb={<Breadcrumb trail={trail} current={session.class.name || 'Roll'} />} title="Roll" headingTabIndex={-1} />
    <div className="grid gap-1">
      <p className="font-medium"><Link className="lms-inline-link" href={`/classes/${session.class.documentId}`}>{session.class.name || 'Class'}</Link></p>
      <p><time dateTime={session.startsAt}>{sessionDateText(session.startsAt)}, {timeRange(session)}</time></p>
      <p className="lms-metadata">{place(session).text}{view.badges.length ? ` · ${view.badges.map(badge => badge.label).join(' · ')}` : ''}</p>
      {result.data.updatedAt && <p className="lms-metadata">Roll last saved <time dateTime={result.data.updatedAt}>{sessionDateText(result.data.updatedAt)}</time></p>}
    </div>
    {result.data.entries.length ? <RollForm initial={result.data} /> : <EmptyState message="No Students in this class yet." />}
  </section>;
}
