'use client';

/*
 * The participant's risk table (18-UI-SPEC §8, pilot amendments 5 and 14; D-05, D-06, D-07, D-18; ruling 16). The participant
 * page loads this module only on `Show as table`, through next/dynamic, so its first load stays the cards'. It is the one
 * risk table in read-only mode: exactly the participant projection's columns (never an AI value awaiting confirmation),
 * search, sort, per-column filters, the column chooser, the keymap and copy, with no views menu and no `Show` of its own:
 * the page's `Show` filter narrows the rows it is given. Each Risk number links to the risk's card below, which stays, and
 * carries the risk's contest roll-up and `Your risk`. The columns and sort are kept in this browser under the person's
 * opaque owner key, never in the address. Strapi serves only the projection; nothing here widens it.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';

import { landOn } from '@/components/csrm/use-hash-landing';
import { Badge } from '@/components/ui/badge';
import type { AssessmentRiskListItem, ControlImplementation } from '@/features/assessments/assessment-schema';
import { ContestMarker } from '@/features/contest-points/contest-marker';
import { contestRiskCounts, type ContestCountFacts } from '@/features/contest-points/contest-marker-text';
import { participantRiskCardHref, riskCardId } from '@/features/risk-curation/risk-curation-domain';
import { RiskTable } from './risk-table';
import { riskTableColumns, type RiskTableLookups, type RiskTableRow } from './risk-table-columns';
import { parseRiskTableViewDefinition, presentView, riskTableRowFromRisk, type ResolvedView, type RiskTableViewDefinition } from './risk-table-view';

/**
 * The participant projection's columns (17 D-25, D-26; 17.1 D-47; Phase 18's amendment to the participant read): the
 * fields a participant risk is served, and its decision. The override reasons show beside their ratings in the cell line.
 */
export const PARTICIPANT_COLUMN_KEYS: readonly string[] = Object.freeze([
  'riskNumber', 'riskStatement', 'issueStatement', 'riskCause', 'potentialImpact',
  'inherentLikelihood', 'highestInherentConsequence', 'inherentRating', 'inherentRatingRationale',
  'residualLikelihood', 'highestResidualConsequence', 'residualRating', 'residualRatingRationale',
  'treatmentAction', 'treatmentPlan', 'riskOwner', 'treatmentOwner', 'targetDate', 'treatmentStatus',
  'mitigationControls', 'informationSystemImpacted', 'informationAssetImpacted', 'decision',
]);

/** A participant risk as the page holds it: the served list item, with the decision facts a participant risk carries. */
export type ParticipantGridRisk = AssessmentRiskListItem & { readonly acceptanceState?: string | null };

export type ParticipantRiskTableProps = {
  assessment: { documentId: string; assessmentNumber: string; released: boolean };
  /** The risks the page's `Show` filter shows now, in its order. */
  risks: readonly ParticipantGridRisk[];
  controlsByRisk: Readonly<Record<string, readonly ControlImplementation[]>>;
  /** The viewer's own risks (`Your risk`). */
  ownRiskIds: readonly string[];
  /** 17.2's served contest counts, for each risk's roll-up; null when the page reads none. */
  contestFacts: ContestCountFacts | null;
  /** Where this browser keeps the columns and sort (`csrm:participant-risk-table:{owner key}`); null keeps none. */
  memoryKey: string | null;
};

const READ_ONLY = { editable: false, reason: null } as const;
const STANDARD_SORT = [{ key: 'riskNumber', direction: 'asc' as const }];

/** The served risk as the table's row: people and records by id, their names in the lookups, its controls summarised. */
function rowOf(risk: ParticipantGridRisk, controls: readonly ControlImplementation[]): RiskTableRow {
  return {
    ...risk,
    riskOwner: risk.riskOwner?.documentId ?? null,
    treatmentOwner: risk.treatmentOwner?.documentId ?? null,
    informationSystemImpacted: risk.informationSystemImpacted?.documentId ?? null,
    informationAssetImpacted: risk.informationAssetImpacted?.documentId ?? null,
    withdrawal: null,
    controlImplementations: controls.map((implementation) => ({
      documentId: implementation.documentId,
      controlNumber: implementation.controlSummary?.controlNumber ?? null,
      title: implementation.controlSummary?.name ?? null,
      status: implementation.controlStatus,
    })),
  } as unknown as RiskTableRow;
}

function lookupsOf(risks: readonly ParticipantGridRisk[]): RiskTableLookups {
  const people: Record<string, string> = {};
  const records: Record<string, string> = {};
  for (const risk of risks) {
    for (const person of [risk.riskOwner, risk.treatmentOwner]) if (person) people[person.documentId] = person.displayName;
    for (const record of [risk.informationSystemImpacted, risk.informationAssetImpacted]) if (record) records[record.documentId] = record.name;
  }
  return { people, records };
}

/** The kept columns and sort, read against the offered columns; anything unreadable keeps nothing. */
function keptDefinition(memoryKey: string | null, offeredKeys: readonly string[]): RiskTableViewDefinition | null {
  if (!memoryKey) return null;
  try {
    const raw = window.localStorage.getItem(memoryKey);
    return raw ? parseRiskTableViewDefinition(JSON.parse(raw), offeredKeys) : null;
  } catch {
    return null;
  }
}

export function ParticipantRiskTable({ assessment, risks, controlsByRisk, ownRiskIds, contestFacts, memoryKey }: ParticipantRiskTableProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const own = useMemo(() => new Set(ownRiskIds), [ownRiskIds]);
  const lookups = useMemo(() => lookupsOf(risks), [risks]);
  const columns = useMemo(
    () => riskTableColumns({ actor: 'participant', released: assessment.released, lookups }).filter((column) => PARTICIPANT_COLUMN_KEYS.includes(column.key)),
    [assessment.released, lookups],
  );
  const rows = useMemo(() => risks.map((risk) => rowOf(risk, controlsByRisk[risk.documentId] ?? [])), [risks, controlsByRisk]);
  const viewContext = useMemo(() => ({ lookups }), [lookups]);

  /*
   * The first render's view: every projection column, by risk number, or what this browser kept (columns and sort). Its
   * order follows the rows the page's `Show` gives until the table has its view code, which then orders them itself.
   */
  const [opened] = useState(() => {
    const offeredKeys = columns.map((column) => column.key);
    const standard: RiskTableViewDefinition = { schemaVersion: 1, columns: offeredKeys.map((key) => ({ key })), sort: STANDARD_SORT, filters: [] };
    const base: ResolvedView = { id: 'builtin:standard', name: 'Standard', builtIn: true, definition: standard, saved: null };
    const kept = keptDefinition(memoryKey, offeredKeys);
    return { base, state: { view: base.id, definition: kept ? { ...kept, filters: [] } : standard, search: '', show: 'active' as const } };
  });
  const initialView = useMemo(
    () => presentView({ rows: rows.map((row) => riskTableRowFromRisk(row, { scale: null, lookups })), state: opened.state, base: opened.base, columns, addressed: true }),
    [rows, lookups, opened, columns],
  );

  /* Once loaded, focus moves to the grid's caption (pilot amendment 5; orchestrator amendment 4). */
  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>('[data-slot="data-grid-caption"]')?.focus();
  }, []);

  /* A Risk number lands on its card on this page, focusing its h3; the address keeps the page's own filter (F-W17). */
  const landOnCard = (event: MouseEvent<HTMLAnchorElement>, riskId: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const card = document.getElementById(riskCardId(riskId));
    if (!card) return;
    event.preventDefault();
    const { hash } = new URL(event.currentTarget.href);
    window.history.pushState(window.history.state, '', `${window.location.pathname}${window.location.search}${hash}`);
    landOn(card);
  };
  /* Enter on a Risk number follows its link, as the keymap's Enter opens a risk (§2.5). */
  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as HTMLElement).closest('[data-grid-cell][data-column-id="riskNumber"]')?.querySelector('a');
    if (!link) return;
    event.preventDefault();
    event.stopPropagation();
    link.click();
  };

  const participant = useMemo(() => ({
    numberCell: (row: RiskTableRow) => (
      <span className="inline-flex items-center gap-2">
        <a className="record-link font-mono" href={participantRiskCardHref(assessment.documentId, row.documentId)} onClick={(event) => landOnCard(event, row.documentId)} tabIndex={-1}>
          {row.riskNumber}
        </a>
        <ContestMarker counts={contestRiskCounts(contestFacts, row.documentId)} targetKey={null} targetLabel={row.riskNumber} targetRisk={row.documentId} />
        {own.has(row.documentId) ? <Badge variant="outline">Your risk</Badge> : null}
      </span>
    ),
    keep: (definition: RiskTableViewDefinition) => {
      if (!memoryKey) return;
      try {
        window.localStorage.setItem(memoryKey, JSON.stringify({ ...definition, filters: [] }));
      } catch {
        // Storage refused: the choice lasts for this visit.
      }
    },
  }), [assessment.documentId, contestFacts, own, memoryKey]);

  return (
    <div className="[&_[data-slot=data-grid-scroller]]:max-h-[60dvh]" onKeyDownCapture={onKeyDownCapture} ref={rootRef}>
      <RiskTable
        assessment={{ documentId: assessment.documentId, assessmentNumber: assessment.assessmentNumber }}
        columns={columns}
        densityUserId="participant-risk-table"
        initialView={initialView}
        mode={READ_ONLY}
        participant={participant}
        released={assessment.released}
        rows={rows}
        viewContext={viewContext}
      />
    </div>
  );
}
