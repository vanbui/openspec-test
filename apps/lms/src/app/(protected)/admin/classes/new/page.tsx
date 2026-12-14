import { PageHeader } from '@/components/page/page-header';
import { ClassForm } from '@/features/admin/classes/class-form';
import { classesReturn, classHref } from '@/features/admin/classes/query';
import { classPermissions, classReferences, ClassFailure } from '@/features/admin/classes/page-data';
export default async function NewClassPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const back = classesReturn((await searchParams).return), path = classHref('new', back), can = await classPermissions(path);
  if (!can.create) return <ClassFailure result={{ status: 'refused' }} title="Create class" label="class form" path={path} retry="Retry class form" />;
  return <><PageHeader title="Create class" /><ClassForm detailAllowed={can.detail} back={back} references={await classReferences(path)} /></>;
}
