'use client';

/*
 * The Risks route below 768px (18-UI-SPEC §11; D-26): the risks as cards, `Filters and sort` in a full-screen sheet,
 * `Export` (18-19) and, for an analyst in editable mode, `More` with `Add risk` and `Import`. A card opens the risk's detail sheet, full screen, where the
 * analyst edits that one risk with its own Save: phones hold no change set, so there is no grid editing, range, fill or
 * paste. The table loads this module only once the width is a phone's, so the route's first load carries none of it; the
 * sheet, the menu and the create form load on demand again (risk-phone-surfaces.tsx), on a press (E-1, E-6).
 */

import { ChevronRight, Ellipsis, SlidersHorizontal } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';

import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { Button } from '@/components/ui/button';
import type { AssessmentRating } from '@/features/assessments/assessment-schema';
import type { RiskTableColumn, RiskTableRow } from './risk-table-columns';

const countFormat = new Intl.NumberFormat('en-AU');
const loadSurfaces = () => import('./risk-phone-surfaces');

/** `Filters and sort`'s full-screen sheet (§11), on demand. */
export const RiskFiltersSheet = dynamic(() => loadSurfaces().then((module) => module.RiskFiltersSheetPanel), { ssr: false });
/** The analyst's create form in a full-screen sheet (§11's `Add risk`), on demand. */
export const RiskAddSheet = dynamic(() => loadSurfaces().then((module) => module.RiskAddSheetPanel), { ssr: false });
const RiskPhoneMoreMenu = dynamic(() => loadSurfaces().then((module) => module.RiskPhoneMoreMenu), { ssr: false });

/** §11's `More` for an analyst in editable mode: a press mounts its menu open, with `Add risk` and `Import` (18-19). */
export function RiskPhoneMore({ onAdd, importHref = null }: { onAdd: (() => void) | null; importHref?: string | null }) {
  const [menu, setMenu] = useState(false);
  const pill = (
    <Button data-risk-phone-more="" onClick={() => setMenu(true)} onFocus={() => void loadSurfaces()} size="sm" type="button" variant="outline">
      <Ellipsis aria-hidden="true" />
      More
    </Button>
  );
  return menu ? <RiskPhoneMoreMenu importHref={importHref} onAdd={onAdd} trigger={pill} /> : pill;
}

/** §11's phone toolbar after `Search risks`: `Filters and sort`, `Export`, then `More` for an analyst in editable mode. */
export function RiskPhoneToolbar({ onFilters, onAdd, importHref = null, export: exportControl = null }: {
  onFilters: () => void;
  onAdd: (() => void) | null;
  /** 18-19: the import route, for an analyst in editable mode; `More` holds its `Import`. */
  importHref?: string | null;
  /** 18-19 (§11): the table's `Export`, the same control as the record header's from 768px. */
  export?: ReactNode;
}) {
  return (
    <span className="flex w-full flex-wrap gap-2 md:hidden">
      <Button onClick={onFilters} onFocus={() => void loadSurfaces()} size="sm" type="button" variant="outline">
        <SlidersHorizontal aria-hidden="true" />
        Filters and sort
      </Button>
      {exportControl}
      {onAdd || importHref ? <RiskPhoneMore importHref={importHref} onAdd={onAdd} /> : null}
    </span>
  );
}

/** The phone cards (§11): number and residual rating, statement, owner and status, then the roll-ups. */
export function RiskCardList({ rows, columns, onOpen }: {
  rows: readonly RiskTableRow[];
  columns: readonly RiskTableColumn[];
  /** Opens the risk's detail sheet (§6), full screen below 768px. */
  onOpen: (rowId: string) => void;
}) {
  const column = (key: string) => columns.find((entry) => entry.key === key);
  const owner = column('riskOwner');
  const status = column('status');
  // X-48's count, as the grid's `Contest points` column reads it, where the page serves the counts.
  const contestPoints = column('contestPoints');
  return (
    <div aria-label="Risks" className="space-y-2" data-slot="risk-card-list" role="list">
      {rows.map((row) => {
        const ownerName = owner?.display(row) ?? null;
        const ai = Number((row as unknown as { aiProvenance?: { outstanding?: number } | null }).aiProvenance?.outstanding ?? 0);
        const contest = contestPoints?.display(row) ?? null;
        const withdrawnLine = row.withdrawal ? status?.display(row) ?? null : null;
        return (
          <div className="relative flex items-start gap-3 rounded-lg border border-border bg-surface p-3" key={row.documentId} role="listitem">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                {/* The block link: the number's hit area covers the card (44px and more), and opens its sheet. */}
                <button className="record-link font-mono text-sm after:absolute after:inset-0 after:content-['']" onClick={() => onOpen(row.documentId)} type="button">
                  {row.riskNumber}
                </button>
                {row.residualRating ? <RiskRatingBadge rating={row.residualRating as AssessmentRating} /> : null}
              </div>
              <p className="line-clamp-3 text-sm text-foreground">{row.riskStatement ?? 'Not set'}</p>
              {withdrawnLine
                ? <p className="text-xs text-foreground-secondary">{withdrawnLine}</p>
                : <p className="text-xs text-foreground-secondary">{`Owner: ${ownerName ?? 'Not set'}${row.treatmentStatus ? ` · ${row.treatmentStatus}` : ''}`}</p>}
              {ai > 0 || contest ? (
                <p className="flex flex-wrap gap-x-3 text-xs text-foreground-secondary">
                  {ai > 0 ? <span><span>AI values to confirm</span> <span className="tabular-nums">{countFormat.format(ai)}</span></span> : null}
                  {contest ? <span>{contest}</span> : null}
                </p>
              ) : null}
            </div>
            <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          </div>
        );
      })}
    </div>
  );
}
