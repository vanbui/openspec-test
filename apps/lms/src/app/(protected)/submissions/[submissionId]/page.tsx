import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { StatePanel } from '@/features/shell/state-panel';
import { ExpiredState } from '@/features/shell/states';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { createSubmissionService } from '@/features/writing/submission-service';
import { PageHeader } from '@/components/page/page-header';

/**
 * R5: an old submission link resolves ownership and the admitted homework relation first, then redirects to the one
 * canonical homework page. The destination comes from the reauthorised read, never from the URL or a query label.
 */
export default async function SubmissionPage({ params }: { params: Promise<{ submissionId: string }> }) {
  const { submissionId } = await params;
  const read = await createSubmissionService({ baseUrl: process.env.LMS_API_BASE_URL }).read(submissionId);
  async function retry() { 'use server'; return <SubmissionPage params={Promise.resolve({ submissionId })} />; }
  // QA-06: another Student's writing and a missing one are the same 404, decided before anything streams.
  if (read.status === 'not-found') notFound();
  if (read.status === 'expired') return <ExpiredState message="Your session has ended. Sign in again to continue." action={<Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(`/submissions/${submissionId}`)}`}>Sign in again</Link>} />;
  if (read.status !== 'available') return <section className="grid gap-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/homework', label: 'Homework' }]} current="Your writing" />} title="Your writing" />
    <StatePanel message="We couldn't load homework. Please try again." retry={retry} retryLabel="Retry homework" /></section>;
  redirect(`/homework/${read.data.writing.homeworkId}`);
}
