import { redirect } from 'next/navigation';
import { admitAnalysis } from '@/features/tests/result-view';
/** The old analysis link: admitted first (a refusal is the uniform 404), then the one result page. */
export default async function Page({ params, searchParams }: { params: Promise<{ testId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(await admitAnalysis((await params).testId, await searchParams));
}
