import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { historyHref, historyQueryOf } from '@/features/assessment-history/history-domain';
import { getAssessmentHistory } from '@/features/assessment-history/history-service';
import { HistoryError, HistoryScreen } from '@/features/assessment-history/history-timeline';
import { readReleasedAssessment } from '@/features/assessments/released-assessment-report';
import { recordRouteMetadata } from '@/lib/metadata/record-route-metadata';

type ParticipantHistoryPageProps = {
  params: Promise<{ documentId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

/*
 * Phase 17.2 (17.2-14; D-15, D-23, D-24; T-17.2-42; 17.2-UI-SPEC §9): the history as a participant reads it, from the
 * gate on and after release, read-only. The title is the page's (`History | IdamBox CSRM`), and a refused or missing
 * assessment takes the not-found's, through the participant page's own cached read, as that page's title does.
 */
export async function generateMetadata({ params }: ParticipantHistoryPageProps): Promise<Metadata> {
  return recordRouteMetadata(readReleasedAssessment((await params).documentId), 'History | IdamBox CSRM', { refusedAsMissing: true });
}

/*
 * Server-rendered: the assessment's number and request title from the participant read, then the typed history read.
 * Strapi answers anyone who may not read the assessment (Maya, a former participant, a participant before the gate) with
 * 404: the in-shell not-found. Any other failure renders the error state. Strapi decides which events a reader gets; the
 * timeline shows a participant no analyst-only event in any case (D-15).
 */
export default async function ParticipantHistoryPage({ params, searchParams }: ParticipantHistoryPageProps) {
  const { documentId } = await params;
  const query = historyQueryOf(await searchParams);
  const assessmentPath = `/app/assessments/${encodeURIComponent(documentId)}`;
  const paths = { assessment: assessmentPath, history: `${assessmentPath}/history`, assessmentId: documentId };
  const detail = await readReleasedAssessment(documentId);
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
      viewer="participant"
    />
  );
}
