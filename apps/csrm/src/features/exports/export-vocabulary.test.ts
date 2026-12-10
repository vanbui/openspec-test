import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { statusPresentation } from '@/components/csrm/status-badge';
import { alertKindLabels, alertUrgencyLabels } from '@/features/alerts/alert-presentation';
import { reportCopy, reportKeys } from '@/features/reports/report-copy';
import { reportSectionCopy, treatmentStatusColumns } from '@/features/reports/report-presentation';
import { ageBandLabel, ageBands, requestStages } from '@/features/reports/metrics-format';
import { aiRunOutcomes } from '@/features/reports/metrics-format';
import { aiRunOutcomeLabel, requestStageLabel } from '@/features/reports/metrics-status-presentation';
import { requestHolderPresentation } from '@/features/requests/request-domain';
import { riskRegisterStageLabels, riskRegisterStateLabels, riskTreatmentDueStateLabels } from '@/features/risks/risk-domain';
import { decisionReviewStateLabels, riskPartLabels } from '@/features/treatment/treatment-status-presentation';

import { exportLabel, exportReport, exportViewColumns, exportViewMeta, exportVocabulary, importColumns } from './export-vocabulary';

/*
 * The web's copy of the one export vocabulary (19-04; D-06, D-07, D-31, D-33). It is byte-identical to Strapi's, its
 * labels equal the web's one status mapping family by family, each view's visible headers are the headers its list
 * shows, and each report's tables are the tables its page renders. Drift on either side fails here.
 */

const webPath = resolve(process.cwd(), 'src/features/exports/export-vocabulary.json');
const strapiPath = resolve(process.cwd(), '../backend/src/csrm/exports/export-vocabulary.json');
const source = (file: string) => readFileSync(resolve(process.cwd(), 'src', file), 'utf8');

function labelsOf<T extends Record<string, { label: string }>>(family: T): Record<string, string> {
  return Object.fromEntries(Object.entries(family).map(([value, presentation]) => [value, presentation.label]));
}

/** Each family, and the web mapping it must equal (decision 16: approved reads Released). */
const FAMILY_PARITY: Record<string, Record<string, string>> = {
  requestStatus: labelsOf(statusPresentation.request),
  questionnaireStatus: labelsOf(statusPresentation.questionnaire),
  assessmentStatus: labelsOf(statusPresentation.assessment),
  treatmentStatus: labelsOf(statusPresentation.treatment),
  treatmentDueState: { ...riskTreatmentDueStateLabels },
  riskStage: { ...riskRegisterStageLabels },
  riskState: { ...riskRegisterStateLabels },
  requestHolder: labelsOf(requestHolderPresentation),
  alertKind: { ...alertKindLabels },
  alertUrgency: { ...alertUrgencyLabels },
  // Phase 17 (D-06; W12): the stage the exports show, as the one status mapping labels it.
  stage: labelsOf(statusPresentation.stage),
  // Phase 17.1 (D-53; 17.1-UI-SPEC §1, X-42): the review and acceptance values, as the one status mapping labels them.
  review: labelsOf(statusPresentation.review),
  peerApproval: labelsOf(statusPresentation.peerApproval),
  decisionState: labelsOf(statusPresentation.decisionState),
  viewerDecisionState: labelsOf(statusPresentation.viewerDecisionState),
  // Phase 20 (20-16; pilot amendments 9 and 10): the decision review words and the part labels, from the owner pages' module.
  decisionReview: { ...decisionReviewStateLabels },
  riskPart: { ...riskPartLabels },
  // Phase 21 (21-07; ruling 12; F-W10; 21-UI-SPEC pilot amendments 7 and 10): the queue export's Stage and Time in stage
  // chips, from the report-only stage module and the one band formatter, never from status-badge.tsx.
  requestStage: Object.fromEntries(requestStages.map((stage) => [stage, requestStageLabel(stage)])),
  ageBand: Object.fromEntries(ageBands.map((band) => [band, ageBandLabel(band)])),
  // Phase 21 (21-14; F-W10; pilot amendment 7): the failed-runs table's outcomes, from the report-only outcome module.
  aiRunOutcome: Object.fromEntries(aiRunOutcomes.map((outcome) => [outcome, aiRunOutcomeLabel(outcome)])),
};

/** The list component each view mirrors: its visible labels are that component's `header:` values. */
const VIEW_COMPONENTS: Record<string, string> = {
  'risk-register': 'features/risks/risk-register.tsx',
  requests: 'features/assessments/assessment-list.tsx',
  'risk-assessments': 'features/assessments/assessment-list.tsx',
  questionnaires: 'features/questionnaires/questionnaire-review-list.tsx',
  'my-questionnaires': 'features/questionnaires/questionnaire-list.tsx',
  alerts: 'features/alerts/alert-list.tsx',
  'my-requests': 'features/requests/request-table.tsx',
  'my-risk-assessments': 'features/assessments/released-assessment-list.tsx',
  // Phase 20 (20-18; 20-09's hand-off): My risks and treatments' nine visible headers are the list's.
  'my-risks': 'features/my-risks/my-risks-list.tsx',
};

/**
 * The administration list's headers per collection (administration-workspace.tsx). Each is one export column, except
 * `Sensitive-data flags`, which the export writes as its three flags, one value per cell (D-06).
 */
const REFERENCE_HEADERS: Record<string, readonly string[]> = {
  'risk-types': ['Name', 'Description', 'Applicable controls'],
  controls: ['Control number', 'Name', 'Framework', 'Type', 'Reference'],
  'information-systems': ['Name', 'Owner', 'Business criticality', 'Type', 'Environment', 'Deployment model', 'Lifecycle', 'Internet-facing'],
  'information-assets': ['Name', 'Type', 'Classification', 'Location'],
};

/** Each report's tables: the report section each renders as a ReportTable, in page order. */
const REPORT_SECTIONS: Record<string, readonly (keyof typeof reportSectionCopy)[]> = {
  // Phase 20 (20-11; pilot amendment 7): each type table directly after its neighbour.
  // Phase 21 (21-16; D-19; F-B16, F-W10): the matrix after the ratings, the assets, Risk Types and review states after the
  // systems, the owners last on treatment performance and Under assessment last on control effectiveness.
  'risk-exposure': [
    'ratings', 'riskMatrix', 'residualByTreatmentStatus', 'residualRatingByAssessmentType', 'exposedSystems', 'exposedInformationAssets',
    'riskTypes', 'acceptedReviews', 'underAssessment',
  ],
  'treatment-performance': ['dueState', 'treatmentStatus', 'dueByTreatmentOwner'],
  'assessment-throughput': ['releasedPerMonth', 'releasedByAssessmentType', 'requestLifecycle'],
  'control-effectiveness': ['implementationStatus', 'effectivenessRating', 'controlsUnderAssessment'],
  // Phase 21 (21-08; D-19; F-W10): the cycle-times page's four sections, each a table named as the page names it.
  'cycle-times': ['timeInEachStage', 'slowestItems', 'rounds', 'queueAgeing'],
  // Phase 21 (21-11; D-19; F-W10): the Risk trend page's one section, its table named as the page names it.
  'risk-trend': ['residualTrend'],
  // Phase 21 (21-14; D-19; F-W10): the AI assistance page's four tables, each named as the page names its section.
  'ai-assistance': ['failedRuns', 'runsPerMonth', 'runsByOperationAndProvider', 'proposalOutcomes'],
};

const kebab = (value: string) => value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/*
 * Phase 21 (21-16): the two sections whose table key is not their copy key's kebab form: the review states' table is named
 * for its section's caption, and control effectiveness's Under assessment shares risk exposure's table key.
 */
const TABLE_KEYS: Partial<Record<keyof typeof reportSectionCopy, string>> = {
  acceptedReviews: 'accepted-risks-and-exceptions',
  controlsUnderAssessment: 'under-assessment',
};
const tableKey = (section: keyof typeof reportSectionCopy) => TABLE_KEYS[section] ?? kebab(section);

describe('the export vocabulary (web copy)', () => {
  it('is byte-identical to the Strapi vocabulary', () => {
    expect(readFileSync(webPath).equals(readFileSync(strapiPath))).toBe(true);
  });

  it('label parity: every family maps each stored value to the label the web’s one mapping shows', () => {
    expect(Object.keys(exportVocabulary.labels).sort()).toEqual(Object.keys(FAMILY_PARITY).sort());
    for (const [family, labels] of Object.entries(FAMILY_PARITY)) {
      expect(exportVocabulary.labels[family], family).toEqual(labels);
    }
    expect(exportLabel('requestStatus', 'approved')).toBe('Released');
    expect(exportLabel('assessmentStatus', 'approved')).toBe('Released');
    expect(exportLabel('riskState', 'withdrawn')).toBe('Withdrawn');
  });

  it('each list view’s visible labels are headers its list component shows', () => {
    for (const [view, file] of Object.entries(VIEW_COMPONENTS)) {
      const text = source(file);
      for (const column of exportViewColumns(view).filter((entry) => entry.visible)) {
        expect(text, `${view}: ${column.label}`).toContain(`header: '${column.label}'`);
      }
    }
  });

  it('each reference view holds every header its administration list shows', () => {
    const text = source('features/administration/administration-workspace.tsx');
    for (const [view, headers] of Object.entries(REFERENCE_HEADERS)) {
      const labels = exportViewColumns(view).map((column) => column.label);
      for (const header of headers) {
        expect(text).toContain(`header: '${header}'`);
        expect(labels, `${view}: ${header}`).toContain(header);
      }
    }
    expect(exportViewColumns('information-assets').map((column) => column.label)).toEqual(
      expect.arrayContaining(['Contains personal data', 'Contains legal data', 'Contains credit card data']),
    );
  });

  it('each report’s tables are the tables its page renders, with the section captions and columns', () => {
    expect(Object.keys(exportVocabulary.reports).sort()).toEqual([...reportKeys].sort());
    for (const key of reportKeys) {
      const report = exportReport(key);
      expect(report.heading).toBe(reportCopy(key).title);
      expect(report.slug).toBe(`${key}-report`);
      const sections = REPORT_SECTIONS[key];
      expect(report.tables.map((table) => table.key)).toEqual(sections.map(tableKey));
      report.tables.forEach((table, index) => {
        const section = reportSectionCopy[sections[index]] as { caption: string; rowHeader: string; columns?: readonly string[] };
        const columns = section.columns ?? treatmentStatusColumns.map((column) => column.label);
        expect(table.heading, table.key).toBe(section.caption);
        expect(table.columns.map((column) => column.label), table.key).toEqual([section.rowHeader, ...columns]);
      });
    }
  });

  it('serves the register’s visible columns first and its meta, from a module safe for client components', () => {
    const columns = exportViewColumns('risk-register');
    const firstHidden = columns.findIndex((column) => !column.visible);
    expect(firstHidden).toBeGreaterThan(0);
    expect(columns.slice(firstHidden).every((column) => !column.visible)).toBe(true);
    expect(exportViewMeta('risk-register')).toMatchObject({ slug: 'risk-register', heading: 'Risk register', records: 'risks' });
    expect(importColumns('controls').naturalKey).toBe('controlNumber');
    const module = source('features/exports/export-vocabulary.ts');
    expect(module).not.toMatch(/from ['"]zod['"]/);
    expect(module).not.toMatch(/server-only/);
  });

  /*
   * 20-23, the operator's first ruling carried from 20-21 (20-UI-SPEC §6.2; UI-D12): the treatment due state's
   * no-target-date reads `No resolve date` in the vocabulary, so the register's filter and chip use the family's one
   * label map and no second map of the register's own.
   */
  it('reads the due state without a resolve date as No resolve date, in one label map', async () => {
    expect(exportLabel('treatmentDueState', 'no-target-date')).toBe('No resolve date');
    const domain = await import('@/features/risks/risk-domain');
    expect(domain.riskTreatmentDueStateLabels['no-target-date']).toBe('No resolve date');
    expect(domain).not.toHaveProperty('riskRegisterDueStateFilterLabels');
    for (const file of ['features/risks/risk-register-chips.ts', 'features/risks/risk-register-more-filters.tsx']) {
      expect(source(file), file).not.toContain('riskRegisterDueStateFilterLabels');
    }
  });

  /*
   * 20-23, the operator's second ruling carried from 20-21 (20-UI-SPEC §10): the analyst's Risk assessments export
   * writes the list's columns as they show: `Assessment type` visible, as the list shows it, and `Division` and
   * `Business unit` offered hidden, as the list's Columns offers them.
   */
  it('exports the analyst list’s assessment type, with division and business unit offered hidden', () => {
    const columns = exportViewColumns('risk-assessments');
    expect(columns.filter((column) => column.visible).map((column) => column.key)).toEqual([
      'assessmentNumber', 'requestTitle', 'status', 'riskCount', 'highestResidualRating', 'draftInitiatedBy', 'releasedAt', 'assessmentType',
    ]);
    expect(columns.map((column) => [column.key, column.label, column.visible])).toEqual(expect.arrayContaining([
      ['assessmentType', 'Assessment type', true],
      ['division', 'Division', false],
      ['businessUnit', 'Business unit', false],
    ]));
  });
});
