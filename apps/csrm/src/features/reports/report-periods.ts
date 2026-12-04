import type { components } from '../../lib/api/generated/schema';
import type { ReportKey } from './report-copy';

/*
 * The throughput periods, in calendar months. They live apart from report-schema.ts, which defines
 * the report parsers with zod, so the period control in the browser reads them without downloading
 * the validation library (plan 08-13, D-24). report-schema.ts re-exports both.
 */
export const reportPeriods = [6, 12] as const satisfies readonly components['schemas']['AssessmentThroughputReport']['period'][];
export type ReportPeriod = (typeof reportPeriods)[number];

/**
 * Phase 21 (21-08; ruling 15; F-B16): the web's zod-free mirror of Strapi's REPORT_PARAMETERS (report-query.ts), which
 * says which report takes the period and which the request scope (assessment type, division, business unit). The
 * report page, the report service and the report export action read it, so each sends exactly what Strapi's parser
 * admits; Strapi re-parses every read and export.
 */
export const REPORT_PARAMETERS = Object.freeze({
  'risk-exposure': Object.freeze({ period: false, scope: true }),
  'treatment-performance': Object.freeze({ period: false, scope: false }),
  'assessment-throughput': Object.freeze({ period: true, scope: true }),
  'control-effectiveness': Object.freeze({ period: false, scope: false }),
  'cycle-times': Object.freeze({ period: true, scope: true }),
  // Phase 21 (21-11; D-13; F-B16): the risk trend takes the period and the scope.
  'risk-trend': Object.freeze({ period: true, scope: true }),
  // Phase 21 (21-14; D-03, D-21 to D-23; F-B16): AI assistance takes the period and no scope.
  'ai-assistance': Object.freeze({ period: true, scope: false }),
} as const) satisfies Readonly<Record<ReportKey, Readonly<{ period: boolean; scope: boolean }>>>;

/** The reports that take a period. */
export type PeriodReportKey = { [K in ReportKey]: (typeof REPORT_PARAMETERS)[K]['period'] extends true ? K : never }[ReportKey];
/** The reports that take the request scope. */
export type ScopedReportKey = { [K in ReportKey]: (typeof REPORT_PARAMETERS)[K]['scope'] extends true ? K : never }[ReportKey];

/**
 * Each period report's period when the URL names none (Strapi's REPORT_DEFAULT_PERIODS): six months, and twelve for the
 * risk trend (21-11; D-13; 21-UI-SPEC §4.1, UI-D10); six for AI assistance (21-14; §4.3).
 */
export const REPORT_DEFAULT_PERIODS = Object.freeze({
  'assessment-throughput': 6,
  'cycle-times': 6,
  'risk-trend': 12,
  'ai-assistance': 6,
} as const) satisfies Readonly<Record<PeriodReportKey, ReportPeriod>>;

/** True for a report whose REPORT_PARAMETERS entry takes a period. */
export function isPeriodReportKey(key: ReportKey): key is PeriodReportKey {
  return REPORT_PARAMETERS[key].period;
}

/** A period report's period from its URL value: exactly 6 or 12, otherwise the report's default (UI-D8). */
export function reportPeriodOf(key: PeriodReportKey, value: unknown): ReportPeriod {
  const period = Array.isArray(value) ? value[0] : value;
  if (period === '6' || period === 6) return 6;
  if (period === '12' || period === 12) return 12;
  return REPORT_DEFAULT_PERIODS[key];
}
