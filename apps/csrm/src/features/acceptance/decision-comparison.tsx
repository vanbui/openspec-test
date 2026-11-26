'use client';

import { GitCompareArrowsIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FieldComparison } from '@/features/ai-assistance/field-comparison';
import { rowsFromSnapshotComparison } from '@/features/ai-assistance/snapshot-comparison-rows';

import { readAcceptanceRoundsAction } from './acceptance-actions';
import type { snapshotComparisonSchema } from './decision-schema';

/*
 * Phase 17.2 (17.2-13; D-14; X-50 with 17.2-UI-SPEC orchestrator amendment 2; §8; F-B11, F-W2, F-W6): the one decision
 * comparison body, under FieldComparison's `As decided` and `Now`. The comparison is the server's (SnapshotComparison):
 * the acceptance read serves it on the row that compares a decision with the risk now, so this body reads it on demand
 * and never compares a value itself (T-17.2-41). Every reader loads this module with next/dynamic: the trail's void
 * entry (decision-record.tsx), the analyst's outlook between rounds (risk-acceptance-parts.tsx) and decide again
 * (decision-form.tsx), so none of it joins the editor's, the risk page's or the participant page's first load.
 */

type SnapshotComparison = z.infer<typeof snapshotComparisonSchema>;

const COLUMNS = { before: 'As decided', after: 'Now' } as const;
const UNAVAILABLE = 'The assessment service is unavailable. Please try again later.';

/** The server's comparison as rows under `As decided` and `Now`; nothing when the server says nothing changed. */
export function DecisionComparison({ caption, comparison }: { caption: string; comparison: SnapshotComparison }) {
  if (comparison.nothingChanged) return null;
  return <FieldComparison caption={caption} columns={COLUMNS} density="comfortable" rows={rowsFromSnapshotComparison(comparison)} />;
}

type Load = { state: 'loading' } | { state: 'ready'; comparison: SnapshotComparison | null } | { state: 'failed' };

/**
 * The comparison for a risk's decision, read from the acceptance read: the row named by `decisionId`, or the risk's latest
 * row that carries one (the standing act between rounds, its void once the next round opens).
 */
export function LoadedDecisionComparison({ assessmentId, caption, decisionId = null, riskId }: { assessmentId: string; caption: string; riskId: string; decisionId?: string | null }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  useEffect(() => {
    let current = true;
    readAcceptanceRoundsAction({ assessmentId }).then(
      (result) => {
        if (!current) return;
        if (!result.ok) {
          setLoad({ state: 'failed' });
          return;
        }
        const rows = result.data.decisions.filter((row) => row.riskId === riskId && row.comparison);
        const row = (decisionId ? rows.find((candidate) => candidate.id === decisionId) : undefined) ?? rows.at(-1) ?? null;
        setLoad({ state: 'ready', comparison: row?.comparison ?? null });
      },
      () => { if (current) setLoad({ state: 'failed' }); },
    );
    return () => { current = false; };
  }, [assessmentId, decisionId, riskId]);
  if (load.state === 'loading') return <div aria-label="Loading what changed" className="grid gap-2" role="status"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-16 w-full" /></div>;
  if (load.state === 'failed') return <p className="text-sm text-muted-foreground">{UNAVAILABLE}</p>;
  return load.comparison ? <DecisionComparison caption={caption} comparison={load.comparison} /> : null;
}

/** §8: `Show what changed` (ghost small, GitCompareArrows), revealing the comparison inline, read when first opened. */
export function ShowWhatChanged({ assessmentId, caption, decisionId = null, riskId }: { assessmentId: string; caption: string; riskId: string; decisionId?: string | null }) {
  const [shown, setShown] = useState(false);
  const regionId = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <Button aria-controls={regionId} aria-expanded={shown} className="justify-self-start max-md:min-h-11" data-print="hidden" onClick={() => setShown((value) => !value)} size="sm" type="button" variant="ghost">
        <GitCompareArrowsIcon aria-hidden="true" />Show what changed
      </Button>
      <div className="min-w-0" hidden={!shown} id={regionId}>
        {shown ? <LoadedDecisionComparison assessmentId={assessmentId} caption={caption} decisionId={decisionId} riskId={riskId} /> : null}
      </div>
    </div>
  );
}
