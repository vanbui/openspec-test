import type { Metadata } from 'next';
import { createExamService } from '@/features/exam/exam-service';
import { invalidExamMessage } from '@/features/exam/exam-schema';
import { ExamIntro } from '@/features/exam/exam-intro';
import { startExam } from '@/features/exam/actions';
import { examPlayer } from '@/features/exam/player-content';
import { introMetadata } from '@/features/tests/test-schema';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Online test', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function ExamPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await params;
  const query = await searchParams;
  const result = Object.keys(query).length ? undefined : await createExamService(token, { baseUrl: process.env.LMS_API_BASE_URL }).session();
  const body = !result || result.status !== 'available' ? <h1 className="lms-page-title">{invalidExamMessage}</h1>
    : result.data.admission ? examPlayer(token, result.data.admission)
    : <ExamIntro startAction={startExam.bind(null, token)}><h1 className="lms-page-title">{result.data.session.test.title || 'Online test'}</h1><p>Once you start, time continues even if you leave or reload this page.</p><dl className="grid gap-4 sm:grid-cols-2">{introMetadata(result.data.session.test).map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{value}</dd></div>)}</dl></ExamIntro>;
  return <main id="main-content" className="mx-auto min-h-screen w-full max-w-5xl space-y-6 bg-background p-4 text-foreground wrap-anywhere md:p-8">{body}</main>;
}
