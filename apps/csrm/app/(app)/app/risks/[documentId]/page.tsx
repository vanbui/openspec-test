import { Suspense } from 'react';

import { searchActiveUsersAction, searchControlsAction } from '@/features/assessments/assessment-actions';
import { documentIdSchema } from '@/features/assessments/assessment-schema';
import { getAnalystAssessment, listRiskTypes } from '@/features/assessments/assessment-service';
import { riskSheetHref } from '@/features/risk-curation/risk-curation-domain';
import { RiskDetails, RiskDetailsSkeleton } from '@/features/risks/risk-details';
import { analystMayAct, hasPostRelease, withholdingPartOf, type PostReleaseReads } from '@/features/risks/post-release/post-release-domain';
import type { RiskDetail } from '@/features/risks/risk-schema';
import { searchInformationAssetsAction, searchInformationSystemsAction } from '@/features/requests/request-actions';
import type { RequestRelationSummary } from '@/features/requests/request-domain';
import { getRequest } from '@/features/requests/request-service';
import { getSessionAdapter } from '@/lib/auth/development-session-adapter';
import { can, type Capability } from '@/lib/capabilities/capability-adapter';
import { draftOwnerKey } from '@/lib/session-drafts/draft-owner-key';

type RiskDetailsPageProps = { params: Promise<{ documentId: string }> };

export const metadata = { title: 'Risk Details | IdamBox CSRM' };

type RequestSelections = { systems: readonly RequestRelationSummary[]; assets: readonly RequestRelationSummary[] };
const noRequestSelections: RequestSelections = { systems: [], assets: [] };

/**
 * The originating request's selected systems and assets, offered first in the pickers (D-30). The Risk names its
 * assessment and the assessment names its request; both reads run under the viewer's own grants, so Strapi
 * authorises each one. Either read failing leaves no suggestions and the editor searches only (research Open
 * Question 2); the failure shows nothing and never blocks the Risk.
 */
async function readRequestSelections(assessmentId: string): Promise<RequestSelections> {
  try {
    const assessment = await getAnalystAssessment(assessmentId);
    if (assessment.error || !assessment.data) return noRequestSelections;
    const request = await getRequest(assessment.data.assessmentRequest.documentId);
    if (request.error || !request.data) return noRequestSelections;
    return { systems: request.data.informationSystems ?? [], assets: request.data.informationAssets ?? [] };
  } catch {
    return noRequestSelections;
  }
}

/*
 * Phase 20 (20-22; D-11, D-13, D-18; 20-UI-SPEC §7, §7.5): what the analyst's post-release panel reads beside a released
 * risk, each under the viewer's own grants: a tracked treatment's progress notes and evidence, and, for an analyst withheld
 * because they hold a part, which part (their own risk read names it). A failed read leaves its section, or the part's
 * words, out and never the page.
 */
async function readPostRelease(detail: RiskDetail): Promise<PostReleaseReads> {
  const { listRiskProgressNotes } = await import('@/features/risks/risk-service');
  const { listEvidence } = await import('@/features/treatment/evidence-service');
  const { getMyRisk } = await import('@/features/treatment/treatment-service');
  const treated = detail.tracking?.applicable === true && detail.treatmentAction !== 'Accept';
  const settle = <T,>(read: Promise<{ data: T | null; error: unknown }>): Promise<T | null> => read.then((result) => (result.error ? null : result.data)).catch(() => null);
  const [notes, evidence, ownRead, assessment] = await Promise.all([
    treated ? settle(listRiskProgressNotes(detail.documentId)) : Promise.resolve(null),
    treated ? settle(listEvidence(detail.documentId)) : Promise.resolve(null),
    detail.withheldReason === 'holds-part' ? settle(getMyRisk(detail.documentId)) : Promise.resolve(null),
    // The residual review's matrix reads the assessment's published scale (X-57), only when the server allows the review.
    analystMayAct(detail, 'record-residual-review') ? settle(getAnalystAssessment(detail.assessment.documentId)) : Promise.resolve(null),
  ]);
  return {
    notes,
    evidence,
    withheldPart: ownRead ? withholdingPartOf(ownRead.parts) : null,
    // The server's UTC calendar date, the day the due state was derived on (D-09).
    today: new Date().toISOString().slice(0, 10),
    // WC-07: no cast: the parsed published scale is checked against the matrix's ServedScale where it is assigned.
    riskScale: assessment?.riskScale ?? null,
    searchOwners: searchActiveUsersAction,
  };
}

export async function RiskDetailsContent({ params }: RiskDetailsPageProps) {
  const sessionAdapter = getSessionAdapter();
  const session = await sessionAdapter.current();
  const granted = session ? await sessionAdapter.capabilitiesFor(session).granted() : new Set<Capability>();
  if (!can('risk:manage', granted)) return <RiskDetails state="permission" />;

  const parsedId = documentIdSchema.safeParse((await params).documentId);
  if (!parsedId.success) return <RiskDetails state="not-available" />;

  const { getRiskDetail } = await import('@/features/risks/risk-service');
  const result = await getRiskDetail(parsedId.data);
  if (result.error?.status === 403) return <RiskDetails state="permission" />;
  if (result.error?.status === 404) return <RiskDetails state="not-available" />;
  if (result.error) return <RiskDetails state="error" />;
  const ownerKey = session ? draftOwnerKey(session) : null;
  // A released or withdrawn Risk is read-only (D-45), so it needs no editor options and reads nothing more.
  if (result.data.parentLock === 'released' || result.data.withdrawal) {
    // 18-17 (ruling 18): a withdrawn Risk's way back opens its sheet under its assessment's Withdrawn view.
    const { assessment, documentId: riskId, riskNumber } = result.data;
    const withdrawnHref = result.data.withdrawal ? riskSheetHref({ assessmentId: assessment.documentId, riskNumber, riskId, withdrawn: true }) : undefined;
    const postRelease = hasPostRelease(result.data) ? await readPostRelease(result.data) : undefined;
    return <RiskDetails detail={result.data} ownerKey={ownerKey} {...(postRelease ? { postRelease } : {})} withdrawnHref={withdrawnHref} />;
  }

  // No option list is loaded whole (D-28): the pickers search the control library and the inventories, the Risk
  // Types carry their applicable controls (D-31), and the Risk's own relations name its system and asset (D-30).
  const [riskTypes, requestSelections] = await Promise.all([
    listRiskTypes(),
    readRequestSelections(result.data.assessment.documentId),
  ]);
  if (riskTypes.error?.status === 403) return <RiskDetails state="permission" />;
  if (riskTypes.error) return <RiskDetails state="error" />;
  const relatedUsers = [
    result.data.riskOwner,
    result.data.treatmentOwner,
    ...result.data.controlImplementations.map((implementation) => implementation.controlOwner),
  ].filter((user): user is NonNullable<typeof user> => user !== null);
  const users = [...new Map(relatedUsers.map((user) => [user.documentId, user])).values()];

  return (
    <RiskDetails
      detail={result.data}
      ownerKey={ownerKey}
      options={{
        riskTypes: riskTypes.data ?? [],
        users,
        requestSystems: requestSelections.systems,
        requestAssets: requestSelections.assets,
        searchControls: searchControlsAction,
        searchSystems: searchInformationSystemsAction,
        searchAssets: searchInformationAssetsAction,
      }}
      searchOwners={searchActiveUsersAction}
    />
  );
}

export default function RiskDetailsPage({ params }: RiskDetailsPageProps) {
  return <Suspense fallback={<RiskDetailsSkeleton />}><RiskDetailsContent params={params} /></Suspense>;
}
