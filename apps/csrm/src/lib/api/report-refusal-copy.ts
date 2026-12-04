import type { ConflictReason } from './conflict-reasons';

/*
 * 21-UI-SPEC §11, family Z (pilot amendment 8; form 15): what a refused report read, drill-down or list filter tells the
 * person. No write exists, so every Z refusal is a read refusal, kinds as Phase 10 §10.2. Family Z lives here, not in
 * refusal-copy.ts, because refusal-copy.ts loads in client modules on routes with fixed byte budgets, so a family added
 * there would ship on each of them; this is families X's and Y's form (risk-table-refusal-copy.ts,
 * treatment-refusal-copy.ts). Plain and zod-free, with no directive, importing no value from refusal-copy.ts. 21-10 added
 * the drill-down refusal beside the list filter's.
 */

/** Z1's kinds: a blocked refusal is recovered by a change elsewhere (here, Clear filters); a retryable one by trying again. */
export type ReportRefusal =
  | { readonly kind: 'blocked'; readonly message: string }
  | { readonly kind: 'retryable' };

/** Z1's 400 queue or register filter value (`stage`, `ageBand`, a position): the filtered error, with `Clear filters`. */
export const LIST_FILTER_NOT_RECOGNISED = 'One of these filters isn’t recognised.';

/**
 * A refused queue or register read (Z1): a 400, which the list's query parser answers with LIST_FILTER_INVALID for every
 * value it refuses, is the filtered error; anything else (network, timeout, 5xx) keeps the locked `We couldn’t load
 * {noun}` with `Try again`, the list's own error state.
 */
export function listFilterRefusal(status: number | undefined, reason?: ConflictReason | null): ReportRefusal {
  if (status === 400 && (reason === undefined || reason === null || reason === 'LIST_FILTER_INVALID')) {
    return { kind: 'blocked', message: LIST_FILTER_NOT_RECOGNISED };
  }
  return { kind: 'retryable' };
}

/** Z1's 400 drill-down parameter: the stale link, under the page header, with the way back to its report. */
export type StaleLinkRefusal = {
  readonly kind: 'blocked';
  readonly state: 'stale-link';
  readonly message: string;
  readonly action: string;
};

/** A refused drill-down read (Z1): the stale link, the Reports permission state, or the retryable error. */
export type ReportRecordsRefusal =
  | StaleLinkRefusal
  | { readonly kind: 'blocked'; readonly state: 'permission'; readonly message: string }
  | { readonly kind: 'retryable' };

/** Z1's 400 drill-down parameter (an unknown point, stage, measure, outcome, window or period), for `reportTitle`. */
export function staleLinkRefusal(reportTitle: string): StaleLinkRefusal {
  return {
    kind: 'blocked',
    state: 'stale-link',
    message: `This link doesn’t match a figure any more. Go back to ${reportTitle} and choose the figure again.`,
    action: `Back to ${reportTitle}`,
  };
}

/**
 * A refused drill-down read (Z1; pilot amendment 9): a 400, which Strapi's closed parser answers with
 * REPORT_RECORDS_QUERY_INVALID, is the stale link; any 403 is the Reports permission state, `You don’t have access to
 * reports`, whatever its body says (ruling 13: no reason reaches the page); anything else (network, timeout, 5xx) keeps
 * the locked `We couldn’t load {noun}` with `Try again`. A 404 is the not-found page, which the page decides first.
 */
export function reportRecordsRefusal(status: number | undefined, reason: ConflictReason | null | undefined, reportTitle: string): ReportRecordsRefusal {
  if (status === 400 && (reason === undefined || reason === null || reason === 'REPORT_RECORDS_QUERY_INVALID')) return staleLinkRefusal(reportTitle);
  if (status === 403) return { kind: 'blocked', state: 'permission', message: 'You don’t have access to reports' };
  return { kind: 'retryable' };
}
