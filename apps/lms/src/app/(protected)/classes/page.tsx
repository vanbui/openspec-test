import { Suspense } from 'react';
import { classesAudience, classesDashboardAllowed, classesPagination, getClassesPage, type RouteQuery } from '@/features/classes/classes-service';
import { ClassesContent, ClassesSkeleton } from '@/features/classes/classes-view';
import { PageHeader } from '@/components/page/page-header';

async function Content({ query }: { query: RouteQuery }) {
  async function retry() {
    'use server';
    return <Content query={query} />;
  }
  const result = await getClassesPage(query);
  return <ClassesContent result={result} pagination={classesPagination(result)} retry={retry} dashboardAllowed={await classesDashboardAllowed()} audience={await classesAudience()} />;
}
export default async function ClassesPage({ searchParams }: { searchParams: Promise<RouteQuery> }) {
  const query = await searchParams;
  return <><PageHeader title="My Classes" headingTabIndex={-1} /><Suspense fallback={<ClassesSkeleton />}><Content query={query} /></Suspense></>;
}
