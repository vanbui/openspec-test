import { Suspense } from 'react';
import type { RouteQuery } from '@/features/classes/classes-service';
import { getHomeworkListPage } from '@/features/writing/writing-service';
import { HomeworkListView, WritingSkeleton } from '@/features/writing/writing-view';

async function Content({ query }: { query: RouteQuery }) {
  async function retry() {
    'use server';
    return <Content query={query} />;
  }
  return <HomeworkListView result={await getHomeworkListPage(query)} retry={retry} />;
}
export default async function HomeworkPage({ searchParams }: { searchParams: Promise<RouteQuery> }) {
  return <><h1 className="lms-page-title" tabIndex={-1}>Homework</h1><Suspense fallback={<WritingSkeleton />}><Content query={await searchParams} /></Suspense></>;
}
