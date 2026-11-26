import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { ReleaseReadinessRequirement } from './assessment-schema';
import { missingCaption, readinessHref, RESPONSES_DECIDED_KEY, summarizeReleaseReadiness, type ReadinessLinks } from './release-readiness-summary';

/** The fourteen Risk-level requirements, in the order the server lists them for each Risk. */
const riskRequirementLabels = [
  ['riskStatement', 'Risk statement'],
  ['riskType', 'Risk type'],
  ['inherentLikelihood', 'Inherent likelihood'],
  ['highestInherentConsequence', 'Highest inherent consequence'],
  ['inherentRating', 'Inherent rating'],
  ['residualLikelihood', 'Residual likelihood'],
  ['highestResidualConsequence', 'Highest residual consequence'],
  ['residualRating', 'Residual rating'],
  ['riskOwner', 'Risk owner'],
  ['treatmentAction', 'Treatment action'],
  ['targetDate', 'Target date'],
  ['treatmentPlan', 'Treatment plan'],
  ['treatmentOwner', 'Treatment owner'],
  ['controlImplementations', 'At least one mitigation control'],
] as const;

function riskRequirements(riskNumber: string, destination: string, outstandingKeys: readonly string[]): ReleaseReadinessRequirement[] {
  return riskRequirementLabels.map(([key, label]) => ({
    scope: 'risk',
    key,
    label,
    riskNumber,
    destination,
    state: outstandingKeys.includes(key) ? 'outstanding' : 'met',
  }));
}

const allRiskKeys = riskRequirementLabels.map(([key]) => key);

/*
 * 18-17 (18-UI-SPEC §1.2; D-06; UI-D16): a readiness row that names a risk opens Risks with that cell active, or the
 * risk's sheet; a row naming a set opens Risks filtered to it; no row links to an Overview card (`#risk-`).
 */
const RISKS = '/app/review/assessments/asm-1/risks';
const blankRisk = (documentId: string, riskNumber: string) => ({ documentId, riskNumber, withdrawal: null });
const links: ReadinessLinks = {
  assessmentId: 'asm-1',
  scale: null,
  risks: [blankRisk('a', 'RSK-0001'), blankRisk('b', 'RSK-0002'), blankRisk('c', 'RSK-0003'), blankRisk('z', 'RSK-0009'), blankRisk('first', 'RSK-0001'), blankRisk('second', 'RSK-0001')],
};

/** Five assessment items, three before the Risks and two after, so served order is observable. */
const requirements: ReleaseReadinessRequirement[] = [
  { scope: 'assessment', key: 'summary', label: 'Summary', state: 'met' },
  { scope: 'assessment', key: 'overallRating', label: 'Overall rating', state: 'outstanding' },
  { scope: 'assessment', key: 'reviewedBy', label: 'Reviewer', state: 'outstanding' },
  ...riskRequirements('RSK-0001', 'risk-a', allRiskKeys),
  ...riskRequirements('RSK-0002', 'risk-b', []),
  ...riskRequirements('RSK-0003', 'risk-c', ['riskOwner', 'targetDate']),
  { scope: 'assessment', key: 'risks', label: 'At least one Risk', state: 'met' },
  { scope: 'assessment', key: 'recommendationsSummary', label: 'Recommendations', state: 'outstanding', destination: 'assessment-details' },
];

describe('summarizeReleaseReadiness (D-35, UI-SPEC §14.1)', () => {
  it('counts the served requirements and keeps the served ready flag', () => {
    const summary = summarizeReleaseReadiness({ ready: false, requirements }, links);

    expect(summary.total).toBe(47);
    // 2 assessment items, 14 + 12 Risk items.
    expect(summary.met).toBe(28);
    expect(summary.ready).toBe(false);
    expect(summarizeReleaseReadiness({ ready: true, requirements: riskRequirements('RSK-0002', 'risk-b', []) }, links).ready).toBe(true);
  });

  it('lists the outstanding assessment items in served order with their destinations', () => {
    const summary = summarizeReleaseReadiness({ ready: false, requirements }, links);

    expect(summary.outstandingAssessment).toEqual([
      { key: 'overallRating', label: 'Overall rating', href: '#assessment-details' },
      { key: 'reviewedBy', label: 'Reviewer', href: '#assessment-details' },
      { key: 'recommendationsSummary', label: 'Recommendations', href: '#assessment-details' },
    ]);
    expect(summary.metAssessment).toEqual([
      { key: 'summary', label: 'Summary', href: '#assessment-details' },
      { key: 'risks', label: 'At least one Risk', href: RISKS },
    ]);
  });

  it('gives one outstanding row per Risk that has outstanding items, in Risk order, with what is missing', () => {
    const summary = summarizeReleaseReadiness({ ready: false, requirements }, links);

    expect(summary.outstandingRisks).toEqual([
      { riskNumber: 'RSK-0001', href: `${RISKS}?cell=RSK-0001.riskStatement`, outstanding: 14, missing: riskRequirementLabels.map(([, label]) => label), waitingOn: [] },
      { riskNumber: 'RSK-0003', href: `${RISKS}?cell=RSK-0003.riskOwner`, outstanding: 2, missing: ['Risk owner', 'Target date'], waitingOn: [] },
    ]);
  });

  it('gives one met row per Risk that has met items, in the same Risk order', () => {
    const summary = summarizeReleaseReadiness({ ready: false, requirements }, links);

    expect(summary.metRisks).toEqual([
      { riskNumber: 'RSK-0002', href: `${RISKS}?risk=RSK-0002`, met: 14 },
      { riskNumber: 'RSK-0003', href: `${RISKS}?cell=RSK-0003.riskOwner`, met: 12 },
    ]);
  });

  it('orders Risks by where each first appears, even when its met items are served before another Risk', () => {
    const interleaved: ReleaseReadinessRequirement[] = [
      { scope: 'risk', key: 'riskOwner', label: 'Risk owner', state: 'met', riskNumber: 'RSK-0009', destination: 'risk-z' },
      { scope: 'risk', key: 'riskOwner', label: 'Risk owner', state: 'outstanding', riskNumber: 'RSK-0001', destination: 'risk-a' },
      { scope: 'risk', key: 'targetDate', label: 'Target date', state: 'outstanding', riskNumber: 'RSK-0009', destination: 'risk-z' },
    ];

    const summary = summarizeReleaseReadiness({ ready: false, requirements: interleaved }, links);

    expect(summary.outstandingRisks.map((row) => row.riskNumber)).toEqual(['RSK-0009', 'RSK-0001']);
  });

  it('keeps a ten-Risk all-outstanding assessment to fifteen rows (UAT-011)', () => {
    const tenRisks = Array.from({ length: 10 }, (_, index) => riskRequirements(`RSK-${String(index + 1).padStart(4, '0')}`, `risk-${index}`, allRiskKeys)).flat();
    const fiveItems: ReleaseReadinessRequirement[] = ['summary', 'overallRating', 'overallControlEffectiveness', 'reviewedBy', 'risks']
      .map((key) => ({ scope: 'assessment', key, label: key, state: 'outstanding' }));

    const summary = summarizeReleaseReadiness({ ready: false, requirements: [...fiveItems, ...tenRisks] }, links);

    expect(summary.total).toBe(145);
    expect(summary.outstandingAssessment.length + summary.outstandingRisks.length).toBe(15);
    expect(summary.metAssessment).toEqual([]);
    expect(summary.metRisks).toEqual([]);
  });
});

/* IN-205: Strapi only bounds a Risk number, so two Risks can share one; each keeps its own row and link. */
/* Phase 17.1 (17.1-10; D-41): release and close's outstanding decision carries who it waits on, as served, unrendered. */
describe('release-and-close readiness', () => {
  it('keeps Phase 17\'s responses row and passes each waiting risk\'s people through', () => {
    const summary = summarizeReleaseReadiness({
      ready: false,
      requirements: [
        { scope: 'assessment', key: 'acceptanceRoundOpen', label: 'Acceptance round open', state: 'met', destination: 'acceptance-round' },
        { scope: 'assessment', key: RESPONSES_DECIDED_KEY, label: 'Responses decided', state: 'met' },
        { scope: 'risk', key: 'decision', label: 'Valid decision', state: 'outstanding', riskNumber: 'RSK-0001', destination: 'risk-a', waitingOn: ['Risk Owner'] },
        { scope: 'risk', key: 'decision', label: 'Valid decision', state: 'met', riskNumber: 'RSK-0002', destination: 'risk-b' },
      ],
    }, links);
    expect(summary.metAssessment.map((item) => item.key)).toEqual(['acceptanceRoundOpen', RESPONSES_DECIDED_KEY]);
    expect(summary.outstandingRisks).toEqual([{ riskNumber: 'RSK-0001', href: `${RISKS}?risk=RSK-0001`, outstanding: 1, missing: ['Valid decision'], waitingOn: ['Risk Owner'] }]);
  });
});

describe('Risks that share a number', () => {
  it('gives each Risk its own row, keyed by the Risk and not by its number', () => {
    const summary = summarizeReleaseReadiness({
      ready: false,
      requirements: [
        ...riskRequirements('RSK-0001', 'risk-first', ['riskStatement']),
        ...riskRequirements('RSK-0001', 'risk-second', ['riskType', 'riskOwner']),
      ],
    }, links);

    expect(summary.outstandingRisks).toEqual([
      { riskNumber: 'RSK-0001', href: `${RISKS}?cell=RSK-0001.riskStatement`, outstanding: 1, missing: ['Risk statement'], waitingOn: [] },
      { riskNumber: 'RSK-0001', href: `${RISKS}?cell=RSK-0001.riskType`, outstanding: 2, missing: ['Risk type', 'Risk owner'], waitingOn: [] },
    ]);
    expect(summary.metRisks.map((row) => row.href)).toEqual([`${RISKS}?cell=RSK-0001.riskStatement`, `${RISKS}?cell=RSK-0001.riskType`]);
  });
});

describe('readinessHref (18-17; 18-UI-SPEC §1.2)', () => {
  const risk = (key: string, extra: Partial<ReleaseReadinessRequirement> = {}): ReleaseReadinessRequirement => ({ scope: 'risk', key, label: key, state: 'outstanding', riskNumber: 'RSK-0042', destination: 'risk-r1', ...extra } as ReleaseReadinessRequirement);
  const scale = {
    likelihoods: [{ label: 'Rare', score: 1 }, { label: 'Likely', score: 4 }],
    consequences: [{ label: 'Minor', score: 2 }, { label: 'Major', score: 4 }],
    bands: [{ rating: 'Low', minScore: 1, maxScore: 8 }, { rating: 'High', minScore: 9, maxScore: 16 }],
  };
  const r1 = { documentId: 'r1', riskNumber: 'RSK-0042', withdrawal: null, inherentLikelihood: 'Likely', highestInherentConsequence: null, inherentRating: null, residualLikelihood: 'Sometimes', highestResidualConsequence: 'Major', residualRating: 'High' };
  const at = { assessmentId: 'a1', risks: [r1], scale: null } as unknown as ReadinessLinks;

  it('maps a risk row to the first outstanding field\u2019s cell, a rating to its first empty input', () => {
    expect(readinessHref(risk('riskStatement'), at)).toBe('/app/review/assessments/a1/risks?cell=RSK-0042.riskStatement');
    expect(readinessHref(risk('riskOwner'), at)).toBe('/app/review/assessments/a1/risks?cell=RSK-0042.riskOwner');
    expect(readinessHref(risk('inherentRating'), at)).toBe('/app/review/assessments/a1/risks?cell=RSK-0042.highestInherentConsequence');
    expect(readinessHref(risk('controlImplementations'), at)).toBe('/app/review/assessments/a1/risks?cell=RSK-0042.mitigationControls');
  });

  it('maps ratingsFollowScale to the first cell off the scale (firstScaleCell)', () => {
    const scaled = { ...at, scale } as unknown as ReadinessLinks;
    expect(readinessHref(risk('ratingsFollowScale'), scaled)).toBe('/app/review/assessments/a1/risks?cell=RSK-0042.residualLikelihood');
  });

  it('opens the sheet for a row that names no column, and for a risk the read does not hold', () => {
    expect(readinessHref(risk('executiveApprover'), at)).toBe('/app/review/assessments/a1/risks?risk=RSK-0042');
    expect(readinessHref(risk('decision'), at)).toBe('/app/review/assessments/a1/risks?risk=RSK-0042');
    expect(readinessHref(risk('riskStatement', { destination: 'risk-elsewhere' }), at)).toBe('/app/review/assessments/a1/risks?risk=RSK-0042');
  });

  it('opens the sheet on the responses part for a row served risk-{id}-responses', () => {
    const responses = { scope: 'assessment', key: RESPONSES_DECIDED_KEY, label: 'Responses decided', state: 'outstanding', destination: 'risk-r1-responses' } as ReleaseReadinessRequirement;
    expect(readinessHref(responses, at)).toBe('/app/review/assessments/a1/risks?risk=RSK-0042#risk-r1-responses');
  });

  it('opens Risks for the risks row, filtered for the AI-values row, and keeps every other assessment row on the Overview', () => {
    const item = (key: string, destination?: string) => ({ scope: 'assessment', key, label: key, state: 'outstanding', ...(destination ? { destination } : {}) }) as ReleaseReadinessRequirement;
    expect(readinessHref(item('risks', 'identified-risks'), at)).toBe('/app/review/assessments/a1/risks');
    expect(readinessHref(item('aiProposalsReviewed', 'risk-r1'), at)).toBe('/app/review/assessments/a1/risks?filter=aiValuesToConfirm%3Apresent');
    expect(readinessHref(item('aiProposalsReviewed', 'assessment-details'), at)).toBe('#assessment-details');
    expect(readinessHref(item('aiProposalsDecided', 'ai-proposals'), at)).toBe('#ai-proposals');
    expect(readinessHref(item('summary'), at)).toBe('#assessment-details');
  });

  it('never yields an Overview card fragment', () => {
    const summary = summarizeReleaseReadiness({ ready: false, requirements }, links);
    for (const row of [...summary.outstandingAssessment, ...summary.metAssessment, ...summary.outstandingRisks, ...summary.metRisks]) expect(row.href ?? '').not.toContain('#risk-');
  });
});

describe('missingCaption (UI-SPEC §14.1)', () => {
  it('names one, two, three and four labels as an English list', () => {
    expect(missingCaption(['Risk owner'])).toBe('Missing: Risk owner');
    expect(missingCaption(['Risk owner', 'Target date'])).toBe('Missing: Risk owner and Target date');
    expect(missingCaption(['Risk owner', 'Target date', 'Treatment plan'])).toBe('Missing: Risk owner, Target date and Treatment plan');
    expect(missingCaption(['Risk owner', 'Target date', 'Treatment plan', 'Treatment owner']))
      .toBe('Missing: Risk owner, Target date, Treatment plan and Treatment owner');
  });

  it('names the first four and counts the rest when there are more than four', () => {
    expect(missingCaption(['A1', 'B2', 'C3', 'D4', 'E5', 'F6'])).toBe('Missing: A1, B2, C3, D4 and 2 more');
    expect(missingCaption(['A1', 'B2', 'C3', 'D4', 'E5'])).toBe('Missing: A1, B2, C3, D4 and 1 more');
  });

  it('is empty when nothing is missing', () => {
    expect(missingCaption([])).toBe('');
  });
});

describe('the release readiness summary module', () => {
  it('stays zod-free, so the editor route keeps zod out of the browser', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/features/assessments/release-readiness-summary.ts'), 'utf8');

    expect(source).not.toMatch(/from 'zod'/);
    expect(source).not.toMatch(/^import (?!type )[^;]*from '\.\/assessment-schema'/m);
  });
});
