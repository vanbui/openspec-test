import { RiskMatrixPair, type RiskMatrixProps } from '@/components/csrm/risk-matrix';
import { EmptyState } from '@/components/states/states';
import { Skeleton } from '@/components/ui/skeleton';

import { heatMapCellHref, offScaleHref, registerHeatMapClearedHref, registerRiskCount, registerScopeLine } from './risk-domain';
import type { RiskRegisterFilterChip } from './risk-register-chips';
import type { RiskHeatMap, RiskRegisterQuery } from './risk-schema';

/*
 * Phase 21 (21-13; D-15, D-16, D-26; X-69; 21-UI-SPEC §2.2, §6; SC2): the Risk register's `Heat map` display. A Server
 * Component, rendered by the register page alone and handed to the register's client table as a slot, so no client module
 * imports it and the register's first load does not carry it (F-B23; form 15). It states the set it counts (the scope line
 * and the matched total, pilot amendment item 2), then the inherent and residual matrices, readable without colour, whose
 * every count opens the equal register list. Every label is the served scale's; every href and word comes from the domain.
 */

type HeatMapSide = 'inherent' | 'residual';

export type RiskRegisterHeatMapProps = {
  /** The register's chips for the same query, in the table's words and order. */
  chips: readonly RiskRegisterFilterChip[];
  heatMap: RiskHeatMap;
  query: RiskRegisterQuery;
};

/** One side's matrix: the served axes, each count linked to its list, and the off-scale axes linked to Not on the scale. */
function matrixOf(heatMap: RiskHeatMap, side: HeatMapSide, query: RiskRegisterQuery, scopeCaption: string): Omit<RiskMatrixProps, 'side'> | null {
  const counts = heatMap[side];
  if (!counts) return null;
  const axisCount = (axis: 'likelihood' | 'consequence') => ({
    count: counts.offScale[axis],
    href: counts.offScale[axis] > 0 ? offScaleHref(query, side, axis) : null,
  });
  return {
    scopeCaption,
    likelihoods: heatMap.scale.likelihoods.map(({ label, score }) => ({ label, score })),
    consequences: heatMap.scale.consequences.map(({ label, score }) => ({ label, score })),
    cells: counts.cells.map((cell) => ({ ...cell, href: cell.count > 0 ? heatMapCellHref(query, side, cell.likelihood, cell.consequence) : null })),
    offScale: { likelihood: axisCount('likelihood'), consequence: axisCount('consequence'), total: counts.offScale.total },
  };
}

export function RiskRegisterHeatMap({ chips, heatMap, query }: RiskRegisterHeatMapProps) {
  const scope = registerScopeLine(chips.map((chip) => chip.value));
  const inherent = heatMap.available ? matrixOf(heatMap, 'inherent', query, scope) : null;
  const residual = heatMap.available ? matrixOf(heatMap, 'residual', query, scope) : null;

  let body;
  if (!inherent || !residual) {
    // 22-UI-SPEC pilot amendment 6: Not available always says why, in 19's export-limit words.
    body = (
      <div className="space-y-1">
        <p className="text-sm text-foreground-secondary">Not available</p>
        <p className="text-xs text-foreground-secondary">{`${registerRiskCount(heatMap.total)} match, and the heat map counts at most 25,000. Narrow the search or filters.`}</p>
      </div>
    );
  }
  // The filtered empty state in place of the matrices (UI-SPEC §6); an empty register keeps its zero matrices as data (§12).
  else if (heatMap.total === 0 && chips.length > 0) body = <EmptyState clearFiltersHref={registerHeatMapClearedHref} filtered noun="Risks" />;
  else body = <RiskMatrixPair inherent={inherent} residual={residual} />;

  return (
    <div className="space-y-4" data-slot="risk-register-heat-map">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-foreground-secondary">
        <span>{scope}</span>
        <span className="font-medium tabular-nums text-foreground">{registerRiskCount(heatMap.total)}</span>
      </p>
      {body}
    </div>
  );
}

/*
 * UI-SPEC §12 (F-W14): the matrix skeletons the heat map's own Suspense boundary shows while it reads, the scope line's
 * place and two 5 × 5 blocks at cell size, inset by the row-header column and arranged as the pair is.
 */
export function RiskRegisterHeatMapSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading Risk Register" className="space-y-4" role="status">
      <Skeleton className="h-4 w-64 max-w-full" />
      <div className="@container">
        <div className="grid gap-6 @5xl:grid-cols-2">
          {(['inherent', 'residual'] as const).map((side) => (
            <div className="@container" key={side}>
              <div className="grid grid-cols-5 gap-0.5 pl-20 pt-12 @md:pl-32" data-slot="risk-matrix-skeleton">
                {Array.from({ length: 25 }, (_, index) => <Skeleton className="h-11 rounded-none" key={index} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
