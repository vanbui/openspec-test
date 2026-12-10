import { describe, expect, it } from 'vitest';

import {
  dashboardKpiTiles,
  reviewQueueGroups,
  riskExposureRows,
  underAssessmentRow,
} from '../analyst-dashboard/analyst-dashboard-presentation';
import type { DashboardRiskExposure } from '../analyst-dashboard/analyst-dashboard-schema';
import { needsActionFooter, ownRequestsRows, ratingChipLinks, requestorHomeCopy, sectionFooter, withOthersFooter } from '../home/requestor-home-presentation';
import { navigationCountMeaning } from '../../config/navigation/navigation';
import { riskHeatMapFixture, riskExposureAdditionsFixture } from './test-fixtures';
import {
  dueStateRows,
  effectivenessRatingRows,
  exposedSystemRows,
  exposedSystemsNoteLinks,
  formatReportCount,
  implementationStatusRows,
  controlsUnderAssessmentRows,
  ratingRows,
  ratingTableRows,
  releasedMonthRows,
  reportKpiTiles,
  reportSectionCopy,
  requestLifecycleRows,
  residualByTreatmentStatusRows,
  treatmentStatusColumns,
  treatmentStatusRows,
  underAssessmentRows,
  zeroedReport,
  type ReportTableRow,
  zeroResidualRatingByAssessmentType,
  zeroReleasedByAssessmentType,
} from './report-presentation';
import type {
  AssessmentThroughputReport,
  ControlEffectivenessReport,
  RiskExposureReport,
  TreatmentPerformanceReport,
} from './report-schema';

/*
 * UX-09 criterion 2 (D-35 to D-39, X-10, UI-SPEC §8): every figure on the four reports and both Homes opens the
 * list that holds its records, or is a documented exception. The audit builds each surface's presentation from
 * fixtures where every count is above zero and walks every tile, row, table figure, row header and chip. A second
 * pass with every count at zero proves no table figure or rating chip links (a zero is plain), while tiles and
 * Home link rows still link at any value.
 */

type FigureLink = { href: string; accessibleName?: string } | null | undefined;

type AuditedFigure = {
  /** "{surface} | {part} | {row} | {position}" */
  key: string;
  /** The visible figure or label; a link's accessible name begins with it (WCAG 2.5.3). */
  visible: string;
  link: FigureLink;
  /** Table figures and rating chips are plain at zero; tiles, link rows and row headers link at any value. */
  plainAtZero: boolean;
  value: number;
};

/*
 * The documented exceptions. `*` matches any row. Each cites the decision that keeps the figure plain, and every
 * exception must still match a figure, so a stale one fails the audit.
 */
const exceptions: Record<string, string> = {
  'risk-exposure | Most exposed Information Systems | * | Total':
    'D-37: a system’s Total is the sum of its Critical and High figures, which each open their own list.',
  'risk-exposure | Most exposed Information Systems | coverage note | Risks without an impacted Information System':
    'D-37: the note’s figure is the sum of its View Critical and View High links, which each open their own list.',
  'control-effectiveness | Implementation status | * | Mitigation controls':
    'D-36: a count of mitigation controls never poses as an equal list; its row header opens the Risks that hold them.',
  'control-effectiveness | Effectiveness rating | * | Mitigation controls':
    'D-36: a count of mitigation controls never poses as an equal list; its row header opens the Risks that hold them.',
  // Phase 21 (21-16; F-W22): the mitigation controls under assessment, as the released ones.
  'control-effectiveness | Under assessment | * | Mitigation controls':
    'D-36: a count of mitigation controls never poses as an equal list; its row header opens the Risks under assessment that hold them.',
  'Navigation | My risk assessments | awaited responses | count':
    'Navigation count (Phase 11 D-10; 17-UI-SPEC §14.2): the badge of the My risk assessments item, which opens its page; the count is in the item’s accessible name, never a link of its own, as every navigation count.',
};

function matchesException(key: string, pattern: string): boolean {
  const keyParts = key.split(' | ');
  const patternParts = pattern.split(' | ');
  return keyParts.length === patternParts.length && patternParts.every((part, index) => part === '*' || part === keyParts[index]);
}

function exceptionFor(key: string): string | undefined {
  return Object.entries(exceptions).find(([pattern]) => matchesException(key, pattern))?.[1];
}

/* ------------------------------------------------------------------ fixtures */

const ratings = (base: number) => ({ Critical: base, High: base + 1, Moderate: base + 2, Low: base + 3, notRated: base + 4, total: 5 * base + 10 });
const statuses = (base: number) => ({ notStarted: base, inProgress: base + 1, overdue: base + 2, complete: base + 3, notProvided: base + 4, total: 5 * base + 10 });

const riskExposure: RiskExposureReport = {
  key: 'risk-exposure',
  today: '2026-09-24',
  byResidualRating: ratings(2),
  byInherentRating: ratings(3),
  acceptedByResidualRating: ratings(1),
  residualByTreatmentStatus: { Critical: statuses(1), High: statuses(2), Moderate: statuses(3), Low: statuses(4), notRated: statuses(5) },
  exposedSystems: {
    rows: [
      { documentId: 'system-1', name: 'Alpha system', critical: 2, high: 3, total: 5 },
      { documentId: 'system-2', name: 'Beta system', critical: 1, high: 1, total: 2 },
    ],
    total: 2,
    truncated: false,
    risksWithoutSystem: 4,
  },
  underAssessment: { byResidualRating: ratings(1) },
  residualRatingByAssessmentType: zeroResidualRatingByAssessmentType(),
  heatMap: riskHeatMapFixture(),
  ...riskExposureAdditionsFixture(),
};

const treatmentPerformance: TreatmentPerformanceReport = {
  key: 'treatment-performance',
  today: '2026-09-24',
  dueWindowDays: 14,
  dueState: { overdue: 2, dueWithinWindow: 3, later: 4, noTargetDate: 5, total: 14 },
  treatmentStatus: statuses(1),
  dueByTreatmentOwner: { rows: [], total: 0 },
  mostOverdue: { rows: [], total: 2, truncated: false },
};

const assessmentThroughput: AssessmentThroughputReport = {
  key: 'assessment-throughput',
  today: '2026-09-24',
  period: 6,
  periodStart: '2026-04-01',
  released: {
    months: ['2026-04-01', '2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01'].map((monthStart, index) => ({
      monthStart,
      count: index + 1,
      partial: index === 5,
    })),
    total: 21,
  },
  p90DaysToRelease: { value: 34, submissionFallbackCount: 0 },
  medianDaysToRelease: { value: 20, sampleSize: 21, truncated: false },
  requestsByStatus: { submitted: 1, questionnaireInProgress: 2, riskAssessmentDrafted: 3, underReview: 4, approved: 5, closed: 6, total: 21 },
  releasedByAssessmentType: zeroReleasedByAssessmentType(),
};

const controlEffectiveness: ControlEffectivenessReport = {
  key: 'control-effectiveness',
  today: '2026-09-24',
  implementationStatus: { existing: 1, planned: 2, implemented: 3, retired: 4, notProvided: 5, total: 15 },
  effectivenessRating: { effective: 1, partiallyEffective: 2, ineffective: 3, notAssessed: 4, notProvided: 5, total: 15 },
  // Phase 21 (21-16; F-W22): the mitigation controls on open Risks under assessment, apart.
  underAssessment: { implementationStatus: { existing: 1, planned: 2, implemented: 3, retired: 4, notProvided: 5, total: 15 } },
};

const kpiCounts = { needsYourAction: 2, overdue: 2, dueSoon: 4, attention: 1 };
// Phase 13 (D-15): the viewer's own counts and the team's pick-up pool, each above zero, so the walk reaches every new row.
const reviewQueue = {
  requiresAttention: 3,
  awaitingRequestor: 1,
  generationInProgress: 2,
  questionnairesReadyForReview: 4,
  assessmentsDraft: 5,
  assessmentsInReview: 6,
  mine: { requiresAttention: 2, awaitingRequestor: 1, generationInProgress: 1, withUnreadNotes: 1 },
  unassigned: 1,
};
const homeExposure: DashboardRiskExposure = { released: ratings(2), releasedAccepted: ratings(1), underAssessment: ratings(1) };
const byHolder = { requestor: 2, participants: 4, analyst: 3, none: 1 };
const homeRatings = { Low: 1, Moderate: 2, High: 3, Critical: 4 };
/* Phase 17 D-08: With others shows five of its requests and links each holder's list (17-UI-SPEC §14.2). */
const homeSections = { needsAction: { shown: 10, requests: 9, responses: 3 }, withAnalyst: { shown: 5, analyst: 3, participants: 2 }, released: { shown: 5, total: 9 }, awaitedResponses: 3 };

/* ------------------------------------------------------------------ the walk */

function tableFigures(surface: string, part: string, columns: readonly string[], rows: readonly ReportTableRow[]): AuditedFigure[] {
  return rows.flatMap((row) => row.values.map((value, index) => ({
    key: `${surface} | ${part} | ${row.key} | ${columns[index] ?? index}`,
    visible: formatReportCount(value),
    link: row.cells?.[index],
    plainAtZero: true,
    value,
  })));
}

function rowHeaders(surface: string, part: string, rows: readonly ReportTableRow[]): AuditedFigure[] {
  return rows.map((row) => ({ key: `${surface} | ${part} | ${row.key} | row header`, visible: row.label, link: row.header, plainAtZero: false, value: row.values[0] ?? 0 }));
}

function tileFigures(report: Parameters<typeof reportKpiTiles>[0], figures?: Parameters<typeof reportKpiTiles>[2]): AuditedFigure[] {
  return reportKpiTiles(report, {}, figures).map((tile) => ({
    key: `${report.key} | Summary | ${tile.key} | tile`,
    visible: tile.caption,
    link: tile.href ? { href: tile.href } : null,
    // Phase 21 (21-16; 21-UI-SPEC §2.3): a 90th percentile under ten releases reads Not available and is never a link.
    plainAtZero: tile.key === 'p90-days-to-release',
    value: tile.value ?? 0,
  }));
}

function reportFigures(fixtures: {
  riskExposure: RiskExposureReport;
  treatmentPerformance: TreatmentPerformanceReport;
  assessmentThroughput: AssessmentThroughputReport;
  controlEffectiveness: ControlEffectivenessReport;
  /** P21-E10 (D-26): Rated Ineffective is the ineffective-control alerts' own count, read beside the report. */
  ineffectiveControlAlerts: number;
}): AuditedFigure[] {
  const { riskExposure: exposure, treatmentPerformance: treatment, assessmentThroughput: throughput, controlEffectiveness: controls } = fixtures;
  const copy = reportSectionCopy;
  const systems = exposedSystemRows(exposure.exposedSystems);
  const implementation = implementationStatusRows(controls.implementationStatus);
  const effectiveness = effectivenessRatingRows(controls.effectivenessRating);
  const controlsUnderAssessment = controlsUnderAssessmentRows(controls.underAssessment.implementationStatus);
  return [
    ...tileFigures(exposure),
    ...tableFigures('risk-exposure', copy.ratings.caption, copy.ratings.columns,
      ratingTableRows(ratingRows(exposure.byInherentRating, exposure.byResidualRating, exposure.acceptedByResidualRating))),
    ...tableFigures('risk-exposure', copy.residualByTreatmentStatus.caption, treatmentStatusColumns.map((column) => column.label),
      residualByTreatmentStatusRows(exposure.residualByTreatmentStatus)),
    ...tableFigures('risk-exposure', copy.exposedSystems.caption, copy.exposedSystems.columns, systems),
    ...rowHeaders('risk-exposure', copy.exposedSystems.caption, systems),
    {
      key: `risk-exposure | ${copy.exposedSystems.caption} | coverage note | Risks without an impacted Information System`,
      visible: formatReportCount(exposure.exposedSystems.risksWithoutSystem),
      link: null,
      plainAtZero: true,
      value: exposure.exposedSystems.risksWithoutSystem,
    },
    ...exposedSystemsNoteLinks(exposure.exposedSystems).map((link) => ({
      key: `risk-exposure | ${copy.exposedSystems.caption} | coverage note | ${link.label}`,
      visible: link.label,
      link,
      plainAtZero: false,
      value: exposure.exposedSystems.risksWithoutSystem,
    })),
    ...tableFigures('risk-exposure', copy.underAssessment.caption, copy.underAssessment.columns, underAssessmentRows(exposure.underAssessment.byResidualRating)),

    ...tileFigures(treatment),
    ...tableFigures('treatment-performance', copy.dueState.caption, copy.dueState.columns, dueStateRows(treatment)),
    ...tableFigures('treatment-performance', copy.treatmentStatus.caption, copy.treatmentStatus.columns, treatmentStatusRows(treatment.treatmentStatus)),

    ...tileFigures(throughput),
    ...tableFigures('assessment-throughput', copy.releasedPerMonth.caption, copy.releasedPerMonth.columns, releasedMonthRows(throughput.released.months, throughput.today)),
    ...tableFigures('assessment-throughput', copy.requestLifecycle.caption, copy.requestLifecycle.columns, requestLifecycleRows(throughput.requestsByStatus)),

    ...tileFigures(controls, { ineffectiveControlAlerts: fixtures.ineffectiveControlAlerts }),
    ...tableFigures('control-effectiveness', copy.implementationStatus.caption, copy.implementationStatus.columns, implementation),
    ...rowHeaders('control-effectiveness', copy.implementationStatus.caption, implementation),
    ...tableFigures('control-effectiveness', copy.effectivenessRating.caption, copy.effectivenessRating.columns, effectiveness),
    ...rowHeaders('control-effectiveness', copy.effectivenessRating.caption, effectiveness),
    ...tableFigures('control-effectiveness', copy.controlsUnderAssessment.caption, copy.controlsUnderAssessment.columns, controlsUnderAssessment),
    ...rowHeaders('control-effectiveness', copy.controlsUnderAssessment.caption, controlsUnderAssessment),
  ];
}

function homeFigures(fixtures: {
  kpi: typeof kpiCounts;
  queue: typeof reviewQueue;
  exposure: DashboardRiskExposure;
  holders: typeof byHolder;
  chips: typeof homeRatings;
  sections: typeof homeSections;
}): AuditedFigure[] {
  const analyst: AuditedFigure[] = [
    ...dashboardKpiTiles(fixtures.kpi, 14).map((tile) => ({
      key: `analyst Home | Needs action | ${tile.key} | tile`, visible: tile.caption, link: { href: tile.href }, plainAtZero: false, value: tile.value,
    })),
    ...reviewQueueGroups(fixtures.queue).flatMap((group) => group.rows.map((row) => ({
      key: `analyst Home | Review queue | ${group.key} ${row.key} | row`, visible: row.label, link: row, plainAtZero: false, value: row.count,
    }))),
    ...riskExposureRows(fixtures.exposure).flatMap((row) => [
      { key: `analyst Home | Risk exposure | ${row.key} | row`, visible: row.labelText, link: { href: row.href }, plainAtZero: false, value: row.value },
      // The accepted link renders only above zero (UI-D34), so it is a figure that is plain, by absence, at zero.
      {
        key: `analyst Home | Risk exposure | ${row.key} | accepted`,
        visible: row.accepted?.label ?? '',
        link: row.accepted,
        plainAtZero: true,
        value: fixtures.exposure.releasedAccepted[row.key],
      },
    ]),
    (() => {
      const row = underAssessmentRow(fixtures.exposure);
      return { key: 'analyst Home | Risk exposure | under assessment | row', visible: row.label, link: row, plainAtZero: false, value: row.count };
    })(),
    ...ownRequestsRows(fixtures.holders).map((row) => ({
      key: `analyst Home | Your own requests | ${row.key} | row`, visible: row.label, link: row, plainAtZero: false, value: row.count,
    })),
  ];
  const requestor: AuditedFigure[] = [
    /*
     * UL-09: Needs your action's footer as the Home renders it (needsActionFooter, 17-18): one figure per link, the
     * requests opening My requests and the awaited responses My risk assessments, each shown only above zero.
     */
    ...(['requests', 'responses'] as const).map((list) => {
      const { shown, requests, responses } = fixtures.sections.needsAction;
      const href = list === 'requests' ? requestorHomeCopy.needsAction.list.href : requestorHomeCopy.needsAction.awaitedList.href;
      const link = needsActionFooter(shown, { requests, responses }).links.find((candidate) => candidate.href === href);
      return { key: `Requestor Home | Needs your action | ${list} | View all`, visible: link?.label ?? '', link, plainAtZero: true, value: list === 'requests' ? requests : responses };
    }),
    (() => {
      const { shown, total } = fixtures.sections.released;
      const link = sectionFooter(requestorHomeCopy.released, shown, total).links[0];
      // The section total is a figure only when there is one: an empty section shows its empty state instead.
      return { key: `Requestor Home | ${requestorHomeCopy.released.heading} | total | View all`, visible: link?.label ?? '', link, plainAtZero: true, value: total };
    })(),
    ...(['analyst', 'participants'] as const).map((holder) => {
      const { shown, analyst, participants } = fixtures.sections.withAnalyst;
      const link = withOthersFooter(shown, { analyst, participants }).links.find((candidate) => candidate.href === `/app/requests?holder=${holder}`);
      // Each holder's link renders only above zero, so it is a figure that is plain, by absence, at zero.
      return { key: `Requestor Home | With others | ${holder} | View`, visible: link?.label ?? '', link, plainAtZero: true, value: holder === 'analyst' ? analyst : participants };
    }),
    ...ratingChipLinks(fixtures.chips).map((chip) => ({
      key: `Requestor Home | Released assessments | ${chip.rating} | chip`,
      visible: chip.rating,
      link: chip.href ? { href: chip.href, accessibleName: chip.accessibleName } : null,
      plainAtZero: true,
      value: chip.count,
    })),
  ];
  /*
   * UL-09: the sidebar's awaited-responses count (17-UI-SPEC §14.2), named by its meaning. It is the navigation item's
   * badge, so it carries no link of its own: a documented exception, as every navigation count.
   */
  const navigation: AuditedFigure[] = [{
    key: 'Navigation | My risk assessments | awaited responses | count',
    visible: `${fixtures.sections.awaitedResponses}`,
    link: null,
    plainAtZero: true,
    value: fixtures.sections.awaitedResponses,
  }];
  return [...analyst, ...requestor, ...navigation];
}

const populated = [
  ...reportFigures({ riskExposure, treatmentPerformance, assessmentThroughput, controlEffectiveness, ineffectiveControlAlerts: 7 }),
  ...homeFigures({ kpi: kpiCounts, queue: reviewQueue, exposure: homeExposure, holders: byHolder, chips: homeRatings, sections: homeSections }),
];

const zeroRatings = { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 };
const zeroed = [
  ...reportFigures({
    riskExposure: zeroedReport(riskExposure),
    treatmentPerformance: zeroedReport(treatmentPerformance),
    assessmentThroughput: zeroedReport(assessmentThroughput),
    controlEffectiveness: zeroedReport(controlEffectiveness),
    ineffectiveControlAlerts: 0,
  }),
  ...homeFigures({
    kpi: { needsYourAction: 0, overdue: 0, dueSoon: 0, attention: 0 },
    queue: {
      requiresAttention: 0,
      awaitingRequestor: 0,
      generationInProgress: 0,
      questionnairesReadyForReview: 0,
      assessmentsDraft: 0,
      assessmentsInReview: 0,
      mine: { requiresAttention: 0, awaitingRequestor: 0, generationInProgress: 0, withUnreadNotes: 0 },
      unassigned: 0,
    },
    exposure: { released: zeroRatings, releasedAccepted: zeroRatings, underAssessment: zeroRatings },
    holders: { requestor: 0, participants: 0, analyst: 0, none: 0 },
    chips: { Low: 0, Moderate: 0, High: 0, Critical: 0 },
    sections: { needsAction: { shown: 0, requests: 0, responses: 0 }, withAnalyst: { shown: 0, analyst: 0, participants: 0 }, released: { shown: 0, total: 0 }, awaitedResponses: 0 },
  }),
];

describe('figure link audit (UX-09 criterion 2, D-35 to D-39, X-10)', () => {
  /* P21-E10 (D-26; 21-16 decision 16 reversed): Rated Ineffective is the alert list's own count, so it opens that list. */
  it('walks Rated Ineffective as the ineffective-control alerts’ own count, opening their list', () => {
    const tile = populated.find((figure) => figure.key === 'control-effectiveness | Summary | rated-ineffective | tile');
    expect([tile?.visible, tile?.link?.href, tile?.value]).toEqual(['Rated Ineffective', '/app/alerts?kind=ineffective-control', 7]);
  });

  it('walks a figure on every surface, with every count above zero', () => {
    const surfaces = new Set(populated.map((figure) => figure.key.split(' | ')[0]));
    expect([...surfaces]).toEqual(['risk-exposure', 'treatment-performance', 'assessment-throughput', 'control-effectiveness', 'analyst Home', 'Requestor Home', 'Navigation']);
    expect(populated.filter((figure) => figure.value <= 0).map((figure) => figure.key)).toEqual([]);
  });

  it('walks the analyst Home’s own-work figures: tile 1 and the five Phase 13 rows, each opening its list (D-15, X-10)', () => {
    const own = populated.filter((figure) => /^analyst Home \| (Needs action \| needs-your-action \| tile|Review queue \| (assigned-to-you [a-z-]+|assessment-requests waiting-for-pick-up) \| row)$/.test(figure.key));
    expect(own.map((figure) => [figure.key, figure.link?.href])).toEqual([
      ['analyst Home | Needs action | needs-your-action | tile', '/app/review/assigned?queue=requires-attention'],
      ['analyst Home | Review queue | assigned-to-you needs-your-action | row', '/app/review/assigned?queue=requires-attention'],
      ['analyst Home | Review queue | assigned-to-you with-new-notes | row', '/app/review/assigned?notes=unread'],
      ['analyst Home | Review queue | assigned-to-you awaiting-requestor | row', '/app/review/assigned?queue=awaiting-requestor'],
      ['analyst Home | Review queue | assigned-to-you generation-in-progress | row', '/app/review/assigned?queue=generation-in-progress'],
      ['analyst Home | Review queue | assessment-requests waiting-for-pick-up | row', '/app/review/requests?assignee=unassigned'],
    ]);
    expect(populated.filter((figure) => figure.key.startsWith('analyst Home | Review queue |'))).toHaveLength(11);
  });

  /* Phase 17 D-08 (17-UI-SPEC §14.2): the participants holder's figures, each opening the list whose total equals it. */
  it('walks the analyst’s With other participants row and the With others section’s two footer links (D-08)', () => {
    const walked = populated.filter((figure) => /^(analyst Home \| Your own requests \| participants \| row|Requestor Home \| With others \| [a-z]+ \| View)$/.test(figure.key));
    expect(walked.map((figure) => [figure.key, figure.visible, figure.link?.href, figure.value])).toEqual([
      ['analyst Home | Your own requests | participants | row', 'With other participants', '/app/requests?holder=participants', 4],
      ['Requestor Home | With others | analyst | View', 'View 3 with the Security Analyst', '/app/requests?holder=analyst', 3],
      ['Requestor Home | With others | participants | View', 'View 2 with other participants', '/app/requests?holder=participants', 2],
    ]);
    expect(populated.some((figure) => figure.key.startsWith('Requestor Home | With others | total'))).toBe(false);
    expect(zeroed.filter((figure) => figure.key.startsWith('Requestor Home | With others |')).map((figure) => figure.link)).toEqual([undefined, undefined]);
  });

  /* UL-09 (17-UI-SPEC §14.2; X-10): the footers the Requestor Home renders, each opening the list whose total equals it. */
  it('walks Needs your action’s two footer links, the released footer and the sidebar’s awaited count (UL-09)', () => {
    const walked = populated.filter((figure) => /^(Requestor Home \| (Needs your action|Released assessments) \| [a-z]+ \| View all|Navigation \|.*)$/.test(figure.key));
    expect(walked.map((figure) => [figure.key, figure.visible, figure.link?.href ?? null, figure.value])).toEqual([
      ['Requestor Home | Needs your action | requests | View all', 'View all 9 in My requests', '/app/requests?holder=requestor', 9],
      ['Requestor Home | Needs your action | responses | View all', 'View all 3 in My risk assessments', '/app/assessments?awaiting=me', 3],
      ['Requestor Home | Released assessments | total | View all', 'View all 9 in My risk assessments', '/app/assessments?stage=released', 9],
      ['Navigation | My risk assessments | awaited responses | count', '3', null, 3],
    ]);
    expect(navigationCountMeaning('myRiskAssessmentsAwaitingYou', 3)).toBe('need you');
    expect(exceptionFor('Navigation | My risk assessments | awaited responses | count')).toBeTruthy();
    expect(zeroed.filter((figure) => figure.key.startsWith('Requestor Home | Needs your action |')).map((figure) => figure.link)).toEqual([undefined, undefined]);
  });

  /*
   * UL-01, the pilot's revised fix (X-10): each released rating chip opens My risk assessments filtered by its rating
   * alone, which Strapi matches against released assessments only, so the list's total is the chip's figure. A zero
   * is plain.
   */
  it('walks each released rating chip, opening the list filtered by its rating, whose total is its figure (UL-01)', () => {
    const chips = populated.filter((figure) => figure.key.startsWith('Requestor Home | Released assessments |') && figure.key.endsWith('| chip'));
    expect(chips.map((figure) => [figure.key, figure.visible, figure.link?.href ?? null, figure.value])).toEqual([
      ['Requestor Home | Released assessments | Low | chip', 'Low', '/app/assessments?overallRating=Low', 1],
      ['Requestor Home | Released assessments | Moderate | chip', 'Moderate', '/app/assessments?overallRating=Moderate', 2],
      ['Requestor Home | Released assessments | High | chip', 'High', '/app/assessments?overallRating=High', 3],
      ['Requestor Home | Released assessments | Critical | chip', 'Critical', '/app/assessments?overallRating=Critical', 4],
    ]);
    expect(zeroed.filter((figure) => figure.key.endsWith('| chip')).map((figure) => figure.link)).toEqual([null, null, null, null]);
  });

  it('finds every figure on the four reports and both Homes opening its records, or a documented exception', () => {
    const unlinked = populated.filter((figure) => !figure.link?.href && !exceptionFor(figure.key));
    expect(unlinked.map((figure) => figure.key)).toEqual([]);
  });

  it('keeps every excepted figure plain, so a sum or a mitigation-control count never poses as an equal list (D-36, D-37)', () => {
    const excepted = populated.filter((figure) => exceptionFor(figure.key));
    expect(excepted.filter((figure) => figure.link?.href).map((figure) => figure.key)).toEqual([]);
  });

  /* Phase 20 (20-19; ruling 14; F-B25): the Not provided implementation status opens its list, so its exception is gone. */
  it('cites D-36 or D-37 in each exception, or documents a navigation count, and matches each to a figure', () => {
    for (const [pattern, reason] of Object.entries(exceptions)) {
      const documented = /\bD-3[67]\b/.test(reason)
        || (pattern.startsWith('Navigation |') && reason.startsWith('Navigation count (Phase 11 D-10'));
      expect(documented, `${pattern} cites its decision`).toBe(true);
      expect(populated.some((figure) => matchesException(figure.key, pattern)), `${pattern} still matches a figure`).toBe(true);
    }
    expect(Object.keys(exceptions)).toContain('risk-exposure | Most exposed Information Systems | * | Total');
    expect(Object.values(exceptions).some((reason) => reason.includes('D-36'))).toBe(true);
    expect(Object.values(exceptions).some((reason) => reason.includes('D-37'))).toBe(true);
  });

  it('opens the parts of every D-37 sum: each system’s Critical and High figures and the coverage note’s View Critical and View High', () => {
    const parts = populated.filter((figure) => /Most exposed Information Systems \| (system-\d \| (Critical|High)|coverage note \| View (Critical|High))$/.test(figure.key));
    expect(parts).toHaveLength(6);
    expect(parts.every((figure) => figure.link?.href)).toBe(true);
  });

  it('names every figure link with its visible figure or label first (WCAG 2.5.3, UI-SPEC §8.1)', () => {
    const named = populated.filter((figure) => figure.link?.accessibleName);
    expect(named.length).toBeGreaterThan(50);
    expect(named.filter((figure) => !figure.link!.accessibleName!.startsWith(figure.visible)).map((figure) => `${figure.key}: ${figure.link!.accessibleName}`)).toEqual([]);
  });

  it('builds every figure link as an internal path, never an absolute or protocol URL (T-11-42)', () => {
    const hrefs = populated.flatMap((figure) => (figure.link?.href ? [figure.link.href] : []));
    expect(hrefs.filter((href) => !/^\/app\/[a-z/-]+(\?[A-Za-z0-9=&%+_.-]*)?$/.test(href))).toEqual([]);
  });

  it('carries no link on a zero table figure, a zero rating chip or a zero accepted count, while tiles and link rows still link (X-10)', () => {
    expect(zeroed.filter((figure) => figure.plainAtZero && figure.link?.href).map((figure) => figure.key)).toEqual([]);
    const blockLinks = zeroed.filter((figure) => (figure.key.endsWith('| tile') || figure.key.endsWith('| row')) && !figure.plainAtZero);
    expect(blockLinks.length).toBeGreaterThan(0);
    expect(blockLinks.filter((figure) => !figure.link?.href).map((figure) => figure.key)).toEqual([]);
  });
});
