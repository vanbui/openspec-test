import { Suspense } from 'react';
import type { RouteQuery } from '@/features/classes/classes-service';
import { getHomeworkListPage } from '@/features/writing/writing-service';
import { HomeworkListView, WritingSkeleton } from '@/features/writing/writing-view';
import { PageHeader } from '@/components/page/page-header';

async function Content({ query }: { query: RouteQuery }) {
  async function retry() {
    'use server';
    return <Content query={query} />;
  }
  return <HomeworkListView result={await getHomeworkListPage(query)} retry={retry} />;
}
export default async function HomeworkPage({ searchParams }: { searchParams: Promise<RouteQuery> }) {
  return <><PageHeader title="Homework" headingTabIndex={-1} /><Suspense fallback={<WritingSkeleton />}><Content query={await searchParams} /></Suspense></>;
}
