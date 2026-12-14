import { ClassMaterials } from '@/features/media/class-materials';
import { classAnnouncementQuerySchema } from '@/features/announcements/announcement-service';
import { ClassAnnouncements } from '@/features/announcements/class-announcements';
import { notFound } from 'next/navigation';
import { classesDashboardAllowed, getClassPage, modulesPagination, type RouteQuery } from '@/features/classes/classes-service';
import { ClassDetailView, ClassUnavailable, ModulesView } from '@/features/classes/class-detail-view';
import { StatePanel, SectionRefusal } from '@/features/shell/state-panel';
import { ClassStudents } from '@/features/tutor/class-students';
import { ClassAttendance, ClassSessions } from '@/features/timetable/class-sections';

async function Content({ classId, query }: { classId: string; query: RouteQuery }) {
  async function retryClass() {
    'use server';
    return <Content classId={classId} query={query} />;
  }
  async function retryModules() {
    'use server';
    const updated = await getClassPage(classId, query);
    if (updated.status === 'not-found') return <ClassUnavailable />;
    if (updated.status === 'refused') return <SectionRefusal dashboardAllowed={await classesDashboardAllowed()} />;
    if (updated.status !== 'available') return <StatePanel message="We couldn’t load your classes. Please try again." retryLabel="Retry classes" retry={retryClass} rateLimited={updated.status === 'rate-limited'} retryAt={updated.status === 'rate-limited' ? updated.retryAt : undefined} />;
    return <ModulesView result={updated.data.modules} pagination={modulesPagination(updated, classId)} retry={retryModules} dashboardAllowed={await classesDashboardAllowed()} />;
  }
  if (!classAnnouncementQuerySchema.safeParse(query).success) return <ClassUnavailable />;
  const { announcementPage, materialPage, ...classQuery } = query;
  const result = await getClassPage(classId, classQuery);
  if (result.status === 'not-found') notFound();
  // QA-06: a class the reader isn't in and a missing class are the same 404.
  if (result.status === 'refused') notFound();
  if (result.status !== 'available') return <StatePanel message="We couldn’t load your classes. Please try again." retryLabel="Retry classes" retry={retryClass} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  // TUT-08/TUT-14: a Tutor of the class also gets its Students, announcements and materials (each read is Strapi's to admit).
  return <ClassDetailView announcements={<><ClassSessions classId={classId} />{result.data.studentContent ? <ClassAttendance classId={classId} /> : null}{result.data.studentContent ? null : <ClassStudents classId={classId} />}<ClassAnnouncements classId={classId} page={announcementPage} /><ClassMaterials classId={classId} page={typeof materialPage === 'string' ? materialPage : undefined} /></>} model={result.data} pagination={modulesPagination(result, classId)} retry={retryModules} dashboardAllowed={await classesDashboardAllowed()} />;
}
export default async function ClassPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<RouteQuery> }) {
  const { classId } = await params;
  return <Content classId={classId} query={await searchParams} />;
}
