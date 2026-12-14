import { describe, expect, it } from 'vitest';
import { riskHeatMapFixture, riskExposureAdditionsFixture } from './test-fixtures';

import {
  asAtLabel,
  dueStateRows,
  effectivenessRatingRows,
  exposedSystemRows,
  exposedSystemsNoteLinks,
  exposedSystemsNotes,
  acceptedReviewRows,
  exposedInformationAssetRows,
  exposedInformationAssetsNotes,
  riskTypeRows,
  riskTypesNotes,
  dueByTreatmentOwnerRows,
  dueByTreatmentOwnerNotes,
  formatReportMonth,
  queueAgeingViews,
  hasReleasedOpenRisks,
  hasRisksUnderAssessment,
  implementationStatusRows,
  controlsUnderAssessmentRows,
  mostOverdueNote,
  ratingRows,
  ratingTableRows,
  releasedMonthBars,
  releasedMonthRows,
  releasedPerMonthDescription,
  reportEmptyStates,
  reportKpiTiles,
  reportSectionCopy,
  requestLifecycleRows,
  residualByTreatmentStatusRows,
  throughputRangeLabel,
  treatmentStatusColumns,
  treatmentStatusRows,
  underAssessmentRows,
  zeroedReport,
  zeroResidualRatingByAssessmentType,
  zeroReleasedByAssessmentType,
} from './report-presentation';
import type {
  AssessmentThroughputReport,
  ControlEffectivenessReport,
  RiskExposureReport,
  TreatmentPerformanceReport,
} from './report-schema';

const riskExposure: RiskExposureReport = {
  key: 'risk-exposure',
  today: '2026-09-24',
  byResidualRating: { Critical: 2, High: 3, Moderate: 1, Low: 1, notRated: 1, total: 8 },
  byInherentRating: { Critical: 1, High: 3, Moderate: 1, Low: 1, notRated: 2, total: 8 },
  acceptedByResidualRating: { Critical: 0, High: 1, Moderate: 1, Low: 0, notRated: 0, total: 2 },
  residualByTreatmentStatus: {
    Critical: { notStarted: 1, inProgress: 1, overdue: 0, complete: 0, notProvided: 0, total: 2 },
    High: { notStarted: 1, inProgress: 1, overdue: 0, complete: 0, notProvided: 1, total: 3 },
    Moderate: { notStarted: 0, inProgress: 0, overdue: 0, complete: 1, notProvided: 0, total: 1 },
    Low: { notStarted: 0, inProgress: 0, overdue: 1, complete: 0, notProvided: 0, total: 1 },
    notRated: { notStarted: 1, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 1 },
  },
  exposedSystems: {
    rows: [
      { documentId: 'system-1', name: 'Alpha system', critical: 1, high: 1, total: 2 },
      { documentId: 'system-2', name: 'Beta system', critical: 1, high: 1, total: 2 },
    ],
    total: 2,
    truncated: false,
    risksWithoutSystem: 1,
  },
  underAssessment: { byResidualRating: { Critical: 1, High: 0, Moderate: 2, Low: 0, notRated: 1, total: 4 } },
  residualRatingByAssessmentType: zeroResidualRatingByAssessmentType(),
  heatMap: riskHeatMapFixture(),
  ...riskExposureAdditionsFixture(),
};

const controlEffectiveness: ControlEffectivenessReport = {
  key: 'control-effectiveness',
  today: '2026-09-24',
  implementationStatus: { existing: 1, planned: 1, implemented: 2, retired: 0, notProvided: 1, total: 5 },
  effectivenessRating: { effective: 1, partiallyEffective: 1, ineffective: 1, notAssessed: 1, notProvided: 1, total: 5 },
  // Phase 21 (21-16; F-W22): the mitigation controls on open Risks under assessment, apart.
  underAssessment: { implementationStatus: { existing: 0, planned: 1, implemented: 0, retired: 0, notProvided: 0, total: 1 } },
};

const treatmentPerformance: TreatmentPerformanceReport = {
  key: 'treatment-performance',
  today: '2026-09-24',
  dueWindowDays: 14,
  dueState: { overdue: 2, dueWithinWindow: 2, later: 1, noTargetDate: 2, total: 7 },
  treatmentStatus: { notStarted: 3, inProgress: 2, overdue: 1, complete: 1, notProvided: 1, total: 8 },
  dueByTreatmentOwner: { rows: [], total: 0 },
  mostOverdue: {
    rows: [{
      id: 'risk-treatment-overdue:risk-1',
      kind: 'risk-treatment-overdue',
      urgency: 'overdue',
      governingDate: '2026-09-12',
      dayOffset: -12,
      source: { type: 'risk', documentId: 'risk-1', identifier: 'RSK-2026-B2QDZ6', title: 'A released Risk.', released: true },
      link: { type: 'risk', documentId: 'risk-1' },
      residualRating: 'Critical',
    }],
    total: 2,
    truncated: false,
  },
};

const assessmentThroughput: AssessmentThroughputReport = {
  key: 'assessment-throughput',
  today: '2026-09-24',
  period: 6,
  periodStart: '2026-04-01',
  released: {
    months: [
      { monthStart: '2026-04-01', count: 0, partial: false },
      { monthStart: '2026-05-01', count: 0, partial: false },
      { monthStart: '2026-06-01', count: 0, partial: false },
      { monthStart: '2026-07-01', count: 1, partial: false },
      { monthStart: '2026-08-01', count: 0, partial: false },
      { monthStart: '2026-09-01', count: 2, partial: true },
    ],
    total: 3,
  },
  p90DaysToRelease: { value: null, submissionFallbackCount: 0 },
  medianDaysToRelease: { value: 20, sampleSize: 2, truncated: false },
  requestsByStatus: { submitted: 1, questionnaireInProgress: 2, riskAssessmentDrafted: 1, underReview: 3, approved: 5, closed: 1, total: 13 },
  releasedByAssessmentType: zeroReleasedByAssessmentType(),
};

describe('report dates', () => {
  it('words the as-at line from the server today, en-AU at UTC, and keeps the machine date for <time>', () => {
    expect(asAtLabel('2026-09-24')).toEqual({
      text: 'Computed from current records as at 24 Sept 2026.',
      lead: 'Computed from current records as at ',
      date: '24 Sept 2026',
      dateTime: '2026-09-24',
      end: '.',
    });
    // A first-of-month date never slips into the previous month, whatever the machine zone.
    expect(asAtLabel('2027-01-01').text).toBe('Computed from current records as at 1 Jan 2027.');
  });

  it('formats a month short for chart labels and long with its year for tables', () => {
    expect(formatReportMonth('2026-09-01', 'short')).toBe('Sept');
    expect(formatReportMonth('2026-06-01', 'short')).toBe('Jun');
    expect(formatReportMonth('2026-09-01', 'long')).toBe('September 2026');
    expect(formatReportMonth('2027-01-01', 'long')).toBe('January 2027');
  });

  it('names the throughput range from its first and last months', () => {
    expect(throughputRangeLabel(assessmentThroughput.released.months)).toBe('April 2026 to September 2026');
    expect(throughputRangeLabel([{ monthStart: '2026-09-01' }])).toBe('September 2026');
    expect(throughputRangeLabel([])).toBe('');
  });
});

describe('report KPI tiles', () => {
  it('links each of the five risk-exposure tiles to the Risk Register list of its own stage, so released and under assessment never add up (D-42)', () => {
    expect(reportKpiTiles(riskExposure)).toEqual([
      { key: 'released-open-risks', caption: 'Released open Risks', value: 8, supportingText: 'Released Risks only', href: '/app/risks?state=open&stage=released' },
      { key: 'critical-residual', caption: 'Critical residual', value: 2, supportingText: 'Released open Risks', href: '/app/risks?residualRating=Critical&state=open&stage=released' },
      { key: 'high-residual', caption: 'High residual', value: 3, supportingText: 'Released open Risks', href: '/app/risks?residualRating=High&state=open&stage=released' },
      {
        key: 'accepted',
        caption: 'Accepted',
        value: 2,
        supportingText: 'Released Risks with an acceptance in force',
        href: '/app/risks?state=open&stage=released&treatmentAction=Accept&decisionReview=confirmed',
      },
      { key: 'under-assessment', caption: 'Under assessment', value: 4, supportingText: 'Not yet released', href: '/app/risks?state=open&stage=under-assessment' },
    ]);
  });

  it('opens the Risks that hold mitigation controls from the Mitigation controls tile, saying so, and links Rated Ineffective to its alert kind (D-36, UI-D32, UI-D33)', () => {
    expect(reportKpiTiles(controlEffectiveness, {}, { ineffectiveControlAlerts: 3 })).toEqual([
      {
        key: 'mitigation-controls',
        caption: 'Mitigation controls',
        value: 5,
        supportingText: 'View the Risks that have them',
        // Phase 21 (21-16; F-W22): the released open Risks that hold them, as the figure counts them.
        href: '/app/risks?mitigationStatus=any&stage=released&state=open',
      },
      /*
       * P21-E10 (D-26; 21-16 decision 16 reversed): the figure is the ineffective-control alerts' own count, both stages,
       * so it equals the list it opens; it is not the released-only table's Ineffective row (1 here), and says so.
       */
      {
        key: 'rated-ineffective',
        caption: 'Rated Ineffective',
        value: 3,
        supportingText: 'Includes Risks under assessment',
        href: '/app/alerts?kind=ineffective-control',
      },
    ]);
  });

  it('reads Rated Ineffective as Not available, and links nowhere, when the alert count was not read (D-26)', () => {
    for (const figures of [undefined, {}, { ineffectiveControlAlerts: null }]) {
      expect(reportKpiTiles(controlEffectiveness, {}, figures)[1]).toEqual({
        key: 'rated-ineffective',
        caption: 'Rated Ineffective',
        value: null,
        supportingText: 'Includes Risks under assessment',
      });
    }
  });

  it('links Rated Ineffective at zero, as every other count tile does', () => {
    expect(reportKpiTiles(controlEffectiveness, {}, { ineffectiveControlAlerts: 0 })[1]).toMatchObject({ value: 0, href: '/app/alerts?kind=ineffective-control' });
  });
});

describe('risk-exposure rows', () => {
  it('orders ratings Critical to Low with the accepted count, and adds Not rated last when either chart has one', () => {
    const accepted = riskExposure.acceptedByResidualRating;
    expect(ratingRows(riskExposure.byInherentRating, riskExposure.byResidualRating, accepted)).toEqual([
      { key: 'Critical', label: 'Critical', rating: 'Critical', inherent: 1, residual: 2, accepted: 0 },
      { key: 'High', label: 'High', rating: 'High', inherent: 3, residual: 3, accepted: 1 },
      { key: 'Moderate', label: 'Moderate', rating: 'Moderate', inherent: 1, residual: 1, accepted: 1 },
      { key: 'Low', label: 'Low', rating: 'Low', inherent: 1, residual: 1, accepted: 0 },
      { key: 'notRated', label: 'Not rated', rating: null, inherent: 2, residual: 1, accepted: 0 },
    ]);
    const residualOnly = { ...riskExposure.byInherentRating, notRated: 0 };
    expect(ratingRows(residualOnly, riskExposure.byResidualRating, accepted).at(-1)?.key).toBe('notRated');
    const neither = ratingRows({ ...residualOnly }, { ...riskExposure.byResidualRating, notRated: 0 }, accepted);
    expect(neither.map((row) => row.key)).toEqual(['Critical', 'High', 'Moderate', 'Low']);
  });

  it('heads the rating table Rating, Inherent, Residual and Accepted, one row per rating, each non-zero figure opening its released open list', () => {
    const rows = ratingRows(riskExposure.byInherentRating, riskExposure.byResidualRating, riskExposure.acceptedByResidualRating);
    expect(reportSectionCopy.ratings.columns).toEqual(['Inherent', 'Residual', 'Accepted']);
    const tableRows = ratingTableRows(rows);
    expect(tableRows.map((row) => [row.key, row.label, row.values])).toEqual([
      ['Critical', 'Critical', [1, 2, 0]],
      ['High', 'High', [3, 3, 1]],
      ['Moderate', 'Moderate', [1, 1, 1]],
      ['Low', 'Low', [1, 1, 0]],
      ['notRated', 'Not rated', [2, 1, 0]],
    ]);
    expect(tableRows[0]?.cells).toEqual([
      { href: '/app/risks?inherentRating=Critical&state=open&stage=released', accessibleName: '1 Risk: Critical, Inherent' },
      { href: '/app/risks?residualRating=Critical&state=open&stage=released', accessibleName: '2 Risks: Critical, Residual' },
      null,
    ]);
    expect(tableRows[1]?.cells?.[2]).toEqual({
      href: '/app/risks?residualRating=High&state=open&stage=released&treatmentAction=Accept&decisionReview=confirmed',
      accessibleName: '1 Risk: High, Accepted',
    });
    // Not rated opens the register's none value in both rating filters (D-35).
    expect(tableRows[4]?.cells).toEqual([
      { href: '/app/risks?inherentRating=none&state=open&stage=released', accessibleName: '2 Risks: Not rated, Inherent' },
      { href: '/app/risks?residualRating=none&state=open&stage=released', accessibleName: '1 Risk: Not rated, Residual' },
      null,
    ]);
  });

  it('lists the Risks under assessment by residual rating, Critical to Low then Not rated, zeros included, each non-zero figure opening its under-assessment list', () => {
    expect(underAssessmentRows(riskExposure.underAssessment.byResidualRating)).toEqual([
      { key: 'Critical', label: 'Critical', rating: 'Critical', values: [1], cells: [{ href: '/app/risks?residualRating=Critical&state=open&stage=under-assessment', accessibleName: '1 Risk: Critical' }] },
      { key: 'High', label: 'High', rating: 'High', values: [0], cells: [null] },
      { key: 'Moderate', label: 'Moderate', rating: 'Moderate', values: [2], cells: [{ href: '/app/risks?residualRating=Moderate&state=open&stage=under-assessment', accessibleName: '2 Risks: Moderate' }] },
      { key: 'Low', label: 'Low', rating: 'Low', values: [0], cells: [null] },
      { key: 'notRated', label: 'Not rated', rating: null, values: [1], cells: [{ href: '/app/risks?residualRating=none&state=open&stage=under-assessment', accessibleName: '1 Risk: Not rated' }] },
    ]);
    expect(hasRisksUnderAssessment(riskExposure)).toBe(true);
    expect(hasRisksUnderAssessment({ underAssessment: { byResidualRating: { ...riskExposure.underAssessment.byResidualRating, Critical: 0, Moderate: 0, notRated: 0, total: 0 } } })).toBe(false);
  });

  it('says which stage each exposure section counts (D-42, D-54)', () => {
    expect(hasReleasedOpenRisks(riskExposure)).toBe(true);
    expect(hasReleasedOpenRisks({ byResidualRating: { ...riskExposure.byResidualRating, Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 } })).toBe(false);
    expect(reportSectionCopy.ratings.description).toBe('Released open Risks by inherent and residual rating, with accepted Risks by residual rating.');
    expect(reportSectionCopy.residualByTreatmentStatus.description).toBe(
      'Released open Risks by residual rating and treatment status. Treatment status is the value recorded on each Risk. Overdue is set by each treatment’s resolve date.',
    );
    expect(reportSectionCopy.exposedSystems.description).toBe(
      'Information Systems carrying the most released open High and Critical residual Risks, highest first. Select a system to view its released open Risks.',
    );
    expect(reportSectionCopy.underAssessment).toEqual({
      caption: 'Under assessment',
      description: 'Open Risks in risk assessments not yet released, by residual rating. They are not counted in the sections above.',
      rowHeader: 'Residual rating',
      columns: ['Risks'],
    });
    expect(reportEmptyStates.releasedOpenRisks).toEqual({ kind: 'cleared', noun: 'released open Risks', description: 'Risks count here once their risk assessment is released.' });
    expect(reportEmptyStates.risksUnderAssessment).toEqual({
      kind: 'cleared',
      noun: 'Risks under assessment',
      description: 'Risks appear here while their risk assessment is a draft or in review.',
    });
  });

  it('names the treatment status columns with the stored values, Total last', () => {
    expect(treatmentStatusColumns.map((column) => column.label)).toEqual(['Not started', 'In progress', 'Overdue', 'Complete', 'Not provided', 'Total']);
  });

  it('lays the residual rating by treatment status matrix out Critical to Low, then Not rated', () => {
    const rows = residualByTreatmentStatusRows(riskExposure.residualByTreatmentStatus);
    expect(rows.map((row) => [row.key, row.label, row.values])).toEqual([
      ['Critical', 'Critical', [1, 1, 0, 0, 0, 2]],
      ['High', 'High', [1, 1, 0, 0, 1, 3]],
      ['Moderate', 'Moderate', [0, 0, 0, 1, 0, 1]],
      ['Low', 'Low', [0, 0, 1, 0, 0, 1]],
      ['notRated', 'Not rated', [1, 0, 0, 0, 0, 1]],
    ]);
  });

  it('opens each non-zero matrix figure’s released open Risks by rating and treatment status, and each row Total by the rating alone (UI-SPEC §9.3)', () => {
    const [critical, high, , , notRated] = residualByTreatmentStatusRows(riskExposure.residualByTreatmentStatus);
    expect(critical?.cells).toEqual([
      { href: '/app/risks?residualRating=Critical&treatmentStatus=Not+Started&state=open&stage=released', accessibleName: '1 Risk: Critical, Not started' },
      { href: '/app/risks?residualRating=Critical&treatmentStatus=In+Progress&state=open&stage=released', accessibleName: '1 Risk: Critical, In progress' },
      null,
      null,
      null,
      { href: '/app/risks?residualRating=Critical&state=open&stage=released', accessibleName: '2 Risks: Critical, Total' },
    ]);
    expect(high?.cells?.[4]).toEqual({ href: '/app/risks?residualRating=High&treatmentStatus=none&state=open&stage=released', accessibleName: '1 Risk: High, Not provided' });
    expect(notRated?.cells?.[0]).toEqual({ href: '/app/risks?residualRating=none&treatmentStatus=Not+Started&state=open&stage=released', accessibleName: '1 Risk: Not rated, Not started' });
  });

  it('lists exposed Information Systems by name, the name opening the system’s released open Risks and Critical and High their rating, with Total plain (D-37)', () => {
    expect(exposedSystemRows(riskExposure.exposedSystems)).toEqual([
      {
        key: 'system-1',
        label: 'Alpha system',
        values: [1, 1, 2],
        header: { href: '/app/risks?system=system-1&state=open&stage=released', accessibleName: 'Alpha system: view its released open Risks' },
        cells: [
          { href: '/app/risks?system=system-1&residualRating=Critical&state=open&stage=released', accessibleName: '1 Risk: Alpha system, Critical' },
          { href: '/app/risks?system=system-1&residualRating=High&state=open&stage=released', accessibleName: '1 Risk: Alpha system, High' },
          null,
        ],
      },
      {
        key: 'system-2',
        label: 'Beta system',
        values: [1, 1, 2],
        header: { href: '/app/risks?system=system-2&state=open&stage=released', accessibleName: 'Beta system: view its released open Risks' },
        cells: [
          { href: '/app/risks?system=system-2&residualRating=Critical&state=open&stage=released', accessibleName: '1 Risk: Beta system, Critical' },
          { href: '/app/risks?system=system-2&residualRating=High&state=open&stage=released', accessibleName: '1 Risk: Beta system, High' },
          null,
        ],
      },
    ]);
  });

  it('follows the no-impacted-system note with View Critical and View High, each opening its rating with no impacted system, and nothing without the note', () => {
    expect(exposedSystemsNoteLinks(riskExposure.exposedSystems)).toEqual([
      {
        label: 'View Critical',
        href: '/app/risks?impactedSystem=none&residualRating=Critical&state=open&stage=released',
        accessibleName: 'View Critical Risks with no impacted Information System',
      },
      {
        label: 'View High',
        href: '/app/risks?impactedSystem=none&residualRating=High&state=open&stage=released',
        accessibleName: 'View High Risks with no impacted Information System',
      },
    ]);
    expect(exposedSystemsNoteLinks({ ...riskExposure.exposedSystems, risksWithoutSystem: 0 })).toEqual([]);
  });

  it('notes truncation and Risks without an impacted Information System, in the singular for one', () => {
    expect(exposedSystemsNotes(riskExposure.exposedSystems)).toEqual([
      '1 High or Critical residual Risk has no impacted Information System.',
    ]);
    expect(exposedSystemsNotes({ ...riskExposure.exposedSystems, total: 1_204, truncated: true, risksWithoutSystem: 3 })).toEqual([
      'Showing the top 2 of 1,204 Information Systems.',
      '3 High or Critical residual Risks have no impacted Information System.',
    ]);
    expect(exposedSystemsNotes({ ...riskExposure.exposedSystems, risksWithoutSystem: 0 })).toEqual([]);
  });
});

describe('report scope copy (D-43, D-54, UI-SPEC §9.4)', () => {
  it('says the treatment figures count released Risks only, the status figures include Risks under assessment and the control figures count released Risks with those under assessment apart, in the mitigation-control term', () => {
    expect(reportSectionCopy.dueState.description).toBe('Tracked treatments not yet Complete, by resolve date. Released Risks only.');
    expect(reportSectionCopy.treatmentStatus.description).toBe('All open Risks, by the treatment status recorded on each Risk. Includes Risks under assessment.');
    // Phase 21 (21-16; F-W22; 21-UI-SPEC §4.4): every control section reads Released Risks only, with Under assessment last.
    expect(reportSectionCopy.implementationStatus.description).toBe(
      'Mitigation controls on open Risks by implementation status. Select a status to view the Risks with those mitigation controls. Released Risks only.',
    );
    expect(reportSectionCopy.implementationStatus.columns).toEqual(['Mitigation controls']);
    expect(reportSectionCopy.effectivenessRating.description).toBe(
      'Mitigation controls on open Risks by effectiveness rating. Select a rating to view the Risks with those mitigation controls. Released Risks only.',
    );
    expect(reportSectionCopy.effectivenessRating.columns).toEqual(['Mitigation controls']);
    expect(reportSectionCopy.controlsUnderAssessment).toEqual({
      caption: 'Under assessment',
      description: 'Mitigation controls on open Risks not yet released, by implementation status.',
      rowHeader: 'Implementation status',
      columns: ['Mitigation controls'],
    });
    expect(reportEmptyStates.openRisks).toEqual({ kind: 'cleared', noun: 'open Risks', description: 'Risks appear here when a Risk Assessment identifies them.' });
    expect(reportEmptyStates.mitigationControls).toEqual({ kind: 'cleared', noun: 'mitigation controls', description: 'Mitigation controls appear here when they are added to open Risks.' });
    expect(JSON.stringify({ reportSectionCopy, reportEmptyStates })).not.toMatch(/Control Implementation/i);
  });
});

describe('control-effectiveness rows', () => {
  it('orders implementation statuses as stored, with Not provided last; each row header opens the Risks with those mitigation controls and the figures stay plain (D-36)', () => {
    // Phase 21 (21-16; F-W22): each opens the released open Risks, as the figures count them.
    const header = (status: string) => ({
      href: `/app/risks?mitigationStatus=${status}&stage=released&state=open`,
      accessibleName: `${status}: view the Risks with ${status} mitigation controls`,
    });
    expect(implementationStatusRows(controlEffectiveness.implementationStatus)).toEqual([
      { key: 'existing', label: 'Existing', values: [1], header: header('Existing') },
      { key: 'planned', label: 'Planned', values: [1], header: header('Planned') },
      { key: 'implemented', label: 'Implemented', values: [2], header: header('Implemented') },
      { key: 'retired', label: 'Retired', values: [0], header: header('Retired') },
      // Phase 20 (20-19; ruling 14; F-B25): Not provided opens 20-10's list of the Risks whose controls have no status.
      {
        key: 'notProvided',
        label: 'Not provided',
        values: [1],
        header: {
          href: '/app/risks?mitigationStatus=not-provided&stage=released&state=open',
          accessibleName: 'Not provided: view the Risks with mitigation controls whose implementation status is not recorded',
        },
      },
    ]);
  });

  it('counts the mitigation controls under assessment apart, each row header opening the open Risks under assessment with that status (21-16; F-W22; 11 §8.2)', () => {
    const header = (status: string) => ({
      href: `/app/risks?mitigationStatus=${status}&stage=under-assessment&state=open`,
      accessibleName: `${status}: view the Risks under assessment with ${status} mitigation controls`,
    });
    expect(controlsUnderAssessmentRows(controlEffectiveness.underAssessment.implementationStatus)).toEqual([
      { key: 'existing', label: 'Existing', values: [0], header: header('Existing') },
      { key: 'planned', label: 'Planned', values: [1], header: header('Planned') },
      { key: 'implemented', label: 'Implemented', values: [0], header: header('Implemented') },
      { key: 'retired', label: 'Retired', values: [0], header: header('Retired') },
      {
        key: 'notProvided',
        label: 'Not provided',
        values: [0],
        header: {
          href: '/app/risks?mitigationStatus=not-provided&stage=under-assessment&state=open',
          accessibleName: 'Not provided: view the Risks under assessment with mitigation controls whose implementation status is not recorded',
        },
      },
    ]);
  });

  it('orders effectiveness ratings from Effective to Not Assessed, with Not provided last; each row header opens the Risks with those mitigation controls (D-36)', () => {
    const header = (rating: string, value: string) => ({
      href: `/app/risks?mitigationEffectiveness=${value}&stage=released&state=open`,
      accessibleName: `${rating}: view the Risks with ${rating} mitigation controls`,
    });
    expect(effectivenessRatingRows(controlEffectiveness.effectivenessRating)).toEqual([
      { key: 'effective', label: 'Effective', values: [1], header: header('Effective', 'Effective') },
      { key: 'partiallyEffective', label: 'Partially Effective', values: [1], header: header('Partially Effective', 'Partially+Effective') },
      { key: 'ineffective', label: 'Ineffective', values: [1], header: header('Ineffective', 'Ineffective') },
      { key: 'notAssessed', label: 'Not Assessed', values: [1], header: header('Not Assessed', 'Not+Assessed') },
      {
        key: 'notProvided',
        label: 'Not provided',
        values: [1],
        header: {
          href: '/app/risks?mitigationEffectiveness=none&stage=released&state=open',
          accessibleName: 'Not provided: view the Risks with mitigation controls whose effectiveness is not recorded',
        },
      },
    ]);
  });
});

describe('treatment-performance tiles and rows', () => {
  it('links each tile to the list its figure equals: the overdue and due-soon alerts and the register’s no-target-date list (UI-SPEC §8.2)', () => {
    expect(reportKpiTiles(treatmentPerformance)).toEqual([
      { key: 'overdue', caption: 'Overdue', value: 2, href: '/app/alerts?kind=risk-treatment-overdue' },
      { key: 'due-within-window', caption: 'Due within 14 days', value: 2, href: '/app/alerts?kind=risk-treatment-due-soon' },
      { key: 'no-target-date', caption: 'No resolve date', value: 2, href: '/app/risks?dueState=no-target-date' },
    ]);
    expect(reportKpiTiles({ ...treatmentPerformance, dueWindowDays: 21 })[1]?.caption).toBe('Due within 21 days');
    expect(reportKpiTiles({ ...treatmentPerformance, dueWindowDays: 1 })[1]?.caption).toBe('Due within 1 day');
  });

  it('orders the due states Overdue, due within the window, later, then no target date, each opening its list with a name that says what it counts', () => {
    expect(dueStateRows(treatmentPerformance)).toEqual([
      { key: 'overdue', label: 'Overdue', values: [2], cells: [{ href: '/app/alerts?kind=risk-treatment-overdue', accessibleName: '2 Risks: Overdue' }] },
      { key: 'dueWithinWindow', label: 'Due within 14 days', values: [2], cells: [{ href: '/app/alerts?kind=risk-treatment-due-soon', accessibleName: '2 Risks: Due within 14 days' }] },
      { key: 'later', label: 'Due later', values: [1], cells: [{ href: '/app/risks?dueState=later', accessibleName: '1 Risk: Due later' }] },
      { key: 'noTargetDate', label: 'No resolve date', values: [2], cells: [{ href: '/app/risks?dueState=no-target-date', accessibleName: '2 Risks: No resolve date' }] },
    ]);
  });

  it('orders the recorded treatment statuses as stored, with Not provided last, each opening the open Risks with that status (none for Not provided)', () => {
    expect(treatmentStatusRows(treatmentPerformance.treatmentStatus)).toEqual([
      { key: 'notStarted', label: 'Not started', values: [3], cells: [{ href: '/app/risks?state=open&treatmentStatus=Not+Started', accessibleName: '3 Risks: Not started' }] },
      { key: 'inProgress', label: 'In progress', values: [2], cells: [{ href: '/app/risks?state=open&treatmentStatus=In+Progress', accessibleName: '2 Risks: In progress' }] },
      { key: 'overdue', label: 'Overdue', values: [1], cells: [{ href: '/app/risks?state=open&treatmentStatus=Overdue', accessibleName: '1 Risk: Overdue' }] },
      { key: 'complete', label: 'Complete', values: [1], cells: [{ href: '/app/risks?state=open&treatmentStatus=Complete', accessibleName: '1 Risk: Complete' }] },
      { key: 'notProvided', label: 'Not provided', values: [1], cells: [{ href: '/app/risks?state=open&treatmentStatus=none', accessibleName: '1 Risk: Not provided' }] },
    ]);
  });

  it('carries no figure link for a zero, so a zero due state or treatment status is plain (X-10)', () => {
    const zero = zeroedReport(treatmentPerformance);
    expect(dueStateRows(zero).map((row) => row.cells)).toEqual([[null], [null], [null], [null]]);
    expect(treatmentStatusRows(zero.treatmentStatus).map((row) => row.cells)).toEqual([[null], [null], [null], [null], [null]]);
  });

  it('says how many overdue treatments a truncated list shows, and nothing otherwise', () => {
    expect(mostOverdueNote(treatmentPerformance.mostOverdue)).toBeNull();
    expect(mostOverdueNote({ ...treatmentPerformance.mostOverdue, total: 1_204, truncated: true })).toBe('Showing 1 of 1,204');
  });
});

describe('assessment-throughput tiles and rows', () => {
  it('opens the period’s released Risk Assessments from both tiles, naming the period and the median’s sample, then shows the 90th percentile (D-39; 21-16)', () => {
    const periodReleases = '/app/review/assessments?status=approved&approvedFrom=2026-04-01&approvedTo=2026-09-24';
    expect(reportKpiTiles(assessmentThroughput)).toEqual([
      { key: 'released-in-period', caption: 'Released in period', value: 3, supportingText: 'April 2026 to September 2026', href: periodReleases },
      { key: 'median-days-to-release', caption: 'Median days to release', value: 20, supportingText: 'Across 2 releases', href: periodReleases },
      // Phase 21 (21-16; X-71): under ten releases the percentile is Not available, says how many it needs, and never links.
      { key: 'p90-days-to-release', caption: '90th percentile days to release', value: null, supportingText: '2 of 10 needed' },
    ]);
    const capped = reportKpiTiles({
      ...assessmentThroughput,
      medianDaysToRelease: { value: 20, sampleSize: 5_000, truncated: true },
      p90DaysToRelease: { value: 44, submissionFallbackCount: 0 },
    })[2];
    expect(capped).toEqual({
      key: 'p90-days-to-release', caption: '90th percentile days to release', value: 44, supportingText: 'Across 5,000 releases. Newest 5,000 only.', href: periodReleases,
    });
  });

  it('never shows a missing median as zero, and words a single or capped sample honestly', () => {
    const tiles = (median: AssessmentThroughputReport['medianDaysToRelease']) => reportKpiTiles({ ...assessmentThroughput, medianDaysToRelease: median })[1];
    expect(tiles({ value: null, sampleSize: 0, truncated: false })).toEqual({
      key: 'median-days-to-release',
      caption: 'Median days to release',
      value: null,
      supportingText: 'No release in this period has a submission date.',
      href: '/app/review/assessments?status=approved&approvedFrom=2026-04-01&approvedTo=2026-09-24',
    });
    // 22-23 (pilot amendment 7): 21 §2.3's sample line, as the 90th percentile reads it.
    expect(tiles({ value: 12.5, sampleSize: 1, truncated: false })?.supportingText).toBe('Across 1 release');
    expect(tiles({ value: 14, sampleSize: 12, truncated: false })?.supportingText).toBe('Across 12 releases');
    expect(tiles({ value: 31, sampleSize: 5_000, truncated: true })?.supportingText).toBe('Across 5,000 releases. Newest 5,000 only.');
  });

  it('adds the submission-date line to the median when releases fall back to it, and leaves the 90th percentile as it was (22-23)', () => {
    const report = {
      ...assessmentThroughput,
      medianDaysToRelease: { value: 14, sampleSize: 12, truncated: false },
      p90DaysToRelease: { value: 30, submissionFallbackCount: 3 },
    };
    const [, median, p90] = reportKpiTiles(report);
    expect(median?.supportingText).toBe('Across 12 releases. 3 of these use the submission date, because their stage history starts later.');
    expect(p90?.supportingText).toBe('Across 12 releases. 3 of these use the submission date, because their stage history starts later.');
  });

  it('labels each month short in the chart and in full in the table, marking the current month to date', () => {
    expect(releasedMonthBars(assessmentThroughput.released.months)).toEqual([
      { key: '2026-04-01', label: 'Apr', labelText: 'April 2026', value: 0, partial: false },
      { key: '2026-05-01', label: 'May', labelText: 'May 2026', value: 0, partial: false },
      { key: '2026-06-01', label: 'Jun', labelText: 'June 2026', value: 0, partial: false },
      { key: '2026-07-01', label: 'Jul', labelText: 'July 2026', value: 1, partial: false },
      { key: '2026-08-01', label: 'Aug', labelText: 'August 2026', value: 0, partial: false },
      { key: '2026-09-01', label: 'Sept', labelText: 'September 2026 (to date)', value: 2, partial: true },
    ]);
    const monthRows = releasedMonthRows(assessmentThroughput.released.months, assessmentThroughput.today);
    expect(monthRows.map((row) => [row.key, row.label, row.values])).toEqual([
      ['2026-04-01', 'April 2026', [0]],
      ['2026-05-01', 'May 2026', [0]],
      ['2026-06-01', 'June 2026', [0]],
      ['2026-07-01', 'July 2026', [1]],
      ['2026-08-01', 'August 2026', [0]],
      ['2026-09-01', 'September 2026 (to date)', [2]],
    ]);
  });

  it('opens each non-zero month’s released Risk Assessments, its first day to its last or to today for the current month', () => {
    const monthRows = releasedMonthRows(assessmentThroughput.released.months, assessmentThroughput.today);
    expect(monthRows.map((row) => row.cells)).toEqual([
      [null],
      [null],
      [null],
      [{ href: '/app/review/assessments?status=approved&approvedFrom=2026-07-01&approvedTo=2026-07-31', accessibleName: '1 released in July 2026' }],
      [null],
      [{ href: '/app/review/assessments?status=approved&approvedFrom=2026-09-01&approvedTo=2026-09-24', accessibleName: '2 released in September 2026' }],
    ]);
    // A February ends on its own last day, in a leap year too.
    const february = releasedMonthRows([{ monthStart: '2028-02-01', count: 4, partial: false }], '2028-06-10');
    expect(february[0]?.cells?.[0]?.href).toBe('/app/review/assessments?status=approved&approvedFrom=2028-02-01&approvedTo=2028-02-29');
  });

  it('names the range in the monthly description', () => {
    expect(releasedPerMonthDescription(assessmentThroughput.released.months)).toBe(
      'Risk Assessments released by a Security Analyst in each UTC calendar month, April 2026 to September 2026. Release dates in the lists use your time zone.',
    );
  });

  it('lists the review-scope lifecycle states in request order with their labels, never Draft', () => {
    const lifecycle = (key: string, label: string, count: number) => ({
      key,
      label,
      values: [count],
      cells: [{ href: `/app/review/requests?queue=all&status=${key}`, accessibleName: `${count} ${count === 1 ? 'request' : 'requests'}: ${label}` }],
    });
    expect(requestLifecycleRows(assessmentThroughput.requestsByStatus)).toEqual([
      lifecycle('submitted', 'Submitted', 1),
      lifecycle('questionnaire-in-progress', 'Questionnaire in progress', 2),
      lifecycle('risk-assessment-drafted', 'Risk assessment drafted', 1),
      lifecycle('under-review', 'Under review', 3),
      // The approved row reads Released through the one status mapping, and opens the approved requests.
      lifecycle('approved', 'Released', 5),
      lifecycle('closed', 'Closed', 1),
    ]);
  });
});

describe('the guarded empty fixture', () => {
  it('keeps each report and its dates but sets every count to zero', () => {
    expect(zeroedReport(riskExposure)).toEqual({
      key: 'risk-exposure',
      today: '2026-09-24',
      byResidualRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 },
      byInherentRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 },
      acceptedByResidualRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 },
      residualByTreatmentStatus: {
        Critical: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
        High: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
        Moderate: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
        Low: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
        notRated: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
      },
      exposedSystems: { rows: [], total: 0, truncated: false, risksWithoutSystem: 0 },
      underAssessment: { byResidualRating: { Critical: 0, High: 0, Moderate: 0, Low: 0, notRated: 0, total: 0 } },
      residualRatingByAssessmentType: zeroResidualRatingByAssessmentType(),
      heatMap: riskHeatMapFixture(),
      ...riskExposureAdditionsFixture(),
    });
    expect(zeroedReport(controlEffectiveness)).toEqual({
      key: 'control-effectiveness',
      today: '2026-09-24',
      implementationStatus: { existing: 0, planned: 0, implemented: 0, retired: 0, notProvided: 0, total: 0 },
      effectivenessRating: { effective: 0, partiallyEffective: 0, ineffective: 0, notAssessed: 0, notProvided: 0, total: 0 },
      underAssessment: { implementationStatus: { existing: 0, planned: 0, implemented: 0, retired: 0, notProvided: 0, total: 0 } },
    });
    expect(zeroedReport(treatmentPerformance)).toEqual({
      key: 'treatment-performance',
      today: '2026-09-24',
      dueWindowDays: 14,
      dueState: { overdue: 0, dueWithinWindow: 0, later: 0, noTargetDate: 0, total: 0 },
      treatmentStatus: { notStarted: 0, inProgress: 0, overdue: 0, complete: 0, notProvided: 0, total: 0 },
      dueByTreatmentOwner: { rows: [], total: 0 },
      mostOverdue: { rows: [], total: 0, truncated: false },
    });
    // Months are data even at zero, so they stay, with the current month still partial.
    expect(zeroedReport(assessmentThroughput)).toEqual({
      key: 'assessment-throughput',
      today: '2026-09-24',
      period: 6,
      periodStart: '2026-04-01',
      released: {
        months: [
          { monthStart: '2026-04-01', count: 0, partial: false },
          { monthStart: '2026-05-01', count: 0, partial: false },
          { monthStart: '2026-06-01', count: 0, partial: false },
          { monthStart: '2026-07-01', count: 0, partial: false },
          { monthStart: '2026-08-01', count: 0, partial: false },
          { monthStart: '2026-09-01', count: 0, partial: true },
        ],
        total: 0,
      },
      p90DaysToRelease: { value: null, submissionFallbackCount: 0 },
      medianDaysToRelease: { value: null, sampleSize: 0, truncated: false },
      requestsByStatus: { submitted: 0, questionnaireInProgress: 0, riskAssessmentDrafted: 0, underReview: 0, approved: 0, closed: 0, total: 0 },
      releasedByAssessmentType: zeroReleasedByAssessmentType(),
    });
  });
});

/* Phase 20 (20-20; D-22; 20-UI-SPEC §10): reports by assessment type and their scope filters. */
describe('reports by assessment type', () => {
  it('lists Project, BAU, Other and Not set, each non-zero figure opening the register’s released open list', async () => {
    const { residualByAssessmentTypeRows } = await import('./report-presentation');
    const rows = residualByAssessmentTypeRows({
      rows: [{ assessmentType: 'Project', critical: 2, high: 0, moderate: 1, low: 0, notRated: 0, total: 3 }, { assessmentType: null, critical: 0, high: 0, moderate: 0, low: 0, notRated: 1, total: 1 }],
      total: 4,
    }, { division: 'Finance' });
    expect(rows.map((row) => row.label)).toEqual(['Project', 'BAU', 'Other', 'Not set']);
    expect(rows[0]!.values).toEqual([2, 0, 1, 0, 0, 3]);
    expect(rows[0]!.cells?.[0]).toEqual({ href: '/app/risks?state=open&stage=released&assessmentType=Project&residualRating=Critical&division=Finance', accessibleName: '2 Risks: Project, Critical' });
    expect(rows[0]!.cells?.[1]).toBeNull();
    expect(rows[0]!.cells?.[5]?.href).toBe('/app/risks?state=open&stage=released&assessmentType=Project&division=Finance');
    expect(rows[3]!.cells?.[4]?.href).toBe('/app/risks?state=open&stage=released&assessmentType=none&residualRating=none&division=Finance');
  });

  it('opens the period’s released assessments by type, and leaves the median plain', async () => {
    const { releasedByAssessmentTypeRows } = await import('./report-presentation');
    const rows = releasedByAssessmentTypeRows({ rows: [{ assessmentType: 'BAU', releasedInPeriod: 2, medianDaysToRelease: 4.5 }] }, '2026-06-01', '2026-11-30');
    expect(rows[1]!.label).toBe('BAU');
    expect(rows[1]!.values).toEqual([2, 4.5]);
    expect(rows[1]!.cells).toEqual([{ href: '/app/review/assessments?status=approved&approvedFrom=2026-06-01&approvedTo=2026-11-30&assessmentType=BAU', accessibleName: '2 Risk Assessments: BAU, released in the period' }, null]);
    expect(Number.isNaN(rows[0]!.values[1])).toBe(true);
  });

  it('closes the URL’s scope filters and scopes only the register and assessment links', async () => {
    const { parseReportScopeFilters, reportScopeChips, withReportScope } = await import('./report-presentation');
    expect(parseReportScopeFilters({ assessmentType: 'Project', division: ' Finance ', businessUnit: '' })).toEqual({ assessmentType: 'Project', division: 'Finance' });
    expect(parseReportScopeFilters({ assessmentType: 'Programme', division: 'x'.repeat(201) })).toEqual({});
    expect(reportScopeChips({ assessmentType: 'none', businessUnit: 'Payments' }).map((chip) => `${chip.label}: ${chip.value}`)).toEqual(['Assessment type: Not set', 'Business unit: Payments']);
    expect(withReportScope('/app/risks?state=open', { assessmentType: 'BAU' })).toBe('/app/risks?state=open&assessmentType=BAU');
    expect(withReportScope('/app/alerts?kind=x', { assessmentType: 'BAU' })).toBe('/app/alerts?kind=x');
  });
});

/*
 * Phase 21 (21-16 Task 2; D-20, D-26; ruling 17; 21-UI-SPEC §3.2 item 5, §4.4, §10): the exposure report's Information
 * Assets, Risk Types and accepted risks and exceptions, each figure opening the register list Strapi counted it from.
 */
describe('risk-exposure additions (21-16)', () => {
  const assets = {
    rows: [
      { documentId: 'asset-1', name: 'Customer records', critical: 2, high: 0, total: 2 },
      { documentId: 'asset-2', name: 'Payroll data', critical: 0, high: 1, total: 1 },
    ],
    total: 12,
    truncated: true,
  };

  it('ranks the Information Assets in the systems’ anatomy: the name and the Critical and High figures link, Total stays plain', () => {
    expect(reportSectionCopy.exposedInformationAssets.columns).toEqual(['Critical', 'High', 'Total']);
    expect(reportSectionCopy.exposedInformationAssets.rowHeader).toBe('Information Asset');
    expect(exposedInformationAssetRows(assets)).toEqual([
      {
        key: 'asset-1',
        label: 'Customer records',
        values: [2, 0, 2],
        header: { href: '/app/risks?asset=asset-1&state=open&stage=released', accessibleName: 'Customer records: view its released open Risks' },
        cells: [
          { href: '/app/risks?asset=asset-1&residualRating=Critical&state=open&stage=released', accessibleName: '2 Risks: Customer records, Critical' },
          null,
          null,
        ],
      },
      {
        key: 'asset-2',
        label: 'Payroll data',
        values: [0, 1, 1],
        header: { href: '/app/risks?asset=asset-2&state=open&stage=released', accessibleName: 'Payroll data: view its released open Risks' },
        cells: [
          null,
          { href: '/app/risks?asset=asset-2&residualRating=High&state=open&stage=released', accessibleName: '1 Risk: Payroll data, High' },
          null,
        ],
      },
    ]);
    expect(exposedInformationAssetsNotes(assets)).toEqual(['Showing the top 2 of 12 Information Assets.']);
    expect(exposedInformationAssetsNotes({ ...assets, total: 2, truncated: false })).toEqual([]);
  });

  it('lists the Risk Types with Critical, High and All ratings, the name opening the type and each rating figure its list, All ratings plain', () => {
    const riskTypes = {
      rows: [
        { riskTypeDocumentId: 'type-1', name: 'Cyber', critical: 1, high: 2, all: 5 },
        { riskTypeDocumentId: 'type-2', name: 'Privacy', critical: 0, high: 0, all: 3 },
      ],
      total: 14,
    };
    expect(reportSectionCopy.riskTypes.columns).toEqual(['Critical', 'High', 'All ratings']);
    expect(reportSectionCopy.riskTypes.rowHeader).toBe('Risk Type');
    expect(riskTypeRows(riskTypes)).toEqual([
      {
        key: 'type-1',
        label: 'Cyber',
        values: [1, 2, 5],
        header: { href: '/app/risks?riskType=type-1&state=open&stage=released', accessibleName: 'Cyber: view its released open Risks' },
        cells: [
          { href: '/app/risks?riskType=type-1&residualRating=Critical&state=open&stage=released', accessibleName: '1 Risk: Cyber, Critical' },
          { href: '/app/risks?riskType=type-1&residualRating=High&state=open&stage=released', accessibleName: '2 Risks: Cyber, High' },
          null,
        ],
      },
      {
        key: 'type-2',
        label: 'Privacy',
        values: [0, 0, 3],
        header: { href: '/app/risks?riskType=type-2&state=open&stage=released', accessibleName: 'Privacy: view its released open Risks' },
        cells: [null, null, null],
      },
    ]);
    expect(riskTypesNotes(riskTypes)).toEqual(['Showing the top 2 of 14 Risk Types.']);
    expect(riskTypesNotes({ ...riskTypes, total: 2 })).toEqual([]);
  });

  it('counts accepted risks and exceptions by review state, each cell opening the Accepted risks view in that state, exceptions adding exception=yes', () => {
    expect(reportSectionCopy.acceptedReviews).toMatchObject({
      caption: 'Accepted risks and exceptions',
      rowHeader: 'Review state',
      columns: ['Accepted risks', 'Exceptions'],
    });
    expect(reportSectionCopy.acceptedReviews.description.endsWith('Accepted risks and exceptions on released open Risks.')).toBe(true);
    const rows = acceptedReviewRows({
      accepted: { overdue: 3, dueSoon: 1, notConfirmed: 0, reviewerMissing: 2 },
      exceptions: { overdue: 1, dueSoon: 0, notConfirmed: 0, reviewerMissing: 0 },
    });
    expect(rows.map((row) => [row.key, row.label, row.values])).toEqual([
      ['overdue', 'Overdue', [3, 1]],
      ['due-soon', 'Due soon', [1, 0]],
      ['not-confirmed', 'Not confirmed', [0, 0]],
      ['reviewer-missing', 'Reviewer needed', [2, 0]],
    ]);
    expect(rows[0]?.cells).toEqual([
      { href: '/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=overdue', accessibleName: '3 Risks: Overdue, Accepted risks' },
      { href: '/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=overdue&exception=yes', accessibleName: '1 Risk: Overdue, Exceptions' },
    ]);
    expect(rows[2]?.cells).toEqual([null, null]);
    expect(rows[3]?.cells?.[0]).toEqual({
      href: '/app/risks?stage=released&state=open&treatmentAction=Accept&decisionReview=reviewer-missing',
      accessibleName: '2 Risks: Reviewer needed, Accepted risks',
    });
  });
});

describe('treatment performance by owner (21-16)', () => {
  it('heads the table Treatment owner, Overdue, Due soon and Total, each non-zero figure opening the owner’s released dueState list', () => {
    const owners = {
      rows: [{ treatmentOwner: { documentId: 'user-1', displayName: 'Ann Lee' }, overdue: 1, dueSoon: 0, total: 1 }],
      total: 1,
    };
    expect(reportSectionCopy.dueByTreatmentOwner.columns).toEqual(['Overdue', 'Due soon', 'Total']);
    expect(reportSectionCopy.dueByTreatmentOwner.rowHeader).toBe('Treatment owner');
    expect(dueByTreatmentOwnerRows(owners)).toEqual([{
      key: 'user-1',
      label: 'Ann Lee',
      values: [1, 0, 1],
      cells: [
        { href: '/app/risks?stage=released&state=open&treatmentOwner=user-1&dueState=overdue', accessibleName: '1 Risk: Ann Lee, Overdue' },
        null,
        null,
      ],
    }]);
    expect(dueByTreatmentOwnerNotes(owners)).toEqual([]);
    expect(dueByTreatmentOwnerNotes({ ...owners, total: 11 })).toEqual(['Showing the top 1 of 11 treatment owners.']);
  });
});

/*
 * 22-23 Task 4 (P22-E1 item 8; P22-E2 item 4; 21-REVIEW LW-06): each ageing table's Not recorded row is the served count,
 * the queue's `ageBand=not-recorded` list, never the total less the stage rows. A table that does not add up is drawn as
 * served, so the gap stays visible instead of being folded into Not recorded.
 */
describe('queue ageing tables (22-23; LW-06)', () => {
  const bands = { '0-2': 0, '3-5': 0, '6-10': 0, 'over-10': 0, 'not-recorded': 0 };
  const none = { rows: [], total: 0, notRecorded: 0 };

  it('an ageing table that does not add up shows its gap', () => {
    // Five open: two in Intake, one not recorded, and two whose latest stage row is outside the open stages.
    const team = { rows: [{ stage: 'intake' as const, bands: { ...bands, '0-2': 2 }, total: 2 }], total: 5, notRecorded: 1 };
    const view = queueAgeingViews({ team, yours: none }).team;

    expect(view.total).toBe(5);
    expect(view.rows.map((row) => [row.key, row.total])).toEqual([['intake', '2'], ['not-recorded', '1']]);
    const notRecorded = view.rows[1]?.cells.find((cell) => cell.band === 'not-recorded');
    expect(notRecorded?.count).toBe(1);
    expect(notRecorded?.link).toEqual({ href: '/app/review/requests?queue=open&ageBand=not-recorded', accessibleName: '1 open request not recorded' });
    // Rows plus Not recorded fall short of the total: the page shows the table unbalanced.
    const drawn = view.rows.reduce((sum, row) => sum + Number(row.total), 0);
    expect(drawn).toBeLessThan(view.total);
  });

  it('draws the served Not recorded count for Yours, and no Not recorded row at 0', () => {
    const yours = { rows: [{ stage: 'drafting' as const, bands: { ...bands, '3-5': 1 }, total: 1 }], total: 3, notRecorded: 2 };
    const balanced = { rows: [{ stage: 'intake' as const, bands: { ...bands, '0-2': 2 }, total: 2 }], total: 4, notRecorded: 0 };
    const views = queueAgeingViews({ team: balanced, yours });

    expect(views.team.rows.map((row) => row.key)).toEqual(['intake']);
    expect(views.yours.rows.map((row) => [row.key, row.total])).toEqual([['drafting', '1'], ['not-recorded', '2']]);
    expect(views.yours.rows[1]?.cells.find((cell) => cell.band === 'not-recorded')?.link?.accessibleName).toBe('2 open requests not recorded, assigned to you');
  });
});
