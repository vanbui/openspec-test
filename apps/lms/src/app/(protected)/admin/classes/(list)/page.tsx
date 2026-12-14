import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { ClassesView } from '@/features/admin/classes/class-view';
import { parseClassQuery, classesHref, invalidClassFilters } from '@/features/admin/classes/query';
import { classService, classPermissions, classReferences, ClassFailure } from '@/features/admin/classes/page-data';
export default async function ClassesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const search = await searchParams; if (invalidClassFilters(search)) notFound();
  const query = parseClassQuery(search), path = classesHref(query), result = await classService().list(query);
  if (result.status === 'not-found') notFound();
  if (result.status !== 'available') return <ClassFailure result={result} title="Classes" label="classes" path={path} retry="Retry classes" />;
  const [references, can] = await Promise.all([classReferences(path), classPermissions()]);
  return <><PageHeader title="Classes" /><ClassesView query={query} page={result.data} references={references} can={can} /></>;
}
