'use client';

import { MessageSquareWarning } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';

import { landOn } from '@/components/csrm/use-hash-landing';
import { cn } from '@/lib/utils';

import { contestMarkerAccessibleName, contestMarkerSearch, contestMarkerText, contestRollUpSearch, type ContestMarkerCounts } from './contest-marker-text';

/*
 * Phase 17.2 (17.2-12; D-16, D-23; X-48; 17.2-UI-SPEC §2; pilot amendment 2; the editor budget rule; F-B11): the marker
 * beside contested content, a zod-free leaf on the editor's first load. It imports nothing from the contest feature but
 * contest-marker-text.ts: no parser, no status badge, no comparison (zod-client-boundary.test.ts walks the editor's
 * static imports). A RecordLink-styled button in caption type at 500, never in a status colour: the point's badge carries
 * the state. It sets its own face (body sans, no case change, no tracking), since a field's marker sits inside the term's
 * .micro-label, whose mono, uppercase, tracked face a button would otherwise inherit (U-03). Activating it writes the panel's target filter before the `#contest-points` fragment and lands on the panel,
 * which opens the target's one point or, for several, keeps focus on its h2 (the panel listens for CONTEST_MARKER_EVENT).
 * A risk's roll-up (17.2-13; 17.2-PLAN-CHECK ruling 32; 17.2-UI-SPEC pilot amendment 6) writes `?targetRisk={risk}`, the
 * served riskId filter, so the panel lists exactly the points it counts (the editor's Assessment details heading carries
 * none since pilot amendment 8, R11: its fields carry their own markers).
 */

/** Tells the points panel which target a marker opened, so it can open that target's one point. */
export const CONTEST_MARKER_EVENT = 'csrm:contest-marker';

export type ContestMarkerProps = {
  targetLabel: string;
  /** The target's key (`risk:{id}:{field}` …), or null for a roll-up, which filters no single target. */
  targetKey: string | null;
  /** A risk's roll-up: the risk's documentId, which filters the panel to that risk, its fields and its controls. */
  targetRisk?: string | null;
  /** The served counts; null renders nothing. */
  counts: ContestMarkerCounts | null;
  /**
   * The page holding the points panel, by default this one. A marker in a risk's detail sheet on the Risks route names the
   * record's Overview, so it opens the panel there with its filter (18-17); the move is a new history entry.
   */
  panelPath?: string;
  /**
   * WR-06: a page holding unsaved input (the risk detail sheet) is asked before the marker opens another page's panel; it
   * runs `go` at once, or once the person chooses to leave. Without it the marker moves at once.
   */
  guard?: (go: () => void) => void;
  className?: string;
};

export function ContestMarker({ className, counts, guard, panelPath, targetKey, targetLabel, targetRisk = null }: ContestMarkerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const text = counts ? contestMarkerText(counts) : '';
  if (!counts || !text) return null;
  return (
    <button
      aria-label={contestMarkerAccessibleName(targetLabel, counts)}
      className={cn('record-link inline-flex min-h-6 items-center gap-1 font-sans text-caption font-medium normal-case tracking-normal tabular-nums max-md:min-h-11', className)}
      data-contest-marker=""
      onClick={() => {
        const search = targetKey ? contestMarkerSearch(targetKey) : targetRisk ? contestRollUpSearch(targetRisk) : '';
        if (panelPath && panelPath !== pathname) {
          const go = () => router.push(`${panelPath}${search}#contest-points`);
          if (guard) guard(go);
          else go();
          return;
        }
        router.replace(`${pathname}${search}#contest-points`, { scroll: false });
        window.dispatchEvent(new CustomEvent(CONTEST_MARKER_EVENT, { detail: !targetKey && targetRisk ? { targetKey: null, targetRisk } : { targetKey } }));
        const heading = document.getElementById('contest-points');
        if (heading) landOn(heading);
      }}
      type="button"
    >
      <MessageSquareWarning aria-hidden="true" className="size-3 shrink-0" />
      {text}
    </button>
  );
}
