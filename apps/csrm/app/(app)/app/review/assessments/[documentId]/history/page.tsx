import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { historyHref, historyQueryOf } from '@/features/assessment-history/history-domain';
import { getAssessmentHistory } from '@/features/assessment-history/history-service';
import { HistoryError, HistoryScreen } from '@/features/assessment-history/history-timeline';
import { getAnalystAssessment } from '@/features/assessments/assessment-service';
import { canViewerReviewAssessments } from '@/lib/capabilities/analyst-review-gate';
import { recordRouteMetadata } from '@/lib/metadata/record-route-metadata';

type AnalystHistoryPageProps = {
  params: Promise<{ documentId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const title = 'History | IdamBox CSRM';

// One analyst detail read per request, shared by the document title and the page.
const readAnalystAssessment = cache(getAnalystAssessment);

/*
 * Phase 17.2 (17.2-14; D-15, D-23, D-24; T-17.2-42; 17.2-UI-SPEC §9): the history as a Security Analyst reads it, with the
 * between-rounds groups, the review log and the rework rows. A viewer without assessment:review keeps the static title and
 * the assessment is never read, as on the analyst page; a missing assessment takes the not-found's title.
 */
export async function generateMetadata({ params }: AnalystHistoryPageProps): Promise<Metadata> {
  if (!(await canViewerReviewAssessments())) return { title };
  return recordRouteMetadata(readAnalystAssessment((await params).documentId), title);
}

/*
 * Server-rendered. The gate comes before any read and is presentation only: Strapi authorises both reads itself and
 * serves the analyst projection only to a human Security Analyst. Anyone else, or a missing assessment, gets the in-shell
 * not-found (§9 Refused); any other failure renders the error state.
 */
export default async function AnalystHistoryPage({ params, searchParams }: AnalystHistoryPageProps) {
  if (!(await canViewerReviewAssessments())) notFound();
  const { documentId } = await params;
  const query = historyQueryOf(await searchParams);
  const assessmentPath = `/app/review/assessments/${encodeURIComponent(documentId)}`;
  const paths = { assessment: assessmentPath, history: `${assessmentPath}/history`, assessmentId: documentId };
  const detail = await readAnalystAssessment(documentId);
  const status = detail.error?.status;
  if (status === 404 || status === 403 || (!detail.error && !detail.data)) notFound();
  if (detail.error || !detail.data) return <HistoryError href={historyHref(paths.history, query)} />;

  const history = await getAssessmentHistory(documentId, query);
  // A refused history read (403) can never succeed on a retry, so it reads as the detail read's refusal does (WH-11).
  if (history.error?.status === 404 || history.error?.status === 403) notFound();
  if (history.error || !history.data) return <HistoryError href={historyHref(paths.history, query)} />;

  return (
    <HistoryScreen
      assessmentNumber={detail.data.assessmentNumber}
      history={history.data}
      paths={paths}
      query={query}
      requestTitle={detail.data.assessmentRequest.title}
      viewer="analyst"
    />
  );
}
