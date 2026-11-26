'use client';

import { StampIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { approverCoverage, approverCoverageLine, withoutApproverFigure, type ApproverMode, type ApproverOverlay, type ApproverRisk } from './acceptance-domain';

/*
 * The Participants section's executive approver coverage and its one-step action (17.1-UI-SPEC §4; D-15 to D-17), which
 * show only when an active risk's served rating needs an approver. participants-section.tsx loads this module with
 * next/dynamic (17.1-14, ruling 30; D-65), so the editor's first load carries none of it. Zod-free.
 */

const pendingClass = 'transition-opacity duration-(--duration-base) ease-standard data-[pending=true]:opacity-60 data-[pending=true]:transition-none';

type CoverageProps = {
  risks: readonly ApproverRisk[];
  overlay: ApproverOverlay | null;
  pending: boolean;
  allowed: boolean;
  onOpen: (mode: ApproverMode, riskIds: readonly string[]) => void;
};

/** §4's coverage line, with its figure link to the risks without an executive approver where naming is offered. */
export function ApproverCoverageLine({ allowed, onOpen, overlay, pending, risks }: CoverageProps) {
  const coverage = approverCoverage(risks, overlay);
  if (coverage.total === 0) return null;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', pendingClass)} data-pending={pending || undefined}>
      <p className="text-sm font-medium tabular-nums">{approverCoverageLine(coverage.covered, coverage.total)}</p>
      {allowed && coverage.uncoveredIds.length > 0 ? (
        <button className="text-sm tabular-nums text-text-link underline underline-offset-4" onClick={() => onOpen('selected', coverage.uncoveredIds)} type="button">
          {withoutApproverFigure(coverage.uncoveredIds.length)}
        </button>
      ) : null}
    </div>
  );
}

/** §4's action beside 17 §2.1's; it wraps at 375 px and grows with its lines (ruling 31). */
export function ApproverAction({ onOpen }: Pick<CoverageProps, 'onOpen'>) {
  return (
    <Button className="h-auto whitespace-normal py-1.5 text-left max-md:min-h-11" onClick={() => onOpen('every', [])} size="sm" type="button" variant="outline">
      <StampIcon aria-hidden="true" />Set one executive approver for every High and Critical risk
    </Button>
  );
}
