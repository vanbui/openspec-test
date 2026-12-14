import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { ClassForm } from '@/features/admin/classes/class-form';
import { classesReturn, classHref } from '@/features/admin/classes/query';
import { classService, classPermissions, classReferences, ClassFailure } from '@/features/admin/classes/page-data';
export default async function EditClassPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ classId }, search] = await Promise.all([params, searchParams]), back = classesReturn(search.return), path = classHref(classId, back, '/edit');
  const result = await classService().detail(classId); if (result.status === 'not-found') notFound();
  if (result.status !== 'available') return <ClassFailure result={result} title="Edit class" label="class form" path={path} retry="Retry class form" />;
  const can = await classPermissions(); if (!can.update) return <ClassFailure result={{ status: 'refused' }} title="Edit class" label="class form" path={path} retry="Retry class form" />;
  return <><PageHeader title="Edit class" /><ClassForm detailAllowed={can.detail} row={result.data} back={back} references={await classReferences(path)} /></>;
}
