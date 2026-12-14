import { notFound } from 'next/navigation';
import { AdminWeek } from '@/features/admin/timetable/page-data';
import { parseTimetableQuery } from '@/features/admin/timetable/schema';
// No ancestor loading boundary here: invalid week/filter and missing targets retain document 404s.
export default async function AdminTimetablePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const parsed = parseTimetableQuery(await searchParams); if (!parsed) notFound();
  const { week, classId, campusId } = parsed;
  return await AdminWeek({ query: { week, ...(classId ? { classId } : {}), ...(campusId ? { campusId } : {}) } });
}
