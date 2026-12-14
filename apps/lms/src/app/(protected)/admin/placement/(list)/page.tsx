import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { getPlacementPage } from '@/features/admin/placement/page-data';
import { parsePlacementSearch } from '@/features/admin/placement/schema';
import { PlacementView } from '@/features/admin/placement/placement-view';
export default async function PlacementPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const parsed = parsePlacementSearch(await searchParams); if (!parsed) notFound();
  const model = await getPlacementPage(parsed.query, parsed.testPage);
  if (model.assignments.status === 'not-found' || model.enrolment?.status === 'not-found' || model.tests?.status === 'not-found') notFound();
  return <><PageHeader title={model.assignments.status === 'refused' ? 'Access unavailable' : 'Placement'} /><PlacementView model={model} {...parsed} /></>;
}
