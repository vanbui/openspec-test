'use client';

import { EyeOffIcon, UsersRoundIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { DataTable, type DataTableColumn } from '@/components/csrm/data-table';
import { LocalInstant } from '@/components/csrm/local-time';
import { ParticipationStatusBadge } from '@/components/csrm/participation-status-badge';
import type { AssessmentStage } from '@/features/assessments/assessment-schema';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { cn } from '@/lib/utils';

import { nominateRiskOwnersAction } from './response-actions';
import {
  alreadyOwnsToast,
  coverageLine,
  ownerCoverage,
  ownerOf,
  ownersSetToast,
  participantRows,
  partLabel,
  RISK_OWNERS_NOT_SET,
  RISK_OWNERS_RESTORED,
  risksOwnedLine,
  withoutOwnerFigure,
  type NominationMode,
  type NominationRisk,
  type OwnerOverlay,
  type Participant,
  type ParticipantRow,
  type RiskOwnerPair,
} from './response-domain';

/*
 * The `Participants` section of the analyst editor (17-UI-SPEC §2.1; D-17, D-69): who reads the assessment from its first
 * release for response, their parts, the owner coverage over the active Risks and, once shared, each person's response
 * in the round. It opens the nomination sheet (§2.2), which the editor loads on demand, and shows a nomination at the
 * pending opacity until the page's next read. Nomination is withheld, with one line saying why, while a round is open or
 * from a named owner; Strapi refuses both anyway (17-06, 17-09).
 */

export const PARTICIPANTS_REGION_ID = 'participants';
export const PARTICIPANTS_HEADING_ID = `${PARTICIPANTS_REGION_ID}-heading`;

const pendingClass = 'transition-opacity duration-(--duration-base) ease-standard data-[pending=true]:opacity-60 data-[pending=true]:transition-none';
const pendingRowClass = '[&>td]:transition-opacity [&>td]:duration-(--duration-base) [&>td]:ease-standard data-[pending=true]:[&>td]:opacity-60 data-[pending=true]:[&>td]:transition-none';

export type ParticipantsSectionProps = {
  stage: AssessmentStage;
  participants: readonly Participant[];
  /** The active Risks, with their served owners. */
  risks: readonly NominationRisk[];
  /** Display names by person id, for an owner the page names before its next read. */
  ownerNames: Readonly<Record<string, string>>;
  /** The round whose responses the table shows: the open one, else the latest; null before any round. */
  roundNumber: number | null;
  /** Whether nomination is offered here, and the line that says why when it is not (§2.1). */
  nomination: { allowed: boolean; line: string | null };
  overlay: OwnerOverlay | null;
  pending: boolean;
  onOpenNomination: (mode: NominationMode, riskIds: readonly string[]) => void;
  /** Keeps the table's density per person. */
  densityUserId: string;
};

export function ParticipantsSection({ densityUserId, nomination, onOpenNomination, overlay, ownerNames, participants, pending, risks, roundNumber, stage }: ParticipantsSectionProps) {
  const coverage = ownerCoverage(risks, overlay);
  const rows = participantRows(participants, risks, overlay, ownerNames);
  const shared = stage !== 'not-shared';
  const responseHeader = roundNumber === null ? 'Response' : `Round ${roundNumber.toLocaleString('en-AU')} response`;
  const columns: DataTableColumn<ParticipantRow>[] = [
    // UR-13 (accessibility contract 1.3.1): each row is headed by the participant's name.
    { accessorKey: 'displayName', header: 'Name', enableSorting: false, rowHeader: true },
    { accessorKey: 'parts', header: 'Part', enableSorting: false, cell: (_, row) => partLabel(row.parts) },
    { accessorKey: 'ownedRiskCount', header: 'Risks owned', enableSorting: false, numeric: 'magnitude', cell: (_, row) => row.ownedRiskCount.toLocaleString('en-AU') },
    ...(shared ? [
      { id: 'response', accessorKey: 'responseStatus', header: responseHeader, enableSorting: false, cell: (_: unknown, row: ParticipantRow) => <ResponseBadge row={row} /> },
      { accessorKey: 'submittedAt', header: 'Submitted', enableSorting: false, cell: (_: unknown, row: ParticipantRow) => <SubmittedAt row={row} /> },
    ] satisfies DataTableColumn<ParticipantRow>[] : []),
  ];

  return (
    <section aria-labelledby={PARTICIPANTS_HEADING_ID} className="w-full scroll-mt-20 focus-visible:outline-none" id={PARTICIPANTS_REGION_ID} tabIndex={-1}>
      <Card>
        <CardHeader>
          <h2 className="text-heading-md focus-visible:outline-none" id={PARTICIPANTS_HEADING_ID} tabIndex={-1}>Participants</h2>
          <CardDescription>The Requestor and the risk owners read this assessment from its first release for response, and respond on their risks.</CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="grid min-w-0 gap-4 pt-6">
          {shared ? null : <p className="flex items-start gap-2 text-sm text-foreground-secondary"><EyeOffIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />Not shared yet. They can read it once you release it for response.</p>}
          <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', pendingClass)} data-pending={pending || undefined}>
            <p className="text-sm font-medium tabular-nums">{coverageLine(coverage.owned, coverage.total)}</p>
            {nomination.allowed && coverage.unownedIds.length > 0 ? (
              <button className="text-sm tabular-nums text-text-link underline underline-offset-4" onClick={() => onOpenNomination('selected', coverage.unownedIds)} type="button">
                {withoutOwnerFigure(coverage.unownedIds.length)}
              </button>
            ) : null}
          </div>
          {nomination.allowed ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="max-md:min-h-11" onClick={() => onOpenNomination('every', [])} size="sm" type="button" variant="outline"><UsersRoundIcon aria-hidden="true" />Set one owner for every risk</Button>
              <Button className="max-md:min-h-11" onClick={() => onOpenNomination('selected', [])} size="sm" type="button" variant="ghost">Set owners by risk</Button>
            </div>
          ) : nomination.line ? <p className="text-sm text-foreground-secondary">{nomination.line}</p> : null}
          <DataTable
            ariaLabel="Participants"
            columns={columns}
            data={rows}
            densityUserId={densityUserId}
            getRowId={(row) => row.documentId}
            getRowProps={(row) => ({ className: pendingRowClass, 'data-pending': row.pending || undefined })}
            loadingLabel="Loading participants"
            onPageChange={() => undefined}
            page={1}
            pageSize={Math.max(rows.length, 1)}
            paginated={false}
            renderMobileCard={(row) => <ParticipantCard row={row} shared={shared} />}
            state="populated"
            stateSlots={{ empty: null, error: null, permission: null }}
            totalCount={rows.length}
          />
        </CardContent>
      </Card>
    </section>
  );
}

function ResponseBadge({ row }: { row: ParticipantRow }) {
  return row.responseStatus ? <ParticipationStatusBadge family="response" value={row.responseStatus} /> : null;
}

function SubmittedAt({ row }: { row: ParticipantRow }) {
  return row.submittedAt ? <LocalInstant style="date-time" value={row.submittedAt} /> : <span className="text-muted-foreground">Not submitted</span>;
}

/* §2.1's card below 768px: the name, the part, the risks owned, and once shared the response and its time. */
function ParticipantCard({ row, shared }: { row: ParticipantRow; shared: boolean }) {
  return (
    <div className={cn('grid gap-1 rounded-lg border border-border bg-surface p-3', pendingClass)} data-pending={row.pending || undefined}>
      <p className="text-sm font-medium [overflow-wrap:anywhere]">{row.displayName}</p>
      <p className="text-sm text-foreground-secondary">{partLabel(row.parts)}</p>
      <p className="text-sm tabular-nums">{risksOwnedLine(row.ownedRiskCount)}</p>
      {shared ? <div className="flex flex-wrap items-center gap-2 text-sm"><ResponseBadge row={row} /><SubmittedAt row={row} /></div> : null}
    </div>
  );
}

/**
 * §2.2's apply (D-17, D-70; X-14): the owners change in the page at once at the pending opacity, focus moves to the
 * Participants heading, and the server's answer confirms them with an Undo toast that sends the previous owners back,
 * says when nothing changed, or rolls back with family U1's copy. The page's next read replaces the overlay.
 */
export function useRiskOwnerNomination({ assessmentId, requestId, risks, roundNumber }: {
  assessmentId: string;
  requestId: string;
  risks: readonly NominationRisk[];
  roundNumber: number | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  /*
   * The owners being applied, with the served Risks they were applied over: once the page's next read serves other Risks,
   * those say who owns what, so the overlay stands down unless a change is still on its way.
   */
  const [applied, setApplied] = useState<{ overlay: OwnerOverlay; base: readonly NominationRisk[] } | null>(null);
  const overlay = applied && (pending || applied.base === risks) ? applied.overlay : null;
  const setOverlay = (next: OwnerOverlay | null) => setApplied(next === null ? null : { overlay: next, base: risks });

  const send = (owners: readonly RiskOwnerPair[], ownerName: string | null) => nominateRiskOwnersAction({
    assessmentId,
    requestId,
    owners,
    ownerName,
    ...(roundNumber === null ? {} : { roundNumber }),
  });

  function refused(message: string, kind: string, retry: () => void) {
    toast.error(RISK_OWNERS_NOT_SET, {
      description: message,
      duration: Infinity,
      action: kind === 'retryable' ? toastAction('Try again', retry) : toastAction('Refresh page', () => router.refresh()),
    });
  }

  async function undo(previous: readonly RiskOwnerPair[]) {
    setOverlay(Object.fromEntries(previous.map((pair) => [pair.riskId, pair.ownerId])));
    setPending(true);
    const result = await send(previous, null);
    setPending(false);
    if (!result.ok) {
      setOverlay(null);
      refused(result.message, result.kind, () => { void undo(previous); });
      return;
    }
    successToast(RISK_OWNERS_RESTORED);
    router.refresh();
  }

  async function apply(owner: { documentId: string; displayName: string }, riskIds: readonly string[]) {
    const owners = riskIds.map((riskId) => ({ riskId, ownerId: owner.documentId }));
    setOverlay(Object.fromEntries(owners.map((pair) => [pair.riskId, pair.ownerId])));
    setPending(true);
    document.getElementById(PARTICIPANTS_HEADING_ID)?.focus();
    const result = await send(owners, owner.displayName);
    setPending(false);
    if (!result.ok) {
      setOverlay(null);
      refused(result.message, result.kind, () => { void apply(owner, riskIds); });
      return;
    }
    const { applied, unchanged } = result.data;
    if (applied.length === 0) {
      toast.info(alreadyOwnsToast(owner.displayName, unchanged.length));
    } else {
      const previous = applied.map((pair) => ({ riskId: pair.riskId, ownerId: pair.previousOwnerId }));
      successToast(ownersSetToast(owner.displayName, applied.length), { action: toastAction('Undo', () => { void undo(previous); }) });
    }
    router.refresh();
  }

  return { overlay, pending, apply, ownerOf: (risk: NominationRisk) => ownerOf(risk, overlay) };
}
