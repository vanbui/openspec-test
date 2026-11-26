'use client';

/*
 * The Overview's Risks section (18-UI-SPEC §1.2; D-06; X-10): in 16 §1's item 5 position, where Identified Risks and its
 * cards were. Each figure counts the rows the Risks route shows for its link, through the same view module
 * (applyRiskTableView) over the same rows (riskTableRowFromRisk), so a figure and its filtered total always agree; a zero
 * is plain text, and a figure whose column the table does not offer is not a link. The unsaved line reads the change set
 * this tab keeps for the record (§3.1), and while it holds changes leaving the record asks first, as the table does.
 * Display only: Strapi authorises every read the Risks route makes.
 */

import { CirclePause, PenLine, Table2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useMemo, useState } from 'react';

import { DetailSection } from '@/components/csrm/detail-section';
import { KpiTile, KpiTileStrip } from '@/components/csrm/kpi-tile';
import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { EmptyState } from '@/components/states/states';
import { Button } from '@/components/ui/button';

import { changedCellCount, riskTableLeaveCopy } from './risk-table-domain';
import { restoreChangeSet } from './risk-table-session';
import { applyRiskTableView, BUILT_IN_VIEWS, searchParamsFromView, STANDARD_VIEW_ID, type RiskTableFilter, type RiskTableShow, type RiskTableViewRow } from './risk-table-view';

export type RisksSummaryProps = {
  assessmentId: string;
  /** Every risk the read serves, as the view reads it (riskTableRowFromRisk with the Risks route's names and facts). */
  rows: readonly RiskTableViewRow[];
  /** The column keys the Risks route offers (riskTableColumns with the same inputs): a figure links only through one. */
  offeredKeys: readonly string[];
  /** The server's risk table mode: a read-only table holds no change set to review. */
  editable: boolean;
  /** The opaque session-draft owner key the table keeps its change set under; null keeps none. */
  draftOwnerKey: string | null;
  /**
   * 17-UI-SPEC §5.1 and 17.1-UI-SPEC §5.2: the open round's pause line, which the risk list opened with and this section,
   * the list's place on the Overview, opens with now (18-17); null while no round pauses editing.
   */
  pauseLine?: string | null;
};

type Rating = 'Critical' | 'High' | 'Moderate' | 'Low';
type Figure = { key: string; label: string; rating?: Rating; show: RiskTableShow; filter: RiskTableFilter | null; column: string | null };

/* §1.2's figures, in its order. `column` is the offered key the link's filter reads; Active and Withdrawn need none. */
const FIGURES: readonly Figure[] = [
  { key: 'active', label: 'Active risks', show: 'active', filter: null, column: null },
  ...(['Critical', 'High', 'Moderate', 'Low'] as const).map((rating): Figure => ({
    key: `residual-${rating}`, label: rating, rating, show: 'active', filter: { key: 'residualRating', kind: 'oneOf', value: [rating] }, column: 'residualRating',
  })),
  { key: 'not-rated', label: 'Not rated', show: 'active', filter: { key: 'residualRating', kind: 'isEmpty' }, column: 'residualRating' },
  { key: 'not-on-scale', label: 'Not on the scale', show: 'active', filter: { key: 'notOnScale', kind: 'present' }, column: 'notOnScale' },
  { key: 'no-owner', label: 'Without a risk owner', show: 'active', filter: { key: 'riskOwner', kind: 'isEmpty' }, column: 'riskOwner' },
  { key: 'ai-values', label: 'AI values to confirm', show: 'active', filter: { key: 'aiValuesToConfirm', kind: 'present' }, column: 'aiValuesToConfirm' },
  { key: 'contest', label: 'Open contest points', show: 'active', filter: { key: 'contestPoints', kind: 'present' }, column: 'contestPoints' },
  { key: 'withdrawn', label: 'Withdrawn', show: 'withdrawn', filter: null, column: null },
];

const risksPath = (assessmentId: string) => `/app/review/assessments/${encodeURIComponent(assessmentId)}/risks`;

/*
 * A figure's address, in the view's own form (searchParamsFromView over Standard). Active names `show=active`, so the
 * address counts as addressed and the analyst's last-used view does not narrow what the figure counted.
 */
function figureHref(assessmentId: string, figure: Figure): string {
  const standard = BUILT_IN_VIEWS.standard.definition;
  const query = figure.filter
    ? searchParamsFromView({ view: STANDARD_VIEW_ID, definition: { ...standard, filters: [figure.filter] }, search: '', show: figure.show }, standard)
    : `show=${figure.show}`;
  return `${risksPath(assessmentId)}?${query}`;
}

function countFor(rows: readonly RiskTableViewRow[], figure: Figure): number {
  const standard = BUILT_IN_VIEWS.standard.definition;
  return applyRiskTableView(rows, { definition: { ...standard, filters: figure.filter ? [figure.filter] : [] }, show: figure.show }).length;
}

const countFormat = new Intl.NumberFormat('en-AU');

/** The change set this tab keeps for the record, counted after mount (the store is the browser's). */
function useUnsavedCount({ assessmentId, rows, editable, draftOwnerKey }: Pick<RisksSummaryProps, 'assessmentId' | 'rows' | 'editable' | 'draftOwnerKey'>): number {
  const [count, setCount] = useState(0);
  const rowIds = useMemo(() => rows.map((row) => row.id), [rows]);
  useEffect(() => {
    const kept = editable && draftOwnerKey ? restoreChangeSet(draftOwnerKey, { assessmentId, rowIds }) : null;
    setCount(kept ? changedCellCount(kept.set) : 0);
  }, [assessmentId, draftOwnerKey, editable, rowIds]);
  return count;
}

export function RisksSummary({ assessmentId, rows, offeredKeys, editable, draftOwnerKey, pauseLine = null }: RisksSummaryProps) {
  const listId = useId();
  const unsaved = useUnsavedCount({ assessmentId, rows, editable, draftOwnerKey });
  const leaveCopy = useMemo(() => riskTableLeaveCopy(unsaved), [unsaved]);
  // §1.1: the record's own routes keep the change set, so the local navigation's links do not ask; leaving the record does.
  useLeaveGuard(editable && unsaved > 0, 'waiting', leaveCopy);

  const figures = useMemo(() => {
    const offered = new Set(offeredKeys);
    return FIGURES.map((figure) => {
      const count = countFor(rows, figure);
      const linked = count > 0 && (figure.column === null || offered.has(figure.column));
      return { ...figure, count, href: linked ? figureHref(assessmentId, figure) : null };
    });
  }, [assessmentId, offeredKeys, rows]);

  return (
    <div className="scroll-mt-24" id="risks-summary">
      <DetailSection title="Risks">
        <div className="grid min-w-0 gap-4">
          {pauseLine ? <p className="flex items-start gap-2 text-sm font-medium"><CirclePause aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{pauseLine}</p> : null}
          {unsaved > 0 ? (
            <p className="flex flex-wrap items-start gap-x-2 gap-y-1 text-sm tabular-nums">
              <PenLine aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{`${countFormat.format(unsaved)} unsaved ${unsaved === 1 ? 'change' : 'changes'} in the risk table.`}</span>
              <Link className="text-text-link underline underline-offset-4" href={`${risksPath(assessmentId)}?changes=1`}>Review changes</Link>
            </p>
          ) : null}
          {rows.length === 0 ? (
            <EmptyState density="compact" description="Add a row, paste from Excel or import a file." headingLevel="h3" title="No risks yet" />
          ) : (
            <>
              {/* X-10's link form from 768px. */}
              <KpiTileStrip className="hidden md:grid md:grid-cols-3 lg:grid-cols-4">
                {/* WR-17 (§1.2): each residual figure is labelled with its §3.6 badge, as below 768px. */}
                {figures.map((figure) => <KpiTile caption={figure.label} captionBadge={figure.rating ? <RiskRatingBadge rating={figure.rating} /> : undefined} href={figure.href ?? undefined} key={figure.key} value={figure.count} />)}
              </KpiTileStrip>
              {/* Below 768px a definition list; a figure that opens its risks is one block link over its row. */}
              <dl className="grid min-w-0 divide-y divide-border rounded-md border border-border md:hidden" data-slot="risks-summary-list">
                {figures.map((figure) => {
                  const termId = `${listId}-${figure.key}`;
                  const countId = `${termId}-count`;
                  return (
                    <div className="relative flex min-h-11 items-center justify-between gap-3 px-3 py-2" key={figure.key}>
                      <dt className="min-w-0 text-sm" id={termId}>{figure.rating ? <RiskRatingBadge rating={figure.rating} /> : figure.label}</dt>
                      <dd className="text-sm font-medium tabular-nums">
                        {figure.href ? (
                          <Link aria-labelledby={`${termId} ${countId}`} className="text-text-link underline underline-offset-4 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring" href={figure.href}>
                            <span id={countId}>{countFormat.format(figure.count)}</span>
                          </Link>
                        ) : <span id={countId}>{countFormat.format(figure.count)}</span>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </>
          )}
          <Button asChild className="justify-self-start" size="sm" variant="outline">
            <Link href={risksPath(assessmentId)}>
              <Table2 aria-hidden="true" />
              Open risks
            </Link>
          </Button>
        </div>
      </DetailSection>
    </div>
  );
}
