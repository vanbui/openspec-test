import type { ContestLabelSource } from '@/features/contest-points/contest-marker-text';
import type { RiskWithdrawalFacts } from '@/features/risk-curation/use-risk-withdrawal';
import type { EditableRisk } from './risk-editor';

/*
 * 18-17 (D-06; form 15): the facts the per-risk card shares with the Overview, alone. The Overview no longer renders a
 * card, so it reads these from here and never imports `risk-card.tsx`; the card re-exports them for its other callers.
 * This module is zod-free and imports nothing at run time (zod-client-boundary.test.ts).
 */

/*
 * WC-04, WC-07 ("Targets are named as the reader saw them"; ruling 31): the editor names a contest target by the served
 * vocabulary's labels. Strapi serves that vocabulary only to an analyst who takes part (the record's amendment of
 * 2026-11-17), so for one who takes none the editor names each served target key by the label it shows that field
 * under (executor decision, pending the pilot's confirmation). The keys are the served ones (contest-targets.ts).
 */
export const EDITOR_CONTEST_FIELDS: Pick<ContestLabelSource, 'assessmentFields' | 'riskFields'> = {
  assessmentFields: [
    { key: 'summary', label: 'Summary' },
    { key: 'overallRating', label: 'Overall rating' },
    { key: 'overallControlEffectiveness', label: 'Overall control effectiveness' },
    { key: 'recommendationsSummary', label: 'Recommendations' },
    { key: 'nextReviewDate', label: 'Next review date' },
  ],
  riskFields: [
    { key: 'issueStatement', label: 'Issue statement' },
    { key: 'riskStatement', label: 'Risk statement' },
    { key: 'riskCause', label: 'Risk cause' },
    { key: 'potentialImpact', label: 'Potential impact' },
    { key: 'informationSystemImpacted', label: 'Information system impacted' },
    { key: 'informationAssetImpacted', label: 'Information asset impacted' },
    { key: 'inherentRating', label: 'Inherent rating' },
    { key: 'residualRating', label: 'Residual rating' },
    { key: 'riskOwner', label: 'Risk owner' },
    { key: 'executiveApprover', label: 'Executive approver' },
    { key: 'treatmentAction', label: 'Recommended treatment' },
    { key: 'treatmentPlan', label: 'Advice to the risk owner' },
    { key: 'treatmentOwner', label: 'Suggested treatment owner' },
    { key: 'treatmentResolveDate', label: 'Suggested resolve date' },
    { key: 'targetDate', label: 'Target date' },
  ],
};

/**
 * 17.1-UI-SPEC §2.2 (X-47) with 17.2-PLAN-CHECK rulings 23 and 27: between rounds is a closed latest round that was
 * recalled or sent back (returned), while none is open; the markers read the same either way.
 */
export function acceptanceBetweenRounds(roundOpen: boolean, latestOutcome: string | null | undefined): boolean {
  return !roundOpen && (latestOutcome === 'recalled' || latestOutcome === 'returned');
}

/** A curated risk: the served risk with its withdrawal facts (16-12). */
export type CuratedRisk = EditableRisk & { readonly withdrawal: RiskWithdrawalFacts | null };
