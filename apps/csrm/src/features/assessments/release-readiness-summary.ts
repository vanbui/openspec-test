import type { ReleaseReadinessRequirement } from './assessment-schema';
import { riskCardId, riskSheetHref } from '@/features/risk-curation/risk-curation-domain';
import { firstScaleCell, RATING_STAGE_FIELDS, type ServedScale } from '@/features/risk-table/risk-scale-domain';

/*
 * The release readiness summary (10-CONTEXT D-35, UI-SPEC §14.1). It regroups the requirements the server
 * serves so the analyst sees what stands between the assessment and release at a glance: the outstanding
 * assessment items, then one row per Risk with what is missing, and the met items only on demand.
 *
 * Display only: the server's readiness decides whether release is offered, and the server checks every
 * requirement again when the analyst releases. Nothing here can release an assessment. Zod-free, because
 * the editor route keeps zod out of the browser.
 */

/**
 * An assessment-scope item. `href` is null when the item is not a link (the requesting analyst's `Decisions on AI
 * proposals`, 16-UI-SPEC §9.1); `caption` is the line under it (`{n} open`, or the requesting analyst's sentence).
 */
export type ReleaseReadinessAssessmentItem = { key: string; label: string; href: string | null; caption?: string };
/*
 * Phase 17.1 (17.1-10; D-41): `waitingOn` carries who an outstanding release-and-close decision waits on, by display
 * name, as served; the round panel that words it is 17.1-14's (17.1-UI-SPEC §5.1, V5), so nothing renders it yet.
 */
export type OutstandingRiskRow = { riskNumber: string; href: string; outstanding: number; missing: readonly string[]; waitingOn: readonly string[] };
export type MetRiskRow = { riskNumber: string; href: string; met: number };

export type ReleaseReadinessSummary = {
  met: number;
  total: number;
  ready: boolean;
  outstandingAssessment: readonly ReleaseReadinessAssessmentItem[];
  outstandingRisks: readonly OutstandingRiskRow[];
  metAssessment: readonly ReleaseReadinessAssessmentItem[];
  metRisks: readonly MetRiskRow[];
};

type RiskGroup = { riskNumber: string; href: string | null; first: ReleaseReadinessRequirement; outstanding: string[]; met: number; waitingOn: string[] };

/*
 * 18-17 (18-UI-SPEC §1.2; D-06; UI-D16): where a readiness row leads. A row that names a risk opens Risks with the cell
 * that needs work active (`?cell={risk number}.{field key}`), or the risk's sheet when no column holds it; a row naming a
 * set of risks opens Risks filtered to it; every other assessment row keeps its Overview section. No row opens an
 * Overview card fragment: the cards are the sheet's. Display only: Strapi re-checks every requirement on release.
 */

/** A risk as the readiness links read it: its identity, and the rating inputs a rating row's cell is chosen from. */
export type ReadinessRisk = { readonly documentId: string; readonly riskNumber: string | null; readonly withdrawal: unknown } & Readonly<Record<string, unknown>>;
export type ReadinessLinks = { readonly assessmentId: string; readonly risks: readonly ReadinessRisk[]; readonly scale: ServedScale | null };

const blank = (value: unknown): boolean => typeof value !== 'string' || value.trim() === '';

/* The closed map from a served risk requirement to the table's column (risk-table-columns.ts); a key it lacks opens the sheet. */
const RISK_KEY_COLUMNS: Readonly<Record<string, string>> = Object.freeze({
  riskStatement: 'riskStatement', riskType: 'riskType', inherentLikelihood: 'inherentLikelihood', highestInherentConsequence: 'highestInherentConsequence',
  residualLikelihood: 'residualLikelihood', highestResidualConsequence: 'highestResidualConsequence', riskOwner: 'riskOwner', eligibleOwner: 'riskOwner',
  treatmentAction: 'treatmentAction', targetDate: 'targetDate', treatmentPlan: 'treatmentPlan', treatmentOwner: 'treatmentOwner',
  controlImplementations: 'mitigationControls',
});

/** The column a risk requirement names on this risk: a rating's first empty input, a recommendation's first gap. */
function riskColumn(key: string, risk: ReadinessRisk, scale: ServedScale | null): string | null {
  if (key === 'ratingsFollowScale') return scale ? firstScaleCell(scale, risk) : null;
  const stage = key === 'inherentRating' ? RATING_STAGE_FIELDS.inherent : key === 'residualRating' ? RATING_STAGE_FIELDS.residual : null;
  if (stage) return [stage.likelihood, stage.consequence].find((field) => blank(risk[field])) ?? stage.rating;
  if (key === 'recommendation') return risk.treatmentAction === 'Accept' || risk.treatmentAction === 'Treat' ? (blank(risk.treatmentPlan) ? 'treatmentPlan' : 'treatmentAction') : 'treatmentAction';
  return RISK_KEY_COLUMNS[key] ?? null;
}

const RISK_DESTINATION = /^risk-(.+?)(-responses)?$/;

/** The risk a served destination names (`risk-{documentId}`, `risk-{documentId}-responses`), when the read holds it. */
function destinationRisk(destination: string | undefined, links: ReadinessLinks): { risk: ReadinessRisk | null; riskId: string; part: string } | null {
  const match = destination ? RISK_DESTINATION.exec(destination) : null;
  if (!match) return null;
  const exact = links.risks.find((item) => riskCardId(item.documentId) === destination);
  if (exact) return { risk: exact, riskId: exact.documentId, part: '' };
  const risk = links.risks.find((item) => item.documentId === match[1]) ?? null;
  return { risk, riskId: match[1]!, part: match[2] ?? '' };
}

function risksHref(assessmentId: string, query = ''): string {
  return `/app/review/assessments/${encodeURIComponent(assessmentId)}/risks${query ? `?${query}` : ''}`;
}

/** The AI-values filter in the view address's form (risk-table-view.ts' filterText: `{key}:present`). */
const AI_VALUES_FILTER = new URLSearchParams([['filter', 'aiValuesToConfirm:present']]).toString();

/** Where a readiness row leads (see above). */
export function readinessHref(requirement: ReleaseReadinessRequirement, links: ReadinessLinks): string {
  const { assessmentId } = links;
  const sheet = (risk: ReadinessRisk | null, riskNumber: string | null, riskId: string, part = '') => {
    const number = risk?.riskNumber ?? riskNumber;
    return number ? riskSheetHref({ assessmentId, riskNumber: number, riskId, part, withdrawn: Boolean(risk?.withdrawal) }) : risksHref(assessmentId);
  };
  if (requirement.scope === 'risk') {
    const named = destinationRisk(requirement.destination, links);
    const risk = named?.part === '' ? named.risk : null;
    const column = risk && !risk.withdrawal && risk.riskNumber ? riskColumn(requirement.key, risk, links.scale) : null;
    if (risk?.riskNumber && column) return risksHref(assessmentId, new URLSearchParams([['cell', `${risk.riskNumber}.${column}`]]).toString());
    return sheet(risk, requirement.riskNumber, named?.riskId ?? '', named?.part ?? '');
  }
  if (requirement.key === 'risks' || requirement.key === 'activeRisk' || requirement.destination === 'identified-risks') return risksHref(assessmentId);
  const named = destinationRisk(requirement.destination, links);
  if (named?.part) return sheet(named.risk, null, named.riskId, named.part);
  if (named) return risksHref(assessmentId, AI_VALUES_FILTER);
  return requirement.destination ? `#${requirement.destination}` : '#assessment-details';
}

/** Phase 16 D-42 (16-UI-SPEC §9.1): the served requirement that every risk AI proposal has a human decision. */
export const AI_PROPOSALS_DECIDED_KEY = 'aiProposalsDecided';

/** §9.1 (15 §8.1's wording): the requesting analyst's caption, with no link and no count. */
export const REQUESTING_ANALYST_DECISIONS_CAPTION = 'This assessment has open AI proposals. Another Security Analyst decides them before release.';

/** What the page knows of the AI proposals beside the served readiness (16-UI-SPEC §9.1). */
export type ReleaseReadinessProposals = {
  /** The open proposals the proposals read counts; null when the read is unavailable or not served to this viewer. */
  openCount?: number | null;
  /** The viewer raised the originating request (OWN_REQUEST): the item has no link and no count. */
  viewerRaisedRequest?: boolean;
  /** Phase 17 (17-UI-SPEC §3.1; D-41): the proposals of submitted responses that await a decision, when known. */
  responsesUndecided?: number | null;
};

/** Phase 17 D-41 (17-UI-SPEC §3.1): the served requirement that every proposal of a submitted response is decided. */
export const RESPONSES_DECIDED_KEY = 'responsesDecided';

/*
 * §9.1: while outstanding, `Decisions on AI proposals` links to the section with `{n} open` under it; for the analyst who
 * raised the request it is plain text with their sentence. Met, it is listed as any met item. Only the presentation
 * changes: the served state decides whether it is met, and Strapi refuses a release with open proposals.
 */
function presentAiDecisions(item: ReleaseReadinessAssessmentItem, outstanding: boolean, proposals: ReleaseReadinessProposals): ReleaseReadinessAssessmentItem {
  if (item.key !== AI_PROPOSALS_DECIDED_KEY || !outstanding) return item;
  if (proposals.viewerRaisedRequest) return { ...item, href: null, caption: REQUESTING_ANALYST_DECISIONS_CAPTION };
  const count = proposals.openCount;
  return typeof count === 'number' && count > 0 ? { ...item, caption: `${count.toLocaleString('en-AU')} open` } : item;
}

/* §3.1: while outstanding, `Responses decided` keeps its served link to the first risk's responses with `{u} awaiting decision`. */
function presentResponsesDecided(item: ReleaseReadinessAssessmentItem, outstanding: boolean, proposals: ReleaseReadinessProposals): ReleaseReadinessAssessmentItem {
  if (item.key !== RESPONSES_DECIDED_KEY || !outstanding) return item;
  const count = proposals.responsesUndecided;
  return typeof count === 'number' && count > 0 ? { ...item, caption: `${count.toLocaleString('en-AU')} awaiting decision` } : item;
}

/** Groups the served requirements, keeping served order for assessment items and first-appearance order for Risks. */
export function summarizeReleaseReadiness(readiness: {
  ready: boolean;
  requirements: readonly ReleaseReadinessRequirement[];
}, links: ReadinessLinks, proposals: ReleaseReadinessProposals = {}): ReleaseReadinessSummary {
  const outstandingAssessment: ReleaseReadinessAssessmentItem[] = [];
  const metAssessment: ReleaseReadinessAssessmentItem[] = [];
  const risks = new Map<string, RiskGroup>();
  let met = 0;

  for (const requirement of readiness.requirements) {
    if (requirement.state === 'met') met += 1;
    if (requirement.scope === 'assessment') {
      const outstanding = requirement.state !== 'met';
      const href = readinessHref(requirement, links);
      const item = presentResponsesDecided(presentAiDecisions({ key: requirement.key, label: requirement.label, href }, outstanding, proposals), outstanding, proposals);
      (outstanding ? outstandingAssessment : metAssessment).push(item);
      continue;
    }
    // Keyed by the Risk's destination, unique per Risk: Strapi only bounds a Risk number, so two may share one (IN-205).
    let group = risks.get(requirement.destination);
    if (!group) {
      group = { riskNumber: requirement.riskNumber, href: null, first: requirement, outstanding: [], met: 0, waitingOn: [] };
      risks.set(requirement.destination, group);
    }
    if (requirement.state === 'met') group.met += 1;
    else {
      // A risk's row leads to its first outstanding requirement's cell; a risk with none outstanding, to its sheet.
      group.href ??= readinessHref(requirement, links);
      group.outstanding.push(requirement.label);
      for (const name of requirement.waitingOn ?? []) if (!group.waitingOn.includes(name)) group.waitingOn.push(name);
    }
  }

  const groups = [...risks.values()].map((group) => ({ ...group, href: group.href ?? readinessHref({ ...group.first, key: '' }, links) }));
  return {
    met,
    total: readiness.requirements.length,
    ready: readiness.ready,
    outstandingAssessment,
    outstandingRisks: groups
      .filter((group) => group.outstanding.length > 0)
      .map((group) => ({ riskNumber: group.riskNumber, href: group.href, outstanding: group.outstanding.length, missing: group.outstanding, waitingOn: group.waitingOn })),
    metAssessment,
    metRisks: groups
      .filter((group) => group.met > 0)
      .map((group) => ({ riskNumber: group.riskNumber, href: group.href, met: group.met })),
  };
}

/** The most labels a caption names before it counts the rest. */
const namedLabelLimit = 4;

/** `Missing:` and the labels as an English list, naming up to four and counting the rest. */
export function missingCaption(labels: readonly string[]): string {
  if (labels.length === 0) return '';
  if (labels.length > namedLabelLimit) {
    return `Missing: ${labels.slice(0, namedLabelLimit).join(', ')} and ${labels.length - namedLabelLimit} more`;
  }
  if (labels.length === 1) return `Missing: ${labels[0]}`;
  return `Missing: ${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}
