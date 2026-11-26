/*
 * The risk table's columns (18-UI-SPEC §2.3; D-07): the default view's columns in order, every other readable field for
 * the column chooser, and how each cell reads. Headers come from the Risk form's labels (16-11's RISK_FIELD_LABELS); before
 * release the treatment columns carry 17.1 §2.6's recommendation labels, as the editor does. Exception fields are not
 * offered before release (17.1 D-44). Dates read as X-3 calendar dates with no due or overdue marker from any date (G-16).
 * Pure and zod-free (08-13). Each column names its kind, from which the grid picks the cell's editor (18-12).
 */

import type { AnalystRiskDetail } from '@/features/assessments/assessment-schema';
import { contestMarkerText } from '@/features/contest-points/contest-marker-text';
import { RISK_FIELD_LABELS } from '@/features/risk-curation/risk-field-labels';
import { englishList, formatCount } from '@/lib/copy/english';
import { RATING_STAGE_FIELDS, readServedScale, type ScaleKind, type ServedScale } from './risk-scale-domain';

export type RiskTableColumnKind =
  | 'identifier' | 'text' | 'longText' | 'pickList' | 'person' | 'record' | 'date'
  | 'likelihood' | 'consequence' | 'rating' | 'controls' | 'computed';

/** A risk row as the analyst detail serves it. */
export type RiskTableRow = AnalystRiskDetail;

/** The display names the read serves beside the rows: people and records by documentId. Ids never show. */
export type RiskTableLookups = {
  people?: Readonly<Record<string, string>>;
  records?: Readonly<Record<string, string>>;
};

export type RiskTableColumn = {
  key: string;
  header: string;
  kind: RiskTableColumnKind;
  /** Whether the field may be written on this row; the table's mode decides whether anything may be written at all. */
  editable: (row: RiskTableRow) => boolean;
  /** The cell's display value, or null for an empty field (`Not set`). */
  display: (row: RiskTableRow) => string | null;
  /** The risk field the column writes, when it writes one. */
  field?: string;
  /** A pick list's closed vocabulary, in the contract's order (RiskMutationRequest's enums). */
  options?: readonly string[];
  /** Submission needs the field (17.1's readiness): empty, it reads `Needed to submit`, flagged and not blocked (D-11). */
  needed?: boolean;
  /** A computed column: whether the row holds what it counts (18-02's `present` filter, which 18-17's figures open). */
  present?: (row: RiskTableRow) => boolean;
  /** A computed column's `oneOf` values for the row (Decision: the state, as the export tags it). */
  tags?: (row: RiskTableRow) => readonly string[];
};

/**
 * What the Risks route reads beside the rows for the computed columns, by risk documentId: 17.2's contest counts
 * (`contestPoints.byRisk`, open and answered) and 17's undecided response items, null when that read failed, so the
 * column is not offered rather than read as none.
 */
export type RiskTableFacts = {
  contestByRisk?: Readonly<Record<string, { open: number; answered: number }>>;
  responsesAwaitingByRisk?: Readonly<Record<string, number>> | null;
};

/**
 * The fields 17.1's submission readiness asks of each risk (its risk keys: the statement, both stages' ratings through
 * their inputs, an eligible risk owner, and the recommendation's treatment and plan). Strapi's readiness stays the gate.
 */
export const NEEDED_TO_SUBMIT: ReadonlySet<string> = new Set([
  'riskStatement', 'inherentLikelihood', 'highestInherentConsequence', 'residualLikelihood', 'highestResidualConsequence',
  'riskOwner', 'treatmentAction', 'treatmentPlan',
]);

/** One of a risk's mitigation controls as the read serves it (RiskControlSummary). */
export type RiskTableControl = { documentId: string; controlNumber: string | null; title: string | null; status: string | null };

/** The risk's mitigation controls on the analyst read (18-06's `controlImplementations`), or none. */
export function controlsOf(row: RiskTableRow): readonly RiskTableControl[] {
  const served = (row as unknown as { controlImplementations?: unknown }).controlImplementations;
  return Array.isArray(served) ? (served as RiskTableControl[]) : [];
}

const controlCount = new Intl.NumberFormat('en-AU');
/** §2.3: `{n} {control|controls}`, or null for none. */
export function controlsLabel(count: number): string | null {
  return count === 0 ? null : `${controlCount.format(count)} ${count === 1 ? 'control' : 'controls'}`;
}

/** §2.3: the cell line's `{control number} · {title} · {status}` for one control. */
export function controlLine(control: RiskTableControl): string {
  return [control.controlNumber, control.title, control.status].filter((part): part is string => Boolean(part && part.trim())).join(' · ');
}

/**
 * The closed vocabularies the pick lists offer (§2.4), as the contract's RiskMutationRequest enumerates them; the risk
 * table's schema (risk-table-schema.ts) validates the same lists on the server side of the web, and Strapi re-validates
 * every save. Held here, zod-free, so the grid's client module carries no schema code.
 */
export const PICK_LIST_OPTIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  treatmentAction: ['Accept', 'Treat'],
  treatmentStatus: ['Not Started', 'In Progress', 'Overdue', 'Complete'],
  dataClassification: ['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive'],
  controlEffectiveness: ['Effective', 'Partially Effective', 'Ineffective', 'Not Assessed'],
  riskVelocity: ['Low', 'Moderate', 'High', 'Very High'],
});

/** §2.3's default view, in order. */
export const DEFAULT_COLUMN_KEYS: readonly string[] = Object.freeze([
  'riskNumber',
  'riskStatement',
  'riskType',
  'riskCategory',
  'inherentLikelihood',
  'highestInherentConsequence',
  'inherentRating',
  'residualLikelihood',
  'highestResidualConsequence',
  'residualRating',
  'treatmentAction',
  'treatmentPlan',
  'riskOwner',
  'treatmentOwner',
  'targetDate',
  'treatmentResolveDate',
  'treatmentStatus',
  'mitigationControls',
  'informationSystemImpacted',
  'informationAssetImpacted',
  'dataClassification',
]);

/** 17.1 §2.6's recommendation labels for the treatment columns before release (the editor's own). */
const RECOMMENDATION_LABELS: Readonly<Record<string, string>> = Object.freeze({
  treatmentAction: 'Recommended treatment',
  treatmentPlan: 'Advice to the risk owner',
  treatmentOwner: 'Suggested treatment owner',
  treatmentResolveDate: 'Suggested resolve date',
});

type FieldSpec = { key: keyof RiskTableRow & string; kind: RiskTableColumnKind; releasedOnly?: boolean };

/** Every readable field, default columns first in §2.3's order, then the chooser's in the Risk form's order. */
const FIELD_SPECS: readonly FieldSpec[] = [
  { key: 'riskStatement', kind: 'longText' },
  { key: 'riskType', kind: 'record' },
  { key: 'riskCategory', kind: 'text' },
  { key: 'inherentLikelihood', kind: 'likelihood' },
  { key: 'highestInherentConsequence', kind: 'consequence' },
  { key: 'inherentRating', kind: 'rating' },
  { key: 'residualLikelihood', kind: 'likelihood' },
  { key: 'highestResidualConsequence', kind: 'consequence' },
  { key: 'residualRating', kind: 'rating' },
  { key: 'treatmentAction', kind: 'pickList' },
  { key: 'treatmentPlan', kind: 'longText' },
  { key: 'riskOwner', kind: 'person' },
  { key: 'treatmentOwner', kind: 'person' },
  { key: 'targetDate', kind: 'date' },
  { key: 'treatmentResolveDate', kind: 'date' },
  { key: 'treatmentStatus', kind: 'pickList' },
  { key: 'informationSystemImpacted', kind: 'record' },
  { key: 'informationAssetImpacted', kind: 'record' },
  { key: 'dataClassification', kind: 'pickList' },
  { key: 'issueStatement', kind: 'longText' },
  { key: 'riskSubCategory', kind: 'text' },
  { key: 'riskCause', kind: 'longText' },
  { key: 'potentialImpact', kind: 'longText' },
  { key: 'inherentRatingRationale', kind: 'longText' },
  { key: 'residualRatingRationale', kind: 'longText' },
  { key: 'controlEffectiveness', kind: 'pickList' },
  { key: 'riskVelocity', kind: 'pickList' },
  { key: 'identifiedDate', kind: 'date' },
  { key: 'closureDate', kind: 'date' },
  { key: 'isExempted', kind: 'pickList', releasedOnly: true },
  { key: 'exemptionReviewDate', kind: 'date', releasedOnly: true },
  { key: 'escalationDetails', kind: 'longText', releasedOnly: true },
  { key: 'comments', kind: 'longText' },
  { key: 'riskCommunicationDate', kind: 'date' },
];

const calendarDate = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** An X-3 calendar date (`30 Nov 2026`) from a `YYYY-MM-DD` or an ISO instant, or null when unreadable. */
export function formatTableDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value);
  return Number.isNaN(date.getTime()) ? null : calendarDate.format(date);
}

function textOf(value: unknown): string | null {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value !== 'string') return null;
  return value.trim() === '' ? null : value;
}

function displayFor(spec: FieldSpec, lookups: RiskTableLookups): (row: RiskTableRow) => string | null {
  const read = (row: RiskTableRow): unknown => row[spec.key];
  switch (spec.kind) {
    case 'date':
      return (row) => formatTableDate(textOf(read(row)));
    case 'person':
      return (row) => {
        const id = textOf(read(row));
        return id === null ? null : lookups.people?.[id] ?? null;
      };
    case 'record':
      return (row) => {
        const id = textOf(read(row));
        return id === null ? null : lookups.records?.[id] ?? null;
      };
    default:
      return (row) => textOf(read(row));
  }
}

/** A field the analyst may write while the table is editable: every field of an active risk. */
const activeRisk = (row: RiskTableRow): boolean => row.withdrawal === null;

/* ---- The computed columns (§2.3, §1.2, pilot amendment 17): read-only, in the chooser, hidden by default; no due marker (G-16) ---- */

type DecisionFacts = {
  acceptanceState?: 'awaiting-owner' | 'awaiting-executive' | 'decided' | null;
  decisionOutlook?: { stands: boolean; decidedBy: unknown; roundNumber: number | null } | null;
  aiProvenance?: { outstanding?: number } | null;
  /* The analyst read's approver (analystRiskReadSchema), which AnalystRiskDetail's client type leaves out. */
  executiveApprover?: { displayName: string } | null;
};
const factsOf = (row: RiskTableRow): DecisionFacts => row as unknown as DecisionFacts;

/** 17.1 §1's decision states (status-badge.tsx's decisionState family). */
const DECISION_LABELS: Readonly<Record<string, string>> = Object.freeze({
  'awaiting-owner': 'Awaiting risk owner',
  'awaiting-executive': 'Awaiting executive approver',
  decided: 'Decided',
});

const own = <T,>(record: Readonly<Record<string, T>> | null | undefined, key: string): T | undefined =>
  record && Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

/** A count column: the figure while above zero, else empty, as the export's count cells read. */
function countColumn(key: string, header: string, count: (row: RiskTableRow) => number): RiskTableColumn {
  return { key, header, kind: 'computed', editable: () => false, display: (row) => (count(row) > 0 ? formatCount(count(row)) : null), present: (row) => count(row) > 0 };
}

function computedColumns(actor: 'analyst' | 'participant', facts: RiskTableFacts, scale: ServedScale | null, headerOf: (key: string) => string): RiskTableColumn[] {
  const decisionOf = (row: RiskTableRow): string | null => {
    const { acceptanceState, decisionOutlook } = factsOf(row);
    // X-47 between rounds: a recorded decision the change voids reads `Will be decided again` (decisionOutlookLine's rule).
    if (decisionOutlook && !decisionOutlook.stands && decisionOutlook.decidedBy && decisionOutlook.roundNumber !== null) return 'Will be decided again';
    return acceptanceState ? own(DECISION_LABELS, acceptanceState) ?? null : null;
  };
  const columns: RiskTableColumn[] = [{
    key: 'decision', header: 'Decision', kind: 'computed', editable: () => false, display: decisionOf,
    present: (row) => decisionOf(row) !== null,
    tags: (row) => (factsOf(row).acceptanceState ? [factsOf(row).acceptanceState as string] : []),
  }];
  const contest = facts.contestByRisk;
  if (contest) {
    const live = (row: RiskTableRow) => own(contest, row.documentId) ?? { open: 0, answered: 0 };
    columns.push({
      key: 'contestPoints', header: 'Contest points', kind: 'computed', editable: () => false,
      display: (row) => contestMarkerText({ ...live(row), closed: 0 }) || null,
      present: (row) => live(row).open + live(row).answered > 0,
    });
  }
  const responses = facts.responsesAwaitingByRisk;
  if (responses) columns.push(countColumn('responsesAwaitingDecision', 'Responses awaiting a decision', (row) => own(responses, row.documentId) ?? 0));
  // Analysts only: a participant never sees an AI value awaiting confirmation (§2.3). X-11's marker name heads it (amendment 17).
  if (actor === 'analyst') columns.push(countColumn('aiValuesToConfirm', 'AI proposed', (row) => factsOf(row).aiProvenance?.outstanding ?? 0));
  if (scale) {
    const fields = Object.values(RATING_STAGE_FIELDS).flatMap((stage) => [['likelihood', stage.likelihood], ['consequence', stage.consequence], ['rating', stage.rating]] as const);
    const offScale = (row: RiskTableRow): string[] => fields
      .filter(([kind, field]) => readServedScale(scale, kind as ScaleKind, (row as unknown as Record<string, unknown>)[field]).state === 'off-scale')
      .map(([, field]) => headerOf(field));
    columns.push({
      key: 'notOnScale', header: 'Not on the scale', kind: 'computed', editable: () => false,
      display: (row) => englishList(offScale(row)) || null,
      present: (row) => offScale(row).length > 0,
    });
  }
  // Under the Withdrawn filter only (§2.3, §7.3): X-27's facts as one cell, in its approved words (withdrawn-risk-card.tsx).
  if (actor === 'analyst') {
    columns.push({
      key: 'status', header: 'Status', kind: 'computed', editable: () => false,
      display: (row) => (row.withdrawal
        ? `Reason: “${row.withdrawal.reason}” · Withdrawn by ${row.withdrawal.by?.displayName ?? 'a Security Analyst'} · ${formatTableDate(row.withdrawal.at) ?? ''}`
        : null),
      tags: (row) => [row.withdrawal ? 'withdrawn' : 'open'],
    });
  }
  return columns;
}

/**
 * The columns offered to an actor, the identifier first and the default view's columns in §2.3's order. The column
 * chooser offers the rest; the table shows DEFAULT_COLUMN_KEYS until a view says otherwise.
 */
export function riskTableColumns({ actor, released, lookups = {}, facts = {}, scale = null }: {
  actor: 'analyst' | 'participant';
  released: boolean;
  lookups?: RiskTableLookups;
  /** The computed columns' facts (`Contest points`, `Responses awaiting a decision`); a column without its facts is not offered. */
  facts?: RiskTableFacts;
  /** The scale in use: `Not on the scale` is offered only with it (D-21). */
  scale?: ServedScale | null;
}): RiskTableColumn[] {
  const identifier: RiskTableColumn = {
    key: 'riskNumber',
    header: 'Risk number',
    kind: 'identifier',
    editable: () => false,
    display: (row) => row.riskNumber,
  };
  const controls: RiskTableColumn = {
    key: 'mitigationControls',
    header: 'Mitigation controls',
    kind: 'controls',
    // The control picker adds planned controls to an active risk (D-11); removing one is the detail sheet's.
    editable: activeRisk,
    display: (row) => controlsLabel(controlsOf(row).length),
  };
  const fields = FIELD_SPECS.filter((spec) => released || !spec.releasedOnly).map((spec): RiskTableColumn => ({
    key: spec.key,
    header: (!released ? RECOMMENDATION_LABELS[spec.key] : undefined) ?? RISK_FIELD_LABELS[spec.key] ?? spec.key,
    kind: spec.kind,
    editable: activeRisk,
    display: displayFor(spec, lookups),
    field: spec.key,
    ...(PICK_LIST_OPTIONS[spec.key] ? { options: PICK_LIST_OPTIONS[spec.key] } : {}),
    ...(!released && NEEDED_TO_SUBMIT.has(spec.key) ? { needed: true } : {}),
  }));
  /*
   * 18-REVIEW WD-02 (E-10; §5.2's `Owners and dates` and `Acceptance`): the analyst read serves each risk's approver as a
   * person. Read-only here: naming one is the sheet's, with 17.1's eligibility. Placed as the export's vocabulary places it.
   */
  const approver: RiskTableColumn[] = actor === 'analyst'
    ? [{ key: 'executiveApprover', header: 'Executive approver', kind: 'person', editable: () => false, display: (row) => factsOf(row).executiveApprover?.displayName ?? null }]
    : [];
  const beforeControls = fields.findIndex((column) => column.key === 'informationSystemImpacted');
  const headerOf = (key: string): string => fields.find((column) => column.key === key)?.header ?? key;
  return [identifier, ...fields.slice(0, beforeControls), controls, ...fields.slice(beforeControls), ...approver, ...computedColumns(actor, facts, scale, headerOf)];
}
