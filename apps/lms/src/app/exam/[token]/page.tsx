import type { Metadata } from 'next';
import { createExamService } from '@/features/exam/exam-service';
import { examIntroMetadata, examTimedIntro, examTokenSchema, examUntimedIntro } from '@/features/exam/exam-schema';
import { ExamLinkState } from '@/features/exam/exam-link-state';
import { ExamIntro } from '@/features/exam/exam-intro';
import { ExamRetry } from '@/features/exam/exam-retry';
import { requestClientAddress } from '@/lib/api/client-address';
import { startExam } from '@/features/exam/actions';
import { examPlayer } from '@/features/exam/player-content';
import { PageHeader } from '@/components/page/page-header';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Online test', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function ExamPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await params;
  const query = await searchParams;
  // P10-15: a malformed token, or one with extra query input, is not valid and is never sent to Strapi.
  if (Object.keys(query).length || !examTokenSchema.safeParse(token).success) return <ExamLinkState kind="not-valid" />;
  const result = await createExamService(token, { baseUrl: process.env.LMS_API_BASE_URL, clientAddress: await requestClientAddress() }).session();
  const body = (result.status === 'rate-limited' || result.status === 'unavailable') ? <ExamRetry />
    : result.status !== 'available' ? <ExamLinkState kind="unusable" />
    : result.data.admission ? examPlayer(token, result.data.admission)
    : <ExamIntro startAction={startExam.bind(null, token)}><PageHeader title={result.data.session.test.title || 'Online test'} /><p>{result.data.session.test.durationSeconds === undefined ? examUntimedIntro : examTimedIntro}</p><dl className="grid gap-4 sm:grid-cols-2">{examIntroMetadata(result.data.session.test, result.data.session.expiresAt).map(([label, value]) => <div key={label}><dt className="font-medium">{label}</dt><dd>{value}</dd></div>)}</dl></ExamIntro>;
  return <div className="grid min-w-0 gap-6">{body}</div>;
}
