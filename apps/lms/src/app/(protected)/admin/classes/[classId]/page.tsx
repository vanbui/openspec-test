import { TutorForm } from '@/features/admin/classes/tutor-form';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { ClassView } from '@/features/admin/classes/class-view';
import { classesReturn, classHref } from '@/features/admin/classes/query';
import { classService, classPermissions, classJobPermissions, ClassFailure } from '@/features/admin/classes/page-data';
export default async function ClassPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ classId }, search] = await Promise.all([params, searchParams]), back = classesReturn(search.return), path = classHref(classId, back);
  const result = await classService().detail(classId); if (result.status === 'not-found') notFound();
  if (result.status !== 'available') return <ClassFailure result={result} title="Class" label="class" path={path} retry="Retry class" />;
  const jobs = await classJobPermissions();
  return <><PageHeader title={result.data.className} /><ClassView row={result.data} back={back} can={await classPermissions()} roster={jobs.roster} />{jobs.tutors && <TutorForm row={result.data} selfName={jobs.selfName} selfEmail={jobs.selfEmail} canPeople={jobs.people} />}</>;
}
