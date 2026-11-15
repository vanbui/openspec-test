import { TestResultPage } from '@/features/tests/result-view';
export default async function Page({ params, searchParams }: { params: Promise<{ testId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <TestResultPage testId={(await params).testId} query={await searchParams} analysis />;
}
