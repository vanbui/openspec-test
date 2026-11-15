import { Suspense } from 'react';
import { classesDashboardAllowed, classesPagination, getClassesPage, type RouteQuery } from '@/features/classes/classes-service';
import { ClassesContent, ClassesSkeleton } from '@/features/classes/classes-view';

async function Content({ query }: { query: RouteQuery }) {
  async function retry() {
    'use server';
    return <Content query={query} />;
  }
  const result = await getClassesPage(query);
  return <ClassesContent result={result} pagination={classesPagination(result)} retry={retry} dashboardAllowed={await classesDashboardAllowed()} />;
}
export default async function ClassesPage({ searchParams }: { searchParams: Promise<RouteQuery> }) {
  const query = await searchParams;
  return <><h1 className="lms-page-title" tabIndex={-1}>My Classes</h1><Suspense fallback={<ClassesSkeleton />}><Content query={query} /></Suspense></>;
}
