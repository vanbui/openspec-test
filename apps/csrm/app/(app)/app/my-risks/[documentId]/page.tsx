import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { RetryableErrorState } from '@/components/states/retryable-error-state';
import { PermissionDeniedState } from '@/components/states/states';
import { pageHeadings, routeTitle } from '@/config/navigation/page-headings';
import { documentIdSchema } from '@/features/assessments/assessment-schema';
import { treatmentRefusal } from '@/lib/api/treatment-refusal-copy';
import { OwnerRiskView } from '@/features/treatment/owner-risk-view';
import { listEvidence } from '@/features/treatment/evidence-service';
import { getMyRisk } from '@/features/treatment/treatment-service';

/*
 * Phase 20 (20-16; D-19 to D-21; 20-UI-SPEC §3, §16 and pilot amendment 11): the owner risk page. Strapi decides who may
 * read it: Maya, or anyone naming a missing risk, gets the in-shell not-found page; a participant without a part gets the
 * permission state with Y1's NOT_RISK_PERSON sentence. The read runs once per request, for the title and the page.
 */
type OwnerRiskPageProps = { params: Promise<{ documentId: string }> };

const readMyRisk = cache(async (documentId: string) => getMyRisk(documentId));

/* WC-09: the id is parsed as every other record route parses its own; an invalid one is the same not-found page. */
function riskIdOf(value: string): string | null {
  const parsed = documentIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function generateMetadata({ params }: OwnerRiskPageProps): Promise<Metadata> {
  const id = riskIdOf((await params).documentId);
  const result = id ? await readMyRisk(id) : null;
  const number = result?.data ? result.data.riskNumber ?? result.data.risk.riskNumber : null;
  return { title: number ? routeTitle(number) : routeTitle(pageHeadings.myRisks) };
}

export default async function OwnerRiskPage({ params }: OwnerRiskPageProps) {
  const id = riskIdOf((await params).documentId);
  if (!id) notFound();
  const result = await readMyRisk(id);
  if (result.error?.status === 404) notFound();
  if (result.error?.status === 403) {
    return <PermissionDeniedState area="this risk" description={treatmentRefusal({ status: 403, reason: 'NOT_RISK_PERSON' }).body} headingLevel="h1" />;
  }
  if (result.error?.status === 409 && result.error.reason === 'RISK_NOT_RELEASED') {
    return <PermissionDeniedState area="this risk" description={treatmentRefusal({ status: 409, reason: 'RISK_NOT_RELEASED' }).body} headingLevel="h1" />;
  }
  // WC-04 (§16): a read Strapi answered with an error offers Try again, which reads the page again, as error.tsx's does.
  if (result.error) return <RetryableErrorState headingLevel="h1" noun="this risk" />;
  // The server's UTC calendar date, the day the due state was derived on (D-09).
  const today = new Date().toISOString().slice(0, 10);
  // The evidence list (20-17; D-18) for a tracked treatment; a failed read leaves the section out rather than the page.
  const tracked = result.data.tracking.applicable && result.data.risk.treatmentAction !== 'Accept';
  const evidence = tracked ? await listEvidence(result.data.id) : null;
  return <OwnerRiskView detail={result.data} evidence={evidence?.data ?? null} today={today} />;
}
