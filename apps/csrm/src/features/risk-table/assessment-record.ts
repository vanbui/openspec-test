import 'server-only';

import { cache } from 'react';

import type { AnalystAssessmentDetail, AssessmentRiskListItem, RiskType } from '@/features/assessments/assessment-schema';
import { getAnalystAssessment } from '@/features/assessments/assessment-service';
import { listHeldRiskTypes } from '@/features/administration/administration-service';
import { retiredLabel, type RiskTypeChoice } from '@/features/lists/list-options';
import type { TransportResult } from '@/lib/api/transport/server-client';
import type { ResponseRoundsView } from '@/features/responses/response-domain';
import type { RiskTableFacts, RiskTableLookups } from './risk-table-columns';

/*
 * The analyst's record read for the Risks route (18-UI-SPEC §1.3; D-06, D-23, D-27): one analyst detail read per request,
 * shared by the document title and the page through React's cache(). Strapi authorises it; the route's gate before it is
 * presentation only.
 */
export const readAnalystAssessmentRecord = cache(getAnalystAssessment);

/** The Risks route's URL for an assessment. */
export function assessmentRisksHref(documentId: string): string {
  return `/app/review/assessments/${encodeURIComponent(documentId)}/risks`;
}

/** The Overview's URL for an assessment. */
export function assessmentOverviewHref(documentId: string): string {
  return `/app/review/assessments/${encodeURIComponent(documentId)}`;
}

/*
 * The display names the grid shows in place of ids (18-UI-SPEC "Voice": ids never show), from the reads the Overview
 * already makes: people from the analyst detail's served owner labels, participants and each risk's executive approver
 * (served as a person, as Strapi's export names them; 18-REVIEW WD-02), Risk Types from the served list, and systems and
 * assets from the assessment's risk list. A cell whose id no read names reads `Not set` only when the
 * field is empty, so the route refuses to show the grid when a lookup read fails rather than show a set field as empty.
 */
export function riskTableLookups({ assessment, riskTypes, heldRiskTypes = [], riskList }: {
  assessment: Pick<AnalystAssessmentDetail, 'ownerLabels' | 'participants' | 'risks'>;
  riskTypes: readonly Pick<RiskType, 'documentId' | 'name'>[];
  /** 22-22 (X-77): the retired Risk Types the risks hold, which read `{name} (retired)`. */
  heldRiskTypes?: readonly RiskTypeChoice[];
  riskList: readonly Pick<AssessmentRiskListItem, 'informationSystemImpacted' | 'informationAssetImpacted' | 'riskOwner' | 'treatmentOwner'>[];
}): RiskTableLookups {
  const people: Record<string, string> = {};
  const records: Record<string, string> = {};
  for (const person of [...assessment.ownerLabels, ...(assessment.participants ?? [])]) people[person.documentId] = person.displayName;
  for (const risk of assessment.risks) if (risk.executiveApprover) people[risk.executiveApprover.documentId] = risk.executiveApprover.displayName;
  for (const type of riskTypes) records[type.documentId] = type.name;
  for (const type of heldRiskTypes) records[type.documentId] ??= retiredLabel(type.name);
  for (const item of riskList) {
    for (const person of [item.riskOwner, item.treatmentOwner]) if (person) people[person.documentId] = person.displayName;
    for (const relation of [item.informationSystemImpacted, item.informationAssetImpacted]) if (relation) records[relation.documentId] = relation.name;
  }
  return { people, records };
}

/*
 * The computed columns' facts (18-UI-SPEC §2.3; 18-12), by risk documentId, on the server so the grid's first load
 * carries only the figures. Strapi's risk table export reads the same sources (18-09), so a view's export agrees.
 */

/** 17.2's per-risk contest counts (`contestPoints.byRisk`): the open and answered points of each risk. */
export function contestCountsByRisk(contest: AnalystAssessmentDetail['contestPoints']): NonNullable<RiskTableFacts['contestByRisk']> {
  return Object.fromEntries(contest.byRisk.map((entry) => [entry.riskId, { open: entry.open, answered: entry.answered }]));
}

/**
 * 17's facts: each risk's items of submitted responses still awaiting a decision, as Strapi's
 * loadUndecidedResponseCountsByRisk counts them (a comment takes no decision; a decided or lapsed item awaits none). A
 * risk with none is absent. The rounds read lists submitted responses only.
 */
export function undecidedResponsesByRisk(view: ResponseRoundsView): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { responses } of view.rounds) {
    for (const response of responses) {
      for (const item of response.items) {
        if (item.kind !== 'comment' && item.decision === null) counts[item.riskId] = (counts[item.riskId] ?? 0) + 1;
      }
    }
  }
  return counts;
}

/*
 * Phase 22 (22-22; D-18; X-77): the retired Risk Types the assessment's risks hold. The picker read serves the active
 * types only, so each held type it lacks is read through the Administration detail (Security Analysts hold
 * reference-data:read); none is read when every held type is active. A failed read fails the route, so a held type never
 * reads as unset.
 */
export function readHeldRiskTypes(
  assessment: Pick<AnalystAssessmentDetail, 'risks'>,
  activeRiskTypes: readonly Pick<RiskType, 'documentId'>[],
): Promise<TransportResult<readonly RiskTypeChoice[]>> {
  return listHeldRiskTypes(assessment.risks.map((risk) => risk.riskType), activeRiskTypes.map((type) => type.documentId));
}
