'use client';

import dynamic from 'next/dynamic';
import { useRef, useState, useTransition } from 'react';

import { AlertUrgencyBadge } from '@/components/csrm/alert-urgency-badge';
import { OnDemandSkeleton } from '@/components/csrm/on-demand-skeleton';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { StatusBadge } from '@/components/csrm/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { treatmentRefusal, type TreatmentRefusal } from '@/lib/api/treatment-refusal-copy';
import { LocalInstant } from '@/components/csrm/local-time';

import type { OwnerSearchInput, OwnerSearchResult, SuggestedPerson } from '@/features/assessments/owner-combobox';

import { NotAddedFiles, type NotAddedFile } from './not-added-files';
import type { TreatmentActionResult } from './treatment-actions';
import type { TreatmentChangeKind } from './treatment-change-sheet';
import { setTreatmentProgressAction } from './treatment-actions';
import { formatTreatmentDate, progressOptions, reopeningBaseOf, statusLine, visibleTreatmentActs, withProgress, type TrackingFacts } from './treatment-domain';
import { partLabel } from './treatment-status-presentation';

/*
 * Phase 20 (20-16; X-62; D-08, D-10, D-13; 20-UI-SPEC §3.2, §4.1 to §4.3, §4.5): the tracking panel. The status line is a
 * polite live region, so an optimistic change is announced once. Progress applies at once and rolls back with family
 * Y's reason; completion and reopening open in place from a module loaded on demand. Only the acts the server allows
 * are drawn, never a disabled control (UI-D5); Strapi refuses any other act whatever the page draws.
 */
const CompletionForm = dynamic(() => import('./completion-form').then((module) => module.CompletionForm), { loading: () => <FormSkeleton />, ssr: false });
const TreatmentChangeSheet = dynamic(() => import('./treatment-change-sheet').then((module) => module.TreatmentChangeSheet), { loading: () => <OnDemandSkeleton surface="sheet" />, ssr: false });
const ReopenForm = dynamic(() => import('./completion-form').then((module) => module.ReopenForm), { loading: () => <FormSkeleton />, ssr: false });

function FormSkeleton() {
  return <div aria-hidden="true" className="grid gap-3 rounded-lg border border-border p-4"><Skeleton className="h-5 w-48" /><Skeleton className="h-24 w-full" /></div>;
}

export type TrackingPanelProps = {
  riskId: string;
  riskNumber: string;
  tracking: TrackingFacts;
  allowedActs: readonly string[];
  /** Whether the viewer holds the treatment owner part, so the owner reads `(you)`. */
  viewerIsTreatmentOwner: boolean;
  /** The server's UTC calendar date, for the due phrase. */
  today: string;
  /** The person search the owner change uses (17's person picker); absent, no owner change is drawn. */
  searchOwners?: (input: OwnerSearchInput) => Promise<OwnerSearchResult>;
  /** WT-11 (§4.4; X-40): the people on this request, offered first in the owner change under `On this request`. */
  ownerSuggestions?: { label: string; people: readonly SuggestedPerson[] };
  /** WT-11 (§4.2): where the viewer may add evidence, the room the risk has left; the completion then takes files. */
  evidenceRoom?: number;
};

const CHANGES: ReadonlyArray<readonly [act: 'change-resolve-date' | 'change-plan' | 'change-treatment-owner', kind: TreatmentChangeKind, label: string]> = [
  ['change-resolve-date', 'resolve-date', 'Change resolve date'],
  ['change-plan', 'plan', 'Change plan'],
  ['change-treatment-owner', 'owner', 'Change treatment owner'],
];

function name(person: { displayName: string | null } | null | undefined): string {
  return person?.displayName?.trim() || 'Not recorded';
}

export function TrackingPanel({ allowedActs, evidenceRoom, ownerSuggestions, riskId, riskNumber, searchOwners, today, tracking: initial, viewerIsTreatmentOwner }: TrackingPanelProps) {
  const [change, setChange] = useState<TreatmentChangeKind | null>(null);
  const [tracking, setTracking] = useState<TrackingFacts>(initial);
  const [refusal, setRefusal] = useState<TreatmentRefusal | null>(null);
  const [form, setForm] = useState<'none' | 'complete' | 'reopen'>('none');
  /* WT-11: the completion's files that weren't added, named once the form has closed. */
  const [filesNotAdded, setFilesNotAdded] = useState<readonly NotAddedFile[]>([]);
  const [, startTransition] = useTransition();
  const statusRef = useRef<HTMLDivElement>(null);
  /* WT-08 (WCAG 2.4.3): a change sheet opens from its action, not a trigger, so the action takes focus back on close. */
  const changeOpener = useRef<HTMLButtonElement | null>(null);
  const acts = visibleTreatmentActs(allowedActs);
  const line = statusLine(tracking, today);
  const complete = tracking.progress === 'Complete';
  const open = tracking.tracked && !tracking.closed;

  function refused(result: Extract<TreatmentActionResult, { ok: false }>) {
    if (result.reason === 'TREATMENT_CHANGED' && result.current) setTracking(result.current);
    setRefusal(treatmentRefusal({ ...(result.status === undefined ? {} : { status: result.status }), ...(result.reason === undefined ? {} : { reason: result.reason }) }, { riskNumber }));
  }

  function applyProgress(next: 'Not Started' | 'In Progress', base: TrackingFacts, announce: boolean) {
    const label = progressOptions().find((option) => option.value === next)?.label ?? next;
    setRefusal(null);
    setTracking(withProgress(base, next));
    startTransition(async () => {
      let result: TreatmentActionResult;
      try {
        result = await setTreatmentProgressAction({ riskId, progress: next, base: { progress: base.progress } });
      } catch {
        /* WT-07 (§15 Y1): a send that fails on the way rolls back with the retryable sentence. */
        setTracking(base);
        setRefusal(treatmentRefusal({}, { riskNumber }));
        return;
      }
      if (!result.ok) {
        setTracking(result.reason === 'TREATMENT_CHANGED' && result.current ? result.current : base);
        refused(result);
        return;
      }
      setTracking(result.data);
      if (announce && base.progress !== 'Complete') {
        const previous = base.progress;
        successToast(`${riskNumber} set to ${label}.`, {
          action: toastAction('Undo', () => applyProgress(previous, result.data, false)),
        });
      }
    });
  }

  function settled(next: TrackingFacts) {
    setTracking(next);
    setForm('none');
    setRefusal(null);
    requestAnimationFrame(() => statusRef.current?.focus());
  }

  const owner = tracking.treatmentOwner;
  return (
    <div className="grid gap-6">
      <div aria-live="polite" className="flex flex-wrap items-center gap-2 outline-none" data-slot="treatment-status-line" ref={statusRef} tabIndex={-1}>
        {line.status ? <StatusBadge family="treatment" value={line.status} /> : null}
        {line.urgency ? <AlertUrgencyBadge urgency="due-soon" /> : null}
        <span className="text-caption text-foreground-secondary">{line.caption}</span>
      </div>
      {!tracking.progressRecordedInCsrm ? <p className="text-caption text-foreground-secondary">Progress hasn’t been updated in CSRM since release.</p> : null}

      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1 sm:col-span-2"><dt className="text-sm font-medium text-foreground">Treatment plan</dt><dd className="whitespace-pre-wrap break-words text-body text-foreground">{tracking.plan?.trim() || 'Not recorded'}</dd></div>
        <div className="grid min-w-0 gap-1"><dt className="text-sm font-medium text-foreground">Treatment owner</dt><dd className="text-body text-foreground">{owner ? `${name(owner)}${viewerIsTreatmentOwner ? ' (you)' : ''}` : 'Not recorded'}</dd></div>
        <div className="grid min-w-0 gap-1"><dt className="text-sm font-medium text-foreground">Resolve by</dt><dd className="text-body text-foreground tabular-nums">{tracking.resolveDate ? formatTreatmentDate(tracking.resolveDate) : 'No resolve date'}</dd></div>
        {tracking.lastProgressUpdate ? (
          <div className="grid min-w-0 gap-1 sm:col-span-2"><dt className="text-sm font-medium text-foreground">Last progress update</dt><dd className="text-body text-foreground">{name(tracking.lastProgressUpdate.by)} · <LocalInstant style="date-time" value={tracking.lastProgressUpdate.at} /></dd></div>
        ) : null}
      </dl>

      {open && !complete && acts.has('set-progress') ? (
        <SegmentedControl
          label="Progress"
          onValueChange={(next) => { if (next !== tracking.progress) applyProgress(next, tracking, true); }}
          options={progressOptions()}
          value={tracking.progress === 'In Progress' ? 'In Progress' : 'Not Started'}
        />
      ) : null}

      {refusal ? (
        <Alert role="alert" variant={refusal.kind === 'conflict' ? 'warning' : 'destructive'}>
          {refusal.title ? <AlertTitle>{refusal.title}</AlertTitle> : null}
          <AlertDescription>{refusal.body}</AlertDescription>
        </Alert>
      ) : null}

      {complete && tracking.completion ? (
        <div className="grid gap-2" data-slot="completion-record">
          <p className="text-body text-foreground">
            Completed by {name(tracking.completion.by)}{partLabel(tracking.completion.part) ? ` · ${partLabel(tracking.completion.part)}` : ''} · <LocalInstant style="date-time" value={tracking.completion.at} />
          </p>
          <div className="grid gap-1"><span className="text-sm font-medium text-foreground">Evidence statement</span><p className="whitespace-pre-wrap break-words text-body text-foreground">{tracking.completion.statement}</p></div>
        </div>
      ) : null}

      <NotAddedFiles files={filesNotAdded} />

      {open && !complete && acts.has('complete') && form !== 'complete' ? <div><Button onClick={() => { setRefusal(null); setFilesNotAdded([]); setForm('complete'); }} type="button">Mark complete</Button></div> : null}
      {open && !complete && form === 'complete' ? (
        <CompletionForm
          base={tracking}
          {...(evidenceRoom === undefined ? {} : { evidenceRoom })}
          onCancel={() => setForm('none')}
          onCompleted={settled}
          onFilesNotAdded={setFilesNotAdded}
          onStale={setTracking}
          onUndoRefused={setRefusal}
          onUndone={settled}
          riskId={riskId}
          riskNumber={riskNumber}
        />
      ) : null}
      {open ? (() => {
        const drawn = CHANGES.filter(([act, kind]) => acts.has(act) && (kind !== 'owner' || searchOwners !== undefined));
        return drawn.length > 0 ? (
          <div className="flex flex-wrap gap-2" data-slot="treatment-changes">
            {drawn.map(([act, kind, label]) => <Button key={act} onClick={(event) => { changeOpener.current = event.currentTarget; setRefusal(null); setChange(kind); }} size="sm" type="button" variant="outline">{label}</Button>)}
          </div>
        ) : null;
      })() : null}
      {open && change && (change !== 'owner' || searchOwners) ? (
        <TreatmentChangeSheet
          kind={change}
          onChanged={(next) => { setChange(null); settled(next); }}
          onClose={() => { setChange(null); requestAnimationFrame(() => changeOpener.current?.focus()); }}
          onStale={setTracking}
          riskId={riskId}
          riskNumber={riskNumber}
          {...(searchOwners ? { searchOwners } : {})}
          {...(ownerSuggestions ? { suggested: ownerSuggestions } : {})}
          today={today}
          tracking={tracking}
        />
      ) : null}
      {open && complete && acts.has('reopen-treatment') && form !== 'reopen' ? <div><Button onClick={() => { setRefusal(null); setForm('reopen'); }} size="sm" type="button" variant="outline">Reopen treatment</Button></div> : null}
      {open && complete && form === 'reopen' ? (
        <ReopenForm completedAt={reopeningBaseOf(tracking)} onCancel={() => setForm('none')} onReopened={settled} onStale={setTracking} riskId={riskId} riskNumber={riskNumber} />
      ) : null}
    </div>
  );
}
