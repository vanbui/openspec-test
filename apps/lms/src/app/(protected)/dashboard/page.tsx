import { Suspense } from 'react';
import { getDashboard, getNextUp, getToMark } from '@/features/dashboard/dashboard-service';
import { LoadingState } from '@/features/shell/states';
import { DashboardClasses, DashboardSkeleton, DashboardView, NextUpView, ToMarkView } from '@/features/dashboard/dashboard-view';
import { SectionRefusal, StatePanel } from '@/features/shell/state-panel';
import { AccessRecovery } from '../error';

async function retryClasses() {
  'use server';
  const result = await getDashboard();
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={false} />;
  if (result.status !== 'available') return <StatePanel message="We couldn’t check your LMS access. Please try again." retryLabel="Retry access" retry={retryClasses} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  return <DashboardClasses result={result.data.classes} retry={retryClasses} />;
}

async function DashboardContent() {
  const result = await getDashboard();
  if (result.status !== 'available') return <AccessRecovery refused={result.status === 'refused'} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
  return <DashboardView model={result.data} retry={retryClasses}
    toMark={<Suspense fallback={<LoadingState label="marking counts" rows={1} />}><ToMarkContent /></Suspense>}
    nextUp={<Suspense fallback={<LoadingState label="next up" rows={2} />}><NextUpContent /></Suspense>} />;
}
async function NextUpContent() { return <NextUpView model={await getNextUp()} />; }
async function ToMarkContent() { return <ToMarkView model={await getToMark()} />; }

export default function DashboardPage() {
  return <Suspense fallback={<DashboardSkeleton />}><DashboardContent /></Suspense>;
}
